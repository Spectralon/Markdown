/**
 * MarkdownViewer — render-only presentation component (V7 — VIRTUALIZED).
 *
 * V7 (virtualized rendering): the document is split by the pure domain
 * splitter `splitMarkdownSegments` into top-level segments and rendered as a
 * virtualized `FlatList` of memoized `MarkdownSegment` items — only the
 * window around the viewport is mounted, so a 205 KB document scrolls
 * smoothly instead of mounting ~100 native SVG formulas + thousands of text
 * nodes up front. The old `removeClippedSubviews` pre-scan mitigations are
 * GONE (windowing supersedes them — see report.md).
 *
 * ANCHOR SCROLLING: the old heading-position onLayout registry is gone.
 * `buildHeadingSegmentMap(segments)` (pure domain) builds a static
 * slug -> segmentIndex map; `#anchor` links call
 * `FlatList.scrollToIndex({ index, animated: true })`. Distant (unmeasured)
 * targets go through `onScrollToIndexFailed`: an estimated non-animated
 * offset brings the region into view, then the exact jump is retried (capped
 * at 3 attempts). HTML-embedded headings are mapped by the same scan when
 * they sit on a single line inside their segment (documented approximation).
 *
 * LOADING INDICATOR: the top-left spinner now reacts to the virtualization —
 * `renderLoadRegistry` counts THREE pending unit kinds: staggered formula
 * mounts, mermaid WebViews (until WebView load), and newly mounted segments
 * (until their first onLayout + settle tick). First open: spinner until the
 * initial batch + its formulas settle; scrolling into new regions: the
 * spinner flashes on while new segments/formulas mount and off when they
 * settle. It NEVER blocks touches. (testID stays `formula-loading` for Detox
 * continuity — it now covers all render units, not just formulas.)
 *
 * PRESERVED testIDs (Detox contract):
 *   - `markdown-viewer` — now on the FlatList (was the ScrollView)
 *   - `markdown-link-<slug>` on each link (slugify unchanged — domain)
 *   - per-segment mermaid/latex/html testID SHAPES unchanged, but their
 *     indices are now LOCAL to each segment (ID-shape change — README).
 *
 * History: V6 relocated the domain logic (slugify/extractText/prism tables/
 * markdown styles), theme via `useTheme`. V5-era responsibilities that moved
 * out with the segment refactor: the render rules now live in
 * `segmentRenderRules.tsx` (used per segment by `MarkdownSegment.tsx`).
 */
import React, {
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Animated,
  ActivityIndicator,
  Dimensions,
  FlatList,
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  StyleSheet,
  View as RNView,
} from "react-native";
import { MarkdownIt } from "react-native-markdown-display";

import {
  slugify,
  createMathBlockRule,
  createMathInlineRule,
  reassociateDetailsTokens,
  replaceEmojiShortcodes,
  splitMarkdownSegments,
  buildHeadingSegmentMap,
  scrollRestoreOffset,
  type DetailsToken,
} from "@/domain";

import { useTheme } from "@/presentation/hooks/useTheme";
import { createMarkdownStyles } from "./markdownStyles";
import MarkdownSegment from "./MarkdownSegment";
import ScrollToTopButton, {
  type ScrollToTopButtonHandle,
} from "@/presentation/components/ScrollToTopButton";
import ZoomableView from "@/presentation/components/ZoomableView";
import { renderLoadRegistry } from "./renderLoadRegistry";

// Scroll offset (px) past which the floating "scroll to top" button appears.
// Kept small so the affordance shows soon after the user leaves the top, but
// large enough that it stays hidden at/near the top of the document.
const SCROLL_TO_TOP_THRESHOLD = 200;

/** Max anchor-jump retry attempts when the target segment is not measured. */
const ANCHOR_SCROLL_MAX_RETRIES = 3;

/**
 * FlatList windowing parameters (virtualization tuning):
 *  - `initialNumToRender={10}` — the first batch of segments mounts up front
 *    (the spinner covers their settle + formula mounts);
 *  - `maxToRenderPerBatch={5}` — incremental batches while scrolling (keeps
 *    each render pass small; the window fills a bit slower during very fast
 *    flings — acceptable, the spinner reflects the pending work);
 *  - `windowSize={9}` — render window ≈ 9 viewports (~4.5 screens ahead and
 *    behind): large enough that fast scrolling rarely outruns the window
 *    (which would unmount/remount segments and reload mermaid WebViews),
 *    small enough to keep memory bounded on huge documents.
 */
const INITIAL_NUM_TO_RENDER = 10;
const MAX_TO_RENDER_PER_BATCH = 5;
const WINDOW_SIZE = 9;

// RN invariant (reproduced on-device, logcat 2026-12-23): "Components based on
// VirtualizedList must be wrapped with Animated.createAnimatedComponent to
// support native onScroll events with useNativeDriver". The pre-virtualization
// Animated.ScrollView accepted the native-driver Animated.event below as-is;
// FlatList/VirtualizedList does NOT — without this wrapper every document open
// crashed with an Invariant Violation. createAnimatedComponent forwards the ref
// to the underlying FlatList, so flatListRef/scrollToIndex/scrollToOffset keep
// working unchanged.
const AnimatedFlatList = Animated.createAnimatedComponent(FlatList) as any;

interface MarkdownViewerProps {
  content: string;
}

export default function MarkdownViewer({ content }: MarkdownViewerProps) {
  const { isDark, colors } = useTheme();

  // PINCH-ZOOM (fix 1c): zoomed-state mirror reported by ZoomableView at
  // transitions ONLY (never per frame). While zoomed, the one-finger pan owns
  // canvas movement and the FlatList's native scrolling must be off; at
  // identity scrolling is back on and the pan can never activate.
  const [isZoomed, setIsZoomed] = useState(false);
  const handleZoomedChange = useCallback((zoomed: boolean) => {
    setIsZoomed(zoomed);
  }, []);

  // RENDER LOADING INDICATOR: pending render-unit count (staggered formulas +
  // mermaid WebViews + newly mounted segments; pure observable — see
  // renderLoadRegistry.ts). > 0 → spinner top-left.
  const pendingRenderUnits = useSyncExternalStore(
    renderLoadRegistry.subscribe,
    renderLoadRegistry.getPendingCount,
  );

  // VIRTUALIZATION: split the document into top-level segments (pure domain —
  // fences/lists/quotes/<details>/tables/setext headings/multi-paragraph math
  // runs are never cut). Recomputed only when the document changes.
  const segments = useMemo(() => splitMarkdownSegments(content), [content]);

  // Static slug -> segmentIndex map for in-document anchor scrolling (replaces
  // the old heading-position onLayout registry). Pure domain scan; memoized
  // with the segments.
  const anchorMap = useMemo(
    () => buildHeadingSegmentMap(segments),
    [segments],
  );

  // Markdown styles (one object per theme — stable identity for the segment
  // memo). The `body` style owns the horizontal gutter + content-column
  // centering AND a paddingVertical of 8; with per-segment rendering that
  // vertical padding would be applied per segment (16px between segments
  // instead of the document-level 8+8), so each segment gets an EDGE VARIANT
  // of the styles: first segment keeps padding-top 8, last keeps padding-
  // bottom 8, middle segments get neither, a single-segment document keeps
  // both — reproducing the original whole-document body padding exactly.
  const segmentStyles = useMemo(() => {
    const base = createMarkdownStyles(isDark, colors);
    const variant = (
      paddingTop?: number,
      paddingBottom?: number,
    ): Record<string, any> => {
      const flat = StyleSheet.flatten(base as any) as Record<string, any>;
      const body: Record<string, any> = { ...(flat.body ?? {}) };
      // paddingVertical would override the explicit edges below — remove it.
      delete body.paddingVertical;
      if (paddingTop !== undefined) body.paddingTop = paddingTop;
      if (paddingBottom !== undefined) body.paddingBottom = paddingBottom;
      return { ...(base as any), body };
    };
    return {
      first: variant(8, 0),
      middle: variant(0, 0),
      last: variant(0, 8),
      only: variant(8, 8),
    };
  }, [isDark, colors]);

  // markdown-it instance WITH `html: true` so raw/inline HTML produces
  // `html_block`/`html_inline` tokens (the stock lib instance omits `html`).
  // Same options the library uses otherwise (typographer + linkify). Memoized:
  // building markdown-it is not free and must not churn on every render. The
  // SAME instance is shared by every segment (markdown-it parses are
  // re-entrant — no cross-parse state).
  const md = useMemo(() => {
    const instance = MarkdownIt({
      typographer: true,
      linkify: true,
      html: true,
    });
    // LaTeX math (LaTeX feature) — block-math splitting as a core rule
    // BEFORE the built-in `inline` rule: it sees the RAW paragraph content
    // and turns `$$…$$` / `\[…\]` into `math_block` tokens, keeping the
    // remaining text in fresh paragraph triplets that the `inline` rule
    // (running AFTER it) parses normally. Headings/fences/code blocks/table
    // cells are not paragraph bodies → untouched. The multi-paragraph
    // look-ahead merge needs the whole `$$`-paragraph run in ONE parse — the
    // splitter keeps those runs in one segment.
    instance.core.ruler.before("inline", "math_block", createMathBlockRule());
    // Inline math (`$…$` / `\(…\)`) as an inline-ruler rule BEFORE `escape`:
    // markdown-it's escape rule consumes `\(` as a literal paren (its
    // escapable set includes `()`), so registering between escape and
    // emphasis would make `\(...\)` math impossible. Before-escape still
    // honours the original goals — this rule never fires at `\$` or backtick
    // positions, so escapes and code spans are consumed exactly as before,
    // and it runs before emphasis, so `$a_b_c$` is not eaten by `_` emphasis.
    instance.inline.ruler.before(
      "escape",
      "math_inline",
      createMathInlineRule(),
    );
    // Emoji shortcode transform (Fix 3): run as a core rule AFTER inline
    // parsing so we only touch `text` tokens. `code_inline`, fences and link
    // destinations are SEPARATE token types (never `text`), so code spans and
    // URLs are left untouched — only visible prose gets `:shortcode:` → glyph.
    instance.core.ruler.push("emoji_shortcodes", (state: any) => {
      for (const blockToken of state.tokens) {
        if (blockToken.type !== "inline" || !blockToken.children) continue;
        for (const token of blockToken.children) {
          if (token.type === "text" && typeof token.content === "string") {
            token.content = replaceEmojiShortcodes(token.content);
          }
        }
      }
    });
    // `<details>` body re-association (C7 / §11.6). A blank line after
    // `<summary>` ends the HTML block, so markdown-it emits the `<details>`
    // open, the inner Markdown (e.g. a TOC list of `#anchor` links), and the
    // `</details>` close as THREE flat sibling block tokens — the disclosure
    // body ends up empty and the list spills out below. This core rule folds
    // that split run back into nested `details_open`/`summary`/…body…/
    // `details_close` tokens so the library's tokensToAST nests the inner
    // Markdown under one `details` node (links stay real, tappable anchors).
    // Well-formed single-block `<details>…</details>` (no splitting blank line)
    // is left as a lone `html_block` → still handled by HtmlRenderer (C7).
    // With virtualization the splitter keeps an unbalanced `<details>` run in
    // ONE segment, so this rule keeps working per segment exactly as before.
    instance.core.ruler.push("details_reassoc", (state: any) => {
      state.tokens = reassociateDetailsTokens(
        state.tokens as DetailsToken[],
        (type: string, tag: string, nesting: number) =>
          new state.Token(type, tag, nesting) as DetailsToken,
        (content: string, children: unknown[]) =>
          state.md.inline.parse(content, state.md, state.env, children),
      );
    });
    return instance;
  }, []);

  // External links (http/https/mailto/etc.) — identical behaviour to the
  // legacy Markdown `link` rule (Linking.openURL, ignore failures).
  const openExternal = useCallback((href: string) => {
    Linking.openURL(href).catch(() => {
      // Ignore unsupported/invalid external URLs.
    });
  }, []);

  // FlatList ref (anchor scrolling + scroll-to-top) + the live anchor map
  // (ref mirror keeps handleLinkPress referentially stable) + the anchor
  // retry counter (reset on every user-initiated jump).
  const flatListRef = useRef<FlatList<string>>(null);
  const anchorMapRef = useRef<Record<string, number>>({});
  anchorMapRef.current = anchorMap;
  const anchorRetryCountRef = useRef(0);

  // ROTATION POSITION PRESERVE (device bug, 2026-12-23): rotating widens the
  // column, paragraphs wrap less and the content becomes SHORTER — the
  // FlatList's pixel offset can end up past the end of the new content and
  // the window shows BLANK until the user scrolls. Track the live offset and
  // content height; on a viewport WIDTH change stash the relative ratio, then
  // re-apply it against the re-laid-out content height (scrollRestoreOffset).
  const lastOffsetRef = useRef(0);
  const lastContentHeightRef = useRef(0);
  const lastViewportWidthRef = useRef(Dimensions.get("window").width);
  const pendingRestoreRatioRef = useRef<number | null>(null);

  useEffect(() => {
    const sub = Dimensions.addEventListener("change", ({ window }) => {
      if (Math.abs(window.width - lastViewportWidthRef.current) <= 1) return;
      lastViewportWidthRef.current = window.width;
      if (lastContentHeightRef.current > 0) {
        pendingRestoreRatioRef.current = Math.min(
          1,
          Math.max(0, lastOffsetRef.current / lastContentHeightRef.current),
        );
      }
    });
    return () => sub.remove();
  }, []);

  const handleContentSizeChange = useCallback((_w: number, h: number) => {
    const oldH = lastContentHeightRef.current;
    lastContentHeightRef.current = h;
    const ratio = pendingRestoreRatioRef.current;
    pendingRestoreRatioRef.current = null;
    if (ratio === null || oldH <= 0 || h <= 0) return;
    const target = scrollRestoreOffset(ratio * oldH, oldH, h);
    // One frame later — the new layout must be committed before forcing the
    // offset, otherwise the list re-clamps against the stale geometry.
    requestAnimationFrame(() => {
      flatListRef.current?.scrollToOffset({ offset: target, animated: false });
    });
  }, []);

  // In-document anchor links (`#slug`) scroll the FlatList to the heading's
  // SEGMENT via the static map; external links fall through to the default
  // opener. Returning false for `#…` tells the library not to hand the href
  // to the OS URL opener (which can't resolve a bare `#anchor`).
  const handleLinkPress = useCallback((href: string): boolean => {
    if (href && href.startsWith("#")) {
      const slug = slugify(href.slice(1));
      const index = anchorMapRef.current[slug];
      anchorRetryCountRef.current = 0;
      if (typeof index === "number") {
        flatListRef.current?.scrollToIndex({
          index,
          animated: true,
          viewPosition: 0,
        });
      }
      // Unmapped slug (e.g. a heading nested in a blockquote — documented
      // limitation) or an unmounted list: no-op, matching the legacy
      // "heading not measured yet" behaviour.
      return false;
    }
    return true;
  }, []);

  // Distant anchor target: the segment was never measured (no getItemLayout —
  // variable heights). Scroll to an ESTIMATED offset (non-animated) so the
  // list renders + measures the neighborhood, then retry the exact jump.
  // Each failure re-estimates from the updated average item length → the
  // retry converges on the real position. Capped at 3 attempts.
  const handleScrollToIndexFailed = useCallback(
    (info: {
      index: number;
      highestMeasuredFrameIndex: number;
      averageItemLength: number;
    }) => {
      const list = flatListRef.current;
      if (!list) return;
      if (anchorRetryCountRef.current >= ANCHOR_SCROLL_MAX_RETRIES) return;
      anchorRetryCountRef.current += 1;
      const estimatedOffset = Math.max(
        0,
        info.index * info.averageItemLength,
      );
      list.scrollToOffset({ offset: estimatedOffset, animated: false });
      // Give the list a beat to render + measure cells around the estimate,
      // then retry the exact jump (now within the measured window).
      setTimeout(() => {
        flatListRef.current?.scrollToIndex({
          index: info.index,
          animated: true,
          viewPosition: 0,
        });
      }, 100);
    },
    [],
  );

  // Floating "scroll to top" button handle. Visibility is driven IMPERATIVELY
  // through this ref (button.setVisible) instead of MarkdownViewer state, so
  // crossing the threshold does NOT re-render the (expensive) markdown tree.
  const scrollButtonRef = useRef<ScrollToTopButtonHandle>(null);

  // Native-driven animated scroll offset. `Animated.event` writes contentOffset.y
  // straight into this value via the native driver (no JS-thread setState per
  // frame). It is intentionally NOT consumed for rendering here — only the
  // `listener` reads it to flip the button's visibility imperatively.
  const scrollY = useRef(new Animated.Value(0)).current;

  // Remembers which side of the threshold we were last on, so we only issue an
  // imperative setVisible call when the boundary is actually crossed (not on
  // every scroll frame). Lives in a ref → never triggers a re-render.
  const wasPastThresholdRef = useRef(false);

  // JS listener attached to the native Animated.event. It reads the live offset
  // and toggles the isolated button component when (and only when) the 200px
  // threshold is crossed. Crucially it calls NO setState on MarkdownViewer, so
  // the segment tree never re-renders on scroll.
  const onScroll = useMemo(
    () =>
      Animated.event(
        [{ nativeEvent: { contentOffset: { y: scrollY } } }],
        {
          // Native driver for scroll events is unsupported on RN-web (it would
          // warn and fall back), so only enable it on native. The button's own
          // opacity/transform animation always uses the native driver — that IS
          // supported on web — so visibility stays smooth on every platform.
          useNativeDriver: Platform.OS !== "web",
          listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
            const y = e.nativeEvent.contentOffset.y;
            lastOffsetRef.current = y;
            const past = y > SCROLL_TO_TOP_THRESHOLD;
            if (past !== wasPastThresholdRef.current) {
              wasPastThresholdRef.current = past;
              scrollButtonRef.current?.setVisible(past);
            }
          },
        },
      ),
    [scrollY],
  );

  const scrollToTop = useCallback(() => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, []);

  // FlatList item renderer — stable useCallback so the memoized segments keep
  // their props across re-renders (the spinner's state flips must NOT re-render
  // the mounted segments). The edge variant picks the body-padding style
  // (first/middle/last/only — see segmentStyles above).
  const renderItem = useCallback(
    ({ item, index }: { item: string; index: number }) => {
      const lastIndex = segments.length - 1;
      const edge =
        segments.length === 1
          ? "only"
          : index === 0
            ? "first"
            : index === lastIndex
              ? "last"
              : "middle";
      return (
        <MarkdownSegment
          segment={item}
          segmentIndex={index}
          md={md}
          styles={segmentStyles[edge]}
          isDark={isDark}
          colors={colors}
          handleLinkPress={handleLinkPress}
          openExternal={openExternal}
        />
      );
    },
    [
      segments.length,
      md,
      segmentStyles,
      isDark,
      colors,
      handleLinkPress,
      openExternal,
    ],
  );

  return (
    // Wrap the FlatList so the floating button can overlay the document at the
    // bottom-right (absolute-positioned sibling), mirroring how ThemeToggle
    // floats over the screen. The wrapper takes `flex: 1` so the list still
    // fills the available space exactly as before.
    <RNView style={{ flex: 1 }}>
      {/* Pinch-zoom wrapper (pinch-zoom feature): two-finger pinch = focal
          zoom, two-finger pan = bounded translate, double-tap = reset to
          identity. One-finger scrolling passes through UNCHANGED (the RNGH
          pan/pinch handlers require two pointers). The FlatList and all its
          scroll/anchor logic below are untouched — the wrapper only adds an
          Animated transform layer around it. Web renders plain children
          (RNGH web guard inside ZoomableView). FlatList works on RN-web
          (virtualized list on web is supported); the zoom guard above keeps
          web non-zoomable as before. */}
      {/* onZoomedChange fires ONLY at zoomed-state transitions; while zoomed,
          scrollEnabled=false (the one-finger pan owns canvas movement — no
          vertical conflict), at identity it's back on and the pan is disabled
          so document scrolling is never competing. */}
      <ZoomableView onZoomedChange={handleZoomedChange}>
        <AnimatedFlatList
          ref={flatListRef}
          testID="markdown-viewer"
          style={{ flex: 1, backgroundColor: colors.background }}
          data={segments}
          keyExtractor={(_item: string, index: number) => String(index)}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 32 }}
          onScroll={onScroll}
          scrollEventThrottle={16}
          scrollEnabled={!isZoomed}
          // VIRTUALIZATION windowing (see the constants above for tuning).
          initialNumToRender={INITIAL_NUM_TO_RENDER}
          maxToRenderPerBatch={MAX_TO_RENDER_PER_BATCH}
          windowSize={WINDOW_SIZE}
          //
          // removeClippedSubviews is DELIBERATELY false: FlatList windowing
          // already unmounts off-window items, so Android subtree clipping
          // adds nothing here — and clipping under ZoomableView's transformed
          // parent had known Android edge cases (report.md). The old
          // hasMermaidFence pre-scan + removeClippedSubviews={!hasMermaidFence}
          // mitigation is removed (windowing supersedes it — see report.md).
          removeClippedSubviews={false}
          onScrollToIndexFailed={handleScrollToIndexFailed}
          onContentSizeChange={handleContentSizeChange}
        />
      </ZoomableView>
      <ScrollToTopButton ref={scrollButtonRef} onPress={scrollToTop} />
      {/* RENDER LOADING INDICATOR: top-left of the viewer area while ANY
          render unit is pending (newly mounted segments until laid out,
          staggered formula mounts, mermaid WebViews until loaded). The parent
          ViewerScreen applies the safe-area insets, so this small margin is
          already inset-aware. pointerEvents="none" — never blocks gestures.
          testID kept as `formula-loading` for Detox continuity (it now covers
          all render units — README). */}
      {pendingRenderUnits > 0 && (
        <RNView
          testID="formula-loading"
          pointerEvents="none"
          style={[
            styles.renderLoading,
            {
              backgroundColor: isDark
                ? "rgba(248, 248, 242, 0.14)"
                : "rgba(26, 26, 46, 0.08)",
            },
          ]}
        >
          <ActivityIndicator size="small" color={colors.accentBlue} />
        </RNView>
      )}
    </RNView>
  );
}

const styles = StyleSheet.create({
  renderLoading: {
    position: "absolute",
    top: 12,
    left: 12,
    padding: 8,
    borderRadius: 999,
    zIndex: 10,
  },
});
