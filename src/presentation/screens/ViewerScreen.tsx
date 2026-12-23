/**
 * ViewerScreen — the `content` branch extracted from `App.tsx`
 * ([`App.tsx`](App.tsx:176)).
 *
 * Renders the open document: a full-bleed `View` that applies safe-area insets
 * on ALL edges (so content clears side display cutouts and the navigation bar
 * in landscape), the themed `StatusBar`, the `MarkdownViewer`, and the floating
 * `ThemeToggle`. Layout, inset usage, and the `colors.background` fill are
 * identical to the legacy content branch.
 *
 * testIDs live on children: `markdown-viewer` (the MarkdownViewer FlatList —
 * virtualized document list) and `theme-toggle` (ThemeToggle). This screen
 * adds no testID of its own — the legacy content `View` had none either.
 */
import React from "react";
import { View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/presentation/hooks/useTheme";
import MarkdownViewer from "@/presentation/components/markdown/MarkdownViewer";
import ThemeToggle from "@/presentation/components/ThemeToggle";

interface ViewerScreenProps {
  content: string;
}

export default function ViewerScreen({ content }: ViewerScreenProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={{
        flex: 1,
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingBottom: insets.bottom,
        backgroundColor: colors.background,
      }}
    >
      <StatusBar style={isDark ? "light" : "dark"} />
      <MarkdownViewer content={content} />
      <ThemeToggle />
    </View>
  );
}
