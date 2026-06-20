import React, { useCallback, useRef } from 'react';
import {
  LayoutChangeEvent,
  Linking,
  ScrollView,
  StyleSheet,
  Text as RNText,
  View as RNView,
} from 'react-native';
import Markdown, { renderRules } from 'react-native-markdown-display';
import { Highlight, themes } from 'prism-react-renderer';

import { useTheme } from '../contexts/ThemeContext';

// GitHub-flavoured heading slug. Mirrors GitHub's anchor algorithm so links
// written as `[Features](#features)` resolve to the `## Features` heading:
//   - lowercase
//   - strip everything that isn't a word char, space or hyphen
//   - collapse spaces to single hyphens
// e.g. "Building for Debug/Release" -> "building-for-debugrelease".
function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-');
}

// Recursively collect the plain text of an AST node (headings hold their text
// in nested children, e.g. text / strong / em nodes).
function extractText(node: any): string {
  if (!node) return '';
  if (typeof node.content === 'string' && node.content.length > 0) {
    return node.content;
  }
  if (Array.isArray(node.children)) {
    return node.children.map(extractText).join('');
  }
  return '';
}

// Map prism token types to RN text colors (dark theme)
const darkTokenColors: Record<string, string> = {
  keyword: '#569cd6',
  controlFlow: '#569cd6',
  keywordControl: '#569cd6',
  function: '#dcdcaa',
  functionName: '#dcdcaa',
  string: '#ce9178',
  number: '#b5cea8',
  comment: '#6a9955',
  punctuation: '#d4d4d4',
  operator: '#d4d4d4',
  variable: '#9cdcfe',
  property: '#9cdcfe',
  tag: '#569cd6',
  boolean: '#569cd6',
  constant: '#b5cea8',
  type: '#4ec9b0',
  class: '#4ec9b0',
  variableReference: '#9cdcfe',
  escape: '#ce9178',
  'string.escape': '#ce9178',
};

// Light theme prism token colors (VS Code light)
const lightTokenColors: Record<string, string> = {
  keyword: '#0000ff',
  controlFlow: '#0000ff',
  keywordControl: '#0000ff',
  function: '#795e26',
  functionName: '#795e26',
  string: '#a31515',
  number: '#098658',
  comment: '#008000',
  punctuation: '#393a34',
  operator: '#d14',
  variable: '#001080',
  property: '#001080',
  tag: '#0000ff',
  boolean: '#0000ff',
  constant: '#098658',
  type: '#267f99',
  class: '#267f99',
  variableReference: '#001080',
  escape: '#a31515',
  'string.escape': '#a31515',
};

// Custom fence (code block with language) renderer with prism syntax highlighting
const createFence = (tokenColors: Record<string, string>, codeBg: string) => {
  return (
    node: any,
    children: React.ReactNode[],
    _parent: any,
    styles: Record<string, any>
  ) => {
    const lang = node.sourceInfo || node.attributes?.language || 'text';
    // markdown-it fences always include a trailing newline, which makes Prism
    // emit an extra empty line at the bottom of every code block. Strip it.
    const code = (node.content || '').replace(/\n$/, '');

    return (
      <Highlight key={node.key} code={code} language={lang} theme={themes.vsDark}>
        {({ tokens, getLineProps, getTokenProps }) => (
          <RNView
            style={[
              styles.fence as any,
              styles.code_block as any,
              { padding: 12, borderRadius: 6, backgroundColor: codeBg, marginVertical: 4 },
            ]}
          >
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <RNView>
                {tokens.map((line: any[], i: number) => (
                  <RNText key={i} {...getLineProps({ line })} style={{ flexDirection: 'row', paddingHorizontal: 4, minHeight: 20 }}>
                    {line.map((token: any, key: number) => {
                      const props = getTokenProps({ token });
                      const type = (props.className || '').split(' ').pop() || '';
                      const color = tokenColors[type] || styles.code_block.color || '#c4c4c4';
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

const createMarkdownStyles = (isDark: boolean, colors: any) =>
  StyleSheet.create({
    body: {
      color: isDark ? colors.primaryText : '#1a1a1a',
      fontSize: 16,
      lineHeight: 24,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    heading1: {
      fontSize: 28,
      fontWeight: '700',
      color: isDark ? colors.primaryText : '#111',
      marginTop: 20,
      marginBottom: 12,
      paddingHorizontal: 16,
    },
    heading2: {
      fontSize: 22,
      fontWeight: '600',
      color: isDark ? colors.secondaryText : '#222',
      marginTop: 16,
      marginBottom: 8,
      paddingHorizontal: 16,
    },
    heading3: {
      fontSize: 18,
      fontWeight: '600',
      color: isDark ? colors.accentBlue : '#333',
      marginTop: 12,
      marginBottom: 6,
      paddingHorizontal: 16,
    },
    heading4: {
      fontSize: 16,
      fontWeight: '600',
      color: isDark ? colors.accentBlue : '#333',
      marginTop: 10,
      marginBottom: 4,
      paddingHorizontal: 16,
    },
    heading5: {
      fontSize: 15,
      fontWeight: '600',
      color: isDark ? colors.tertiaryText : '#444',
      marginTop: 8,
      marginBottom: 4,
      paddingHorizontal: 16,
    },
    heading6: {
      fontSize: 14,
      fontWeight: '600',
      color: isDark ? colors.tertiaryText : '#555',
      marginTop: 8,
      marginBottom: 4,
      paddingHorizontal: 16,
    },
    paragraph: {
      marginVertical: 4,
      paddingHorizontal: 16,
    },
    code_inline: {
      backgroundColor: isDark ? colors.inlineCodeBg : '#f0f0f0',
      borderRadius: 4,
      paddingVertical: 2,
      paddingHorizontal: 6,
      fontFamily: 'Courier New',
      fontSize: 14,
      color: colors.codeInline || '#d63384',
    },
    fence: {
      backgroundColor: isDark ? '#44475a' : colors.codeBackground,
      borderRadius: 6,
      padding: 12,
      marginVertical: 4,
    },
    code_block: {
      backgroundColor: isDark ? '#44475a' : colors.codeBackground,
      borderRadius: 6,
      padding: 12,
      marginVertical: 4,
      color: colors.code || '#d63384',
    },
    blockquote: {
      borderLeftWidth: 4,
      borderLeftColor: isDark ? colors.blockquoteBorder : '#0969da',
      backgroundColor: isDark ? colors.blockquoteBg : '#f8f9fa',
      paddingVertical: 8,
      paddingHorizontal: 12,
      marginVertical: 8,
      marginHorizontal: 16,
      borderRadius: 4,
    },
    bullet_list: {
      marginVertical: 4,
      paddingHorizontal: 16,
    },
    ordered_list: {
      marginVertical: 4,
      paddingHorizontal: 16,
    },
    list_item: {
      marginVertical: 2,
      paddingLeft: 8,
    },
    table: {
      borderWidth: 1,
      borderColor: isDark ? colors.tableBorder : '#ddd',
      borderRadius: 4,
      marginVertical: 8,
      marginHorizontal: 16,
    },
    th: {
      backgroundColor: isDark ? colors.tableHeaderBg : '#f5f5f5',
      fontWeight: '700',
      padding: 8,
      borderBottomWidth: 1,
      borderBottomColor: isDark ? colors.tableBorder : '#ddd',
    },
    td: {
      padding: 8,
      borderBottomWidth: 1,
      borderBottomColor: isDark ? colors.borderLight : '#eee',
    },
    hr: {
      backgroundColor: isDark ? colors.horizontalRule : '#ddd',
      height: 1,
      marginVertical: 12,
      marginHorizontal: 16,
    },
    image: {
      marginVertical: 8,
      marginHorizontal: 16,
    },
  });

interface MarkdownViewerProps {
  content: string;
}

export default function MarkdownViewer({ content }: MarkdownViewerProps) {
  const { isDark, colors } = useTheme();
  const markdownStyles = createMarkdownStyles(isDark, colors);

  // Select token colors based on theme
  const activeTokenColors = isDark ? darkTokenColors : lightTokenColors;
  const codeBg = isDark ? '#44475a' : colors.codeBackground;

  // Create fence renderer with current theme's token colors and background
  const customFence = createFence(activeTokenColors, codeBg);

  // Outer scroll container ref + a registry mapping heading slug -> Y offset.
  // Headings record their measured Y via onLayout; in-document `#anchor` links
  // look the slug up here and scroll the ScrollView to that offset.
  const scrollViewRef = useRef<ScrollView>(null);
  const headingPositionsRef = useRef<Record<string, number>>({});

  // Build a heading renderer for a given heading level. Wraps the stock heading
  // View in an onLayout that records the heading's Y offset under its slug.
  const makeHeadingRule = useCallback(
    (level: 1 | 2 | 3 | 4 | 5 | 6) =>
      (
        node: any,
        children: React.ReactNode[],
        _parent: any,
        styles: Record<string, any>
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
    []
  );

  const handleLinkPress = useCallback((href: string): boolean => {
    if (href && href.startsWith('#')) {
      const slug = slugify(href.slice(1));
      const y = headingPositionsRef.current[slug];
      if (typeof y === 'number') {
        scrollViewRef.current?.scrollTo({ y: Math.max(y - 8, 0), animated: true });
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
    fence: customFence,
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
      styles: Record<string, any>
    ) => {
      const href: string = node.attributes?.href ?? '';
      return (
        <RNText
          key={node.key}
          testID={`markdown-link-${slugify(href.replace(/^#/, ''))}`}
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
      styles: Record<string, any>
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
