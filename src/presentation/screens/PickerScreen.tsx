/**
 * PickerScreen — the default `picker` branch extracted from `App.tsx`
 * ([`App.tsx`](App.tsx:234)).
 *
 * The landing screen when no document is open / loading / errored. Layout,
 * styles, inset usage, and the themed StatusBar are identical to the legacy
 * default branch:
 *   - root `View` carries BOTH `testID="app-root"` and
 *     `accessibilityLabel="app-root"` (init, markdown-file-open, theme-toggle,
 *     orientation, and back-button suites all key off `app-root`).
 *   - floating `ThemeToggle` (`theme-toggle`).
 *   - centered "Select Markdown File" `Pressable` with
 *     `testID="app-select-file-btn"` that runs the shared document-picker flow
 *     (`usePickFile`).
 *
 * The button color (`accentBlue`) and the shared button styles are carried over
 * verbatim from the legacy `styles` block.
 */
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/presentation/hooks/useTheme";
import { usePickFile } from "@/presentation/hooks/usePickFile";
import ThemeToggle from "@/presentation/components/ThemeToggle";

export default function PickerScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const pickFile = usePickFile();

  return (
    <View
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
      <StatusBar style={isDark ? "light" : "dark"} />
      <ThemeToggle />
      <Pressable
        testID="app-select-file-btn"
        style={[styles.button, { backgroundColor: colors.accentBlue }]}
        onPress={pickFile}
      >
        <Text style={styles.buttonText}>Select Markdown File</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  button: {
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
  },
  buttonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "600",
  },
});
