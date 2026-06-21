/**
 * ErrorScreen — the `error` branch extracted from `App.tsx`
 * ([`App.tsx`](App.tsx:205)).
 *
 * Shown when a file read failed. Layout, styles, inset usage, and the themed
 * StatusBar are identical to the legacy error branch:
 *   - root `View` carries `testID="app-error"` (back-button + markdown-file-open
 *     suites key off this).
 *   - floating `ThemeToggle` (`theme-toggle`).
 *   - centered "Error" title (accentRed), the error message (secondaryText),
 *     and a "Pick a file" retry `Pressable` with `testID="app-pick-file-btn"`
 *     that runs the shared document-picker flow (`usePickFile`).
 *
 * The retry button color (`accentBlue`) and the shared button/error styles are
 * carried over verbatim from the legacy `styles` block.
 */
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/presentation/hooks/useTheme";
import { usePickFile } from "@/presentation/hooks/usePickFile";
import ThemeToggle from "@/presentation/components/ThemeToggle";

interface ErrorScreenProps {
  message: string;
}

export default function ErrorScreen({ message }: ErrorScreenProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const pickFile = usePickFile();

  return (
    <View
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
      <StatusBar style={isDark ? "light" : "dark"} />
      <ThemeToggle />
      <View style={styles.errorContainer}>
        <Text style={[styles.errorTitle, { color: colors.accentRed }]}>
          Error
        </Text>
        <Text style={[styles.errorMessage, { color: colors.secondaryText }]}>
          {message}
        </Text>
        <Pressable
          testID="app-pick-file-btn"
          style={[styles.button, { backgroundColor: colors.accentBlue }]}
          onPress={pickFile}
        >
          <Text style={styles.buttonText}>Pick a file</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  errorContainer: {
    alignItems: "center",
    paddingHorizontal: 32,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: "700",
    marginBottom: 8,
  },
  errorMessage: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 24,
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
