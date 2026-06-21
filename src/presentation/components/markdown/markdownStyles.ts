/**
 * Markdown stylesheet factory (V6 — moved out of MarkdownViewer).
 *
 * `createMarkdownStyles` moved VERBATIM from `components/MarkdownViewer.tsx`.
 * Produces the `react-native-markdown-display` style object from the active
 * theme. Typed against `ThemeColors` (was `any`); all numeric/color values are
 * unchanged so rendering is pixel-identical to current.
 */
import { StyleSheet } from "react-native";

import type { ThemeColors } from "@/presentation/theme/palettes";

export const createMarkdownStyles = (isDark: boolean, colors: ThemeColors) =>
  StyleSheet.create({
    body: {
      color: isDark ? colors.primaryText : "#1a1a1a",
      fontSize: 16,
      lineHeight: 24,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    heading1: {
      fontSize: 28,
      fontWeight: "700",
      color: isDark ? colors.primaryText : "#111",
      marginTop: 20,
      marginBottom: 12,
      paddingHorizontal: 16,
    },
    heading2: {
      fontSize: 22,
      fontWeight: "600",
      color: isDark ? colors.secondaryText : "#222",
      marginTop: 16,
      marginBottom: 8,
      paddingHorizontal: 16,
    },
    heading3: {
      fontSize: 18,
      fontWeight: "600",
      color: isDark ? colors.accentBlue : "#333",
      marginTop: 12,
      marginBottom: 6,
      paddingHorizontal: 16,
    },
    heading4: {
      fontSize: 16,
      fontWeight: "600",
      color: isDark ? colors.accentBlue : "#333",
      marginTop: 10,
      marginBottom: 4,
      paddingHorizontal: 16,
    },
    heading5: {
      fontSize: 15,
      fontWeight: "600",
      color: isDark ? colors.tertiaryText : "#444",
      marginTop: 8,
      marginBottom: 4,
      paddingHorizontal: 16,
    },
    heading6: {
      fontSize: 14,
      fontWeight: "600",
      color: isDark ? colors.tertiaryText : "#555",
      marginTop: 8,
      marginBottom: 4,
      paddingHorizontal: 16,
    },
    paragraph: {
      marginVertical: 4,
      paddingHorizontal: 16,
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
      borderColor: isDark ? colors.tableBorder : "#ddd",
      borderRadius: 4,
      marginVertical: 8,
      marginHorizontal: 16,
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
      marginHorizontal: 16,
    },
    image: {
      marginVertical: 8,
      marginHorizontal: 16,
    },
  });
