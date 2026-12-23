/**
 * MarkdownViewer — render-only presentation component (V6).
 *
 * Relocated from `components/MarkdownViewer.tsx`. Domain logic was extracted:
 *   - `slugify` -> `@/domain` (HeadingSlug)        [byte-identical anchor slugs]
 *   - `extractText` -> `@/domain` (markdownAst)
 *   - prism token tables -> `./prismTokenColors`   (config data)
 *   - `createMarkdownStyles` -> `./markdownStyles`
 * Theme is consumed via the new `useTheme` hook (no ThemeContext).
 *
 * PRESERVED testIDs (Detox contract):
 *   - `markdown-viewer` on the outer ScrollView
 *   - `markdown-link-<slug>` on each link, where <slug> = slugify(href without
 *     leading '#'). slugify now comes from the domain so the values stay
 *     byte-identical to the legacy component.
 *
 * Responsibility is rendering only: it owns the prism fence renderer, the
 * heading-position registry + in-document anchor scrolling, and external link
 * routing (Linking.openURL) — i.e. view-local navigation of the rendered doc.
 * Data fetching / store I/O is NOT here (it lives in the store/hooks/use-cases).
 */
import React, {
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Animated,
  ActivityIndicator,
  LayoutChangeEvent,
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text as RNText,
  View as RNView,
} from "react-native";
import Markdown, {
  renderRules,
  MarkdownIt,
  hasParents,
} from "react-native-markdown-display";
import { Highlight, themes } from "prism-react-renderer";

import {
  slugify,
  extractText,
  createMathBlockRule,
  createMathInlineRule,
  isElement,
  isMermaidFence,
  isSvgUrl,
  parseAndSanitizeHtml,
  parseImgAttrs,
  reassociateDetailsTokens,
  replaceEmojiShortcodes,
  rewriteGithubBlobToRaw,
  type DetailsToken,
  type HtmlNode,
} from "@/domain";

import { useTheme } from "@/presentation/hooks/useTheme";
import { darkTokenColors, lightTokenColors } from "./prismTokenColors";
import { createMarkdownStyles } from "./markdownStyles";
import MermaidDiagram from "./MermaidDiagram";
import LatexFormula from "./LatexFormula";
import Collapsible from "./html/Collapsible";
import HtmlRenderer, { type HtmlCounters } from "./html/HtmlRenderer";
import MarkdownImage from "./html/MarkdownImage";
import ScrollToTopButton, {
  type ScrollToTopButtonHandle,
} from "@/presentation/components/ScrollToTopButton";
import ZoomableView from "@/presentation/components/ZoomableView";
import { formulaLoadRegistry } from "./formulaLoadRegistry";

// Scroll offset (px) past which the floating "scroll to top" button appears.
// Kept small so the affordance shows soon after the user leaves the top, but
// large enough that it stays hidden at/near the top of the document.
const SCROLL_TO_TOP_THRESHOLD = 200;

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

interface MarkdownViewerProps {
  content: string;
}

export default function MarkdownViewer({ content }: MarkdownViewerProps) {
  const { isDark, colors } = useTheme();

  // PINCH-ZOOM (fix 1c): zoomed-state mirror reported by ZoomableView at
  // transitions ONLY (never per frame). While zoomed, the one-finger pan owns
  // canvas movement and the ScrollView's native scrolling must be off; at
  // identity scrolling is back on and the pan can never activate.
  const [isZoomed, setIsZoomed] = useState(false);
  const handleZoomedChange = useCallback((zoomed: boolean) => {
    setIsZoomed(zoomed);
  }, []);

  // FORMULA LOADING INDICATOR: pending staggered-mount formula count (pure
  // observable; see formulaLoadRegistry.ts). > 0 → spinner top-left.
  const pendingFormulas = useSyncExternalStore(
    formulaLoadRegistry.subscribe,
    formulaLoadRegistry.getPendingCount,
  );
  const markdownStyles = createMarkdownStyles(isDark, colors);

  // Select token colors based on theme
  const activeTokenColors = isDark ? darkTokenColors : lightTokenColors;
  const codeBg = isDark ? "#44475a" : colors.codeBackground;

  // Create fence renderer with current theme's token colors and background
  const customFence = createFence(activeTokenColors, codeBg);

  // Outer scroll container ref + a registry mapping heading slug -> Y offset.
  // Headings record their measured Y via onLayout; in-document `#anchor` links
  // look the slug up here and scroll the ScrollView to that offset. The ref is
  // an Animated.ScrollView; in this RN version its instance exposes `scrollTo`
  // directly (same imperative API as a plain ScrollView), so anchor scrolling
  // and scroll-to-top keep working unchanged.
  const scrollViewRef = useRef<ScrollView>(null);
  const headingPositionsRef = useRef<Record<string, number>>({});

  // Floating "scroll to top" button handle. Visibility is driven IMPERATIVELY
  // through this ref (button.setVisible) instead of MarkdownViewer state, so
  // crossing the threshold does NOT re-render the (expensive) markdown AST tree.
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
  // the markdown tree never re-renders on scroll.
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
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  // Per-document counter giving each mermaid fence a stable, deterministic
  // index for its testID. Reset at the top of every render pass so indices
  // follow markdown-it token order (0, 1, 2, …) across re-renders.
  const mermaidIndexRef = useRef(0);
  mermaidIndexRef.current = 0;

  // Per-render counter giving each LaTeX formula a stable index for its
  // testID (`latex-block-<n>` / `latex-inline-<n>` / `latex-error-<n>`),
  // reset exactly like mermaidIndexRef above.
  const latexIndexRef = useRef(0);
  latexIndexRef.current = 0;

  // markdown-it instance WITH `html: true` so raw/inline HTML produces
  // `html_block`/`html_inline` tokens (the stock lib instance omits `html`).
  // Same options the library uses otherwise (typographer + linkify). Memoized:
  // building markdown-it is not free and must not churn on every render.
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
    // cells are not paragraph bodies → untouched.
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

  // Per-document, per-render index counters for HTML testIDs (mirrors the
  // mermaid counter). Reset at the top of each render so indices follow token
  // order deterministically.
  const htmlCountersRef = useRef<HtmlCounters>({ details: 0, image: 0, svg: 0 });
  htmlCountersRef.current.details = 0;
  htmlCountersRef.current.image = 0;
  htmlCountersRef.current.svg = 0;

  // Side effect used by HtmlRenderer anchors when handleLinkPress signals an
  // external open — identical to the Markdown `link` rule's behaviour.
  const openExternal = useCallback((href: string) => {
    Linking.openURL(href).catch(() => {
      // Ignore unsupported/invalid external URLs.
    });
  }, []);

  // HtmlRenderer headings (C10) register their Y offset under the SAME registry
  // the native heading rules use, so in-document anchors target them too.
  const registerHeading = useCallback((slug: string, y: number) => {
    if (slug) headingPositionsRef.current[slug] = y;
  }, []);

  // Wrap the existing Prism fence renderer: mermaid fences become a
  // <MermaidDiagram/>; every other language falls through UNCHANGED.
  const fenceRule = useCallback(
    (
      node: any,
      children: React.ReactNode[],
      parent: any,
      styles: Record<string, any>,
    ) => {
      const lang: string = node.sourceInfo || node.attributes?.language || "";
      if (isMermaidFence(lang)) {
        const index = mermaidIndexRef.current++;
        return (
          <MermaidDiagram
            key={node.key}
            code={(node.content || "").replace(/\n$/, "")}
            index={index}
          />
        );
      }
      return customFence(node, children, parent, styles);
    },
    [customFence],
  );

  // Build a heading renderer for a given heading level. Wraps the stock heading
  // View in an onLayout that records the heading's Y offset under its slug.
  const makeHeadingRule = useCallback(
    (level: 1 | 2 | 3 | 4 | 5 | 6) =>
      (
        node: any,
        children: React.ReactNode[],
        _parent: any,
        styles: Record<string, any>,
      ) => {
        const slug = slugify(extractText(node));
        const onLayout = (e: LayoutChangeEvent) => {
          if (slug) {
            headingPositionsRef.current[slug] = e.nativeEvent.layout.y;
          }
        };
        // `_VIEW_SAFE_headingN` is the View-flattened style the library uses for
        // headings (the plain `headingN` carries text-only props).
        const headingStyle =
          styles[`_VIEW_SAFE_heading${level}`] ?? styles[`heading${level}`];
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
                <RNView key={`b-${i}`} style={styles._badgeItem}>
                  {el}
                </RNView>
              ) : isMath(kid) ? (
                <RNView key={`m-${i}`} style={styles._mathItem}>
                  {el}
                </RNView>
              ) : (
                el
              ),
            );
          return (
            <RNView
              key={node.key}
              style={[headingStyle, styles._headingBadgeRow]}
              onLayout={onLayout}
            >
              {items}
            </RNView>
          );
        }
        return (
          <RNView key={node.key} style={headingStyle} onLayout={onLayout}>
            {children}
          </RNView>
        );
      },
    [],
  );

  const handleLinkPress = useCallback((href: string): boolean => {
    if (href && href.startsWith("#")) {
      const slug = slugify(href.slice(1));
      const y = headingPositionsRef.current[slug];
      if (typeof y === "number") {
        scrollViewRef.current?.scrollTo({
          y: Math.max(y - 8, 0),
          animated: true,
        });
      }
      // Returning false tells the library not to hand the href to the OS URL
      // opener (which can't resolve a bare `#anchor` and no-ops/throws).
      return false;
    }
    // External links (http/https/mailto/etc.) fall through to the default
    // Linking.openURL behaviour.
    return true;
  }, []);

  // Render a raw HTML fragment string through the sanitizing pipeline + the
  // native HtmlRenderer. `inline` controls block-vs-inline rendering context.
  const renderHtml = useCallback(
    (raw: string, inline: boolean, key: string) => {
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
          registerHeading={registerHeading}
          counters={htmlCountersRef.current}
          headingStyles={markdownStyles as any}
        />
      );
    },
    [
      colors,
      handleLinkPress,
      openExternal,
      registerHeading,
      markdownStyles,
    ],
  );

  const customRenderRules = {
    ...renderRules,
    fence: fenceRule,
    // LaTeX block math (`$$…$$` / `\[…\]`) — the raw latex lives in
    // `node.content` (leaf token). LatexFormula renders it via mathjax-full
    // → SvgXml: centered, horizontally scrollable when wider than the screen.
    // Index from the per-render latexIndexRef counter (testID
    // `latex-block-<n>`, error fallback `latex-error-<n>`).
    math_block: (node: any) => {
      const index = latexIndexRef.current++;
      return (
        <LatexFormula
          key={node.key}
          latex={node.content ?? ""}
          displayMode
          index={index}
          color={markdownStyles.body?.color ?? colors.primaryText}
          fontSize={markdownStyles.body?.fontSize ?? 16}
        />
      );
    },
    // LaTeX inline math (`$…$` / `\(…\)`) — same component in inline mode
    // (testID `latex-inline-<n>`). Normally rendered inside the paragraph /
    // heading / list-item math rows below; in containers without a math row
    // (e.g. table cells) it is a direct child of the container View and
    // stacks there — a documented limitation (README, "LaTeX Formulas").
    math_inline: (node: any) => {
      const index = latexIndexRef.current++;
      return (
        <LatexFormula
          key={node.key}
          latex={node.content ?? ""}
          displayMode={false}
          index={index}
          color={markdownStyles.body?.color ?? colors.primaryText}
          fontSize={markdownStyles.body?.fontSize ?? 16}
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
      styles: Record<string, any>,
      inheritedStyles: Record<string, any> = {},
    ) => {
      const kids: any[] = node.children ?? [];
      if (!kids.some((c) => c?.type === "math_inline")) {
        // The stock rule is always defined by the library.
        return renderRules.list_item!(
          node,
          children,
          parent,
          styles,
          inheritedStyles,
        );
      }

      // Mirror of the library rule's icon styling: merge inherited text
      // styles into the bullet/number icon.
      const refStyle = {
        ...inheritedStyles,
        ...StyleSheet.flatten(styles.list_item),
      };
      const refKeys = Object.keys(refStyle);
      const iconStyle: Record<string, any> = {};
      for (let b = 0; b < refKeys.length; b++) {
        if (LIST_TEXT_STYLE_PROPS.includes(refKeys[b])) {
          iconStyle[refKeys[b]] = refStyle[refKeys[b]];
        }
      }

      const contentChildren = (children as any[]).map((el, i) =>
        kids[i]?.type === "math_inline" ? (
          <RNView key={`m-${i}`} style={styles._mathItem}>
            {el}
          </RNView>
        ) : (
          el
        ),
      );

      if (hasParents(parent, "bullet_list")) {
        return (
          <RNView key={node.key} style={styles._VIEW_SAFE_list_item}>
            <RNText
              style={[iconStyle, styles.bullet_list_icon]}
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
                styles._VIEW_SAFE_bullet_list_content,
                styles._mathRowContent,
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
          <RNView key={node.key} style={styles._VIEW_SAFE_list_item}>
            <RNText style={[iconStyle, styles.ordered_list_icon]}>
              {listItemNumber}
              {node.markup}
            </RNText>
            <RNView
              style={[
                styles._VIEW_SAFE_ordered_list_content,
                styles._mathRowContent,
              ]}
            >
              {contentChildren}
            </RNView>
          </RNView>
        );
      }

      // Defensive fallback (the library keeps the same branch "just in case").
      return (
        <RNView key={node.key} style={styles._VIEW_SAFE_list_item}>
          <RNView style={styles._mathRowContent}>{contentChildren}</RNView>
        </RNView>
      );
    },
    // `<details>` disclosure whose body was re-associated from blank-line-split
    // sibling Markdown by the `details_reassoc` core rule. `children` is
    // [summary?, ...body]; render the body (real Markdown — list/link AST nodes
    // keep tappable `#anchor` navigation) inside a Collapsible. testID index is
    // drawn from the shared per-render counter so `markdown-details-<index>` /
    // `markdown-summary-<index>` stay consistent with the HtmlRenderer path.
    details: (node: any, children: React.ReactNode[]) => {
      const kids: any[] = node.children ?? [];
      const summaryIdx = kids.findIndex((c) => c?.type === "summary");
      const index = htmlCountersRef.current.details++;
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
      styles: Record<string, any>,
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
          <RNView key={node.key} style={styles._badgeRow}>
            {badges.map((el, i) => (
              // Pin each badge to its natural width so it does NOT flex-shrink to
              // an equal share of the row — that shrink is exactly what kept all
              // badges crammed onto one ~25px-each overflowing line. `flexShrink:0`
              // lets the row's `flexWrap:wrap` push overflow onto new lines.
              <RNView key={i} style={styles._badgeItem}>
                {el}
              </RNView>
            ))}
          </RNView>
        );
      }
      // LaTeX inline-math paragraphs (LaTeX feature): when ANY direct child
      // is a `math_inline` token, render the children into a wrapping flex
      // row so the formula flows inline with the surrounding text runs
      // (`textgroup` <Text> elements and formula Views become row items and
      // wrap together, baseline-centred). Badge runs keep priority above;
      // paragraphs without math fall through UNCHANGED (badge-row logic and
      // the stock renderer are untouched).
      const hasMath = kids.some((c) => c?.type === "math_inline");
      if (hasMath) {
        return (
          <RNView key={node.key} style={styles._mathRow}>
            {(children as any[]).map((el, i) =>
              kids[i]?.type === "math_inline" ? (
                // Pin the formula to its natural width (same rationale as
                // _badgeItem in the badge-row fix above).
                <RNView key={`m-${i}`} style={styles._mathItem}>
                  {el}
                </RNView>
              ) : (
                el
              ),
            )}
          </RNView>
        );
      }
      return (
        <RNView key={node.key} style={styles._VIEW_SAFE_paragraph ?? styles.paragraph}>
          {children}
        </RNView>
      );
    },
    textgroup: (
      node: any,
      children: React.ReactNode[],
      _parent: any,
      styles: Record<string, any>,
    ) => {
      const kids: any[] = node.children ?? [];
      const hasHtml = kids.some((c) => c?.type === "html_inline");
      if (!hasHtml) {
        return (
          <RNText
            key={node.key}
            style={[styles.textgroup as any, { color: colors.primaryText }]}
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
            styles.textgroup as any,
            { color: colors.primaryText, fontSize: styles.body?.fontSize },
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
    // index drawn from the shared per-render counter (Fix 4/5).
    image: (node: any) => {
      const index = htmlCountersRef.current.image++;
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
      styles: Record<string, any>,
    ) => {
      const href: string = node.attributes?.href ?? "";
      // Nested badge `[![alt](img)](link)` (Fix 4): the link's sole child is an
      // image token. Render the SHARED image component AS the pressable so the
      // whole badge image opens the external link (an Image can't live inside a
      // pressable Text). Index drawn from the shared per-render counter.
      const kids: any[] = node.children ?? [];
      if (kids.length === 1 && kids[0]?.type === "image") {
        const imgAttrs = kids[0].attributes ?? {};
        const index = htmlCountersRef.current.image++;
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
          style={styles.link as any}
          onPress={() => {
            if (handleLinkPress(href)) {
              Linking.openURL(href).catch(() => {
                // Ignore unsupported/invalid external URLs.
              });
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
      styles: Record<string, any>,
    ) => (
      // `code_inline` is a leaf node in react-native-markdown-display: its text
      // lives in `node.content`, while `node.children` (and therefore `children`)
      // is empty. Rendering `children` produced blank inline-code spans (most
      // visible as empty cells in all-inline-code table columns). Use
      // `node.content` to match the library's stock behaviour, falling back to
      // `children` defensively.
      <RNText key={node.key} style={styles.code_inline as any}>
        {node.content ?? children}
      </RNText>
    ),
  };

  // Scroll-perf pre-scan (205 KB-document mitigation, see the ScrollView's
  // `removeClippedSubviews` below): does this document contain a ```mermaid
  // fence at all? The scan mirrors the fence rule's language check
  // (isMermaidFence — case-insensitive, trimmed, exact) over every fence
  // opener line (up to 3 spaces of indent, CommonMark-style). A closing
  // fence line yields an empty info string → false, so only openers matter.
  const hasMermaidFence = useMemo(() => {
    const fenceOpen = /(^|\n)( {0,3})(`{3,}|~{3,})([^\n]*)/g;
    let m: RegExpExecArray | null;
    while ((m = fenceOpen.exec(content)) !== null) {
      if (isMermaidFence(m[4])) return true;
    }
    return false;
  }, [content]);

  return (
    // Wrap the ScrollView so the floating button can overlay the document at the
    // bottom-right (absolute-positioned sibling), mirroring how ThemeToggle
    // floats over the screen. The wrapper takes `flex: 1` so the ScrollView
    // still fills the available space exactly as before.
    <RNView style={{ flex: 1 }}>
      {/* Pinch-zoom wrapper (pinch-zoom feature): two-finger pinch = focal
          zoom, two-finger pan = bounded translate, double-tap = reset to
          identity. One-finger scrolling passes through UNCHANGED (the RNGH
          pan/pinch handlers require two pointers). The ScrollView and all
          its scroll/anchor logic below are untouched — the wrapper only adds
          an Animated transform layer around it. Web renders plain children
          (RNGH web guard inside ZoomableView). */}
      {/* onZoomedChange fires ONLY at zoomed-state transitions; while zoomed,
          scrollEnabled=false (the one-finger pan owns canvas movement — no
          vertical conflict), at identity it's back on and the pan is disabled
          so document scrolling is never competing. */}
      <ZoomableView onZoomedChange={handleZoomedChange}>
        <Animated.ScrollView
          ref={scrollViewRef as React.Ref<any>}
          testID="markdown-viewer"
          style={{ flex: 1, backgroundColor: colors.background }}
          contentContainerStyle={{ paddingBottom: 32 }}
          onScroll={onScroll}
          scrollEventThrottle={16}
          scrollEnabled={!isZoomed}
          // Scroll-perf mitigation: the document renders in a NON-virtualized
          // ScrollView; large documents (205 KB samples mount ~100 native SVG
          // formulas + thousands of text nodes) make early scrolling laggy.
          // `removeClippedSubviews` lets Android clip offscreen children, so
          // only the visible region pays layout/draw cost. TRADEOFF: WebView
          // flicker/disappear under clipping is a known Android issue — mermaid
          // diagrams render in WebViews, so documents that MAY host one keep
          // clipping OFF (hasMermaidFence pre-scan above). Anchor scrolling may
          // also miss headings that were clipped when their onLayout ran.
          //
          // PINCH-ZOOM INTERACTION (device-test note): this ScrollView now
          // lives inside a SCALED/TRANSLATED Animated.View (ZoomableView).
          // Android's subtree clipping under a transformed parent has known
          // edge cases — if clipped content disappears or mis-renders while
          // zoomed, this prop is the first place to look (forcing
          // `removeClippedSubviews={false}` is the known workaround).
          removeClippedSubviews={!hasMermaidFence}
        >
          <Markdown
            markdownit={md}
            rules={customRenderRules}
            style={markdownStyles}
            mergeStyle={true}
            onLinkPress={handleLinkPress}
          >
            {content}
          </Markdown>
        </Animated.ScrollView>
      </ZoomableView>
      <ScrollToTopButton ref={scrollButtonRef} onPress={scrollToTop} />
      {/* FORMULA LOADING INDICATOR (fix 2): top-left of the viewer area while
          staggered formula mounts are still pending. The parent ViewerScreen
          applies the safe-area insets, so this small margin is already
          inset-aware. pointerEvents="none" — never blocks gestures. Disappears
          when the last formula's chunk mounts. */}
      {pendingFormulas > 0 && (
        <RNView
          testID="formula-loading"
          pointerEvents="none"
          style={[
            styles.formulaLoading,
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
  formulaLoading: {
    position: "absolute",
    top: 12,
    left: 12,
    padding: 8,
    borderRadius: 999,
    zIndex: 10,
  },
});
