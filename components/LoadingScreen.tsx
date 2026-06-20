import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../contexts/ThemeContext';
import ThemeToggle from './ThemeToggle';

/**
 * Full-screen loading state shown while the app probes for a pending file
 * intent (cold start) or while a selected/linked file is being read. Prevents
 * the "Select Markdown File" button from flashing before content resolves.
 */
export default function LoadingScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      testID="app-loading"
      accessibilityLabel="app-loading"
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
      <ActivityIndicator size="large" color={colors.accentBlue} />
      <Text style={[styles.label, { color: colors.secondaryText }]}>Loading…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    marginTop: 16,
    fontSize: 16,
    fontWeight: '500',
  },
});
