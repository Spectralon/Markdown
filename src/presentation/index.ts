/**
 * Presentation layer barrel (state + theme + hooks added this phase).
 *
 * Public surface consumed by `src/app/*` and (Phase 6) the relocated components.
 * Components/screens/RN-lifecycle hooks are added in later phases.
 */

// Theme palettes / type
export { draculaColors, lightColors, themePalettes } from "./theme/palettes";
export type { ThemeColors } from "./theme/palettes";

// Stores
export {
  useThemeStore,
  selectMode,
  selectHydrated,
  selectCycle,
  selectHydrate,
} from "./state/themeStore";
export type { ThemeState, ThemeActions } from "./state/themeStore";

export {
  useMarkdownStore,
  selectContent,
  selectFileName,
  selectInitializing,
  selectIsLoading,
  selectError,
} from "./state/markdownStore";
export type { MarkdownState, MarkdownActions } from "./state/markdownStore";

// Hooks
export { useTheme } from "./hooks/useTheme";
export type { UseThemeResult } from "./hooks/useTheme";
