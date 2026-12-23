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
 * Bound a translate of the zoomable canvas with the COVERAGE clamp on BOTH
 * axes: when zoomed, the scaled canvas (`k*V` per axis) must ALWAYS cover the
 * viewport `[0, V]` — no gap may ever open at any edge — and at identity the
 * range collapses to `[0, 0]`, pinning the canvas to the origin:
 *
 *     t in [-(k - 1) * V, 0]   per axis
 *
 * Device history: the horizontal axis got the coverage clamp first (the old
 * margin-based bound `tx <= W - margin` let the document escape the left/right
 * edge). The vertical axis KEPT a margin-based bound `[margin - k*V,
 * V - margin]` — which at k = 1 still allowed a ±(V - margin) shift, so a zoom
 * round-trip (pinch in, pinch out to 1x) could leave ty ≠ 0: the page stayed
 * clipped/offset at the "zoom boundary", one-finger scrolling moved content
 * inside the leftover window, and only a two-finger pan could put the document
 * back (user report + screenshots, 2026-12-23). The margin bound was also
 * conceptually wrong for this architecture: what gets scaled is the FlatList
 * VIEWPORT box (the document height scrolls inside it), not the document
 * height — so "keep a margin strip of content visible" never applied; vertical
 * coverage of the scaled box is the correct invariant.
 *
 * Defensiveness: any non-finite input returns {0, 0}; a degenerate (inverted)
 * range — only possible for a zero/negative viewport — returns its midpoint
 * (which is 0 for a zero viewport).
 */
export function boundedTranslate(
  tx: number,
  ty: number,
  scale: number,
  viewportW: number,
  viewportH: number,
): ZoomPoint {
  const allFinite =
    Number.isFinite(tx) &&
    Number.isFinite(ty) &&
    Number.isFinite(scale) &&
    Number.isFinite(viewportW) &&
    Number.isFinite(viewportH);
  if (!allFinite) return { x: 0, y: 0 };
  const k = clampScale(scale);
  return {
    x: boundCoverage(tx, k, viewportW),
    y: boundCoverage(ty, k, viewportH),
  };
}

/**
 * Clamp one axis of the translate into the coverage range `[-(k - 1)*V, 0]`
 * (see {@link boundedTranslate}). Collapses to `[0, 0]` at k = 1, so identity
 * always pins the canvas to the origin on BOTH axes.
 */
function boundCoverage(t: number, k: number, viewport: number): number {
  const lo = -(k - 1) * viewport;
  const hi = 0;
  if (lo > hi) return (lo + hi) / 2;
  // `=== 0 ? 0` normalizes -0 (which -(1-1)*V produces at k = 1) to +0.
  const clamped = Math.min(hi, Math.max(lo, t));
  return clamped === 0 ? 0 : clamped;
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
