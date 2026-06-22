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
import { useEffect, useMemo, useState } from "react";
import { Platform, useColorScheme } from "react-native";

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

/**
 * Resolve the OS color scheme.
 *
 * NATIVE: `useColorScheme()` (react-native, per project rule + v56) — unchanged.
 * WEB: `useColorScheme()` returns `'light'` and never updates with the OS, so we
 * read `window.matchMedia('(prefers-color-scheme: dark)')` and subscribe to its
 * `change` event for live OS dark-mode detection. The native value is ignored on
 * web; the web subscription is a no-op on native (guarded by `Platform.OS`).
 */
function useSystemScheme(): SystemScheme {
  const nativeScheme = useColorScheme();

  const getWebScheme = (): SystemScheme => {
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function"
    ) {
      return window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    }
    return "light";
  };

  const [webScheme, setWebScheme] = useState<SystemScheme>(getWebScheme);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") {
      return;
    }
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setWebScheme(mql.matches ? "dark" : "light");
    // Re-sync once on mount in case the initial state changed before subscribe.
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  if (Platform.OS === "web") {
    return webScheme;
  }
  return nativeScheme === "dark" ? "dark" : "light";
}

export function useTheme(): UseThemeResult {
  const mode = useThemeStore((s) => s.mode);
  const cycle = useThemeStore((s) => s.cycle);

  // Coerce to the same 2-value scheme the legacy ThemeContext used (native:
  // useColorScheme; web: matchMedia live detection).
  const effectiveSystemScheme: SystemScheme = useSystemScheme();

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
