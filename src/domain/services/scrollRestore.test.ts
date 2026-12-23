import { describe, it, expect } from "@jest/globals";
import { scrollRestoreOffset } from "./scrollRestore";

describe("scrollRestoreOffset", () => {
  it("preserves the relative position when the content shrinks", () => {
    // Half-way through a 20000px portrait content → same fraction of the
    // 8000px landscape content.
    expect(scrollRestoreOffset(10000, 20000, 8000)).toBe(4000);
  });

  it("preserves the relative position when the content grows", () => {
    expect(scrollRestoreOffset(4000, 8000, 20000)).toBe(10000);
  });

  it("clamps an out-of-range offset into [0, 1] before scaling", () => {
    // Offset past the old end (can happen mid-relayout) → ratio 1 → new end.
    expect(scrollRestoreOffset(50000, 20000, 8000)).toBe(7999);
    expect(scrollRestoreOffset(-100, 20000, 8000)).toBe(0);
  });

  it("falls back to 0 for degenerate inputs", () => {
    expect(scrollRestoreOffset(100, 0, 8000)).toBe(0);
    expect(scrollRestoreOffset(100, 20000, 0)).toBe(0);
    expect(scrollRestoreOffset(Number.NaN, 20000, 8000)).toBe(0);
    expect(scrollRestoreOffset(100, Number.POSITIVE_INFINITY, 8000)).toBe(0);
  });

  it("never returns a negative or past-the-end offset", () => {
    const target = scrollRestoreOffset(3000, 10000, 100);
    expect(target).toBeGreaterThanOrEqual(0);
    expect(target).toBeLessThanOrEqual(99);
  });
});