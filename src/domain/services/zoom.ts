/**
 * zoom — pure domain math for the document viewer's pinch zoom
 * (pinch-zoom feature; consumed by `ZoomableView.tsx`).
 *
 * COORDINATE MODEL (verified against the installed RN 0.85.3 / RNGH 3.0.1
 * sources — see report.md):
 *   - The zoomable canvas maps a content point `q` (view-local px) to the
 *     screen as `screen = scale * q + translate`, i.e. scaling around the
 *     TOP-LEFT corner with the translate expressed in unscaled screen px.
 *     The component pins `transformOrigin: "left top"` on the animated view
 *     so RN renders exactly this mapping on Android (RN decomposes the
 *     transform matrix into setScaleX/setTranslationX; the origin wrapping
 *     in `TransformHelper` then cancels out, leaving scale-around-top-left).
 *   - RNGH pinch `focalX/focalY` and pan `translationX/Y` arrive in that same
 *     screen space (RN applies transforms via view properties, NOT
 *     `View.setMatrix`, so RNGH's orchestrator never inverse-transforms the
 *     event coordinates through the live gesture transform).
 *
 * All functions are pure (no React/RN imports) and defensive about
 * non-finite inputs — a NaN translate must never reach the native driver.
 * Unit-tested in `zoom.test.ts`.
 */

/** Minimum allowed zoom scale (identity). */
export const ZOOM_MIN_SCALE = 1;
/** Maximum allowed zoom scale. */
export const ZOOM_MAX_SCALE = 4;
/**
 * Default "at least this many px of content stay visible" edge margin used by
 * {@link boundedTranslate}. Chosen so a zoomed canvas can never be flung fully
 * off-screen (the content always keeps a grabbable strip) while remaining
 * small enough to feel like free panning on every realistic viewport.
 */
export const ZOOM_DEFAULT_EDGE_MARGIN = 48;

/** A scale + 2-D translate — the viewer canvas transform. */
export interface ZoomTransform {
  scale: number;
  tx: number;
  ty: number;
}

/** A 2-D point (screen px in the zoom coordinate model). */
export interface ZoomPoint {
  x: number;
  y: number;
}

/**
 * Clamp a scale into [ZOOM_MIN_SCALE, ZOOM_MAX_SCALE]. NaN maps to the
 * minimum (identity) — the safest possible value for the native driver;
 * ±Infinity clamp naturally to the respective bound.
 */
export function clampScale(scale: number): number {
  if (Number.isNaN(scale)) return ZOOM_MIN_SCALE;
  return Math.min(ZOOM_MAX_SCALE, Math.max(ZOOM_MIN_SCALE, scale));
}

/** The identity transform (scale 1, no translate). */
export function resetTransform(): ZoomTransform {
  return { scale: 1, tx: 0, ty: 0 };
}

/**
 * Focal ("pinch-centroid") zoom update: return the transform for `newScale`
 * (clamped) such that the content point currently under `centroid` stays
 * exactly under `centroid` after the change.
 *
 * Derivation (coordinate model above): the content point under the centroid
 * is `q = (c - t0) / k0`; requiring `k1 * q + t1 = c` gives
 *
 *     t1 = c - (c - t0) * (k1 / k0)
 *
 * applied per axis. `base` must be the transform captured when the pinch
 * gesture began (callers keep it fixed for the whole gesture so repeated
 * updates stay incremental and drift-free). Non-finite results fall back to
 * the base translate.
 */
export function focalZoomUpdate(
  base: ZoomTransform,
  centroid: ZoomPoint,
  newScale: number,
): ZoomTransform {
  const k1 = clampScale(newScale);
  const k0 = Number.isFinite(base.scale) && base.scale > 0 ? base.scale : 1;
  const ratio = k1 / k0;
  const tx = centroid.x - (centroid.x - base.tx) * ratio;
  const ty = centroid.y - (centroid.y - base.ty) * ratio;
  return {
    scale: k1,
    tx: Number.isFinite(tx) ? tx : base.tx,
    ty: Number.isFinite(ty) ? ty : base.ty,
  };
}

/**
 * Bound a translate so the scaled canvas can never be flung fully off-screen:
 * at least `margin` px of content must remain visible on every edge the pan
 * could push it away from.
 *
 * BOUND FORMULA (per axis, viewport size `V`, scale `k`, translate `t`): the
 * scaled content spans `[t, t + k*V]` while the viewport is `[0, V]`; the
 * overlap is `min(t + k*V, V) - max(t, 0)`. Requiring overlap >= `margin`
 * (and `k >= 1`, i.e. the content is never smaller than the viewport) yields
 *
 *     t in [margin - k*V,  V - margin]
 *
 * — at the upper bound only the right/bottom `margin`-sized strip is visible,
 * at the lower bound only the left/top strip. At identity (k = 1) the range
 * contains 0, so an unzoomed document's translate is never disturbed.
 *
 * Defensiveness: any non-finite input returns {0, 0}; a degenerate (inverted)
 * range — possible only when `margin` is huge or the viewport is 0 — returns
 * its midpoint (which is 0 for a zero viewport).
 */
export function boundedTranslate(
  tx: number,
  ty: number,
  scale: number,
  viewportW: number,
  viewportH: number,
  margin: number = ZOOM_DEFAULT_EDGE_MARGIN,
): ZoomPoint {
  const allFinite =
    Number.isFinite(tx) &&
    Number.isFinite(ty) &&
    Number.isFinite(scale) &&
    Number.isFinite(viewportW) &&
    Number.isFinite(viewportH) &&
    Number.isFinite(margin);
  if (!allFinite) return { x: 0, y: 0 };
  const k = clampScale(scale);
  return {
    x: boundAxis(tx, k, viewportW, margin),
    y: boundAxis(ty, k, viewportH, margin),
  };
}

/** Clamp one axis of the translate into `[margin - k*V, V - margin]`. */
function boundAxis(t: number, k: number, viewport: number, margin: number): number {
  const lo = margin - k * viewport;
  const hi = viewport - margin;
  if (lo > hi) return (lo + hi) / 2;
  return Math.min(hi, Math.max(lo, t));
}