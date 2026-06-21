/**
 * LoadThemeUseCase — read the persisted theme mode.
 *
 * Depends ONLY on the `ThemeRepository` port (DIP). Replaces `loadThemeMode`
 * from `store/themeStore.ts` (merged with the data-layer repository).
 */
import type { ThemeMode } from "../value-objects/ThemeMode";
import type { ThemeRepository } from "../repositories/ThemeRepository";

export class LoadThemeUseCase {
  constructor(private readonly repo: ThemeRepository) {}

  execute(): Promise<ThemeMode> {
    return this.repo.load();
  }
}
