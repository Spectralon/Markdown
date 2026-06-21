/**
 * Markdown AST helpers.
 *
 * Moved verbatim from `components/MarkdownViewer.tsx` (V6). Pure TS — operates
 * on the `react-native-markdown-display` AST node shape but imports nothing.
 *
 * Recursively collects the plain text of an AST node. Headings hold their text
 * in nested children (text / strong / em nodes), so we walk `children` and
 * concatenate `content` strings. Used together with `slugify` to derive anchor
 * targets, so its output MUST stay identical to the legacy implementation.
 */

/** Minimal structural shape of a markdown-display AST node we read from. */
export interface MarkdownAstNode {
  content?: unknown;
  children?: unknown;
  [key: string]: unknown;
}

export function extractText(node: unknown): string {
  if (!node) return "";
  const n = node as MarkdownAstNode;
  if (typeof n.content === "string" && n.content.length > 0) {
    return n.content;
  }
  if (Array.isArray(n.children)) {
    return n.children.map((child) => extractText(child)).join("");
  }
  return "";
}
