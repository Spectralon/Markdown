/**
 * Unit tests for the pinch-zoom domain math (pinch-zoom feature).
 *
 * Coordinate model under test (see `zoom.ts`): the zoomable canvas maps a
 * content point `q` to the screen as `screen = scale * q + translate` (scale
 * around the top-left, translate in screen px — the component renders this
 * origin-independently via an outer translate around an inner center-origin
 * scale, compensated by `compensateForCenterOrigin`). Gesture focal points
 * arrive in the same screen space.
 */
import { describe, it, expect } from "@jest/globals";
import {
  boundedTranslate,
  clampScale,
  compensateForCenterOrigin,
  focalZoomUpdate,
  resetTransform,
  uncompensateForCenterOrigin,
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

  it("pins the canvas to the origin at identity on BOTH axes", () => {
    // The coverage range collapses to [0, 0] at k = 1. Device bug
    // (user screenshots 2026-12-23): the old margin-based vertical bound
    // allowed a ±(V - margin) shift at identity, so a zoom round-trip could
    // leave ty ≠ 0 — the page stayed clipped at the "zoom boundary".
    expect(boundedTranslate(0, 0, 1, W, H)).toEqual({ x: 0, y: 0 });
    expect(boundedTranslate(50, -50, 1, W, H)).toEqual({ x: 0, y: 0 });
    expect(boundedTranslate(10000, -10000, 1, W, H)).toEqual({ x: 0, y: 0 });
  });

  it("keeps any in-range translate untouched", () => {
    // k=2: allowed range per axis is [-(k-1)V, 0] → x: [-400, 0], y: [-800, 0].
    expect(boundedTranslate(-100, -200, 2, W, H)).toEqual({
      x: -100,
      y: -200,
    });
  });

  it("HORIZONTAL: never lets the zoomed canvas escape an edge (coverage clamp)", () => {
    // Device-tested bug: the old margin-based horizontal bound allowed a gap
    // at the left/right edge ("документ убегает за пределы левой и правой
    // границы"). The scaled canvas (width k*W) must ALWAYS cover [0, W].
    for (const k of [1.5, 2, 4]) {
      const lo = -(k - 1) * W;
      const hi = 0;
      // Over-pan right → left edge of content pinned to viewport left (tx 0).
      expect(boundedTranslate(10000, 0, k, W, H).x).toBeCloseTo(hi);
      // Over-pan left → right edge of content pinned to viewport right.
      expect(boundedTranslate(-10000, 0, k, W, H).x).toBeCloseTo(lo);
      // Coverage property at both clamped edges: content [tx, tx + k*W]
      // covers the viewport [0, W].
      for (const tx of [lo, hi]) {
        expect(tx).toBeLessThanOrEqual(0);
        expect(tx + k * W).toBeGreaterThanOrEqual(W);
      }
    }
  });

  it("VERTICAL: coverage clamp — no gap at top/bottom, forced 0 at identity", () => {
    // Same invariant as horizontal: the scaled canvas box (height k*H — the
    // FlatList VIEWPORT box, not the document height) must always cover
    // [0, H]; the old margin bound was conceptually wrong here (see zoom.ts).
    for (const k of [1.5, 2, 4]) {
      const lo = -(k - 1) * H;
      // Over-pan down → content top edge pinned to viewport top (ty 0).
      expect(boundedTranslate(0, 10000, k, W, H).y).toBeCloseTo(0);
      // Over-pan up → content bottom edge pinned to viewport bottom.
      expect(boundedTranslate(0, -10000, k, W, H).y).toBeCloseTo(lo);
      for (const ty of [lo, 0]) {
        expect(ty).toBeLessThanOrEqual(0);
        expect(ty + k * H).toBeGreaterThanOrEqual(H);
      }
    }
    // The coverage range widens with the zoom scale.
    expect(boundedTranslate(0, -10000, 2, W, H).y).toBeCloseTo(-H);
    expect(boundedTranslate(0, -10000, 4, W, H).y).toBeCloseTo(-3 * H);
  });

  it("round-trip: zooming back to 1 lands exactly at the origin", () => {
    // focalZoomUpdate returns toward the pinch-BEGIN base (not the origin),
    // so the CLAMP is what guarantees the origin once k reaches 1 — this is
    // the exact path of the user's "zoom there and back" repro.
    const zoomed = focalZoomUpdate(
      { scale: 1, tx: 0, ty: 0 },
      { x: 200, y: 400 },
      2.5,
    );
    const panned = boundedTranslate(
      zoomed.tx - 120,
      zoomed.ty - 300,
      2.5,
      W,
      H,
    );
    const back = focalZoomUpdate(
      { scale: 2.5, tx: panned.x, ty: panned.y },
      { x: 200, y: 400 },
      1,
    );
    const settled = boundedTranslate(back.tx, back.ty, 1, W, H);
    expect(settled).toEqual({ x: 0, y: 0 });
  });

  it("degenerates to identity for a zero viewport", () => {
    // lo = 0, hi = 0 at any k for a zero viewport... inverted-range guard:
    expect(boundedTranslate(10, 20, 2, 0, 0)).toEqual({ x: 0, y: 0 });
  });

  it("falls back to identity for non-finite inputs", () => {
    expect(boundedTranslate(Number.NaN, 0, 1, W, H)).toEqual({ x: 0, y: 0 });
    expect(boundedTranslate(0, 0, Number.NaN, W, H)).toEqual({ x: 0, y: 0 });
    expect(
      boundedTranslate(0, 0, 1, Number.POSITIVE_INFINITY, H),
    ).toEqual({ x: 0, y: 0 });
  });
});

describe("compensateForCenterOrigin", () => {
  it("adds c*(k-1) per axis (outer-translate compensation)", () => {
    // Inner center-origin scale renders screen = c + k(q - c); with outer
    // translate t we want screen = k*q + tx  ⇒  t = tx + c*(k - 1).
    expect(
      compensateForCenterOrigin(-50, -100, 2, 200, 400),
    ).toEqual({ x: -50 + 200 * 1, y: -100 + 400 * 1 });
    expect(compensateForCenterOrigin(10, 20, 4, 100, 50)).toEqual({
      x: 10 + 100 * 3,
      y: 20 + 50 * 3,
    });
  });

  it("is a no-op at identity scale (k = 1)", () => {
    expect(compensateForCenterOrigin(15, -25, 1, 200, 400)).toEqual({
      x: 15,
      y: -25,
    });
  });

  it("inverse round-trips exactly", () => {
    const cases: Array<[number, number, number, number, number]> = [
      [-50, -100, 2, 200, 400],
      [0, 0, 4, 375, 812],
      [123.456, -789.012, 1.5, 0, 0],
      [-333, 777, 3.75, 1024, 768],
    ];
    for (const [tx, ty, k, cx, cy] of cases) {
      const comp = compensateForCenterOrigin(tx, ty, k, cx, cy);
      const back = uncompensateForCenterOrigin(comp.x, comp.y, k, cx, cy);
      expect(back.x).toBeCloseTo(tx);
      expect(back.y).toBeCloseTo(ty);
    }
  });

  it("INVERSE SANITY: the composed render maps q to k*q + t exactly", () => {
    // Outer translate (compensated) ∘ inner center-origin scale must render a
    // content point q at exactly k*q + t — the domain coordinate model:
    //   screen(q) = c + k*(q - c) + tComp,  tComp = t + c*(k - 1)
    //             = k*q + t.
    const t = { x: -137, y: 246 };
    const k = 2.5;
    const c = { x: 193, y: 411 };
    const q = { x: 57, y: 623 };
    const tComp = compensateForCenterOrigin(t.x, t.y, k, c.x, c.y);
    const screen = {
      x: c.x + k * (q.x - c.x) + tComp.x,
      y: c.y + k * (q.y - c.y) + tComp.y,
    };
    expect(screen.x).toBeCloseTo(k * q.x + t.x);
    expect(screen.y).toBeCloseTo(k * q.y + t.y);
  });

  it("passes non-finite inputs through unchanged (keeps values finite)", () => {
    // The NaN axis passes through; the finite axis still compensates
    // (y: 5 + 100*(2-1) = 105 / x: 5 - 100*(2-1) = -95).
    expect(compensateForCenterOrigin(Number.NaN, 5, 2, 100, 100)).toEqual({
      x: Number.NaN,
      y: 105,
    });
    expect(uncompensateForCenterOrigin(5, Number.NaN, 2, 100, 100)).toEqual({
      x: -95,
      y: Number.NaN,
    });
  });
});

describe("resetTransform", () => {
  it("returns the identity transform", () => {
    expect(resetTransform()).toEqual({ scale: 1, tx: 0, ty: 0 });
  });
});
