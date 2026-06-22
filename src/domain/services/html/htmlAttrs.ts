/**
 * htmlAttrs — typed, validated attribute extraction for the HTML renderer
 * (ARCHITECTURE.md §11.5 / §11.9). PURE: no React / RN imports.
 *
 * - `parseImgAttrs`: src/alt/width/height/align with numeric clamping to a sane
 *   max (prevents layout-bomb dimensions, §11.9).
 * - `parsePAlign`: `<p align>`/`<div align>` → enum, default `left`.
 *
 * Unit-tested in `htmlAttrs.test.ts`.
 */

/** Hard cap on image dimensions to defeat layout bombs (§11.9). */
export const MAX_DIMENSION = 4096;

export type Align = "left" | "center" | "right";

export interface ImgAttrs {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  align?: Align;
}

/** Parse a numeric attribute (`"150"`, `"150px"`) → clamped positive integer or undefined. */
function parseDimension(raw: string | undefined): number | undefined {
  if (typeof raw !== "string") return undefined;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i.exec(raw);
  if (!m) return undefined;
  const n = Math.floor(Number(m[1]));
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.min(n, MAX_DIMENSION);
}

/** Normalize an `align` attribute to the `Align` enum (default `left`). */
export function parsePAlign(attrs: Record<string, string>): Align {
  const raw = (attrs.align ?? "").trim().toLowerCase();
  if (raw === "center" || raw === "middle") return "center";
  if (raw === "right") return "right";
  return "left";
}

/** Extract validated `<img>` attributes (§11.9 allow-list). */
export function parseImgAttrs(attrs: Record<string, string>): ImgAttrs {
  const alignRaw = (attrs.align ?? "").trim().toLowerCase();
  let align: Align | undefined;
  if (alignRaw === "center" || alignRaw === "middle") align = "center";
  else if (alignRaw === "right") align = "right";
  else if (alignRaw === "left") align = "left";

  return {
    src: (attrs.src ?? "").trim(),
    alt: attrs.alt ?? "",
    width: parseDimension(attrs.width),
    height: parseDimension(attrs.height),
    align,
  };
}
