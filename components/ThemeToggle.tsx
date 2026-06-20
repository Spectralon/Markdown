import React from 'react';
import { Image, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../contexts/ThemeContext';

const icons: Record<string, number> = {
  auto: require('../assets/SettingsIconBoldColored.png'),
  dark: require('../assets/MoonIcon.png'),
  light: require('../assets/SunIcon.png'),
};

export default function ThemeToggle() {
  const { mode, cycleTheme, colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Pressable
      testID="theme-toggle"
      onPress={cycleTheme}
      style={[styles.button, { backgroundColor: colors.surfaceVariant, top: insets.top + 8 }]}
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
    right: 8,
    width: 40,
    height: 40,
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
