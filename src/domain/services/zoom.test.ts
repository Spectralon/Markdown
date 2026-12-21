/**
 * Unit tests for the pinch-zoom domain math (pinch-zoom feature).
 *
 * Coordinate model under test (see `zoom.ts`): the zoomable canvas maps a
 * content point `q` to the screen as `screen = scale * q + translate` (scale
 * around the top-left, translate in screen px — the component pins
 * `transformOrigin: "left top"` so RN renders exactly this). Gesture focal
 * points arrive in the same screen space.
 */
import { describe, it, expect } from "@jest/globals";
import {
  boundedTranslate,
  clampScale,
  focalZoomUpdate,
  resetTransform,
  ZOOM_DEFAULT_EDGE_MARGIN,
  ZOOM_MAX_SCALE,
  ZOOM_MIN_SCALE,
} from "@/domain";

describe("clampScale", () => {
  it("clamps values below the minimum up to 1", () => {
    expect(clampScale(0)).toBe(ZOOM_MIN_SCALE);
    expect(clampScale(-3.5)).toBe(ZOOM_MIN_SCALE);
    expect(clampScale(0.4)).toBe(ZOOM_MIN_SCALE);
  });

  it("clamps values above the maximum down to 4", () => {
    expect(clampScale(4.1)).toBe(ZOOM_MAX_SCALE);
    expect(clampScale(99)).toBe(ZOOM_MAX_SCALE);
    expect(clampScale(Number.POSITIVE_INFINITY)).toBe(ZOOM_MAX_SCALE);
  });

  it("passes values inside [1, 4] through unchanged", () => {
    expect(clampScale(1)).toBe(1);
    expect(clampScale(2.5)).toBe(2.5);
    expect(clampScale(4)).toBe(4);
  });

  it("maps NaN to the safe minimum (identity)", () => {
    expect(clampScale(Number.NaN)).toBe(ZOOM_MIN_SCALE);
    expect(clampScale(Number.NEGATIVE_INFINITY)).toBe(ZOOM_MIN_SCALE);
  });
});

describe("focalZoomUpdate", () => {
  /** Screen position of content point q under transform (k, t): k*q + t. */
  const screenPos = (q: { x: number; y: number }, k: number, t: { x: number; y: number }) => ({
    x: k * q.x + t.x,
    y: k * q.y + t.y,
  });

  it("keeps the content point under the centroid fixed (identity base)", () => {
    const centroid = { x: 300, y: 400 };
    const base = { scale: 1, tx: 0, ty: 0 };
    const newScale = 2;

    const result = focalZoomUpdate(base, centroid, newScale);

    expect(result.scale).toBe(2);
    // Content point under the centroid before the zoom: q = (c - t0) / k0 = c.
    const q = { x: centroid.x, y: centroid.y };
    const after = screenPos(q, result.scale, { x: result.tx, y: result.ty });
    expect(after.x).toBeCloseTo(centroid.x);
    expect(after.y).toBeCloseTo(centroid.y);
    // Closed form: t1 = c - (c - t0) * (k1 / k0) = c - c * 2 = -c.
    expect(result.tx).toBeCloseTo(-centroid.x);
    expect(result.ty).toBeCloseTo(-centroid.y);
  });

  it("keeps the content point under the centroid fixed (zoomed base)", () => {
    const base = { scale: 2.5, tx: -120.5, ty: -60.25 };
    const centroid = { x: 200, y: 150 };
    const newScale = 3.2;

    const result = focalZoomUpdate(base, centroid, newScale);

    expect(result.scale).toBeCloseTo(3.2);
    // The content point currently under the centroid: q = (c - t0) / k0.
    const q = {
      x: (centroid.x - base.tx) / base.scale,
      y: (centroid.y - base.ty) / base.scale,
    };
    const after = screenPos(q, result.scale, { x: result.tx, y: result.ty });
    expect(after.x).toBeCloseTo(centroid.x);
    expect(after.y).toBeCloseTo(centroid.y);
  });

  it("preserves the fixed point across a zoom-OUT as well", () => {
    const base = { scale: 4, tx: -300, ty: -500 };
    const centroid = { x: 100, y: 700 };

    const result = focalZoomUpdate(base, centroid, 1.5);

    const q = {
      x: (centroid.x - base.tx) / base.scale,
      y: (centroid.y - base.ty) / base.scale,
    };
    const after = screenPos(q, result.scale, { x: result.tx, y: result.ty });
    expect(after.x).toBeCloseTo(centroid.x);
    expect(after.y).toBeCloseTo(centroid.y);
  });

  it("is a no-op when the scale does not change", () => {
    const base = { scale: 2, tx: -10, ty: -5 };
    const centroid = { x: 123, y: 456 };

    const result = focalZoomUpdate(base, centroid, 2);

    expect(result).toEqual(base);
  });

  it("clamps the target scale into [1, 4]", () => {
    const base = { scale: 1, tx: 0, ty: 0 };
    const centroid = { x: 10, y: 10 };

    expect(focalZoomUpdate(base, centroid, 10).scale).toBe(ZOOM_MAX_SCALE);
    expect(focalZoomUpdate(base, centroid, 0.2).scale).toBe(ZOOM_MIN_SCALE);
  });

  it("is defensive: non-finite centroid keeps the base translate", () => {
    const base = { scale: 2, tx: -10, ty: -5 };
    // Per-axis fallback: a non-finite axis result reverts to base.tx/ty.
    const result = focalZoomUpdate(base, { x: Number.NaN, y: Number.NaN }, 3);
    expect(result.scale).toBe(3);
    expect(result.tx).toBe(base.tx);
    expect(result.ty).toBe(base.ty);
    // A finite axis still computes normally (y: 0 - (0 - -5) * 1.5 = -7.5).
    const mixed = focalZoomUpdate(base, { x: Number.NaN, y: 0 }, 3);
    expect(mixed.tx).toBe(base.tx);
    expect(mixed.ty).toBeCloseTo(-7.5);
  });

  it("is defensive: non-finite newScale clamps to the minimum", () => {
    const result = focalZoomUpdate(
      { scale: 1, tx: 0, ty: 0 },
      { x: 0, y: 0 },
      Number.NaN,
    );
    expect(result.scale).toBe(ZOOM_MIN_SCALE);
  });
});

describe("boundedTranslate", () => {
  const W = 400;
  const H = 800;
  const MARGIN = 50;

  it("leaves the zoomed-out identity untouched", () => {
    expect(boundedTranslate(0, 0, 1, W, H, MARGIN)).toEqual({ x: 0, y: 0 });
  });

  it("keeps any in-range translate untouched", () => {
    // k=2: allowed x range is [MARGIN - 2W, W - MARGIN] = [-750, 350].
    expect(boundedTranslate(100, -200, 2, W, H, MARGIN)).toEqual({
      x: 100,
      y: -200,
    });
  });

  it("clamps an over-pan to the right/bottom margin strip", () => {
    const result = boundedTranslate(10000, 10000, 1, W, H, MARGIN);
    // Visible strip on the far edge is exactly `MARGIN` wide:
    // content left edge pinned to W - MARGIN.
    expect(result.x).toBeCloseTo(W - MARGIN);
    expect(result.y).toBeCloseTo(H - MARGIN);
  });

  it("clamps an over-pan to the left/top margin strip", () => {
    const result = boundedTranslate(-10000, -10000, 1, W, H, MARGIN);
    // Content right edge pinned to MARGIN.
    expect(result.x).toBeCloseTo(MARGIN - 1 * W);
    expect(result.y).toBeCloseTo(MARGIN - 1 * H);
  });

  it("widens the pan range with the zoom scale", () => {
    const k = 2;
    const result = boundedTranslate(-10000, -10000, k, W, H, MARGIN);
    expect(result.x).toBeCloseTo(MARGIN - k * W);
    expect(result.y).toBeCloseTo(MARGIN - k * H);
  });

  it("honours a custom margin", () => {
    const result = boundedTranslate(10000, 0, 1, W, H, 100);
    expect(result.x).toBeCloseTo(W - 100);
  });

  it("defaults the margin to ZOOM_DEFAULT_EDGE_MARGIN", () => {
    const withDefault = boundedTranslate(10000, 0, 1, W, H);
    const explicit = boundedTranslate(10000, 0, 1, W, H, ZOOM_DEFAULT_EDGE_MARGIN);
    expect(withDefault).toEqual(explicit);
    expect(withDefault.x).toBeCloseTo(W - ZOOM_DEFAULT_EDGE_MARGIN);
  });

  it("degenerates to identity for a zero viewport", () => {
    // lo = MARGIN, hi = -MARGIN → inverted range → midpoint 0.
    expect(boundedTranslate(10, 20, 2, 0, 0, MARGIN)).toEqual({ x: 0, y: 0 });
  });

  it("falls back to identity for non-finite inputs", () => {
    expect(
      boundedTranslate(Number.NaN, 0, 1, W, H, MARGIN),
    ).toEqual({ x: 0, y: 0 });
    expect(
      boundedTranslate(0, 0, Number.NaN, W, H, MARGIN),
    ).toEqual({ x: 0, y: 0 });
    expect(
      boundedTranslate(0, 0, 1, Number.POSITIVE_INFINITY, H, MARGIN),
    ).toEqual({ x: 0, y: 0 });
  });
});

describe("resetTransform", () => {
  it("returns the identity transform", () => {
    expect(resetTransform()).toEqual({ scale: 1, tx: 0, ty: 0 });
  });
});