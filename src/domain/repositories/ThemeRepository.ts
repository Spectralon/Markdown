/**
 * ThemeRepository — domain port (interface only, no implementation).
 *
 * Abstracts theme-mode persistence (DIP / V4). The data layer
 * (`data/theme/AsyncStorageThemeRepository`) implements this with
 * @react-native-async-storage/async-storage. Domain/use-cases depend ONLY on
 * this interface.
 */
import type { ThemeMode } from "../value-objects/ThemeMode";

export interface ThemeRepository {
  /** Load the persisted mode. Defaults to 'auto' when absent/invalid. */
  load(): Promise<ThemeMode>;
  /** Persist the given mode. */
  save(mode: ThemeMode): Promise<void>;
}
