/**
 * html services barrel (ARCHITECTURE.md §11.5). Re-exports the pure, React-free
 * HTML helpers. Consumed by the presentation `HtmlRenderer` and the domain
 * barrel `@/domain`.
 */
import { parseHtmlToNodes } from "./htmlNodes";
import { sanitizeNodes } from "./htmlSanitize";
import type { HtmlNode } from "./htmlNodes";

export { parseHtmlToNodes, isElement, isText } from "./htmlNodes";
export type { HtmlNode, ElementNode, TextNode } from "./htmlNodes";

export {
  TAG_ALLOW_LIST,
  TAG_BLOCK_LIST,
  ATTR_ALLOW_LIST,
  sanitizeNode,
  sanitizeNodes,
  sanitizeChildren,
} from "./htmlSanitize";

export { parseImgAttrs, parsePAlign, MAX_DIMENSION } from "./htmlAttrs";
export type { ImgAttrs, Align } from "./htmlAttrs";

export { classifyHref } from "./hrefClassifier";
export type { HrefKind, ClassifiedHref } from "./hrefClassifier";

export { serializeSvg, classifySvg, classifySvgNode } from "./svgClassifier";

export { resolveImgSrc } from "./srcResolver";
export type { ResolvedSrc } from "./srcResolver";

export { isSvgUrl } from "./isSvgUrl";
export { rewriteGithubBlobToRaw } from "./githubRawUrl";
export { svgAspectRatio } from "./svgAspectRatio";

export { reassociateDetailsTokens } from "./detailsTokens";
export type { DetailsToken, TokenFactory, InlineParser } from "./detailsTokens";

/**
 * Convenience: parse a raw HTML fragment and apply the §11.9 allow-list in one
 * call. This is the single entry point the renderer rules use.
 */
export function parseAndSanitizeHtml(raw: string): HtmlNode[] {
  return sanitizeNodes(parseHtmlToNodes(raw));
}
