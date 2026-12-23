/**
 * LatexFormula — render one LaTeX math formula as a native SVG vector.
 *
 * Pipeline (LaTeX feature):
 *  - `renderLatexSvg` (domain/services/latex.ts) converts the raw LaTeX with
 *    mathjax-full (TeX input → SVG output; pure JS, fully offline, NO font
 *    files — glyph outlines are embedded as `<path>` data inside `<defs>` and
 *    referenced via `<use xlink:href>`). Parse errors come back as
 *    `{ error }` — they never throw.
 *  - The SVG string renders through `react-native-svg`'s `SvgXml`. The math
 *    strokes/fills with `currentColor`, which resolves natively from the
 *    `color` prop (theme-aware: dark/light just swap the prop value; the SVG
 *    string itself is theme-independent).
 *  - Sizing: MathJax's NATURAL size (viewBox is 1000-units-per-em, so
 *    `natural = viewBox / 1000 * fontSize` per axis), capped per mode
 *    (`INLINE_HEIGHT_FACTOR` 1.7× / `DISPLAY_HEIGHT_FACTOR` 2.4× of the body
 *    font size — a cap, not a fixed height) and, in BLOCK mode, shrunk
 *    uniformly to fit the measured column width (`computeFormulaSize`'s
 *    `maxWidth`, fed from the wrapper's onLayout). Device-tested fix: the old
 *    fixed-height model blew short formulas up ~2× and pushed wide ones past
 *    the column edge (clipped glyphs — "масштаб кривой" user report,
 *    2026-12-23). MathJax's own `ex`-unit width/height attributes are ignored
 *    (they are overridden by the explicit pixel props on SvgXml).
 *
 * Block mode: centered container; formulas wider than the available width
 * pan horizontally (the `minWidth: '100%'` inner View centers narrow
 * formulas and grows to the formula width for wide ones — mirrors the fence
 * renderer's horizontal ScrollView pattern in segmentRenderRules.tsx).
 * Inline mode: bare wrapper around the formula — the parent math row
 * (paragraph/heading/list_item) owns wrapping and alignment.
 *
 * Error fallback mirrors MermaidDiagram: code-styled raw LaTeX source plus a
 * short error message; nothing here can crash the document.
 *
 * testIDs (additive):
 *  - `latex-block-<index>`  on the block-mode wrapper View
 *  - `latex-inline-<index>` on the inline-mode wrapper View
 *  - `latex-error-<index>`  on the error-fallback View (mirrors
 *    `mermaid-error-<index>`)
 */
import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { computeFormulaSize, renderLatexSvg } from "@/domain";
import { useTheme } from "@/presentation/hooks/useTheme";
import { renderLoadRegistry } from "./renderLoadRegistry";

/**
 * Last measured markdown column width (px), shared across ALL LatexFormula
 * instances and surviving unmount/remount (FlatList windowing evicts segments;
 * on rotation every formula remounts). See the sticky-width note in the
 * component: without it a remount re-rendered formulas at their natural height
 * and the content height oscillated (teleport loop). Module scope is safe: the
 * column width is identical for every formula in the document.
 */
let lastColumnWidth: number | undefined = undefined;

interface LatexFormulaProps {
  /** Raw LaTeX source (delimiters stripped by the markdown-it rules). */
  latex: string;
  /** true = block (display) math, false = inline math. */
  displayMode: boolean;
  /** Per-render index for the testID (MarkdownSegment's per-SEGMENT latex
   *  counter — indices restart at 0 in every segment; ID-shape change
   *  documented in README). */
  index: number;
  /** Theme text colour — resolves the SVG's `currentColor` paint. */
  color: string;
  /** Body font size the height factors apply to (default 16 = body size). */
  fontSize?: number;
}

function LatexFormula({
  latex,
  displayMode,
  index,
  color,
  fontSize = 16,
}: LatexFormulaProps) {
  const { colors } = useTheme();

  // Engine call memoized per (latex, displayMode): theme changes only update
  // the `color` prop (currentColor resolves natively — no re-render needed).
  // The staggered mount below REUSES this cached result — the engine never
  // runs twice per formula.
  const result = useMemo(
    () => renderLatexSvg(latex, displayMode),
    [latex, displayMode],
  );

  // STAGGERED MOUNT (scroll-perf mitigation for large documents): a 205 KB
  // sample mounts ~100 formulas; creating ~100 native SvgXml views in one
  // mount pass makes first paint and early scrolling laggy. The heavy part
  // (SvgXml native view) mounts AFTER first paint, in chunks of 8 formulas
  // 16 ms apart, converting one big mathjax+SVG burst into progressive
  // chunks. First paint shows a lightweight mono placeholder instead.
  // (Deliberately NOT scroll-position-gated: a setState per scroll event
  // would re-render the whole tree — worse than the burst.)
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), (index % 8) * 16);
    return () => clearTimeout(t);
  }, [index]);

  // Measured available width for the BLOCK-mode width fit (computeFormulaSize
  // `maxWidth`). Undefined until the wrapper's first layout — the first size
  // pass then uses natural+cap only, and the layout callback refines it one
  // frame later (a brief one-frame overshoot for wide formulas, imperceptible
  // behind the staggered-mount placeholder). Inline mode never fits: an inline
  // formula shares its line with text, so only the height cap applies.
  //
  // STICKY ACROSS REMOUNTS (rotation-oscillation fix, 2026-12-23): the value
  // starts from the module-level last-measured column width, not undefined.
  // Otherwise every FlatList window eviction → remount reset the fit width to
  // undefined → the formula re-rendered at its NATURAL height (a second height
  // regime) → the content height swung → the window re-virtualized → another
  // remount: a self-sustaining oscillation (document teleporting up/down,
  // spinner never settling) after a rotation. With the sticky width a remount
  // lands in the SAME height regime, so the loop cannot start.
  const [availWidth, setAvailWidth] = useState<number | undefined>(
    lastColumnWidth,
  );
  const handleBlockLayout = (e: { nativeEvent: { layout: { width: number } } }) => {
    const w = e.nativeEvent.layout.width;
    lastColumnWidth = w;
    setAvailWidth((prev) => (prev !== undefined && Math.abs(prev - w) < 0.5 ? prev : w));
  };

  const size = useMemo(
    () =>
      "svg" in result
        ? computeFormulaSize(result.svg, displayMode, fontSize, availWidth)
        : null,
    [result, displayMode, fontSize, availWidth],
  );

  // FORMULA LOADING INDICATOR: register as "pending" while the staggered
  // mount below hasn't flipped yet. The returned settle function fires on the
  // mount flip (effect cleanup when `mounted` turns true) or on unmount while
  // still pending — and it is idempotent, so React 19 StrictMode's double
  // effect invocation nets exactly one registration. Error fallbacks render
  // immediately and are NEVER registered (condition mirrors the error branch
  // below exactly). (Registry renamed formulaLoadRegistry → renderLoadRegistry
  // with the virtualization feature — same semantics, one of its three
  // pending-unit kinds.)
  useEffect(() => {
    if ("error" in result || size === null) return;
    if (mounted) return;
    const settle = renderLoadRegistry.register();
    return settle;
  }, [mounted, result, size]);

  // Error fallback (parse error — or the defensive no-viewBox case): raw
  // source + message, mirroring MermaidDiagram's error UX.
  if ("error" in result || size === null) {
    const message =
      "error" in result ? result.error : "Could not determine formula size";
    return (
      <View
        testID={`latex-error-${index}`}
        style={[
          styles.errorWrapper,
          {
            backgroundColor: colors.codeBackground,
            borderColor: colors.border,
          },
        ]}
      >
        <Text style={[styles.errorMessage, { color: colors.accentRed }]}>
          {`LaTeX render error: ${message}`}
        </Text>
        <Text style={[styles.code, { color: colors.primaryText }]}>{latex}</Text>
      </View>
    );
  }

  const wrapperId = displayMode
    ? `latex-block-${index}`
    : `latex-inline-${index}`;

  // Pre-mount placeholder (staggered mount — see the effect above): a
  // lightweight mono Text of the truncated raw source, replaced by the
  // SvgXml once this formula's chunk mounts. Same wrapper testID in both
  // states so e2e queries stay stable across the swap.
  if (!mounted) {
    return (
      <View
        testID={wrapperId}
        style={displayMode ? styles.blockWrapper : undefined}
        onLayout={handleBlockLayout}
      >
        {/* HEIGHT RESERVATION (rotation-oscillation fix, 2026-12-23): reserve
            the formula's FINAL computed height so the placeholder→SVG swap
            does NOT change the layout height. Without it, every staggered
            mount changed the content height, re-virtualizing the FlatList
            window and unmounting/remounting boundary segments — whose formulas
            then changed the height again: a self-sustaining loop (document
            teleporting up/down, spinner never settling after a rotation). */}
        <View
          style={{
            height: size.height,
            overflow: "hidden",
            justifyContent: "center",
          }}
        >
          <Text style={[styles.code, { color }]} numberOfLines={1}>
            {latex.length > 48 ? latex.slice(0, 48) + "…" : latex}
          </Text>
        </View>
      </View>
    );
  }

  if (displayMode) {
    return (
      <View testID={wrapperId} style={styles.blockWrapper} onLayout={handleBlockLayout}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={[styles.scrollContent, { minWidth: "100%" }]}>
            <SvgXml
              xml={result.svg}
              width={size.width}
              height={size.height}
              color={color}
            />
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View testID={wrapperId}>
      <SvgXml
        xml={result.svg}
        width={size.width}
        height={size.height}
        color={color}
      />
    </View>
  );
}

export default React.memo(LatexFormula);

const styles = StyleSheet.create({
  blockWrapper: {
    marginVertical: 4,
    width: "100%",
  },
  scrollContent: {
    alignItems: "center",
  },
  errorWrapper: {
    marginVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    padding: 8,
  },
  errorMessage: {
    fontFamily: "monospace",
    fontSize: 12,
    marginBottom: 6,
  },
  code: {
    fontFamily: "monospace",
    fontSize: 13,
  },
});
