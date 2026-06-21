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
import React, { useCallback, useRef } from "react";
import {
  LayoutChangeEvent,
  Linking,
  ScrollView,
  Text as RNText,
  View as RNView,
} from "react-native";
import Markdown, { renderRules } from "react-native-markdown-display";
import { Highlight, themes } from "prism-react-renderer";

import { slugify, extractText, isMermaidFence } from "@/domain";

import { useTheme } from "@/presentation/hooks/useTheme";
import { darkTokenColors, lightTokenColors } from "./prismTokenColors";
import { createMarkdownStyles } from "./markdownStyles";
import MermaidDiagram from "./MermaidDiagram";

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

interface MarkdownViewerProps {
  content: string;
}

export default function MarkdownViewer({ content }: MarkdownViewerProps) {
  const { isDark, colors } = useTheme();
  const markdownStyles = createMarkdownStyles(isDark, colors);

  // Select token colors based on theme
  const activeTokenColors = isDark ? darkTokenColors : lightTokenColors;
  const codeBg = isDark ? "#44475a" : colors.codeBackground;

  // Create fence renderer with current theme's token colors and background
  const customFence = createFence(activeTokenColors, codeBg);

  // Outer scroll container ref + a registry mapping heading slug -> Y offset.
  // Headings record their measured Y via onLayout; in-document `#anchor` links
  // look the slug up here and scroll the ScrollView to that offset.
  const scrollViewRef = useRef<ScrollView>(null);
  const headingPositionsRef = useRef<Record<string, number>>({});

  // Per-document counter giving each mermaid fence a stable, deterministic
  // index for its testID. Reset at the top of every render pass so indices
  // follow markdown-it token order (0, 1, 2, …) across re-renders.
  const mermaidIndexRef = useRef(0);
  mermaidIndexRef.current = 0;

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

  const customRenderRules = {
    ...renderRules,
    fence: fenceRule,
    heading1: makeHeadingRule(1),
    heading2: makeHeadingRule(2),
    heading3: makeHeadingRule(3),
    heading4: makeHeadingRule(4),
    heading5: makeHeadingRule(5),
    heading6: makeHeadingRule(6),
    link: (
      node: any,
      children: React.ReactNode[],
      _parent: any,
      styles: Record<string, any>,
    ) => {
      const href: string = node.attributes?.href ?? "";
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

  return (
    <ScrollView
      ref={scrollViewRef}
      testID="markdown-viewer"
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 32 }}
    >
      <Markdown
        rules={customRenderRules}
        style={markdownStyles}
        mergeStyle={true}
        onLinkPress={handleLinkPress}
      >
        {content}
      </Markdown>
    </ScrollView>
  );
}
