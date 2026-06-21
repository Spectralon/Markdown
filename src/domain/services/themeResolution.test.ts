/**
 * Unit tests for the pure theme-resolution service.
 *
 * Covers `resolveEffectiveScheme` (auto follows the system scheme; explicit
 * modes win) and `resolveColors` (picks from the INJECTED palette pair so the
 * domain stays free of presentation imports). Pure TS, no RN/Expo.
 */
import { describe, it, expect } from "@jest/globals";
import { resolveEffectiveScheme, resolveColors } from "@/domain";

describe("resolveEffectiveScheme", () => {
  it("'auto' follows the system scheme (dark)", () => {
    expect(resolveEffectiveScheme("auto", "dark")).toBe("dark");
  });

  it("'auto' follows the system scheme (light)", () => {
    expect(resolveEffectiveScheme("auto", "light")).toBe("light");
  });

  it("'dark' overrides a light system scheme", () => {
    expect(resolveEffectiveScheme("dark", "light")).toBe("dark");
  });

  it("'light' overrides a dark system scheme", () => {
    expect(resolveEffectiveScheme("light", "dark")).toBe("light");
  });
});

describe("resolveColors", () => {
  const palettes = { dark: "DARK_PALETTE", light: "LIGHT_PALETTE" } as const;

  it("'auto' + dark system -> dark palette", () => {
    expect(resolveColors("auto", "dark", palettes)).toBe("DARK_PALETTE");
  });

  it("'auto' + light system -> light palette", () => {
    expect(resolveColors("auto", "light", palettes)).toBe("LIGHT_PALETTE");
  });

  it("explicit 'dark' wins regardless of system scheme", () => {
    expect(resolveColors("dark", "light", palettes)).toBe("DARK_PALETTE");
  });

  it("explicit 'light' wins regardless of system scheme", () => {
    expect(resolveColors("light", "dark", palettes)).toBe("LIGHT_PALETTE");
  });

  it("is generic over the palette type (returns the exact injected object)", () => {
    const objPalettes = { dark: { bg: "#000" }, light: { bg: "#fff" } };
    expect(resolveColors("dark", "light", objPalettes)).toBe(objPalettes.dark);
  });
});
