/**
 * Theme mode value object.
 *
 * Pure TS. Owns the Auto -> Dark -> Light -> Auto cycle order that the Detox
 * `theme-toggle` suite depends on (previously hard-coded in
 * `contexts/ThemeContext.tsx` as `['auto', 'dark', 'light']` with
 * modulo-advance in `cycleTheme`).
 */
export type ThemeMode = "auto" | "dark" | "light";

/** Cycle order. Index advance wraps with modulo, identical to legacy `cycleTheme`. */
export const THEME_MODES: readonly ThemeMode[] = [
  "auto",
  "dark",
  "light",
] as const;

/**
 * Returns the next mode in the cycle. Falls back to the first mode when the
 * input is somehow not found (indexOf -> -1, (-1 + 1) % len === 0), matching
 * the defensive behavior of the modulo advance.
 */
export function nextMode(current: ThemeMode): ThemeMode {
  const currentIndex = THEME_MODES.indexOf(current);
  return THEME_MODES[(currentIndex + 1) % THEME_MODES.length];
}
