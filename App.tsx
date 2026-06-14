import React, { useEffect } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text as RNText,
  View as RNView,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Linking from 'expo-linking';

import { ThemeProvider } from './contexts/ThemeContext';
import { useTheme } from './contexts/ThemeContext';
import { useMarkdownStore } from './store/markdownStore';
import MarkdownViewer from './components/MarkdownViewer';
import ThemeToggle from './components/ThemeToggle';

function AppContent() {
  const isLoading = useMarkdownStore((s) => s.isLoading);
  const error = useMarkdownStore((s) => s.error);
  const content = useMarkdownStore((s) => s.content);
  const loadFile = useMarkdownStore((s) => s.loadFile);

  const { colors, isDark } = useTheme();

  // Handle cold start from file intent (user tapped a .md file)
  useEffect(() => {
    const handleDeepLink = async () => {
      try {
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl) {
          const fileName = initialUrl.split('/').pop() || null;
          await loadFile(initialUrl, fileName ?? undefined);
          return;
        }
      } catch (e) {
        console.error('Deep link error:', e);
      }
    };

    handleDeepLink();
  }, [loadFile]);

  // Handle hot start (app already running, user opens another .md file)
  useEffect(() => {
    const subscription = Linking.addEventListener('url', async (event: { url: string }) => {
      if (event.url) {
        const fileName = event.url.split('/').pop() || null;
        await loadFile(event.url, fileName ?? undefined);
      }
    });

    return () => subscription.remove();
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

  // If content is loaded, show the markdown viewer
  if (content) {
    return (
      <RNView style={{ flex: 1 }}>
        <MarkdownViewer content={content} />
        <ThemeToggle />
      </RNView>
    );
  }

  const buttonStyle = [styles.button, { backgroundColor: colors.accentBlue }];

  // Show error if loading failed
  if (error) {
    return (
      <RNView testID="app-error" style={[styles.container, { backgroundColor: colors.background }]}>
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
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <ThemeToggle />
      <Pressable testID="app-select-file-btn" style={buttonStyle} onPress={handlePickFile}>
        <RNText style={styles.buttonText}>Select Markdown File</RNText>
      </Pressable>
    </RNView>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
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
