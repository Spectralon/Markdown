/**
 * MarkdownRepository — domain port (interface only, no implementation).
 *
 * Abstracts all markdown I/O behind the domain boundary (DIP / V2). The data
 * layer (`data/markdown/MarkdownRepositoryImpl`) implements this by orchestrating
 * the native IntentModule, expo-file-system legacy fallback, document picker and
 * linking sources. Domain/use-cases depend ONLY on this interface.
 */
import type { MarkdownDocument } from "../entities/MarkdownDocument";
import type { OpenFileRequest } from "../entities/OpenFileRequest";

export interface MarkdownRepository {
  /**
   * Cold start: returns the pending intent URL (native IntentModule first,
   * expo-linking fallback), or null when there is no pending file intent.
   */
  getInitialIntentUrl(): Promise<string | null>;

  /**
   * Read a document from a request using the best available source. Must
   * reproduce the legacy fallback order:
   *   preReadContent -> IntentModule.getContent -> IntentModule.readFileContent
   *   -> expo-file-system/legacy copy+read.
   */
  read(req: OpenFileRequest): Promise<MarkdownDocument>;

  /**
   * Hot start: subscribe to `onNewMarkdownIntent` native events. Returns an
   * unsubscribe function.
   */
  subscribeToNewIntents(listener: (req: OpenFileRequest) => void): () => void;

  /**
   * Hot start (no native module): subscribe to `expo-linking` `url` events.
   * On Android (singleTask) these fire on every foreground VIEW intent
   * (`onNewIntent`). Returns an unsubscribe function.
   */
  subscribeToUrlIntents(listener: (req: OpenFileRequest) => void): () => void;

  /**
   * Open the system document picker. Resolves to the chosen file request, or
   * null when the user cancels.
   */
  pickFile(): Promise<OpenFileRequest | null>;
}
