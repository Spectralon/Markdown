/**
 * Prism token color tables (V6 — config data moved out of MarkdownViewer).
 *
 * Maps prism token types -> RN text colors for dark / light themes. Moved
 * VERBATIM from `components/MarkdownViewer.tsx` (`darkTokenColors` /
 * `lightTokenColors`). Pure data — no React/RN/Expo imports. Values unchanged so
 * highlighting is pixel-identical to current.
 */

// Map prism token types to RN text colors (dark theme)
export const darkTokenColors: Record<string, string> = {
  keyword: "#569cd6",
  controlFlow: "#569cd6",
  keywordControl: "#569cd6",
  function: "#dcdcaa",
  functionName: "#dcdcaa",
  string: "#ce9178",
  number: "#b5cea8",
  comment: "#6a9955",
  punctuation: "#d4d4d4",
  operator: "#d4d4d4",
  variable: "#9cdcfe",
  property: "#9cdcfe",
  tag: "#569cd6",
  boolean: "#569cd6",
  constant: "#b5cea8",
  type: "#4ec9b0",
  class: "#4ec9b0",
  variableReference: "#9cdcfe",
  escape: "#ce9178",
  "string.escape": "#ce9178",
};

// Light theme prism token colors (VS Code light)
export const lightTokenColors: Record<string, string> = {
  keyword: "#0000ff",
  controlFlow: "#0000ff",
  keywordControl: "#0000ff",
  function: "#795e26",
  functionName: "#795e26",
  string: "#a31515",
  number: "#098658",
  comment: "#008000",
  punctuation: "#393a34",
  operator: "#d14",
  variable: "#001080",
  property: "#001080",
  tag: "#0000ff",
  boolean: "#0000ff",
  constant: "#098658",
  type: "#267f99",
  class: "#267f99",
  variableReference: "#001080",
  escape: "#a31515",
  "string.escape": "#a31515",
};
