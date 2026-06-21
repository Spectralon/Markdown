/**
 * Color palettes + `ThemeColors` type (V8).
 *
 * Moved VERBATIM from `contexts/ThemeContext.tsx` (lines 6-84): `draculaColors`,
 * `lightColors` and the `ThemeColors` interface. Pure data — no React/RN/Expo
 * imports. The domain `resolveColors` is palette-agnostic (it takes an injected
 * `{ dark, light }` pair); presentation supplies these values via `useTheme`.
 *
 * Values are unchanged so the rendered theme is pixel-identical to current.
 */

// Dracula dark theme colors (https://draculatheme.com/)
export const draculaColors = {
  background: "#282a36",
  surface: "#343746",
  surfaceVariant: "#404559",
  primaryText: "#f8f8f2",
  secondaryText: "#bd97f9",
  tertiaryText: "#6272a4",
  border: "#6272a4",
  borderLight: "#404559",
  accentBlue: "#8be9fd",
  accentGreen: "#50fa7b",
  accentOrange: "#ffb86c",
  accentRed: "#ff5555",
  accentPink: "#ff79c6",
  accentYellow: "#f1fa8c",
  code: "#a6b8ee",
  codeInline: "#ff79c6",
  codeBackground: "#44475a",
  inlineCodeBg: "#44475a",
  tableHeaderBg: "#404559",
  tableBorder: "#6272a4",
  blockquoteBg: "#343746",
  blockquoteBorder: "#bd97f9",
  horizontalRule: "#6272a4",
};

// Light theme colors (clean, modern)
export const lightColors = {
  background: "#ffffff",
  surface: "#f0f2f5",
  surfaceVariant: "#e8eaed",
  primaryText: "#1a1a2e",
  secondaryText: "#6c757d",
  tertiaryText: "#adb5bd",
  border: "#dee2e6",
  borderLight: "#f0f0f0",
  accentBlue: "#0366d6",
  accentGreen: "#1a7f37",
  accentOrange: "#bc4c00",
  accentRed: "#cf222e",
  accentPink: "#bf3989",
  accentYellow: "#9a6700",
  code: "#8d9ba7",
  codeInline: "#d63384",
  codeBackground: "#f6f8fa",
  inlineCodeBg: "#eff1f3",
  tableHeaderBg: "#f6f8fa",
  tableBorder: "#d0d7de",
  blockquoteBg: "#f6f8fa",
  blockquoteBorder: "#0969da",
  horizontalRule: "#d0d7de",
};

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceVariant: string;
  primaryText: string;
  secondaryText: string;
  tertiaryText: string;
  border: string;
  borderLight: string;
  accentBlue: string;
  accentGreen: string;
  accentOrange: string;
  accentRed: string;
  accentPink: string;
  accentYellow: string;
  code: string;
  codeInline: string;
  codeBackground: string;
  inlineCodeBg: string;
  tableHeaderBg: string;
  tableBorder: string;
  blockquoteBg: string;
  blockquoteBorder: string;
  horizontalRule: string;
}

/**
 * The injected palette pair consumed by domain `resolveColors`. `dark` ->
 * dracula, `light` -> light, identical to legacy `resolveColors` branching.
 */
export const themePalettes: { dark: ThemeColors; light: ThemeColors } = {
  dark: draculaColors,
  light: lightColors,
};
