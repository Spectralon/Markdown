/**
 * Domain entity representing a loaded markdown document.
 *
 * Pure data shape — no React / React Native / Expo imports. Mirrors the
 * content/fileName pair that the markdown store holds today
 * (see legacy `store/markdownStore.ts`).
 */
export interface MarkdownDocument {
  readonly content: string;
  readonly fileName: string | null;
}
