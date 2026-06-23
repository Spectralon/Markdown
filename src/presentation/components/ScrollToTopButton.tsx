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
 * PERFORMANCE CONTRACT (the whole point of this component):
 * Visibility is owned HERE, not by the parent MarkdownViewer. MarkdownViewer
 * renders the entire (expensive) markdown AST, so driving the button's
 * appear/disappear via parent React state forced a full-document re-render on
 * every scroll threshold crossing — tanking FPS. Instead, the parent grabs a
 * ref and calls `setVisible(boolean)` imperatively from its scroll listener.
 * That setState lands on THIS tiny component only; the markdown tree never
 * re-renders on scroll.
 *
 * It also NEVER unmounts: it stays mounted and fades/slides via an
 * `Animated.Value` driven by the NATIVE driver (opacity + translateY), so
 * showing/hiding does no layout work and runs off the JS thread. Touch
 * interception while hidden is prevented with `pointerEvents` (toggled with the
 * animated value), not by conditionally rendering `null`.
 *
 * The up-arrow glyph is drawn with a styled `Text` (matching how the codebase
 * already renders text-based affordances) to avoid adding a vector-icon
 * dependency or a new asset, since the existing icons are bespoke PNGs with no
 * up-arrow equivalent.
 *
 * testID: `scroll-to-top-button` (Detox/accessibility contract).
 */
import React, {
  forwardRef,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Animated, Pressable, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/presentation/hooks/useTheme";

export interface ScrollToTopButtonHandle {
  /** Imperatively toggle visibility WITHOUT re-rendering the parent. */
  setVisible: (visible: boolean) => void;
}

interface ScrollToTopButtonProps {
  onPress: () => void;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const ScrollToTopButton = forwardRef<
  ScrollToTopButtonHandle,
  ScrollToTopButtonProps
>(function ScrollToTopButton({ onPress }, ref) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  // Animated progress: 0 = hidden, 1 = shown. Native-driven so the fade/slide
  // runs off the JS thread and costs no layout work.
  const progress = useRef(new Animated.Value(0)).current;

  // `pointerEvents` is the ONLY thing kept in React state here, and it lives on
  // this tiny component (never the markdown tree). It flips once per threshold
  // crossing so the hidden button can't intercept touches near the top.
  const [interactive, setInteractive] = useState(false);

  useImperativeHandle(
    ref,
    () => ({
      setVisible: (visible: boolean) => {
        setInteractive(visible);
        Animated.timing(progress, {
          toValue: visible ? 1 : 0,
          duration: 150,
          useNativeDriver: true,
        }).start();
      },
    }),
    [progress],
  );

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 0],
  });

  return (
    <AnimatedPressable
      testID="scroll-to-top-button"
      accessibilityRole="button"
      accessibilityLabel="Scroll to top"
      accessibilityElementsHidden={!interactive}
      importantForAccessibility={interactive ? "auto" : "no-hide-descendants"}
      pointerEvents={interactive ? "auto" : "none"}
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: colors.surfaceVariant,
          bottom: insets.bottom + 8,
          opacity: progress,
          transform: [{ translateY }],
        },
      ]}
    >
      <Text
        style={[styles.icon, { color: colors.primaryText }]}
        allowFontScaling={false}
      >
        ↑
      </Text>
    </AnimatedPressable>
  );
});

export default ScrollToTopButton;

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
