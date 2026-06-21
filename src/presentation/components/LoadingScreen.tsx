/**
 * LoadingScreen — relocated from `components/LoadingScreen.tsx`.
 *
 * Consumes the new `useTheme` hook (no ThemeContext) and the relocated
 * `ThemeToggle`. UI/behavior unchanged: full-screen loading state shown during
 * the cold-start intent probe and during file reads so the picker button never
 * flashes before content resolves.
 *
 * PRESERVED testID/label: `app-loading` (id + accessibilityLabel).
 */
import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/presentation/hooks/useTheme";
import ThemeToggle from "./ThemeToggle";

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
      <StatusBar style={isDark ? "light" : "dark"} />
      <ThemeToggle />
      <ActivityIndicator size="large" color={colors.accentBlue} />
      <Text style={[styles.label, { color: colors.secondaryText }]}>
        Loading…
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    marginTop: 16,
    fontSize: 16,
    fontWeight: "500",
  },
});
