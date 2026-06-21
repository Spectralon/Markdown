/**
 * Domain layer barrel.
 *
 * Pure TS public surface of the domain. No React / React Native / Expo imports
 * transitively reachable from here. Consumers (presentation/data/app) import
 * from `@/domain`.
 */

// Entities
export type { MarkdownDocument } from "./entities/MarkdownDocument";
export type { OpenFileRequest } from "./entities/OpenFileRequest";

// Value objects
export { THEME_MODES, nextMode } from "./value-objects/ThemeMode";
export type { ThemeMode } from "./value-objects/ThemeMode";
export { slugify } from "./value-objects/HeadingSlug";

// Services
export { extractText } from "./services/markdownAst";
export type { MarkdownAstNode } from "./services/markdownAst";
export {
  isMermaidFence,
  getMermaidTheme,
  buildMermaidHtml,
} from "./services/mermaid";
export type { MermaidTheme, BuildMermaidHtmlOptions } from "./services/mermaid";
export {
  resolveEffectiveScheme,
  resolveColors,
} from "./services/themeResolution";
export type {
  SystemScheme,
  ColorPalettePair,
} from "./services/themeResolution";

// Repository ports
export type { MarkdownRepository } from "./repositories/MarkdownRepository";
export type { ThemeRepository } from "./repositories/ThemeRepository";

// Use-cases
export { LoadMarkdownUseCase } from "./usecases/LoadMarkdownUseCase";
export { ResolveInitialIntentUseCase } from "./usecases/ResolveInitialIntentUseCase";
export { LoadThemeUseCase } from "./usecases/LoadThemeUseCase";
export { ToggleThemeUseCase } from "./usecases/ToggleThemeUseCase";
