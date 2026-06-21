/**
 * ThemeToggle — relocated from `components/ThemeToggle.tsx`.
 *
 * Consumes the new `useTheme` hook (Zustand-backed; no ThemeContext). UI and
 * behavior unchanged: a floating button that cycles the theme. The icon asset
 * map is keyed by `mode` (auto/dark/light) exactly as before.
 *
 * PRESERVED testID: `theme-toggle`.
 *
 * Asset paths are relative to this file's new location
 * (`src/presentation/components/`), three levels up to the repo-root `assets/`.
 */
import React from "react";
import { Image, Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/presentation/hooks/useTheme";

const icons: Record<string, number> = {
  auto: require("../../../assets/SettingsIconBoldColored.png"),
  dark: require("../../../assets/MoonIcon.png"),
  light: require("../../../assets/SunIcon.png"),
};

export default function ThemeToggle() {
  const { mode, cycleTheme, colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Pressable
      testID="theme-toggle"
      onPress={cycleTheme}
      style={[
        styles.button,
        { backgroundColor: colors.surfaceVariant, top: insets.top + 8 },
      ]}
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
    position: "absolute",
    right: 8,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
  },
});
