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
import { Platform } from "react-native";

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
//
// Platform-aware wiring. The native (Android/iOS) wiring is UNCHANGED: all four
// data sources are injected. On web the native-only `IntentMarkdownDataSource`
// (which reads `NativeModules.IntentModule` and constructs a
// `NativeEventEmitter`) has no backing module — it is already internally
// defensive (its methods no-op when the module is absent), but we make the
// platform split explicit here so web NEVER depends on intent/native semantics:
// the web read path is satisfied by the file picker (`DocumentPickerDataSource.web.ts`)
// and remote-fetch (`FileSystemDataSource` web branch), and cold-start deep links
// resolve via `expo-linking` (`LinkingDataSource`, web-supported).

const intentDataSource = new IntentMarkdownDataSource();

const markdownRepo: MarkdownRepository = new MarkdownRepositoryImpl(
  intentDataSource,
  new FileSystemDataSource(),
  // `DocumentPickerDataSource` resolves to `.web.ts` (File API) on web and to
  // the `expo-document-picker` implementation on native — same class surface.
  new DocumentPickerDataSource(),
  new LinkingDataSource(),
);

// Hot-start native intent subscription only exists on native; on web it would
// be a permanent no-op (no `IntentModule` / `NativeEventEmitter`). Expose a
// platform-correct subscribe so the presentation layer doesn't wire a dead
// listener on web.
const subscribeIntents =
  Platform.OS === "web"
    ? (_listener: (req: import("@/domain").OpenFileRequest) => void) => () => {}
    : markdownRepo.subscribeToNewIntents.bind(markdownRepo);

// Hot-start via `expo-linking` `url` events. This is the channel that actually
// fires on native (Android singleTask `onNewIntent`) when no native
// `IntentModule` is registered — the real warm-start path. Supported on web by
// expo-linking too, but the repo impl filters to markdown urls there.
const subscribeUrlIntents =
  markdownRepo.subscribeToUrlIntents.bind(markdownRepo);

const themeRepo: ThemeRepository = new AsyncStorageThemeRepository();

// --- Wired use-cases (the public surface the presentation layer consumes) ---

export const container = {
  // Markdown
  loadMarkdown: new LoadMarkdownUseCase(markdownRepo),
  resolveInitialIntent: new ResolveInitialIntentUseCase(markdownRepo),
  // Repo methods that are pure indirection (subscribe / pick) are exposed
  // bound so callers don't need the repo instance.
  subscribeIntents,
  subscribeUrlIntents,
  pickFile: markdownRepo.pickFile.bind(markdownRepo),
  // Theme
  loadTheme: new LoadThemeUseCase(themeRepo),
  toggleTheme: new ToggleThemeUseCase(themeRepo),
} as const;

export type Container = typeof container;
