/**
 * ToggleThemeUseCase — advance to the next theme mode and persist it.
 *
 * Depends ONLY on the `ThemeRepository` port (DIP). Owns the cycle order via the
 * `ThemeMode` value object (`nextMode`) — the Auto -> Dark -> Light contract the
 * Detox `theme-toggle` suite relies on (V9). Replaces the `cycleTheme` logic
 * previously split between `contexts/ThemeContext.tsx` and
 * `store/themeStore.ts`.
 */
import { nextMode, type ThemeMode } from "../value-objects/ThemeMode";
import type { ThemeRepository } from "../repositories/ThemeRepository";

export class ToggleThemeUseCase {
  constructor(private readonly repo: ThemeRepository) {}

  async execute(current: ThemeMode): Promise<ThemeMode> {
    const next = nextMode(current);
    await this.repo.save(next);
    return next;
  }
}
