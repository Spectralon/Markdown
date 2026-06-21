/**
 * Composition root — manual DI wiring (GRASP Creator / Pure Fabrication).
 *
 * Single place that knows the concretions. Instantiates the data-layer
 * repositories (which internally compose their data sources) and injects them
 * into the lightweight domain use-case classes (DIP). Presentation imports the
 * wired use-cases from here and NEVER touches Expo/native modules directly.
 *
 * No DI framework — plain instantiation exactly as the ARCHITECTURE.md §4 sketch.
 */
import {
  LoadMarkdownUseCase,
  ResolveInitialIntentUseCase,
  LoadThemeUseCase,
  ToggleThemeUseCase,
  type MarkdownRepository,
  type ThemeRepository,
} from "@/domain";

import {
  MarkdownRepositoryImpl,
  AsyncStorageThemeRepository,
  IntentMarkdownDataSource,
  FileSystemDataSource,
  DocumentPickerDataSource,
  LinkingDataSource,
} from "@/data";

// --- Repositories (concretions) -------------------------------------------

const markdownRepo: MarkdownRepository = new MarkdownRepositoryImpl(
  new IntentMarkdownDataSource(),
  new FileSystemDataSource(),
  new DocumentPickerDataSource(),
  new LinkingDataSource(),
);

const themeRepo: ThemeRepository = new AsyncStorageThemeRepository();

// --- Wired use-cases (the public surface the presentation layer consumes) ---

export const container = {
  // Markdown
  loadMarkdown: new LoadMarkdownUseCase(markdownRepo),
  resolveInitialIntent: new ResolveInitialIntentUseCase(markdownRepo),
  // Repo methods that are pure indirection (subscribe / pick) are exposed
  // bound so callers don't need the repo instance.
  subscribeIntents: markdownRepo.subscribeToNewIntents.bind(markdownRepo),
  pickFile: markdownRepo.pickFile.bind(markdownRepo),
  // Theme
  loadTheme: new LoadThemeUseCase(themeRepo),
  toggleTheme: new ToggleThemeUseCase(themeRepo),
} as const;

export type Container = typeof container;
