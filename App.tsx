import React, { useEffect, useRef } from 'react';
import {
  Alert,
  NativeModules,
  Pressable,
  StyleSheet,
  Text as RNText,
  View as RNView,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

const { IntentModule } = NativeModules;

import { ThemeProvider } from './contexts/ThemeContext';
import { useTheme } from './contexts/ThemeContext';
import { useMarkdownStore } from './store/markdownStore';
import MarkdownViewer from './components/MarkdownViewer';
import ThemeToggle from './components/ThemeToggle';
import LoadingScreen from './components/LoadingScreen';

function AppContent() {
  const isLoading = useMarkdownStore((s) => s.isLoading);
  const initializing = useMarkdownStore((s) => s.initializing);
  const error = useMarkdownStore((s) => s.error);
  const content = useMarkdownStore((s) => s.content);
  const loadFile = useMarkdownStore((s) => s.loadFile);
  const finishInitializing = useMarkdownStore((s) => s.finishInitializing);

  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  // Track the last processed URL to prevent duplicates
  const lastProcessedUrlRef = useRef<string | null>(null);

  // Handle cold start from file intent (user tapped a .md file).
  // While this probe runs we stay on the loading screen; only once we confirm
  // there is no pending file do we drop to the "Select Markdown File" button.
  useEffect(() => {
    const handleDeepLink = async () => {
      try {
        // First, try the native IntentModule (more reliable for initial intents)
        let initialUrl: string | null = null;
        
        if (IntentModule) {
          initialUrl = await IntentModule.getInitialURL();
          console.log('[DeepLink] Native getInitialURL:', initialUrl);
        }
        
        // Fallback to expo-linking if native module didn't return a URL
        if (!initialUrl) {
          initialUrl = await Linking.getInitialURL();
          console.log('[DeepLink] Expo Linking getInitialURL:', initialUrl);
        }

        if (initialUrl && initialUrl !== lastProcessedUrlRef.current) {
          const fileName = initialUrl.split('/').pop() || null;
          console.log('[DeepLink] Loading file:', initialUrl, 'as', fileName);
          // loadFile flips initializing off itself and keeps us on the loading
          // screen via isLoading until the read completes.
          await loadFile(initialUrl, fileName ?? undefined);
          lastProcessedUrlRef.current = initialUrl;
          return;
        }

        // No pending file intent: leave the initial loading screen.
        finishInitializing();
      } catch (e) {
        console.error('Deep link error:', e);
        finishInitializing();
      }
    };

    handleDeepLink();
  }, [loadFile, finishInitializing]);

  // Handle hot start (app already running, user opens another .md file)
  useEffect(() => {
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let pollingActive = true;
    let attemptCount = 0;
    const MAX_POLL_ATTEMPTS = 20; // Stop after ~11 seconds (1s initial + 20 * 500ms)
    
    const checkPendingUrl = async () => {
      if (!pollingActive || !IntentModule) return;
      
      try {
        const url = await IntentModule.getPendingURL();
        
        if (url && url !== lastProcessedUrlRef.current) {
          const fileName = url.split('/').pop() || null;
          console.log('[DeepLink] Hot start URL (native):', url, 'as', fileName);
          await loadFile(url, fileName ?? undefined);
          lastProcessedUrlRef.current = url;
          // Stop polling after successfully processing a URL
          pollingActive = false;
          if (pollTimer) clearTimeout(pollTimer);
          return;
        }
      } catch (e) {
        console.error('Hot start error:', e);
      }
    };

    // Poll for pending URLs, but stop after MAX_POLL_ATTEMPTS to avoid perpetual timers
    const poll = () => {
      if (!pollingActive || attemptCount >= MAX_POLL_ATTEMPTS) {
        if (attemptCount >= MAX_POLL_ATTEMPTS) {
          console.log('[DeepLink] Stopping polling after max attempts');
        }
        return;
      }
      attemptCount++;
      checkPendingUrl();
      pollTimer = setTimeout(poll, 500);
    };
    
    // Start polling after a short delay to allow onNewIntent to fire
    pollTimer = setTimeout(poll, 1000);
    
    return () => {
      pollingActive = false;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [loadFile]);

  // Open file picker when user taps the app icon (no content loaded yet)
  const handlePickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: ['text/markdown', 'text/x-markdown', 'text/plain', 'text/*'],
      });

      if (result.canceled) {
        return;
      }

      const asset = result.assets[0];
      const uri = asset.uri;
      const name = asset.name || null;

      await loadFile(uri, name ?? undefined);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to pick file';
      Alert.alert('Error', message);
    }
  };

  // If content is loaded, show the markdown viewer.
  // Apply horizontal/bottom insets too so content clears side display cutouts
  // and the navigation bar when the device is rotated to landscape.
  if (content) {
    return (
      <RNView
        style={{
          flex: 1,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: insets.bottom,
          backgroundColor: colors.background,
        }}
      >
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <MarkdownViewer content={content} />
        <ThemeToggle />
      </RNView>
    );
  }

  // Show a loading screen while probing for a pending file intent (cold start)
  // or while a selected/linked file is being read. This prevents the
  // "Select Markdown File" button from flashing before content resolves.
  if (initializing || isLoading) {
    return <LoadingScreen />;
  }

  const buttonStyle = [styles.button, { backgroundColor: colors.accentBlue }];

  // Show error if loading failed
  if (error) {
    return (
      <RNView
        testID="app-error"
        style={[
          styles.container,
          {
            backgroundColor: colors.background,
            paddingTop: insets.top,
            paddingLeft: insets.left,
            paddingRight: insets.right,
            paddingBottom: insets.bottom,
          },
        ]}
      >
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <ThemeToggle />
        <RNView style={styles.errorContainer}>
          <RNText style={[styles.errorTitle, { color: colors.accentRed }]}>Error</RNText>
          <RNText style={[styles.errorMessage, { color: colors.secondaryText }]}>{error}</RNText>
          <Pressable testID="app-pick-file-btn" style={buttonStyle} onPress={handlePickFile}>
            <RNText style={styles.buttonText}>Pick a file</RNText>
          </Pressable>
        </RNView>
      </RNView>
    );
  }

  // Default: show file picker button
  return (
    <RNView
      testID="app-root"
      accessibilityLabel="app-root"
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ThemeToggle />
      <Pressable testID="app-select-file-btn" style={buttonStyle} onPress={handlePickFile}>
        <RNText style={styles.buttonText}>Select Markdown File</RNText>
      </Pressable>
    </RNView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppContent />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorContainer: {
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 8,
  },
  errorMessage: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 24,
  },
  button: {
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
});
