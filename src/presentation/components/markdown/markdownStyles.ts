/**
 * Markdown stylesheet factory (V6 — moved out of MarkdownViewer).
 *
 * `createMarkdownStyles` moved VERBATIM from `components/MarkdownViewer.tsx`.
 * Produces the `react-native-markdown-display` style object from the active
 * theme. Typed against `ThemeColors` (was `any`); all numeric/color values are
 * unchanged so rendering is pixel-identical to current.
 */
import { Platform, StyleSheet } from "react-native";

import type { ThemeColors } from "@/presentation/theme/palettes";

/**
 * Small vertical gap between wrapped badge rows on native (Problem 1b). The
 * per-badge SvgXml is now sized in explicit dp (see `MarkdownImage.tsx`) so each
 * wrapped row is the true ~20px badge height; this adds a tidy gap between those
 * rows. Native-only so the working web inline-block flow stays byte-identical.
 */
const NATIVE_BADGE_ROW_GAP = 4;

export const createMarkdownStyles = (isDark: boolean, colors: ThemeColors) =>
  StyleSheet.create({
    // Fix 3/6: single content column. The body is the markdown root; it owns
    // the entire horizontal gutter (no per-element paddingHorizontal anymore)
    // and caps its width like GitHub's ~1012px column, centered. fontSize 16 /
    // lineHeight 24 (1.5) matches GitHub body text.
    body: {
      color: isDark ? colors.primaryText : "#1a1a1a",
      fontSize: 16,
      lineHeight: 24,
      paddingHorizontal: 16,
      paddingVertical: 8,
      width: "100%",
      maxWidth: 1012,
      alignSelf: "center",
    },
    // Fix 5/6: heading sizes/spacing aligned to GitHub (h1 2em≈32, h2 1.5em≈24,
    // h3 1.25em≈20, h4 1em, h5 .875em, h6 .85em; margin-top 24, margin-bottom
    // 16, line-height 1.25). paddingHorizontal removed — horizontal gutter is
    // owned by the single content column in MarkdownViewer (Fix 3), so headings
    // align flush with body text instead of double-indenting.
    heading1: {
      fontSize: 32,
      lineHeight: 40,
      fontWeight: "700",
      color: isDark ? colors.primaryText : "#111",
      marginTop: 24,
      marginBottom: 16,
    },
    heading2: {
      fontSize: 24,
      lineHeight: 30,
      fontWeight: "600",
      color: isDark ? colors.secondaryText : "#222",
      marginTop: 24,
      marginBottom: 16,
    },
    heading3: {
      fontSize: 20,
      lineHeight: 25,
      fontWeight: "600",
      color: isDark ? colors.accentBlue : "#333",
      marginTop: 24,
      marginBottom: 16,
    },
    heading4: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: "600",
      color: isDark ? colors.accentBlue : "#333",
      marginTop: 24,
      marginBottom: 16,
    },
    heading5: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: "600",
      color: isDark ? colors.tertiaryText : "#444",
      marginTop: 24,
      marginBottom: 16,
    },
    heading6: {
      fontSize: 13,
      lineHeight: 17,
      fontWeight: "600",
      color: isDark ? colors.tertiaryText : "#555",
      marginTop: 24,
      marginBottom: 16,
    },
    // Fix 5: GitHub paragraph spacing is margin-bottom 16 (no horizontal pad;
    // gutter owned by the content column).
    paragraph: {
      marginTop: 0,
      marginBottom: 16,
    },
    // Fix 1: links were inheriting the body text color (near-white on dark)
    // because no `link` key existed. Use the theme accent + underline so they
    // are readable and distinguishable, matching GitHub's "colored, underlined"
    // affordance. Color stays on-theme (intentional divergence from GitHub's
    // exact blue, per task exceptions).
    link: {
      color: colors.accentBlue,
      textDecorationLine: "underline",
      fontSize: 16,
    },
    code_inline: {
      backgroundColor: isDark ? colors.inlineCodeBg : "#f0f0f0",
      borderRadius: 4,
      paddingVertical: 2,
      paddingHorizontal: 6,
      fontFamily: "Courier New",
      fontSize: 14,
      color: colors.codeInline || "#d63384",
    },
    fence: {
      backgroundColor: isDark ? "#44475a" : colors.codeBackground,
      borderRadius: 6,
      padding: 12,
      marginVertical: 4,
    },
    code_block: {
      backgroundColor: isDark ? "#44475a" : colors.codeBackground,
      borderRadius: 6,
      padding: 12,
      marginVertical: 4,
      color: colors.code || "#d63384",
    },
    blockquote: {
      borderLeftWidth: 4,
      borderLeftColor: isDark ? colors.blockquoteBorder : "#0969da",
      backgroundColor: isDark ? colors.blockquoteBg : "#f8f9fa",
      paddingVertical: 8,
      paddingHorizontal: 12,
      marginVertical: 8,
      borderRadius: 4,
    },
    // Fix 3/5: lists indent only by their bullet gutter; horizontal page gutter
    // is owned by the body content column.
    bullet_list: {
      marginVertical: 4,
      paddingLeft: 16,
    },
    ordered_list: {
      marginVertical: 4,
      paddingLeft: 16,
    },
    list_item: {
      marginVertical: 2,
      paddingLeft: 8,
    },
    table: {
      borderWidth: 1,
      borderColor: isDark ? colors.tableBorder : "#ddd",
      borderRadius: 4,
      marginVertical: 8,
    },
    th: {
      backgroundColor: isDark ? colors.tableHeaderBg : "#f5f5f5",
      fontWeight: "700",
      padding: 8,
      borderBottomWidth: 1,
      borderBottomColor: isDark ? colors.tableBorder : "#ddd",
    },
    td: {
      padding: 8,
      borderBottomWidth: 1,
      borderBottomColor: isDark ? colors.borderLight : "#eee",
    },
    hr: {
      backgroundColor: isDark ? colors.horizontalRule : "#ddd",
      height: 1,
      marginVertical: 12,
    },
    // §badge-wrap (native): MarkdownViewer's `textgroup` rule renders a
    // badge/image-link-only run into a <View> carrying THIS style instead of the
    // stock <RNText>. A row-wrap flex container with a bounded width (100% of the
    // body content column) so its `flexShrink:0` badge children keep their
    // natural width and wrap onto new lines once the row exceeds the viewport —
    // the native counterpart of web's wrapping. `alignItems:flex-start` keeps the
    // uniform 20px badges baseline-aligned at the top of each wrapped row.
    _badgeRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "flex-start",
      width: "100%",
      columnGap: 4,
      rowGap: NATIVE_BADGE_ROW_GAP,
      marginBottom: 16,
    },
    // Heading-with-inline-badges row override (e.g. `## Contributors [badge]…`).
    // Spread AFTER the `headingN` style so it keeps the heading's font/color/
    // margins but turns the container into a wrapping flex row. `alignItems:center`
    // vertically centres the ~20px badges against the heading text cap height;
    // `flexWrap:wrap` (web + native Yoga) pushes overflow badges onto new rows
    // instead of off-screen. Badges are pinned to natural width via `_badgeItem`.
    _headingBadgeRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      width: "100%",
      columnGap: 4,
      rowGap: NATIVE_BADGE_ROW_GAP,
    },
    // Each badge element is wrapped in this so it keeps its intrinsic width and
    // never shrinks to an equal share of the row (the equal-share shrink is what
    // crammed all badges onto one overflowing ~25px-each line). `flexShrink:0`
    // + `alignSelf:flex-start` makes `_badgeRow`'s `flexWrap` wrap real overflow
    // onto new rows — the native counterpart of web wrapping.
    _badgeItem: {
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: "auto",
      alignSelf: "center",
      maxWidth: "100%",
      cursor: "pointer",
    },
    // The markdown library wraps each rendered image/link in a View carrying
    // this style. On web that View inherits RN-web's default `flex:1 1 0%`,
    // which (inside the paragraph's `flexDirection:row;flexWrap:wrap` container)
    // turns every badge into an equal-share flex item that collapses to ~31px
    // slivers — so the row never overflows and never wraps. Pinning the wrapper
    // to `flex:0 0 auto` (web only) restores each badge's natural content width
    // and lets the row wrap. Native is untouched.
    image: {
      // Native badge-row vertical-spacing fix (Problem 1b): the stock
      // `blocklink` rule renders `<View style={styles.image}>` around every
      // badge, and this `marginVertical` added 8px to each wrapped row's pitch.
      // GitHub-style badge rows pack tight, so drop the vertical margin.
      marginVertical: 0,
      maxWidth: "100%",
      flexGrow: 0,
      flexShrink: 0,
      alignSelf: "center",
      flexBasis: "auto" as const,
    },
    // ── LaTeX inline math rows ─────────────────────────────────────────────
    // Paragraphs / headings / list items that have a `math_inline` token as a
    // DIRECT child (the math rules set `block = true`, so the token escapes
    // the library's `textgroup` <Text> grouping) are rendered by
    // MarkdownViewer into a wrapping flex row of this shape, so a formula
    // flows inline with the surrounding `textgroup` <Text> runs instead of
    // stacking onto its own line. `alignItems: center` balances the formula
    // against the 24px text line (the SVG's own `vertical-align` baseline hint
    // is stripped by the domain post-processing — RN has no baseline flex
    // alignment). marginBottom mirrors the paragraph bottom margin so
    // math paragraphs keep the same vertical rhythm as plain ones.
    _mathRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      width: "100%",
      columnGap: 4,
      rowGap: 2,
      marginBottom: 16,
    },
    // List-item content row (same as _mathRow but WITHOUT the paragraph
    // bottom margin — list-item spacing is owned by the list styles).
    _mathRowContent: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: 4,
      rowGap: 2,
    },
    // Formula + following text chunk grouped into ONE shrinkable inner row
    // (paragraph & list-item math rows). RN flex items are atomic rectangles:
    // a bare formula item next to a long text chunk wraps the WHOLE chunk onto
    // the next line (formula alone on a line — user-reported "переносы после
    // формул"). Grouping them lets the text continue on the formula's line and
    // wrap at the right edge — the closest RN can get to real inline flow
    // (Text cannot host native SVG views mid-sentence).
    _mathGroup: {
      flexDirection: "row",
      alignItems: "center",
      flexShrink: 1,
      flexGrow: 0,
    },
    // Pins a rendered formula element to its natural width inside a math row
    // (same rationale as `_badgeItem`: without flexShrink:0 the formula View
    // can be shrunk to an equal share of the row). No `cursor` — formulas are
    // not pressable.
    _mathItem: {
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: "auto",
      alignSelf: "center",
      maxWidth: "100%",
    },
  });
