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
// Virtualized-rendering segment splitter (pure domain — see the service
// header for the split rules + limitations).
export {
  splitMarkdownSegments,
  buildHeadingSegmentMap,
} from "./services/markdownSegments";
export { replaceEmojiShortcodes, EMOJI_SHORTCODES } from "./services/emoji";
export {
  isMermaidFence,
  getMermaidTheme,
  buildMermaidHtml,
} from "./services/mermaid";
export type { MermaidTheme, BuildMermaidHtmlOptions } from "./services/mermaid";
export {
  renderLatexSvg,
  extractSvgFromContainer,
  parseSvgViewBox,
  computeFormulaSize,
  splitBlockMath,
  createMathBlockRule,
  createMathInlineRule,
  INLINE_HEIGHT_FACTOR,
  DISPLAY_HEIGHT_FACTOR,
} from "./services/latex";
export type {
  LatexRenderResult,
  LatexRenderSuccess,
  LatexRenderFailure,
  SvgViewBox,
  FormulaSize,
  BlockMathSegment,
} from "./services/latex";
export {
  resolveEffectiveScheme,
  resolveColors,
} from "./services/themeResolution";
export type {
  SystemScheme,
  ColorPalettePair,
} from "./services/themeResolution";

// Pinch-zoom math (pinch-zoom feature) — pure, React-free; consumed by
// ZoomableView.tsx (see services/zoom.ts for the coordinate model).
export {
  clampScale,
  focalZoomUpdate,
  boundedTranslate,
  resetTransform,
  compensateForCenterOrigin,
  uncompensateForCenterOrigin,
  ZOOM_MIN_SCALE,
  ZOOM_MAX_SCALE,
} from "./services/zoom";
export type { ZoomTransform, ZoomPoint } from "./services/zoom";

// Scroll-position preservation across viewport dimension changes (rotation).
export { scrollRestoreOffset } from "./services/scrollRestore";

// Raw/inline HTML rendering helpers (ARCHITECTURE.md §11.5) — pure, React-free.
export {
  parseHtmlToNodes,
  parseAndSanitizeHtml,
  isElement,
  isText,
  TAG_ALLOW_LIST,
  TAG_BLOCK_LIST,
  ATTR_ALLOW_LIST,
  sanitizeNode,
  sanitizeNodes,
  sanitizeChildren,
  parseImgAttrs,
  parsePAlign,
  MAX_DIMENSION,
  classifyHref,
  serializeSvg,
  classifySvg,
  classifySvgNode,
  resolveImgSrc,
  isSvgUrl,
  rewriteGithubBlobToRaw,
  svgAspectRatio,
  reassociateDetailsTokens,
} from "./services/html";
export type {
  HtmlNode,
  ElementNode,
  TextNode,
  ImgAttrs,
  Align,
  HrefKind,
  ClassifiedHref,
  ResolvedSrc,
  DetailsToken,
  TokenFactory,
  InlineParser,
} from "./services/html";

// Repository ports
export type { MarkdownRepository } from "./repositories/MarkdownRepository";
export type { ThemeRepository } from "./repositories/ThemeRepository";

// Use-cases
export { LoadMarkdownUseCase } from "./usecases/LoadMarkdownUseCase";
export { ResolveInitialIntentUseCase } from "./usecases/ResolveInitialIntentUseCase";
export { LoadThemeUseCase } from "./usecases/LoadThemeUseCase";
export { ToggleThemeUseCase } from "./usecases/ToggleThemeUseCase";
