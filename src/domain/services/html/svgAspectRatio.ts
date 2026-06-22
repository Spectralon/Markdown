/**
 * svgAspectRatio — pure helper that derives an SVG's intrinsic aspect ratio
 * (width / height) from its serialized XML.
 *
 * Native badge-row fix: `react-native-svg`'s `SvgUri`/`SvgXml` size the rendered
 * SVG to the explicit `width`×`height` props of the wrapping box — they do NOT
 * auto-derive a missing dimension from the SVG's intrinsic aspect ratio the way
 * a browser `<img>` does. shields.io / GitHub status badges carry NO usable
 * width/height in the markdown, so the native code previously fell back to a
 * fixed 200×150 box (giant, non-uniform, non-wrapping). To render every badge at
 * a UNIFORM 20px height with a PROPORTIONAL width we must compute the aspect
 * ratio ourselves and feed `height=20`, `width=20*aspect` to `SvgXml`.
 *
 * Resolution order (mirrors how a browser sizes an SVG):
 *   1. explicit numeric `width` + `height` attrs on the root `<svg>` → w/h;
 *   2. otherwise the `viewBox` (`min-x min-y width height`) → vbW/vbH;
 *   3. otherwise undefined (caller keeps its own fallback).
 *
 * Pure + React-free (lives in the domain layer) so it is unit-testable without a
 * renderer. Returns `undefined` when no ratio can be determined (never throws).
 */

/** Parse `width`/`height`/`viewBox` from a root `<svg>` tag in an XML string. */
function readSvgRootAttrs(xml: string): {
  width?: number;
  height?: number;
  viewBox?: string;
} {
  // Match the opening <svg ...> tag (first occurrence). `[^>]*` is safe here:
  // attribute values in well-formed SVG don't contain a raw `>`.
  const open = /<svg\b([^>]*)>/i.exec(xml);
  if (!open) return {};
  const attrs = open[1];

  const num = (name: string): number | undefined => {
    const m = new RegExp(
      `\\b${name}\\s*=\\s*["']\\s*([\\d.]+)\\s*(?:px)?\\s*["']`,
      "i",
    ).exec(attrs);
    if (!m) return undefined;
    const n = Number(m[1]);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  const vbMatch = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(attrs);

  return {
    width: num("width"),
    height: num("height"),
    viewBox: vbMatch ? vbMatch[1].trim() : undefined,
  };
}

/**
 * Compute an SVG's aspect ratio (width / height) from its serialized XML.
 * Returns `undefined` when neither explicit width+height nor a parseable
 * viewBox is present.
 */
export function svgAspectRatio(
  xml: string | null | undefined,
): number | undefined {
  if (typeof xml !== "string" || xml.length === 0) return undefined;

  const { width, height, viewBox } = readSvgRootAttrs(xml);

  // 1) Explicit numeric width + height win (the browser's first choice).
  if (width != null && height != null) {
    return width / height;
  }

  // 2) viewBox = "min-x min-y width height" → use its width/height.
  if (viewBox) {
    const parts = viewBox.split(/[\s,]+/).map(Number);
    if (parts.length === 4) {
      const vbW = parts[2];
      const vbH = parts[3];
      if (Number.isFinite(vbW) && Number.isFinite(vbH) && vbW > 0 && vbH > 0) {
        return vbW / vbH;
      }
    }
  }

  return undefined;
}
