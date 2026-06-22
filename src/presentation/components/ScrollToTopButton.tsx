/**
 * ScrollToTopButton — floating "scroll to top" affordance for the markdown
 * viewer, mirroring [`ThemeToggle`](src/presentation/components/ThemeToggle.tsx)
 * but anchored at the BOTTOM-RIGHT instead of the top-right.
 *
 * It shares ThemeToggle's exact button shape (40×40 circle, theme-aware
 * `surfaceVariant` fill, `right: 8` offset, elevation/shadow) so the two
 * floating controls look like a consistent pair in both light and dark themes.
 * The vertical anchor uses the safe-area BOTTOM inset (ThemeToggle uses the TOP
 * inset) so it clears the navigation bar / gesture area in any orientation.
 *
 * Presentational only: visibility and the scroll action are owned by the parent
 * (the scroll container in `MarkdownViewer`). It renders nothing when `visible`
 * is false, so it never intercepts touches at the top of the document.
 *
 * The up-arrow glyph is drawn with a styled `Text` (matching how the codebase
 * already renders text-based affordances) to avoid adding a vector-icon
 * dependency or a new asset, since the existing icons are bespoke PNGs with no
 * up-arrow equivalent.
 *
 * testID: `scroll-to-top-button` (Detox/accessibility contract).
 */
import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/presentation/hooks/useTheme";

interface ScrollToTopButtonProps {
  visible: boolean;
  onPress: () => void;
}

export default function ScrollToTopButton({
  visible,
  onPress,
}: ScrollToTopButtonProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  if (!visible) return null;

  return (
    <Pressable
      testID="scroll-to-top-button"
      accessibilityRole="button"
      accessibilityLabel="Scroll to top"
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: colors.surfaceVariant,
          bottom: insets.bottom + 8,
        },
      ]}
    >
      <Text
        style={[styles.icon, { color: colors.primaryText }]}
        allowFontScaling={false}
      >
        ↑
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Mirrors ThemeToggle.styles.button (size/radius/offset/elevation/shadow) so
  // the bottom-right control matches the top-right one exactly.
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
  icon: {
    fontSize: 22,
    lineHeight: 24,
    fontWeight: "700",
  },
});
