import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import Markdown, { renderRules } from 'react-native-markdown-display';
import { Highlight, themes } from 'prism-react-renderer';

// Map prism token types to RN text colors (dark theme)
const tokenColors: Record<string, string> = {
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

const defaultColor = '#d4d4d4';

// Custom fence (code block with language) renderer with prism syntax highlighting
const fence = (
  node: any,
  children: React.ReactNode[],
  _parent: any,
  styles: Record<string, any>
) => {
  const lang = node.attributes?.language || 'text';
  const code = node.children?.map((c: any) => c.content).join('\n') || '';

  return (
    <Highlight key={node.key} code={code} language={lang} theme={themes.vsDark}>
      {({ tokens, getLineProps, getTokenProps }) => (
        <View
          style={[
            styles.fence as any,
            styles.code_block as any,
            { padding: 12, borderRadius: 6, backgroundColor: '#1e1e1e', marginVertical: 4 },
          ]}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View>
              {tokens.map((line: any[], i: number) => (
                <Text key={i} {...getLineProps({ line })} style={{ flexDirection: 'row', paddingHorizontal: 4, minHeight: 20 }}>
                  {line.map((token: any, key: number) => {
                    const props = getTokenProps({ token });
                    const type = (props.className || '').split(' ').pop() || '';
                    const color = tokenColors[type] || defaultColor;
                    return (
                      <Text key={key} style={{ color }}>
                        {token.content}
                      </Text>
                    );
                  })}
                </Text>
              ))}
            </View>
          </ScrollView>
        </View>
      )}
    </Highlight>
  );
};

// Custom inline code renderer with light background
const customRenderRules = {
  ...renderRules,
  fence,
  code_inline: (
    node: any,
    children: React.ReactNode[],
    _parent: any,
    styles: Record<string, any>
  ) => (
    <Text key={node.key} style={styles.code_inline as any}>
      {children}
    </Text>
  ),
};

const createMarkdownStyles = () =>
  StyleSheet.create({
    body: {
      color: '#1a1a1a',
      fontSize: 16,
      lineHeight: 24,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    heading1: {
      fontSize: 28,
      fontWeight: '700',
      color: '#111',
      marginTop: 20,
      marginBottom: 12,
      paddingHorizontal: 16,
    },
    heading2: {
      fontSize: 22,
      fontWeight: '600',
      color: '#222',
      marginTop: 16,
      marginBottom: 8,
      paddingHorizontal: 16,
    },
    heading3: {
      fontSize: 18,
      fontWeight: '600',
      color: '#333',
      marginTop: 12,
      marginBottom: 6,
      paddingHorizontal: 16,
    },
    heading4: {
      fontSize: 16,
      fontWeight: '600',
      color: '#333',
      marginTop: 10,
      marginBottom: 4,
      paddingHorizontal: 16,
    },
    heading5: {
      fontSize: 15,
      fontWeight: '600',
      color: '#444',
      marginTop: 8,
      marginBottom: 4,
      paddingHorizontal: 16,
    },
    heading6: {
      fontSize: 14,
      fontWeight: '600',
      color: '#555',
      marginTop: 8,
      marginBottom: 4,
      paddingHorizontal: 16,
    },
    paragraph: {
      marginVertical: 4,
      paddingHorizontal: 16,
    },
    code_inline: {
      backgroundColor: '#f0f0f0',
      borderRadius: 4,
      paddingVertical: 2,
      paddingHorizontal: 6,
      fontFamily: 'Courier New',
      fontSize: 14,
      color: '#d63384',
    },
    fence: {
      backgroundColor: '#1e1e1e',
      borderRadius: 6,
      padding: 12,
      marginVertical: 4,
    },
    code_block: {
      backgroundColor: '#1e1e1e',
      borderRadius: 6,
      padding: 12,
      marginVertical: 4,
    },
    blockquote: {
      borderLeftWidth: 4,
      borderLeftColor: '#007AFF',
      backgroundColor: '#f8f9fa',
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
      borderColor: '#ddd',
      borderRadius: 4,
      marginVertical: 8,
      marginHorizontal: 16,
    },
    th: {
      backgroundColor: '#f5f5f5',
      fontWeight: '700',
      padding: 8,
      borderBottomWidth: 1,
      borderBottomColor: '#ddd',
    },
    td: {
      padding: 8,
      borderBottomWidth: 1,
      borderBottomColor: '#eee',
    },
    hr: {
      height: 1,
      backgroundColor: '#ddd',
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
  const colorScheme = useColorScheme();
  const markdownStyles = createMarkdownStyles();

  return (
    <ScrollView
      testID="markdown-viewer"
      style={{ flex: 1, backgroundColor: colorScheme === 'dark' ? '#0d1117' : '#ffffff' }}
      contentContainerStyle={{ paddingBottom: 32 }}
    >
      <Markdown
        rules={customRenderRules}
        style={markdownStyles}
        mergeStyle={true}
      >
        {content}
      </Markdown>
    </ScrollView>
  );
}
