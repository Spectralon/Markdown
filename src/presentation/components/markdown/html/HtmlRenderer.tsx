/**
 * HtmlRenderer — walks a sanitized `HtmlNode[]` and maps each tag to a React
 * Native element (the allow-list table in ARCHITECTURE.md §11.9). PURE-data in,
 * RN-views out; the sanitization/parse already happened in the domain layer.
 *
 * Block vs inline context: `inline` mode renders everything as nested `Text`
 * runs (so it can live inside a heading/paragraph `Text`, C11); block mode lets
 * `p`/`div`/`details`/`svg`/`img` become `View`s.
 *
 * Shared behaviour with the Markdown rules (§11.7):
 *  - `<a>` calls the SAME `onLinkPress` (handleLinkPress) and emits the SAME
 *    `markdown-link-<slug>` testID, so `#anchor` scroll / external open and
 *    Detox selectors are identical to native Markdown links.
 *  - `<h1>`–`<h6>` register their Y offset via `registerHeading` into the shared
 *    `headingPositionsRef` (C10) so in-document anchors can target HTML headings.
 *
 * Per-document testID indices for `details`/`img`/`svg` come from a caller-owned
 * mutable `counters` object reset each render pass (mirrors `mermaidIndexRef`).
 */
import React from "react";
import {
  LayoutChangeEvent,
  Platform,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
} from "react-native";

import {
  classifyHref,
  isElement,
  parsePAlign,
  replaceEmojiShortcodes,
  slugify,
  type Align,
  type HtmlNode,
} from "@/domain";
import type { ThemeColors } from "@/presentation/theme/palettes";

import Collapsible from "./Collapsible";
import HtmlImage from "./HtmlImage";
import HtmlSvg from "./HtmlSvg";

/** Caller-owned, per-render mutable index counters for stable testIDs. */
export interface HtmlCounters {
  details: number;
  image: number;
  svg: number;
}

export interface HtmlRendererProps {
  nodes: HtmlNode[];
  /** Inline context (nest inside Text) vs block context (Views allowed). */
  inline: boolean;
  colors: ThemeColors;
  /** Shared link policy: returns true → caller opens the external URL. */
  onLinkPress: (href: string) => boolean;
  /** External-open side effect (Linking.openURL) when onLinkPress returns true. */
  openExternal: (href: string) => void;
  /** Register an HTML heading's Y offset under its slug (C10). */
  registerHeading: (slug: string, y: number) => void;
  counters: HtmlCounters;
  /** Heading-style lookup for h1–h6 (reuse markdownStyles). */
  headingStyles?: Record<string, StyleProp<TextStyle>>;
  /**
   * True while rendering inside a `<code>` subtree: suppresses the emoji
   * shortcode transform so code text (e.g. `:foo:` literals) is never mangled
   * (Fix 3). Set internally by the `<code>` branch; defaults to false.
   */
  inCode?: boolean;
  /**
   * Problem 2: set while rendering the text children of an `<a>` so nested
   * inline elements (`<b>`/`<strong>`/`<span>`/bare text) inherit the LINK color
   * + underline like a markdown `[text](url)` link, instead of falling back to
   * `primaryText` (which previously let `<b>` override the anchor's blue). Bold/
   * italic weight is preserved; only the color + underline are forced.
   */
  linkColor?: string;
}

/** Recursion safety net (§11.10 deeply-nested HTML). */
const MAX_DEPTH = 32;

const BOLD_TAGS = new Set(["b", "strong"]);
const ITALIC_TAGS = new Set(["i", "em"]);
const HEADING_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

/**
 * HTML heading tag → markdownStyles key (Problem 3). `createMarkdownStyles`
 * names its heading styles `heading1`..`heading6`, NOT `h1`..`h6`, so the old
 * `ctx.headingStyles[tag]` lookup always missed and HTML `<h1>` fell back to a
 * default ~14px Text instead of GitHub's 2em=32px. Map the tag to the right key
 * (and its `_VIEW_SAFE_` flattened variant the library generates).
 */
const HEADING_STYLE_KEY: Record<string, string> = {
  h1: "heading1",
  h2: "heading2",
  h3: "heading3",
  h4: "heading4",
  h5: "heading5",
  h6: "heading6",
};

/**
 * Font sizes for HTML headings (Problem 3) — kept in sync with the markdown
 * heading styles in `markdownStyles.ts` (h1 32, h2 24, h3 20, h4 16, h5 14,
 * h6 13). Used as a guaranteed floor so the size is correct even if the caller
 * passes no `headingStyles` (e.g. unit tests). Font-WEIGHT is left to the
 * resolved heading style / the existing bold treatment (unchanged per task).
 */
const HEADING_FONT_SIZE: Record<string, number> = {
  h1: 32,
  h2: 24,
  h3: 20,
  h4: 16,
  h5: 14,
  h6: 13,
};

/**
 * GitHub body font size (16px) — same value the markdown `paragraph`/`body`
 * rules use in `markdownStyles.ts`. Applied to HTML `<p>`/`<div>` inline text so
 * HTML paragraphs match markdown paragraphs (an HTML `<p>` Text would otherwise
 * inherit the library's smaller/unspecified default). Cross-platform.
 */
const BODY_FONT_SIZE = 16;

export default function HtmlRenderer(props: HtmlRendererProps) {
  return <>{renderNodes(props.nodes, props, 0, "root")}</>;
}

function renderNodes(
  nodes: HtmlNode[],
  ctx: HtmlRendererProps,
  depth: number,
  keyPrefix: string,
): React.ReactNode[] {
  return nodes.map((node, i) => renderNode(node, ctx, depth, `${keyPrefix}-${i}`));
}

function renderNode(
  node: HtmlNode,
  ctx: HtmlRendererProps,
  depth: number,
  key: string,
): React.ReactNode {
  if (node.type === "text") {
    // Always wrap bare text in a Text carrying the active theme color so HTML
    // text is theme-aware regardless of the ancestor's color (Fix 2): inline
    // runs that bubble up into the library's `textgroup` Text would otherwise
    // inherit the library's default black. Wrapping here makes the renderer
    // self-sufficient in both inline and block context.
    //
    // Emoji shortcodes (Fix 3): transform prose text, but NOT inside <code>.
    const value = ctx.inCode
      ? node.value
      : replaceEmojiShortcodes(node.value);
    // Problem 2: inside an `<a>` (ctx.linkColor set) bare text inherits the link
    // color + underline so HTML links look like markdown links.
    return (
      <Text key={key} style={linkTextStyle(ctx)}>
        {value}
      </Text>
    );
  }

  // Past the depth cap, degrade to text-only (§11.10).
  if (depth >= MAX_DEPTH) {
    const text = collectText(node);
    return text ? (
      <Text key={key} style={{ color: ctx.colors.primaryText }}>{text}</Text>
    ) : null;
  }

  const tag = node.tag;

  // --- Inline phrasing tags (work in both inline & block via nested Text) ---
  if (BOLD_TAGS.has(tag)) {
    // Problem 2: inside an `<a>`, keep the bold weight BUT inherit the link
    // color + underline (don't let bold override the anchor blue).
    return (
      <Text key={key} style={[{ fontWeight: "bold" }, linkTextStyle(ctx)]}>
        {renderInlineChildren(node.children, ctx, depth + 1, key)}
      </Text>
    );
  }
  if (ITALIC_TAGS.has(tag)) {
    return (
      <Text key={key} style={[{ fontStyle: "italic" }, linkTextStyle(ctx)]}>
        {renderInlineChildren(node.children, ctx, depth + 1, key)}
      </Text>
    );
  }
  if (tag === "code") {
    // Mark the subtree as code so the emoji transform is suppressed (Fix 3).
    const codeCtx: HtmlRendererProps = { ...ctx, inCode: true };
    return (
      <Text
        key={key}
        style={{
          fontFamily: "monospace",
          color: ctx.colors.codeInline,
          backgroundColor: ctx.colors.inlineCodeBg,
        }}
      >
        {renderInlineChildren(node.children, codeCtx, depth + 1, key)}
      </Text>
    );
  }
  if (tag === "br") {
    return ctx.inline ? "\n" : <View key={key} style={{ height: 8 }} />;
  }
  if (tag === "span") {
    return (
      <Text key={key} style={linkTextStyle(ctx)}>
        {renderInlineChildren(node.children, ctx, depth + 1, key)}
      </Text>
    );
  }

  // --- Anchor: shared link policy + markdown-link-<slug> testID (§11.7) ---
  if (tag === "a") {
    return renderAnchor(node, ctx, depth, key);
  }

  // --- Image ---
  if (tag === "img") {
    const index = ctx.counters.image++;
    const img = <HtmlImage key={key} attrs={node.attrs} index={index} />;
    // In inline context Image can't live inside Text — wrap nothing extra; RN
    // permits a View sibling in inline runs only at block level, so for inline
    // we still return the element (heading rows are flex-wrapped Views).
    return img;
  }

  // --- Inline SVG ---
  if (tag === "svg") {
    const index = ctx.counters.svg++;
    return <HtmlSvg key={key} node={node} index={index} />;
  }

  // --- Headings (C10): reuse heading styles + register anchor slug ---
  if (HEADING_TAGS.has(tag)) {
    const slug = slugify(collectText(node));
    const onLayout = (e: LayoutChangeEvent) => {
      if (slug) ctx.registerHeading(slug, e.nativeEvent.layout.y);
    };
    // Problem 3: `createMarkdownStyles` keys heading styles as `heading1`..`6`
    // (and the library generates `_VIEW_SAFE_heading1`..), NOT `h1`..`h6`. Map
    // the tag → the correct key so the View inherits GitHub's 2em=32px h1 etc.
    const styleKey = HEADING_STYLE_KEY[tag] ?? tag;
    const headingStyle =
      ctx.headingStyles?.[`_VIEW_SAFE_${styleKey}`] ??
      ctx.headingStyles?.[styleKey];
    // Guaranteed font-size floor (keeps the size correct even with no
    // headingStyles passed). Bold weight is left to the resolved style.
    const fontSize = HEADING_FONT_SIZE[tag];
    const align = alignToStyle(parsePAlign(node.attrs));
    return (
      <View
        key={key}
        testID={`markdown-html-${tag}`}
        // Problem 1a: a centered heading needs the View to span the full
        // content column (alignSelf:stretch) so `alignItems:center` actually
        // centers its child instead of shrink-wrapping to the text width.
        style={[
          headingStyle as any,
          align.view,
          align.view.alignItems !== undefined
            ? { alignSelf: "stretch", width: "100%" as const }
            : null,
        ]}
        onLayout={onLayout}
      >
        <Text style={[{ color: ctx.colors.primaryText, fontSize }, align.text, {fontWeight: 600}]}>
          {renderInlineChildren(node.children, ctx, depth + 1, key)}
        </Text>
      </View>
    );
  }

  // --- Details / summary (C7) ---
  if (tag === "details") {
    const index = ctx.counters.details++;
    const defaultOpen = "open" in node.attrs;
    const summaryNode = node.children.find(
      (c) => isElement(c) && c.tag === "summary",
    );
    const bodyNodes = node.children.filter(
      (c) => !(isElement(c) && c.tag === "summary"),
    );
    const summary = summaryNode
      ? (
          <Text style={{ color: ctx.colors.primaryText, fontWeight: "600" }}>
            {renderInlineChildren(
              (summaryNode as any).children,
              ctx,
              depth + 1,
              `${key}-sum`,
            )}
          </Text>
        )
      : null;
    return (
      <Collapsible
        key={key}
        index={index}
        defaultOpen={defaultOpen}
        summary={summary}
      >
        {renderBlockChildren(bodyNodes, ctx, depth + 1, `${key}-body`)}
      </Collapsible>
    );
  }
  if (tag === "summary") {
    // A stray summary outside details — render its inline content.
    return (
      <Text key={key} style={{ color: ctx.colors.primaryText, fontWeight: "600" }}>
        {renderInlineChildren(node.children, ctx, depth + 1, key)}
      </Text>
    );
  }

  // --- Lists ---
  if (tag === "ul" || tag === "ol") {
    const items = node.children.filter((c) => isElement(c) && c.tag === "li");
    return (
      <View key={key} style={styles.list}>
        {items.map((li, idx) => (
          <View key={`${key}-li-${idx}`} style={styles.listItem}>
            <Text style={{ color: ctx.colors.primaryText, marginRight: 6 }}>
              {tag === "ol" ? `${idx + 1}.` : "•"}
            </Text>
            <View style={styles.listItemBody}>
              {renderBlockChildren(
                (li as any).children,
                ctx,
                depth + 1,
                `${key}-li-${idx}`,
              )}
            </View>
          </View>
        ))}
      </View>
    );
  }
  if (tag === "li") {
    return (
      <View key={key} style={styles.listItemBody}>
        {renderBlockChildren(node.children, ctx, depth + 1, key)}
      </View>
    );
  }

  // --- Block containers: p / div ---
  if (tag === "p" || tag === "div") {
    const align = alignToStyle(parsePAlign(node.attrs));
    const centered = align.view.alignItems !== undefined;
    // If the block is inline-only (text/phrasing), render a single Text so the
    // content flows; otherwise a View holding mixed block/inline children.
    if (ctx.inline || isInlineOnly(node.children)) {
      // Problem 1a: `textAlign` only visibly centers if the Text spans the full
      // content column. A bare RN <Text> shrink-wraps its content, so on web the
      // text would still hug the left even with `text-align:center`. Stretch it
      // to 100% width when an align attr is present (block context only — inside
      // an inline parent the alignment is inherited from the ancestor block).
      const stretch =
        !ctx.inline && align.text.textAlign !== undefined
          ? { width: "100%" as const, alignSelf: "stretch" as const }
          : null;
      return (
        <Text
          key={key}
          style={[
            { color: ctx.colors.primaryText, fontSize: BODY_FONT_SIZE },
            stretch,
            align.text,
          ]}
        >
          {renderInlineChildren(node.children, ctx, depth + 1, key)}
        </Text>
      );
    }
    // Fix 2/3: an align-center/right block holding multiple inline-ish children
    // (e.g. a `<p align=center>` badge row of `<a><img></a>`s) must lay its
    // children out in a wrapping row so they stay within the viewport instead
    // of each forcing the column wider than the screen.
    const rowWrap =
      align.view.alignItems !== undefined && node.children.length > 1
        ? styles.rowWrap
        : null;
    // When laying children out in a wrapping row, each child must be a
    // non-shrinking flex item or RN-web's default `flex:1 1 0%` (with
    // `min-width:0`) lets every child collapse to an equal sliver and the row
    // never overflows → never wraps. On web, wrap each significant child in a
    // `flexShrink:0` View so badges keep their content width and the row breaks
    // onto new lines. Native is untouched (returns children as-is).
    if (rowWrap) {
      const children = renderBlockChildren(node.children, ctx, depth + 1, key);
      const wrapped =
        Platform.OS === "web"
          ? children.map((child, i) =>
              child == null || typeof child === "string" ? (
                child
              ) : (
                <View key={`${key}-rw-${i}`} style={styles.rowItem}>
                  {child}
                </View>
              ),
            )
          : children;
      return (
        <View
          key={key}
          style={[styles.block, centered ? styles.centeredBlock : null, align.view, rowWrap]}
        >
          {wrapped}
        </View>
      );
    }
    return (
      <View
        key={key}
        style={[styles.block, centered ? styles.centeredBlock : null, align.view, rowWrap]}
      >
        {renderBlockChildren(node.children, ctx, depth + 1, key)}
      </View>
    );
  }

  // Unknown/blocked tags were dropped in sanitize; defensively unwrap children.
  return ctx.inline
    ? renderInlineChildren(node.children, ctx, depth + 1, key)
    : renderBlockChildren(node.children, ctx, depth + 1, key);
}

/** Anchor: pressable Text reusing the shared link policy + testID contract. */
function renderAnchor(
  node: Extract<HtmlNode, { type: "element" }>,
  ctx: HtmlRendererProps,
  depth: number,
  key: string,
): React.ReactNode {
  const href = node.attrs.href ?? "";
  const classified = classifyHref(href);
  const slug = slugify(href.replace(/^#/, ""));

  // Unsafe hrefs: render the visible text, not a pressable link.
  if (classified.kind === "unsafe") {
    return (
      <Text key={key} style={{ color: ctx.colors.primaryText }}>
        {renderInlineChildren(node.children, ctx, depth + 1, key)}
      </Text>
    );
  }

  // --- Nested badge `<a><img></a>` (Fix 4): the link's only meaningful child
  // is a single `<img>`. Render the SHARED image component directly with the
  // enclosing href so tapping the badge image opens the external link (an
  // <Image> can't live inside a pressable <Text>). ---
  const soleImg = soleImageChild(node.children);
  if (soleImg) {
    const index = ctx.counters.image++;
    return (
      <HtmlImage
        key={key}
        attrs={soleImg.attrs}
        index={index}
        href={href}
        onPressLink={(h) => {
          if (ctx.onLinkPress(h)) ctx.openExternal(h);
        }}
      />
    );
  }

  // Problem 2: render the anchor like a markdown `[text](url)` link — accent
  // color + underline — and propagate the link color to nested inline children
  // (`<b>`/`<strong>`/`<span>`/text) via `linkColor` so bold children keep their
  // weight but inherit the blue+underline instead of black `primaryText`.
  const linkCtx: HtmlRendererProps = {
    ...ctx,
    inline: true,
    linkColor: ctx.colors.accentBlue,
  };
  return (
    <Text
      key={key}
      testID={`markdown-link-${slug}`}
      accessibilityRole="link"
      style={{
        color: ctx.colors.accentBlue,
        textDecorationLine: "underline",
      }}
      onPress={() => {
        if (ctx.onLinkPress(href)) ctx.openExternal(href);
      }}
    >
      {renderNodes(node.children, linkCtx, depth + 1, key)}
    </Text>
  );
}

/**
 * Text style for an inline run (Problem 2): inside an `<a>` (ctx.linkColor set)
 * use the link color + underline so HTML links — including bold children —
 * render like markdown links; otherwise the normal theme text color.
 */
function linkTextStyle(ctx: HtmlRendererProps): TextStyle {
  return ctx.linkColor
    ? { color: ctx.linkColor, textDecorationLine: "underline" }
    : { color: ctx.colors.primaryText };
}

/** Render children forced into inline (Text) context. */
function renderInlineChildren(
  nodes: HtmlNode[],
  ctx: HtmlRendererProps,
  depth: number,
  keyPrefix: string,
): React.ReactNode[] {
  const inlineCtx: HtmlRendererProps = { ...ctx, inline: true };
  return renderNodes(nodes, inlineCtx, depth, keyPrefix);
}

/** Render children in block (View) context. */
function renderBlockChildren(
  nodes: HtmlNode[],
  ctx: HtmlRendererProps,
  depth: number,
  keyPrefix: string,
): React.ReactNode[] {
  const blockCtx: HtmlRendererProps = { ...ctx, inline: false };
  return renderNodes(nodes, blockCtx, depth, keyPrefix);
}

/** True when every child is text or a known phrasing tag (no block elements). */
function isInlineOnly(nodes: HtmlNode[]): boolean {
  return nodes.every((n) => {
    if (n.type === "text") return true;
    return (
      BOLD_TAGS.has(n.tag) ||
      ITALIC_TAGS.has(n.tag) ||
      n.tag === "span" ||
      n.tag === "a" ||
      n.tag === "code" ||
      n.tag === "br"
    );
  });
}

/**
 * Nested-badge detection: returns the sole `<img>` element child of an anchor
 * (ignoring whitespace-only text nodes), else null. Drives the `<a><img></a>`
 * → linked-badge path so the image itself becomes the Pressable (Fix 4).
 */
function soleImageChild(
  nodes: HtmlNode[],
): Extract<HtmlNode, { type: "element" }> | null {
  const significant = nodes.filter(
    (n) => !(n.type === "text" && n.value.trim() === ""),
  );
  if (significant.length !== 1) return null;
  const only = significant[0];
  return isElement(only) && only.tag === "img" ? only : null;
}

/** Flatten an element's visible text (for slug + depth-cap fallback). */
function collectText(node: HtmlNode): string {
  if (node.type === "text") return node.value;
  return node.children.map(collectText).join("");
}

function alignToStyle(align: Align): {
  view: { alignItems?: "center" | "flex-end" | "flex-start", justifyContent?: "center" };
  text: { textAlign?: "center" | "right" | "left" };
} {
  if (align === "center") {
    return { view: { alignItems: "center", justifyContent: "center" }, text: { textAlign: "center" } };
  }
  if (align === "right") {
    return { view: { alignItems: "flex-end" }, text: { textAlign: "right" } };
  }
  return { view: {}, text: {} };
}

const styles = StyleSheet.create({
  block: {
    marginVertical: 2,
    maxWidth: "100%",
  },
  // Problem 1a: a centered block (`<p/div align="center">`) must span the full
  // content column so `alignItems:center` centers its child instead of the View
  // shrink-wrapping to its content (which would leave the child hugging the
  // left). `alignSelf:stretch` overrides any ancestor that shrink-wraps.
  centeredBlock: {
    width: "100%",
    alignSelf: "stretch",
  },
  // Fix 2: wrapping row for align-center/right badge rows so child images flow
  // onto new lines instead of overflowing the viewport width.
  rowWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 4,
    rowGap: 4,
  },
  // Web-only: a non-shrinking flex item for each rowWrap child so badges keep
  // their content width and the row wraps instead of collapsing. Explicit
  // longhands because RN's `flex:0` compiles to `0 1 0%` (still shrinkable).
  rowItem: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: "auto",
  },
  list: {
    marginVertical: 2,
  },
  listItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginVertical: 1,
  },
  listItemBody: {
    flex: 1,
  },
});
