import React from 'react';
import { Image, Pressable, StyleSheet } from 'react-native';

import { useTheme } from '../contexts/ThemeContext';

const icons: Record<string, number> = {
  auto: require('../assets/SettingsIconBoldColored.png'),
  dark: require('../assets/MoonIcon.png'),
  light: require('../assets/SunIcon.png'),
};

export default function ThemeToggle() {
  const { mode, cycleTheme, colors } = useTheme();

  return (
    <Pressable
      testID="theme-toggle"
      onPress={cycleTheme}
      style={[styles.button, { backgroundColor: colors.surfaceVariant }]}
    >
      <Image
        source={icons[mode] || icons.auto}
        style={{ width: 24, height: 24 }}
        resizeMode="contain"
      />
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
});
