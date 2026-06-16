import React from 'react';
import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';

import { useTheme } from '../contexts/ThemeContext';

const modeLabels: Record<string, string> = {
  auto: 'A',
  dark: 'D',
  light: 'L',
};

export default function ThemeToggle() {
  const { mode, cycleTheme, colors } = useTheme();

  return (
    <Pressable
      testID="theme-toggle"
      onPress={cycleTheme}
      style={[styles.button, { backgroundColor: colors.surfaceVariant }]}
    >
      <RNText style={[styles.label, { color: colors.accentBlue }]}>
        {modeLabels[mode] || 'A'}
      </RNText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    top: 24,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
  },
  label: {
    fontSize: 16,
    fontWeight: '700',
  },
});
