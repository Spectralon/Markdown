/**
 * Theme Zustand store — single source of truth for theme `mode` + hydration
 * flag (V3/V4). Replaces the dual `store/themeStore.ts` + `contexts/ThemeContext`
 * theme state. Holds NO AsyncStorage/native imports: all persistence I/O flows
 * through the injected use-cases on the DI container (DIP).
 *
 * Action delegation:
 *   - hydrate() -> container.loadTheme.execute()    (was ThemeContext useEffect +
 *                  store/themeStore.loadThemeMode). Non-blocking by design.
 *   - cycle()   -> container.toggleTheme.execute(current) which owns the
 *                  Auto -> Dark -> Light order (ThemeMode VO) AND persists. The
 *                  returned next mode is written to state. Mirrors legacy
 *                  `cycleTheme` (modulo-advance + setMode).
 *   - setMode() -> pure state set (no persistence path among the provided
 *                  use-cases; legacy persistence was only ever reached via the
 *                  cycle action, which is preserved above).
 *
 * Derived effective scheme & colors are NOT stored here — they depend on the RN
 * `useColorScheme()` system value and are computed in `useTheme` via the pure
 * domain `resolveEffectiveScheme` / `resolveColors`.
 */
import { create } from "zustand";

import type { ThemeMode } from "@/domain";

import { container } from "@/app/container";

interface ThemeState {
  mode: ThemeMode;
  /** True once the persisted mode has been read on launch (non-blocking). */
  hydrated: boolean;
}

interface ThemeActions {
  /** Read persisted mode via LoadThemeUseCase; non-blocking, sets `hydrated`. */
  hydrate: () => Promise<void>;
  /** Advance Auto -> Dark -> Light (+persist) via ToggleThemeUseCase. */
  cycle: () => Promise<void>;
  /** Set mode directly (state only). */
  setMode: (mode: ThemeMode) => Promise<void>;
}

export const useThemeStore = create<ThemeState & ThemeActions>((set, get) => ({
  mode: "auto",
  hydrated: false,

  hydrate: async () => {
    const saved = await container.loadTheme.execute();
    set({ mode: saved, hydrated: true });
  },

  cycle: async () => {
    const next = await container.toggleTheme.execute(get().mode);
    set({ mode: next });
  },

  setMode: async (mode: ThemeMode) => {
    set({ mode });
  },
}));

// --- Selectors --------------------------------------------------------------

export const selectMode = (s: ThemeState & ThemeActions): ThemeMode => s.mode;
export const selectHydrated = (s: ThemeState & ThemeActions): boolean =>
  s.hydrated;
export const selectCycle = (
  s: ThemeState & ThemeActions,
): (() => Promise<void>) => s.cycle;
export const selectHydrate = (
  s: ThemeState & ThemeActions,
): (() => Promise<void>) => s.hydrate;

export type { ThemeState, ThemeActions };
