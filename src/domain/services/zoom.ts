/**
 * zoom — pure domain math for the document viewer's pinch zoom
 * (pinch-zoom feature; consumed by `ZoomableView.tsx`).
 *
 * COORDINATE MODEL (verified against the installed RN 0.85.3 / RNGH 3.0.1
 * sources — see report.md):
 *   - The zoomable canvas maps a content point `q` (view-local px) to the
 *     screen as `screen = scale * q + translate` — the DOMAIN model (scaling
 *     around the top-left, translate in unscaled screen px). The component
 *     renders it ORIGIN-INDEPENDENTLY: an OUTER view translates by the
 *     compensated translate around an INNER view that scales around its
 *     DEFAULT CENTER origin (`compensateForCenterOrigin` bridges the two —
 *     relying on `transformOrigin: "left top"` alone was device-unreliable).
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
 * {@link boundedTranslate} on the VERTICAL axis. Chosen so a zoomed canvas
 * can never be flung fully off-screen (the content always keeps a grabbable
 * strip) while remaining small enough to feel like free panning on every
 * realistic viewport. The HORIZONTAL axis has no margin bound — it uses the
 * coverage clamp instead (see {@link boundedTranslate}).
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
 * Bound a translate of the zoomable canvas.
 *
 * HORIZONTAL (coverage clamp — device-tested fix): when zoomed the scaled
 * canvas (width `k*W`) must ALWAYS cover the viewport `[0, W]` — no gap may
 * ever open at the left or right edge. That is exactly
 *
 *     tx in [-(k - 1) * W, 0]
 *
 * which collapses to `[0, 0]` at k = 1, forcing tx = 0 at identity. (The old
 * margin-based horizontal bound `tx <= W - margin` allowed a margin-sized gap
 * at one edge — the "document escapes the left/right edge" bug.)
 *
 * VERTICAL (margin bound — unchanged): at least `margin` px of content must
 * remain visible. The scaled content spans `[t, t + k*V]` while the viewport
 * is `[0, V]`; requiring overlap >= `margin` (and `k >= 1`) yields
 *
 *     ty in [margin - k*V,  V - margin]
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
    x: boundHorizontal(tx, k, viewportW),
    y: boundAxis(ty, k, viewportH, margin),
  };
}

/**
 * Clamp one axis of the translate into the horizontal coverage range
 * `[-(k - 1)*V, 0]` (see {@link boundedTranslate}).
 */
function boundHorizontal(t: number, k: number, viewport: number): number {
  const lo = -(k - 1) * viewport;
  const hi = 0;
  if (lo > hi) return (lo + hi) / 2;
  // `=== 0 ? 0` normalizes -0 (which -(1-1)*V produces at k = 1) to +0.
  const clamped = Math.min(hi, Math.max(lo, t));
  return clamped === 0 ? 0 : clamped;
}

/** Clamp one axis of the translate into `[margin - k*V, V - margin]`. */
function boundAxis(t: number, k: number, viewport: number, margin: number): number {
  const lo = margin - k * viewport;
  const hi = viewport - margin;
  if (lo > hi) return (lo + hi) / 2;
  return Math.min(hi, Math.max(lo, t));
}

/**
 * Center-origin compensation for the nested zoom composition (device-tested
 * fix: do NOT rely on `transformOrigin: "left top"` being honored on Android).
 *
 * The component renders the canvas as an OUTER view translating by `t` around
 * an INNER view that scales around its DEFAULT CENTER origin `c` (translate is
 * origin-independent; center-origin scale is stable). That composition maps a
 * content point `q` to
 *
 *     screen(q) = c + k*(q - c) + t = k*q + (t - c*(k - 1))
 *
 * To make the rendered canvas follow the domain model `screen = k*q + tx`
 * (which `focalZoomUpdate`/`boundedTranslate` produce), the outer translate
 * must be compensated:
 *
 *     t = tx + c*(k - 1)      (per axis)
 *
 * {@link uncompensateForCenterOrigin} is the exact inverse (round-trip tested).
 * Non-finite inputs pass through unchanged per axis so a NaN can never reach
 * the native driver from this function.
 */
export function compensateForCenterOrigin(
  tx: number,
  ty: number,
  scale: number,
  centerX: number,
  centerY: number,
): ZoomPoint {
  const kMinus1 = Number.isFinite(scale) ? scale - 1 : 0;
  return {
    x: Number.isFinite(tx) && Number.isFinite(centerX) ? tx + centerX * kMinus1 : tx,
    y: Number.isFinite(ty) && Number.isFinite(centerY) ? ty + centerY * kMinus1 : ty,
  };
}

/** Exact inverse of {@link compensateForCenterOrigin}: `t = x - c*(k - 1)`. */
export function uncompensateForCenterOrigin(
  x: number,
  y: number,
  scale: number,
  centerX: number,
  centerY: number,
): ZoomPoint {
  const kMinus1 = Number.isFinite(scale) ? scale - 1 : 0;
  return {
    x: Number.isFinite(x) && Number.isFinite(centerX) ? x - centerX * kMinus1 : x,
    y: Number.isFinite(y) && Number.isFinite(centerY) ? y - centerY * kMinus1 : y,
  };
}
