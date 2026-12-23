/**
 * segmentRenderRules — the markdown-it RENDER-RULES factory for the
 * virtualized viewer (moved out of MarkdownViewer.tsx with the FlatList
 * segment refactor; every rule's behavior is preserved VERBATIM).
 *
 * `createSegmentRenderRules(deps)` returns the full `react-native-markdown-
 * display` rules object used by EACH `MarkdownSegment` (one per document
 * segment). The factory is called inside MarkdownSegment's `useMemo` keyed on
 * theme (+ segment index), so the rules object is STABLE across re-renders
 * that don't change the theme — unchanged segments never re-render on scroll.
 *
 * PER-SEGMENT TESTID INDICES (ID-shape change — documented in README):
 * the old whole-document render used per-document counters (mermaidIndexRef /
 * latexIndexRef / htmlCountersRef) giving globally unique testIDs
 * (`latex-block-3`, `mermaid-diagram-1`, …). With virtualization each segment
 * parses in isolation, so the counters are LOCAL to the segment
 * (`deps.counters`, reset per segment render): indices restart at 0 in every
 * segment. TestID SHAPES are unchanged (`latex-block-<n>`,
 * `mermaid-diagram-<n>`, `markdown-html-image-<n>`, …) but values are unique
 * only WITHIN a segment. The Detox suite does not assert those indices.
 *
 * HEADING ANCHORS: the old heading rules recorded each heading's Y offset in
 * `headingPositionsRef` via onLayout. With virtualization that registry is
 * gone — anchor scrolling uses the pure static map
 * `buildHeadingSegmentMap(segments)` (slug -> segmentIndex) in MarkdownViewer
 * and `FlatList.scrollToIndex`. The heading rules below keep their badge /
 * inline-math wrapping-row layouts but no longer register positions. HTML-
 * embedded headings (`<h1>`… in html blocks) are mapped by the same static
 * scan when they sit on a single line inside the segment; `registerHeading`
 * is therefore a stable NO-OP here (HtmlRenderer keeps its prop).
 */
import React from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text as RNText,
  View as RNView,
} from "react-native";
import { hasParents, renderRules } from "react-native-markdown-display";
import { Highlight, themes } from "prism-react-renderer";

import {
  isMermaidFence,
  isElement,
  isSvgUrl,
  parseAndSanitizeHtml,
  parseImgAttrs,
  rewriteGithubBlobToRaw,
  slugify,
  type HtmlNode,
} from "@/domain";

import type { ThemeColors } from "@/presentation/theme/palettes";
import { darkTokenColors, lightTokenColors } from "./prismTokenColors";
import MermaidDiagram from "./MermaidDiagram";
import LatexFormula from "./LatexFormula";
import Collapsible from "./html/Collapsible";
import HtmlRenderer from "./html/HtmlRenderer";
import MarkdownImage from "./html/MarkdownImage";

/**
 * Per-segment-local testID index counters (see the header's ID-shape note).
 * Owned by MarkdownSegment (stable object in a ref, fields reset at the top
 * of every segment render — the same pattern the old whole-document
 * MarkdownViewer used for its per-render counters).
 */
export interface SegmentCounters {
  mermaid: number;
  latex: number;
  details: number;
  image: number;
  svg: number;
}

export interface SegmentRulesDeps {
  isDark: boolean;
  colors: ThemeColors;
  /**
   * The segment's markdown styles (an edge variant of `createMarkdownStyles`
   * — body padding adjusted per first/middle/last segment). Used for
   * HtmlRenderer's headingStyles and the formula color/fontSize, exactly like
   * the old `markdownStyles` local.
   */
  styles: Record<string, any>;
  /** In-document anchor + external link policy (MarkdownViewer's handleLinkPress). */
  handleLinkPress: (href: string) => boolean;
  /** External link opener (Linking.openURL with the ignore-catch). */
  openExternal: (href: string) => void;
  /** Per-segment-local testID counters (stable object; reset per render). */
  counters: SegmentCounters;
}

/**
 * Text-style property names, copied from react-native-markdown-display's
 * `src/lib/data/textStyleProps.js` (the module exports it at runtime but its
 * type defs do NOT re-export it). Consumed by the `list_item` override below
 * to merge inherited text styles into the bullet/number icon exactly like the
 * library's own rule does.
 */
const LIST_TEXT_STYLE_PROPS: string[] = [
  "textShadowOffset",
  "color",
  "fontSize",
  "fontStyle",
  "fontWeight",
  "lineHeight",
  "textAlign",
  "textDecorationLine",
  "textShadowColor",
  "fontFamily",
  "textShadowRadius",
  "includeFontPadding",
  "textAlignVertical",
  "fontVariant",
  "letterSpacing",
  "textDecorationColor",
  "textDecorationStyle",
  "textTransform",
  "writingDirection",
];

/** Stable no-op: HTML-heading anchor registration moved to the static map. */
const NOOP_REGISTER_HEADING = (_slug: string, _y: number): void => {};

// Custom fence (code block with language) renderer with prism syntax highlighting
const createFence = (tokenColors: Record<string, string>, codeBg: string) => {
  return (
    node: any,
    children: React.ReactNode[],
    _parent: any,
    styles: Record<string, any>,
  ) => {
    const lang = node.sourceInfo || node.attributes?.language || "text";
    // markdown-it fences always include a trailing newline, which makes Prism
    // emit an extra empty line at the bottom of every code block. Strip it.
    const code = (node.content || "").replace(/\n$/, "");

    return (
      <Highlight
        key={node.key}
        code={code}
        language={lang}
        theme={themes.vsDark}
      >
        {({ tokens, getLineProps, getTokenProps }) => (
          <RNView
            style={[
              styles.fence as any,
              styles.code_block as any,
              {
                padding: 12,
                borderRadius: 6,
                backgroundColor: codeBg,
                marginVertical: 4,
              },
            ]}
          >
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <RNView>
                {tokens.map((line: any[], i: number) => (
                  <RNText
                    key={i}
                    {...getLineProps({ line })}
                    style={{
                      flexDirection: "row",
                      paddingHorizontal: 4,
                      minHeight: 20,
                    }}
                  >
                    {line.map((token: any, key: number) => {
                      const props = getTokenProps({ token });
                      const type = (props.className || "").split(" ").pop() || "";
                      const color =
                        tokenColors[type] || styles.code_block.color || "#c4c4c4";
                      return (
                        <RNText key={key} style={{ color }}>
                          {token.content}
                        </RNText>
                      );
                    })}
                  </RNText>
                ))}
              </RNView>
            </ScrollView>
          </RNView>
        )}
      </Highlight>
    );
  };
};

/** Parse a markdown image dimension attr (e.g. `width="120"`) → px or undefined. */
const parseImageDimension = (raw: unknown): number | undefined => {
  if (typeof raw !== "string") return undefined;
  const n = parseInt(raw.replace(/px$/i, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** Non-whitespace nodes only (drop blank text nodes between elements). */
const significantNodes = (nodes: HtmlNode[]): HtmlNode[] =>
  nodes.filter((n) => !(n.type === "text" && n.value.trim() === ""));

/**
 * True when `img` attrs describe a FULL-WIDTH raster banner: a remote, NON-SVG
 * source with NO explicit width/height. This is exactly the branch in
 * `MarkdownImage` that renders `{ width:'100%', aspectRatio, alignSelf:'stretch' }`.
 * Badges (SVG) and explicit-dimension images return false, so they are NOT
 * stretched.
 */
const isFullWidthRasterImg = (attrs: Record<string, string>): boolean => {
  const { src, width, height } = parseImgAttrs(attrs);
  if (width != null || height != null) return false;
  if (!src) return false;
  const resolved = rewriteGithubBlobToRaw(src.trim());
  return !isSvgUrl(resolved);
};

/**
 * Full-width-banner web fix (textgroup level). An inline `<a href><img></a>`
 * (or bare `<img>`) with no dims is rejoined into a single `html_inline` run and
 * wrapped by the `textgroup` rule in an RN-web `<Text>` (the `dir="auto"` div).
 * That Text shrink-wraps, so the banner's `width:'100%'` collapses to ~0. We
 * detect when the rejoined HTML is SOLELY such a full-width raster banner and
 * (web only) stretch the wrapping Text to the content column. Ordinary inline
 * text, inline links, and badge runs do NOT match → they stay normal flow.
 */
const isSoleFullWidthImageHtml = (html: string): boolean => {
  const nodes = significantNodes(parseAndSanitizeHtml(html));
  if (nodes.length !== 1) return false;
  const only = nodes[0];
  if (!isElement(only)) return false;
  if (only.tag === "img") return isFullWidthRasterImg(only.attrs);
  if (only.tag === "a") {
    const kids = significantNodes(only.children);
    if (kids.length !== 1) return false;
    const child = kids[0];
    return (
      isElement(child) &&
      child.tag === "img" &&
      isFullWidthRasterImg(child.attrs)
    );
  }
  return false;
};

/**
 * Build the per-segment render rules. See the header for the ID-shape change
 * and the heading-anchor migration.
 */
export function createSegmentRenderRules(
  deps: SegmentRulesDeps,
): Record<string, any> {
  const { isDark, colors, styles, handleLinkPress, openExternal, counters } =
    deps;

  // Select token colors based on theme
  const activeTokenColors = isDark ? darkTokenColors : lightTokenColors;
  const codeBg = isDark ? "#44475a" : colors.codeBackground;

  // Create fence renderer with current theme's token colors and background
  const customFence = createFence(activeTokenColors, codeBg);

  // Wrap the Prism fence renderer: mermaid fences become a <MermaidDiagram/>;
  // every other language falls through UNCHANGED.
  const fenceRule = (
    node: any,
    children: React.ReactNode[],
    parent: any,
    stylesArg: Record<string, any>,
  ) => {
    const lang: string = node.sourceInfo || node.attributes?.language || "";
    if (isMermaidFence(lang)) {
      const index = counters.mermaid++;
      return (
        <MermaidDiagram
          key={node.key}
          code={(node.content || "").replace(/\n$/, "")}
          index={index}
        />
      );
    }
    return customFence(node, children, parent, stylesArg);
  };

  // Render a raw HTML fragment string through the sanitizing pipeline + the
  // native HtmlRenderer. `inline` controls block-vs-inline rendering context.
  const renderHtml = (raw: string, inline: boolean, key: string) => {
    const nodes = parseAndSanitizeHtml(raw);
    if (nodes.length === 0) return null;
    return (
      <HtmlRenderer
        key={key}
        nodes={nodes}
        inline={inline}
        colors={colors}
        onLinkPress={handleLinkPress}
        openExternal={openExternal}
        registerHeading={NOOP_REGISTER_HEADING}
        counters={counters}
        headingStyles={styles}
      />
    );
  };

  // Build a heading renderer for a given heading level. The badge / inline-
  // math wrapping-row layouts are preserved VERBATIM from the legacy rule;
  // the heading's onLayout Y-offset registration is GONE (anchor scrolling
  // now uses the static buildHeadingSegmentMap — see the header).
  const makeHeadingRule = (level: 1 | 2 | 3 | 4 | 5 | 6) =>
    (
      node: any,
      children: React.ReactNode[],
      _parent: any,
      stylesArg: Record<string, any>,
    ) => {
      // `_VIEW_SAFE_headingN` is the View-flattened style the library uses for
      // headings (the plain `headingN` carries text-only props).
      const headingStyle =
        stylesArg[`_VIEW_SAFE_heading${level}`] ?? stylesArg[`heading${level}`];
      // Inline-badge headings (e.g. `## Contributors [![…]](…) [![…]](…)`)
      // and headings with inline LaTeX math: the badges arrive as
      // `blocklink`/`image` children and formulas as `math_inline`
      // children alongside the text `textgroup`. The plain heading
      // `<RNView>` has no flexDirection/flexWrap, so on RN-web the badges
      // lay out as a single non-wrapping row that overflows off-screen
      // (and on native they cram onto one line); a formula would stack
      // onto its own line. When either is present, render the heading as a
      // wrapping flex row and pin each badge/formula to its natural width
      // (`_badgeItem`/`_mathItem`) so the row wraps — the same mechanism
      // the `paragraph` badge-row fix uses. Heading text groups stay as
      // ordinary inline `<RNText>` siblings. The `MarkdownImage` elements
      // (and their `markdown-html-image-<index>` testIDs) are only
      // re-parented, never replaced.
      const kids: any[] = node.children ?? [];
      const isBadge = (c: any) =>
        c?.type === "blocklink" || c?.type === "image";
      // LaTeX inline math (LaTeX feature): a `math_inline` child arrives
      // as a DIRECT child of the heading View (the math rules set
      // `block = true`, so the token escapes the textgroup <Text>
      // grouping). Render it in the same wrapping row as badges so the
      // formula flows with the heading text instead of stacking below.
      const isMath = (c: any) => c?.type === "math_inline";
      const hasBadge = kids.some(isBadge);
      const hasMath = kids.some(isMath);
      if (hasBadge || hasMath) {
        const items = kids
          .map((kid, i) => ({ kid, el: (children as any[])[i] }))
          .filter(({ el }) => React.isValidElement(el))
          .map(({ kid, el }, i) =>
            isBadge(kid) ? (
              <RNView key={`b-${i}`} style={stylesArg._badgeItem}>
                {el}
              </RNView>
            ) : isMath(kid) ? (
              <RNView key={`m-${i}`} style={stylesArg._mathItem}>
                {el}
              </RNView>
            ) : (
              el
            ),
          );
        return (
          <RNView
            key={node.key}
            style={[headingStyle, stylesArg._headingBadgeRow]}
          >
            {items}
          </RNView>
        );
      }
      return (
        <RNView key={node.key} style={headingStyle}>
          {children}
        </RNView>
      );
    };

  return {
    ...renderRules,
    fence: fenceRule,
    // LaTeX block math (`$$…$$` / `\[…\]`) — the raw latex lives in
    // `node.content` (leaf token). LatexFormula renders it via mathjax-full
    // → SvgXml: centered, horizontally scrollable when wider than the screen.
    // Index from the per-SEGMENT counter (testID `latex-block-<n>`, error
    // fallback `latex-error-<n>`).
    math_block: (node: any) => {
      const index = counters.latex++;
      return (
        <LatexFormula
          key={node.key}
          latex={node.content ?? ""}
          displayMode
          index={index}
          color={styles.body?.color ?? colors.primaryText}
          fontSize={styles.body?.fontSize ?? 16}
        />
      );
    },
    // LaTeX inline math (`$…$` / `\(…\)`) — same component in inline mode
    // (testID `latex-inline-<n>`). Normally rendered inside the paragraph /
    // heading / list-item math rows below; in containers without a math row
    // (e.g. table cells) it is a direct child of the container View and
    // stacks there — a documented limitation (README, "LaTeX Formulas").
    math_inline: (node: any) => {
      const index = counters.latex++;
      return (
        <LatexFormula
          key={node.key}
          latex={node.content ?? ""}
          displayMode={false}
          index={index}
          color={styles.body?.color ?? colors.primaryText}
          fontSize={styles.body?.fontSize ?? 16}
        />
      );
    },
    // LaTeX in list items: the library's `list_item` rule renders item
    // content into a plain (column) View, so a `math_inline` child would
    // stack onto its own line instead of flowing inline. When a list item
    // contains inline math, render a faithful copy of the library rule
    // (react-native-markdown-display src/lib/renderRules.js `list_item`)
    // but give the content View the wrapping-row layout. Without math →
    // delegate to the stock rule UNCHANGED. (Block math `$$…$$` inside a
    // list item is NOT row-wrapped — it renders as its own centered line,
    // which is the correct block layout.)
    list_item: (
      node: any,
      children: React.ReactNode[],
      parent: any,
      stylesArg: Record<string, any>,
      inheritedStyles: Record<string, any> = {},
    ) => {
      const kids: any[] = node.children ?? [];
      if (!kids.some((c) => c?.type === "math_inline")) {
        // The stock rule is always defined by the library.
        return renderRules.list_item!(
          node,
          children,
          parent,
          stylesArg,
          inheritedStyles,
        );
      }

      // Mirror of the library rule's icon styling: merge inherited text
      // styles into the bullet/number icon.
      const refStyle = {
        ...inheritedStyles,
        ...StyleSheet.flatten(stylesArg.list_item),
      };
      const refKeys = Object.keys(refStyle);
      const iconStyle: Record<string, any> = {};
      for (let b = 0; b < refKeys.length; b++) {
        if (LIST_TEXT_STYLE_PROPS.includes(refKeys[b])) {
          iconStyle[refKeys[b]] = refStyle[refKeys[b]];
        }
      }

      const contentChildren: React.ReactNode[] = [];
      // Same formula+next-element grouping as the paragraph math row (see the
      // `paragraph` rule): the text continues on the formula's line instead of
      // dropping to a line of its own (user-reported "переносы после формул"
      // in symbol lists).
      for (let i = 0; i < kids.length; i++) {
        const el = (children as any[])[i];
        if (kids[i]?.type === "math_inline") {
          const nextEl = (children as any[])[i + 1];
          const hasNext =
            i + 1 < kids.length && kids[i + 1]?.type !== "math_inline";
          contentChildren.push(
            <RNView key={`mg-${i}`} style={stylesArg._mathGroup}>
              <RNView key={`m-${i}`} style={stylesArg._mathItem}>
                {el}
              </RNView>
              {hasNext ? nextEl : null}
            </RNView>,
          );
          if (hasNext) i++;
        } else {
          contentChildren.push(el);
        }
      }

      if (hasParents(parent, "bullet_list")) {
        return (
          <RNView key={node.key} style={stylesArg._VIEW_SAFE_list_item}>
            <RNText
              style={[iconStyle, stylesArg.bullet_list_icon]}
              accessible={false}
            >
              {Platform.select({
                android: "\u2022",
                ios: "\u00B7",
                default: "\u2022",
              })}
            </RNText>
            <RNView
              style={[
                stylesArg._VIEW_SAFE_bullet_list_content,
                stylesArg._mathRowContent,
              ]}
            >
              {contentChildren}
            </RNView>
          </RNView>
        );
      }

      if (hasParents(parent, "ordered_list")) {
        const orderedListIndex = parent.findIndex(
          (el: any) => el.type === "ordered_list",
        );
        const orderedList = parent[orderedListIndex];
        let listItemNumber: number;
        if (orderedList?.attributes?.start) {
          listItemNumber = orderedList.attributes.start + node.index;
        } else {
          listItemNumber = node.index + 1;
        }
        return (
          <RNView key={node.key} style={stylesArg._VIEW_SAFE_list_item}>
            <RNText style={[iconStyle, stylesArg.ordered_list_icon]}>
              {listItemNumber}
              {node.markup}
            </RNText>
            <RNView
              style={[
                stylesArg._VIEW_SAFE_ordered_list_content,
                stylesArg._mathRowContent,
              ]}
            >
              {contentChildren}
            </RNView>
          </RNView>
        );
      }

      // Defensive fallback (the library keeps the same branch "just in case").
      return (
        <RNView key={node.key} style={stylesArg._VIEW_SAFE_list_item}>
          <RNView style={stylesArg._mathRowContent}>{contentChildren}</RNView>
        </RNView>
      );
    },
    // `<details>` disclosure whose body was re-associated from blank-line-split
    // sibling Markdown by the `details_reassoc` core rule. `children` is
    // [summary?, ...body]; render the body (real Markdown — list/link AST nodes
    // keep tappable `#anchor` navigation) inside a Collapsible. testID index is
    // drawn from the per-SEGMENT counter so `markdown-details-<index>` /
    // `markdown-summary-<index>` stay consistent with the HtmlRenderer path.
    details: (node: any, children: React.ReactNode[]) => {
      const kids: any[] = node.children ?? [];
      const summaryIdx = kids.findIndex((c) => c?.type === "summary");
      const index = counters.details++;
      const summary =
        summaryIdx >= 0 ? (children as any[])[summaryIdx] : null;
      const body = (children as any[]).filter((_, i) => i !== summaryIdx);
      const defaultOpen = "open" in (node.attributes ?? {});
      return (
        <Collapsible
          key={node.key}
          index={index}
          defaultOpen={defaultOpen}
          summary={summary}
        >
          {body}
        </Collapsible>
      );
    },
    // The `<summary>` content as the always-visible Collapsible header label.
    // Rendered standalone (the `details` rule plucks it out of `children`).
    summary: (node: any, children: React.ReactNode[]) => (
      <RNText
        key={node.key}
        style={{ color: colors.primaryText, fontWeight: "600" }}
      >
        {children}
      </RNText>
    ),
    heading1: makeHeadingRule(1),
    heading2: makeHeadingRule(2),
    heading3: makeHeadingRule(3),
    heading4: makeHeadingRule(4),
    heading5: makeHeadingRule(5),
    heading6: makeHeadingRule(6),
    // Block-level raw HTML (`<p align>`, `<details>`, `<svg>`, …). One token =
    // one balanced fragment → parse + render as a block.
    html_block: (node: any) => renderHtml(node.content ?? "", false, node.key),
    // Inline raw HTML arriving as a STANDALONE token (e.g. an `<img>` not inside
    // an inline run). The contiguous open/close+text case (C11) is rejoined in
    // `textgroup` below; this is the defensive single-token path.
    html_inline: (node: any) => renderHtml(node.content ?? "", true, node.key),
    // §11.8 fragment-rejoin: inside an inline run (heading/paragraph), markdown-it
    // emits `<a>`/`</a>` as SEPARATE `html_inline` tokens interleaved with text.
    // The library flattens them into sibling children of a `textgroup`. When any
    // sibling is raw HTML, concatenate the whole run's `content` back into ONE
    // HTML string and parse it once so links/anchors re-balance correctly. When
    // there is no raw HTML, fall through to the stock textgroup rendering.
    // §badge-wrap (Problem 2 / native badge-row wrapping). markdown-it lays a
    // shields.io badge row out as ONE paragraph whose inline children are the
    // image-link tokens (`[![](svg)](href)`) interleaved with whitespace
    // softbreaks/text; each badge's ALT text becomes its OWN textgroup, so the
    // badges themselves are DIRECT children of the paragraph (NOT of a
    // textgroup — confirmed on-device). The stock `paragraph` rule renders a
    // <View style={paragraph}>, but our `markdownStyles.paragraph` override
    // (merged via mergeStyle) strips the library's flexDirection:row/
    // flexWrap:wrap, so the badge Views/Pressables lay out in a column-ish,
    // non-wrapping run that overflows one line. When EVERY meaningful inline
    // child is a badge (image or image-only link), render the rendered badge
    // elements into a bounded-width row-wrap <View> (_badgeRow) so the row wraps
    // onto new lines, matching web. Whitespace softbreak/text children are
    // dropped (they'd inject stray <Text> gaps into the flex row). Non-badge
    // paragraphs fall through to the stock renderer untouched.
    paragraph: (
      node: any,
      children: React.ReactNode[],
      parent: any,
      stylesArg: Record<string, any>,
    ) => {
      const kids: any[] = node.children ?? [];
      // `cleanupTokens` marks each `[![alt](svg)](href)` badge as a BLOCK
      // `blocklink` (the image inside it is block, which promotes the link).
      // Whitespace/softbreaks between badges become tiny inline `textgroup`s.
      // A badge row is therefore a paragraph whose only meaningful (non-empty)
      // children are `blocklink`/`image` nodes — the interleaved `textgroup`s
      // are whitespace-only.
      const isBadge = (c: any) =>
        c?.type === "blocklink" || c?.type === "image";
      const isWhitespaceGroup = (c: any) => {
        if (c?.type !== "textgroup") return false;
        const tgKids: any[] = c?.children ?? [];
        return tgKids.every(
          (k) =>
            k?.type === "softbreak" ||
            k?.type === "hardbreak" ||
            (k?.type === "text" && /^\s*$/.test(k?.content ?? "")),
        );
      };
      const badgeKids = kids.filter(isBadge);
      const isBadgeRun =
        badgeKids.length > 1 &&
        kids.every((c) => isBadge(c) || isWhitespaceGroup(c));
      if (isBadgeRun) {
        // The library renders `children` 1:1 with `node.children`; keep only the
        // badge elements, dropping the whitespace textgroup <Text> elements.
        const badges = kids
          .map((kid, i) => ({ kid, el: (children as any[])[i] }))
          .filter(({ kid }) => isBadge(kid))
          .map(({ el }) => el)
          .filter((el) => React.isValidElement(el));
        return (
          <RNView key={node.key} style={stylesArg._badgeRow}>
            {badges.map((el, i) => (
              // Pin each badge to its natural width so it does NOT flex-shrink to
              // an equal share of the row — that shrink is exactly what kept all
              // badges crammed onto one ~25px-each overflowing line. `flexShrink:0`
              // lets the row's `flexWrap:wrap` push overflow onto new lines.
              <RNView key={i} style={stylesArg._badgeItem}>
                {el}
              </RNView>
            ))}
          </RNView>
        );
      }
      // LaTeX inline-math paragraphs (LaTeX feature): when ANY direct child
      // is a `math_inline` token, render the children into a wrapping flex
      // row so formulas sit inline with the surrounding text runs. RN flex
      // items are atomic rectangles, so a bare formula item + a long text
      // chunk WRAP onto separate lines (the formula alone on a line — the
      // user-reported "переносы после формул"). Fix: group each formula WITH
      // the following non-formula element into one shrinkable inner row
      // (`_mathGroup`): the text then continues on the formula's line and
      // wraps at the right edge, like real inline flow. True mid-sentence
      // wrapping around a native SVG is impossible in RN (Text cannot host
      // native views) — this is the closest faithful approximation. Badge
      // runs keep priority above; paragraphs without math fall through
      // UNCHANGED (badge-row logic and the stock renderer untouched).
      const hasMath = kids.some((c) => c?.type === "math_inline");
      if (hasMath) {
        const items: React.ReactNode[] = [];
        for (let i = 0; i < kids.length; i++) {
          const el = (children as any[])[i];
          if (kids[i]?.type === "math_inline") {
            const nextEl = (children as any[])[i + 1];
            const hasNext =
              i + 1 < kids.length && kids[i + 1]?.type !== "math_inline";
            items.push(
              <RNView key={`mg-${i}`} style={stylesArg._mathGroup}>
                {/* Pin the formula to its natural width (same rationale as
                    _badgeItem in the badge-row fix above). */}
                <RNView key={`m-${i}`} style={stylesArg._mathItem}>
                  {el}
                </RNView>
                {hasNext ? nextEl : null}
              </RNView>,
            );
            if (hasNext) i++;
          } else {
            items.push(el);
          }
        }
        return (
          <RNView key={node.key} style={stylesArg._mathRow}>
            {items}
          </RNView>
        );
      }
      return (
        <RNView key={node.key} style={stylesArg._VIEW_SAFE_paragraph ?? stylesArg.paragraph}>
          {children}
        </RNView>
      );
    },
    textgroup: (
      node: any,
      children: React.ReactNode[],
      _parent: any,
      stylesArg: Record<string, any>,
    ) => {
      const kids: any[] = node.children ?? [];
      const hasHtml = kids.some((c) => c?.type === "html_inline");
      if (!hasHtml) {
        return (
          <RNText
            key={node.key}
            style={[stylesArg.textgroup as any, { color: colors.primaryText }]}
          >
            {children}
          </RNText>
        );
      }
      const rejoined = kids
        .map((c) => (typeof c?.content === "string" ? c.content : ""))
        .join("");
      // Full-width-banner web fix (textgroup level): when this inline HTML run is
      // SOLELY a full-width raster banner (`<a href><img></a>` / bare `<img>`, no
      // dims, non-SVG), stretch the wrapping Text to the content column on web so
      // the image's `width:'100%'` has a definite parent (the Text otherwise
      // shrink-wraps and the banner collapses to ~0). Ordinary inline text/links
      // and badge runs don't match → they keep normal inline flow. Native is
      // untouched (the image's Yoga `alignSelf:'stretch'` already works).
      const fullWidthImage =
        Platform.OS === "web" && isSoleFullWidthImageHtml(rejoined);
      // Inline HTML run: thread the active theme color onto the wrapping Text so
      // HTML text isn't stuck on the library's default black (Fix 2).
      //
      // Body-font-size fix: an inline-HTML prose run (e.g. a paragraph whose text
      // is interrupted by a `<br/>`, like the "Diagramming and documentation
      // costs…" paragraph) is routed through HtmlRenderer's text-leaf branch,
      // which only sets `color` (no fontSize). The stock `text` rule applies the
      // `body` 16px to plain-markdown leaves, so this run rendered at the
      // library's ~14px default instead of GitHub's 16px body size. Set the body
      // fontSize on this wrapping Text so the nested HTML text leaves inherit 16px
      // — matching plain markdown paragraphs. Cross-platform (no Platform guard).
      // Reuses the markdown `body` fontSize (16) rather than a new magic number.
      return (
        <RNText
          key={node.key}
          style={[
            stylesArg.textgroup as any,
            { color: colors.primaryText, fontSize: stylesArg.body?.fontSize },
            fullWidthImage ? { width: "100%" } : null,
          ]}
        >
          {renderHtml(rejoined, true, `${node.key}-html`)}
        </RNText>
      );
    },
    // Markdown image `![alt](src)`. Delegates to the SHARED `MarkdownImage`
    // component so native markdown images render with IDENTICAL logic to HTML
    // `<img>` (SVG via SvgUri, raster state machine, github /blob/ rewrite,
    // visible error placeholder). Same `markdown-html-image-<index>` testID,
    // index drawn from the per-SEGMENT counter (Fix 4/5).
    image: (node: any) => {
      const index = counters.image++;
      const attrs = node.attributes ?? {};
      return (
        <MarkdownImage
          key={node.key}
          src={attrs.src ?? ""}
          alt={attrs.alt}
          width={parseImageDimension(attrs.width)}
          height={parseImageDimension(attrs.height)}
          index={index}
        />
      );
    },
    link: (
      node: any,
      children: React.ReactNode[],
      _parent: any,
      stylesArg: Record<string, any>,
    ) => {
      const href: string = node.attributes?.href ?? "";
      // Nested badge `[![alt](img)](link)` (Fix 4): the link's sole child is an
      // image token. Render the SHARED image component AS the pressable so the
      // whole badge image opens the external link (an Image can't live inside a
      // pressable Text). Index drawn from the per-SEGMENT counter.
      const kids: any[] = node.children ?? [];
      if (kids.length === 1 && kids[0]?.type === "image") {
        const imgAttrs = kids[0].attributes ?? {};
        const index = counters.image++;
        return (
          <MarkdownImage
            key={node.key}
            src={imgAttrs.src ?? ""}
            alt={imgAttrs.alt}
            width={parseImageDimension(imgAttrs.width)}
            height={parseImageDimension(imgAttrs.height)}
            index={index}
            href={href}
            onPressLink={(h) => {
              if (handleLinkPress(h)) openExternal(h);
            }}
          />
        );
      }
      return (
        <RNText
          key={node.key}
          testID={`markdown-link-${slugify(href.replace(/^#/, ""))}`}
          accessibilityRole="link"
          style={stylesArg.link as any}
          onPress={() => {
            if (handleLinkPress(href)) {
              openExternal(href);
            }
          }}
        >
          {children}
        </RNText>
      );
    },
    code_inline: (
      node: any,
      children: React.ReactNode[],
      _parent: any,
      stylesArg: Record<string, any>,
    ) => (
      // `code_inline` is a leaf node in react-native-markdown-display: its text
      // lives in `node.content`, while `node.children` (and therefore `children`)
      // is empty. Rendering `children` produced blank inline-code spans (most
      // visible as empty cells in all-inline-code table columns). Use
      // `node.content` to match the library's stock behaviour, falling back to
      // `children` defensively.
      <RNText key={node.key} style={stylesArg.code_inline as any}>
        {node.content ?? children}
      </RNText>
    ),
  };
}
