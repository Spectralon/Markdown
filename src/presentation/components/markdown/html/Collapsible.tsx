/**
 * Collapsible — `<details>`/`<summary>` disclosure (C7, ARCHITECTURE.md §11.6).
 *
 * GitHub semantics: the `<summary>` is the ALWAYS-VISIBLE clickable header row
 * (with a disclosure caret). Tapping it expands/collapses the rest of the
 * `<details>` children. **Default collapsed** unless the `<details open>`
 * attribute is present (§11.10). The caret rotates 0°→90° on expand.
 *
 * Theme via `useTheme()` (border + surface).
 *
 * testIDs (additive, §11.11):
 *  - `markdown-details-<index>` on the wrapper View
 *  - `markdown-summary-<index>` on the pressable header (the `<summary>`)
 */
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/presentation/hooks/useTheme";

interface CollapsibleProps {
  /** Whether to start expanded (`<details open>`). */
  defaultOpen: boolean;
  /** Per-document details index for stable testIDs. */
  index: number;
  /** Rendered `<summary>` content (the always-visible toggle header). */
  summary: React.ReactNode;
  /** Rendered body content (the `<details>` children minus the summary). */
  children: React.ReactNode;
}

export default function Collapsible({
  defaultOpen,
  index,
  summary,
  children,
}: CollapsibleProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(defaultOpen);

  // Caret rotation: 0 (collapsed, ▶) → 1 (expanded, ▼). Animated so the
  // disclosure triangle rotates smoothly the way GitHub's marker does.
  const rotate = useRef(new Animated.Value(defaultOpen ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(rotate, {
      toValue: open ? 1 : 0,
      duration: 150,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();
  }, [open, rotate]);

  const rotateInterpolate = rotate.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "90deg"],
  });

  return (
    <View
      testID={`markdown-details-${index}`}
      style={[
        styles.wrapper,
        { borderColor: colors.border, backgroundColor: colors.surface },
      ]}
    >
      {/* The <summary> IS the header: always visible, tappable, toggles body. */}
      <Pressable
        testID={`markdown-summary-${index}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={styles.summaryRow}
      >
        <Animated.Text
          style={[
            styles.marker,
            { color: colors.secondaryText, transform: [{ rotate: rotateInterpolate }] },
          ]}
        >
          ▶
        </Animated.Text>
        <View style={styles.summaryContent}>
          {hasRenderableSummary(summary) ? (
            summary
          ) : (
            <Text style={{ color: colors.primaryText, fontWeight: "600" }}>
              Details
            </Text>
          )}
        </View>
      </Pressable>
      {/* Non-summary <details> children: shown only when expanded. */}
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

/** True when there's actual summary content to show (not just whitespace). */
function hasRenderableSummary(summary: React.ReactNode): boolean {
  if (summary == null || summary === false) return false;
  if (Array.isArray(summary)) return summary.some(hasRenderableSummary);
  if (typeof summary === "string") return summary.trim().length > 0;
  return true;
}

const styles = StyleSheet.create({
  // Fix 7: stretch to the content column width and clip overflow so expanded
  // body content (wide rows/images) stays inside the bordered container rather
  // than spilling past its right edge.
  wrapper: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 6,
    marginVertical: 4,
    overflow: "hidden",
    alignSelf: "stretch",
    width: "100%",
    maxWidth: "100%",
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  marker: {
    fontSize: 12,
    marginRight: 8,
    width: 14,
    textAlign: "center",
  },
  summaryContent: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
  },
  body: {
    paddingHorizontal: 10,
    paddingBottom: 8,
    maxWidth: "100%",
    overflow: "hidden",
  },
});
