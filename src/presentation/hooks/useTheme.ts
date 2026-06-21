/**
 * useTheme — replacement for the removed `ThemeContext` (V3). Thin Zustand
 * selectors + pure domain resolution; NO React Context / provider.
 *
 * RETURN SHAPE is identical to the legacy Context value so Phase 6 can swap the
 * import path with zero call-site changes:
 *
 *   { mode: ThemeMode; isDark: boolean; colors: ThemeColors; cycleTheme: () => void }
 *
 * Consumers verified: `components/ThemeToggle.tsx` ({ mode, cycleTheme, colors }),
 * `components/LoadingScreen.tsx` ({ colors, isDark }), `components/MarkdownViewer.tsx`
 * ({ isDark, colors }).
 *
 * - `mode` comes from the Zustand theme store (source of truth).
 * - `useColorScheme()` (react-native, per project rule + v56) supplies the
 *   system scheme; coerced to 'dark' | 'light' exactly as legacy ThemeContext
 *   (`systemScheme === 'dark' ? 'dark' : 'light'`).
 * - effective scheme & colors derive via the pure domain
 *   `resolveEffectiveScheme` / `resolveColors`, with the palette pair injected
 *   from `presentation/theme/palettes.ts` (`themePalettes`).
 * - `cycleTheme` wraps the store's async `cycle` in a fire-and-forget void
 *   function to match the legacy synchronous `() => void` signature.
 */
import { useMemo } from "react";
import { useColorScheme } from "react-native";

import {
  resolveColors,
  resolveEffectiveScheme,
  type ThemeMode,
  type SystemScheme,
} from "@/domain";

import { themePalettes, type ThemeColors } from "@/presentation/theme/palettes";
import { useThemeStore } from "@/presentation/state/themeStore";

export interface UseThemeResult {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  cycleTheme: () => void;
}

export function useTheme(): UseThemeResult {
  const mode = useThemeStore((s) => s.mode);
  const cycle = useThemeStore((s) => s.cycle);
  const systemScheme = useColorScheme();

  // Coerce to the same 2-value scheme the legacy ThemeContext used.
  const effectiveSystemScheme: SystemScheme =
    systemScheme === "dark" ? "dark" : "light";

  const effective = resolveEffectiveScheme(mode, effectiveSystemScheme);
  const isDark = effective === "dark";

  const colors = useMemo<ThemeColors>(
    () => resolveColors(mode, effectiveSystemScheme, themePalettes),
    [mode, effectiveSystemScheme],
  );

  // Match the legacy `cycleTheme: () => void` signature (Context's cycleTheme
  // called store.setMode without awaiting). Fire-and-forget the async cycle.
  const cycleTheme = (): void => {
    void cycle();
  };

  return { mode, isDark, colors, cycleTheme };
}
