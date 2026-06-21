/**
 * Pure theme-resolution logic.
 *
 * Moved from `contexts/ThemeContext.tsx` (`resolveColors` / `resolveEffectiveMode`)
 * — V3/V8. Kept pure and framework-free.
 *
 * The palettes themselves (draculaColors / lightColors) and the `ThemeColors`
 * type live in the presentation layer (`presentation/theme/palettes.ts` per the
 * move map), so domain must NOT import them. To stay pure while preserving the
 * exact branching behavior, the palette pair is *injected* by the caller. The
 * presentation `useTheme` hook supplies `{ dark, light }` from its palettes.
 *
 * This is behaviorally identical to the legacy functions: 'auto' picks by the
 * system scheme, otherwise the explicit mode wins.
 */
import type { ThemeMode } from "../value-objects/ThemeMode";

export type SystemScheme = "dark" | "light";

export interface ColorPalettePair<T> {
  dark: T;
  light: T;
}

/**
 * Resolve the effective scheme. Mirrors legacy `resolveEffectiveMode`:
 *   - 'auto'  -> systemScheme
 *   - 'dark'  -> 'dark'
 *   - 'light' -> 'light'
 */
export function resolveEffectiveScheme(
  mode: ThemeMode,
  systemScheme: SystemScheme,
): SystemScheme {
  if (mode === "auto") return systemScheme;
  return mode;
}

/**
 * Resolve the active palette. Mirrors legacy `resolveColors`: in 'auto' the
 * system scheme decides; otherwise the mode decides. Palette pair is injected
 * to keep this function in the pure domain layer.
 */
export function resolveColors<T>(
  mode: ThemeMode,
  systemScheme: SystemScheme,
  palettes: ColorPalettePair<T>,
): T {
  const effective = resolveEffectiveScheme(mode, systemScheme);
  return effective === "dark" ? palettes.dark : palettes.light;
}
