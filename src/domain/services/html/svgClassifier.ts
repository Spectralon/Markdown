/**
 * svgClassifier — serialize an inline `<svg>` subtree back to an XML string and
 * decide whether `react-native-svg`'s `SvgXml` can render it natively, or
 * whether we must fall back to a WebView (ARCHITECTURE.md §11.4 / §11.5, C9).
 *
 * PURE: no React / RN / react-native-svg imports, so it's unit-testable with no
 * native modules. The decision (`classifySvg`) is what `HtmlSvg.tsx` consumes.
 *
 * Unit-tested in `svgClassifier.test.ts`.
 */
import type { ElementNode, HtmlNode } from "./htmlNodes";
import { isElement } from "./htmlNodes";

/** Void SVG elements that must serialize self-closing (no children/close tag). */
const VOID_SVG_TAGS = new Set([
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "stop",
  "use",
  "image",
]);

/** Escape text content for safe XML embedding. */
function escapeXmlText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Escape an attribute value for safe XML embedding. */
function escapeXmlAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

/**
 * htmlparser2 lowercases attribute names (`lowerCaseAttributeNames:true`), but
 * `react-native-svg`'s `SvgXml` (and SVG/XML in general) is case-sensitive for
 * several camelCase attributes. Restore the canonical SVG spelling on output so
 * `viewBox`, `preserveAspectRatio`, gradient transforms, etc. render correctly.
 */
const SVG_CAMEL_ATTRS: Record<string, string> = {
  viewbox: "viewBox",
  preserveaspectratio: "preserveAspectRatio",
  patterncontentunits: "patternContentUnits",
  patternunits: "patternUnits",
  patterntransform: "patternTransform",
  gradienttransform: "gradientTransform",
  gradientunits: "gradientUnits",
  clippathunits: "clipPathUnits",
  maskcontentunits: "maskContentUnits",
  maskunits: "maskUnits",
  spreadmethod: "spreadMethod",
  stopcolor: "stop-color",
  stopopacity: "stop-opacity",
  startoffset: "startOffset",
  textlength: "textLength",
  lengthadjust: "lengthAdjust",
  basefrequency: "baseFrequency",
  numoctaves: "numOctaves",
  stitchtiles: "stitchTiles",
  stddeviation: "stdDeviation",
  surfacescale: "surfaceScale",
  specularconstant: "specularConstant",
  specularexponent: "specularExponent",
  diffuseconstant: "diffuseConstant",
  kernelmatrix: "kernelMatrix",
  kernelunitlength: "kernelUnitLength",
  refx: "refX",
  refy: "refY",
  markerwidth: "markerWidth",
  markerheight: "markerHeight",
  markerunits: "markerUnits",
  attributename: "attributeName",
  attributetype: "attributeType",
  calcmode: "calcMode",
  keytimes: "keyTimes",
  keysplines: "keySplines",
  repeatcount: "repeatCount",
  repeatdur: "repeatDur",
  xchannelselector: "xChannelSelector",
  ychannelselector: "yChannelSelector",
  edgemode: "edgeMode",
  tablevalues: "tableValues",
};

/** Map a (lowercased) attribute name back to its canonical SVG spelling. */
function canonicalSvgAttrName(name: string): string {
  return SVG_CAMEL_ATTRS[name] ?? name;
}

function serializeNode(node: HtmlNode): string {
  if (node.type === "text") return escapeXmlText(node.value);

  const tag = node.tag;
  const attrPairs = Object.entries(node.attrs)
    .map(([k, v]) => `${canonicalSvgAttrName(k)}="${escapeXmlAttr(v)}"`)
    .join(" ");
  const open = attrPairs.length > 0 ? `<${tag} ${attrPairs}` : `<${tag}`;

  if (node.children.length === 0 && VOID_SVG_TAGS.has(tag)) {
    return `${open}/>`;
  }
  const inner = node.children.map(serializeNode).join("");
  return `${open}>${inner}</${tag}>`;
}

/**
 * Serialize an `<svg>` ElementNode (and its subtree) back to an XML string
 * suitable for `<SvgXml xml={...} />`.
 */
export function serializeSvg(node: ElementNode): string {
  return serializeNode(node);
}

/**
 * Markup `SvgXml` (react-native-svg) cannot render reliably and that must go to
 * the WebView fallback (§11.4): embedded HTML (`<foreignObject>`), CSS `<style>`
 * blocks, scripts, and external image refs.
 */
const WEBVIEW_ONLY_PATTERN = /<\s*(foreignObject|style|script|image)\b/i;

/**
 * Decide the render strategy for a serialized SVG string.
 * `'native'` → `SvgXml`; `'webview'` → WebView fallback.
 */
export function classifySvg(xml: string): "native" | "webview" {
  if (typeof xml !== "string" || xml.length === 0) return "webview";
  if (WEBVIEW_ONLY_PATTERN.test(xml)) return "webview";
  return "native";
}

/** Convenience: classify directly from an `<svg>` node. */
export function classifySvgNode(node: ElementNode): "native" | "webview" {
  if (!isElement(node) || node.tag !== "svg") return "webview";
  return classifySvg(serializeSvg(node));
}
