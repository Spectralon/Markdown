/**
 * Data layer barrel.
 *
 * Public surface of the data layer: concrete repository implementations and
 * their underlying data sources. ALL Expo/native imports are confined to this
 * layer (DIP / V2 / V4). The composition root (`src/app/container.ts`, added in
 * a later phase) imports the repository implementations from here and injects
 * them into the domain use-cases.
 */

// Markdown data sources
export { IntentMarkdownDataSource } from "./markdown/IntentMarkdownDataSource";
export type { NewIntentPayload } from "./markdown/IntentMarkdownDataSource";
export { FileSystemDataSource } from "./markdown/FileSystemDataSource";
export { DocumentPickerDataSource } from "./markdown/DocumentPickerDataSource";
export { LinkingDataSource } from "./markdown/LinkingDataSource";

// Concrete repositories (implement the domain ports)
export { MarkdownRepositoryImpl } from "./markdown/MarkdownRepositoryImpl";
export { AsyncStorageThemeRepository } from "./theme/AsyncStorageThemeRepository";
