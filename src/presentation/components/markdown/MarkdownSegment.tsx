/**
 * MarkdownSegment — ONE virtualized document segment (one FlatList item).
 *
 * Renders a single markdown segment (produced by the pure domain splitter
 * `splitMarkdownSegments`) through `react-native-markdown-display` with the
 * SHARED markdown-it instance, the shared per-theme rule factory
 * (`createSegmentRenderRules`) and the shared styles.
 *
 * VIRTUALIZATION CONTRACT:
 *  - `React.memo` + referentially stable props (segment string, stable md /
 *    styles / callbacks) mean a segment NEVER re-renders while scrolling as
 *    long as the theme is unchanged — the rules object is memoized on
 *    (theme, styles, segmentIndex) and the per-segment testID counters live
 *    in a ref that is only MUTATED (never reassigned), so the memoized rules
 *    always see the live counter object.
 *  - Per-segment LOCAL testID indices: mermaid/latex/html counter values
 *    restart at 0 in every segment (ID-shape change — documented in README;
 *    the Detox suite does not assert those indices).
 *  - Off-window items UNMOUNT (FlatList windowing): a mermaid WebView inside
 *    a scrolled-out segment reloads when the segment scrolls back in — a
 *    documented limitation.
 *
 * LOADING INDICATOR (segment side): every segment registers itself with the
 * `renderLoadRegistry` on mount and settles on its FIRST `onLayout`
 * (== mounted AND laid out) plus a small settle tick, with a fallback timer
 * in case layout never fires. StrictMode-safe: the settle function is
 * idempotent and the effect cleanup settles on unmount (windowing eviction).
 * The spinner in MarkdownViewer shows while ANY unit (segments, formulas,
 * mermaid WebViews) is pending.
 *
 * The wrapper View exists to own `onLayout` (the library's <Markdown> renders
 * its own root View; we cannot attach onLayout to it without wrapping). It
 * carries no styles — the segment's `body` style (padding/width/maxWidth)
 * lives inside <Markdown> exactly as in the old whole-document render.
 */
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { View as RNView } from "react-native";
import Markdown, { MarkdownIt } from "react-native-markdown-display";

import type { ThemeColors } from "@/presentation/theme/palettes";
import { renderLoadRegistry } from "./renderLoadRegistry";
import {
  createSegmentRenderRules,
  type SegmentCounters,
} from "./segmentRenderRules";

/** Settle tick after the first onLayout (≈2 frames) — the segment is then
 *  mounted AND laid out; the small delay lets the layout pass finish before
 *  the spinner considers the segment done. */
const SEGMENT_SETTLE_TICK_MS = 32;

/** Fallback settle (ms) in case onLayout never fires (defensive — a stuck
 *  spinner would be worse than a slightly-early settle). */
const SEGMENT_SETTLE_FALLBACK_MS = 2000;

export interface MarkdownSegmentProps {
  /** The segment's markdown source (normalized `\n` view). */
  segment: string;
  /** Position in the document (FlatList keyExtractor + rules memo dep). */
  segmentIndex: number;
  /** Shared markdown-it instance (built once per MarkdownViewer). */
  md: MarkdownIt;
  /** Edge-variant markdown styles (body padding per first/middle/last). */
  styles: Record<string, any>;
  isDark: boolean;
  colors: ThemeColors;
  /** In-document anchor + external link policy (stable useCallback). */
  handleLinkPress: (href: string) => boolean;
  /** External link opener (stable useCallback). */
  openExternal: (href: string) => void;
}

function MarkdownSegment({
  segment,
  segmentIndex,
  md,
  styles,
  isDark,
  colors,
  handleLinkPress,
  openExternal,
}: MarkdownSegmentProps) {
  // Per-segment-local testID counters (see segmentRenderRules header). The
  // object identity is STABLE for the component's lifetime (a ref) — the
  // memoized rules close over it and always see the live counters; the fields
  // are reset at the top of every render (the same pattern the legacy
  // whole-document MarkdownViewer used for its per-render counters).
  const countersRef = useRef<SegmentCounters>({
    mermaid: 0,
    latex: 0,
    details: 0,
    image: 0,
    svg: 0,
  });
  countersRef.current.mermaid = 0;
  countersRef.current.latex = 0;
  countersRef.current.details = 0;
  countersRef.current.image = 0;
  countersRef.current.svg = 0;

  // Rules are stable across re-renders that don't change the theme/styles →
  // React.memo below short-circuits unchanged segments on scroll.
  const rules = useMemo(
    () =>
      createSegmentRenderRules({
        isDark,
        colors,
        styles,
        handleLinkPress,
        openExternal,
        counters: countersRef.current,
      }),
    // countersRef.current is a stable object (never reassigned) — deliberately
    // NOT a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isDark, colors, styles, handleLinkPress, openExternal, segmentIndex],
  );

  // LOADING INDICATOR: register this segment as a pending render unit; settle
  // on the first onLayout + tick (fallback timer if layout never fires;
  // effect cleanup settles on unmount/windowing eviction). Idempotent settle
  // makes the React 19 StrictMode double-invocation net exactly one pending.
  const settleRef = useRef<(() => void) | null>(null);
  const layoutSettleRef = useRef<(() => void) | null>(null);
  const laidOutRef = useRef(false);
  useEffect(() => {
    const settle = renderLoadRegistry.register();
    settleRef.current = settle;
    let tickTimer: ReturnType<typeof setTimeout> | null = null;
    const fallbackTimer = setTimeout(() => {
      settle();
      settleRef.current = null;
    }, SEGMENT_SETTLE_FALLBACK_MS);
    const settleAfterLayout = () => {
      if (tickTimer !== null) clearTimeout(tickTimer);
      tickTimer = setTimeout(() => {
        clearTimeout(fallbackTimer);
        settle();
        settleRef.current = null;
      }, SEGMENT_SETTLE_TICK_MS);
    };
    layoutSettleRef.current = settleAfterLayout;
    // Layout may have ALREADY fired before this effect ran (order of native
    // layout events vs effects is not guaranteed) — settle immediately then.
    if (laidOutRef.current) settleAfterLayout();
    return () => {
      if (tickTimer !== null) clearTimeout(tickTimer);
      clearTimeout(fallbackTimer);
      layoutSettleRef.current = null;
      settle();
      settleRef.current = null;
    };
  }, []);

  const handleLayout = useCallback(() => {
    laidOutRef.current = true;
    layoutSettleRef.current?.();
  }, []);

  return (
    <RNView onLayout={handleLayout}>
      <Markdown
        markdownit={md}
        rules={rules}
        style={styles as any}
        mergeStyle={true}
        onLinkPress={handleLinkPress}
      >
        {segment}
      </Markdown>
    </RNView>
  );
}

export default React.memo(MarkdownSegment);