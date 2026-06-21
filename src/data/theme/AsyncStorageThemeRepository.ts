/**
 * AsyncStorageThemeRepository — concrete `ThemeRepository` (domain port).
 *
 * Relocates the theme-mode persistence that was split across
 * `store/themeStore.ts` (`setMode` write + `loadThemeMode` read) behind a single
 * port (DIP / V4). Behavior is IDENTICAL:
 *
 *   - SAME storage key: `@markdown_theme_mode`.
 *   - SAME serialization: the raw mode string is stored/read verbatim.
 *   - SAME validation on load: only 'auto' | 'dark' | 'light' accepted,
 *     anything else (including absent/invalid) falls back to 'auto'.
 *   - SAME error handling: read/write errors are caught and logged; `load`
 *     resolves to 'auto' on failure (matching `loadThemeMode`).
 *
 * `@react-native-async-storage/async-storage` getItem/setItem — usage matches
 * the installed v3 API. Confined to the data layer.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { ThemeMode, ThemeRepository } from "@/domain";

/** Identical storage key to legacy `store/themeStore.ts`. */
const THEME_MODE_KEY = "@markdown_theme_mode";

export class AsyncStorageThemeRepository implements ThemeRepository {
  /**
   * Load the persisted mode. Returns 'auto' when absent, invalid, or on error —
   * identical to legacy `loadThemeMode`.
   */
  async load(): Promise<ThemeMode> {
    try {
      const stored = await AsyncStorage.getItem(THEME_MODE_KEY);
      if (stored === "auto" || stored === "dark" || stored === "light") {
        return stored;
      }
    } catch (e) {
      console.error("Failed to load theme mode:", e);
    }
    return "auto";
  }

  /**
   * Persist the given mode. Errors are caught and logged (non-throwing),
   * identical to the write branch of legacy `setMode`.
   */
  async save(mode: ThemeMode): Promise<void> {
    try {
      await AsyncStorage.setItem(THEME_MODE_KEY, mode);
    } catch (e) {
      console.error("Failed to save theme mode:", e);
    }
  }
}
