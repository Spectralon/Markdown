/**
 * Unit tests for the ThemeMode value object (`nextMode` / `THEME_MODES`).
 *
 * Pins the Auto -> Dark -> Light -> Auto cycle that the Detox `theme-toggle`
 * suite depends on. Pure TS, no RN/Expo.
 */
import { describe, it, expect } from "@jest/globals";
import { THEME_MODES, nextMode, type ThemeMode } from "@/domain";

describe("THEME_MODES", () => {
  it("declares exactly the Auto -> Dark -> Light cycle order", () => {
    expect(THEME_MODES).toEqual(["auto", "dark", "light"]);
  });
});

describe("nextMode", () => {
  it("advances auto -> dark", () => {
    expect(nextMode("auto")).toBe("dark");
  });

  it("advances dark -> light", () => {
    expect(nextMode("dark")).toBe("light");
  });

  it("wraps light -> auto", () => {
    expect(nextMode("light")).toBe("auto");
  });

  it("returns to the start after a full cycle", () => {
    let mode: ThemeMode = "auto";
    mode = nextMode(mode); // dark
    mode = nextMode(mode); // light
    mode = nextMode(mode); // auto
    expect(mode).toBe("auto");
  });

  it("falls back to the first mode for an unknown input (indexOf -1 -> 0)", () => {
    // Defensive modulo branch documented in the source. Cast through unknown to
    // exercise the runtime guard without weakening the public type.
    expect(nextMode("nonsense" as unknown as ThemeMode)).toBe("auto");
  });
});
