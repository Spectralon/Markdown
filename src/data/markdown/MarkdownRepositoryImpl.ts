/**
 * MarkdownRepositoryImpl — concrete `MarkdownRepository` (domain port).
 *
 * Orchestrates the four data sources into the domain port surface, relocating —
 * without altering — the I/O that lived in `store/markdownStore.ts` (`loadFile`)
 * and `App.tsx` (cold-start probe, hot-start emitter, document picker).
 *
 * The CRITICAL invariant (ARCHITECTURE.md §7 Phase B ⚠️) is the `read` fallback
 * order, reproduced EXACTLY from `store/markdownStore.ts` `loadFile`:
 *
 *   1. preReadContent (hot-start payload fast path)   -> use directly
 *   2. IntentModule.getContent()                      -> use if truthy
 *   3. IntentModule.readFileContent(uri)              -> use if callable
 *   4. expo-file-system/legacy copy+read              -> last resort
 *
 * Filename derivation also matches the legacy behavior (`name || null`).
 */
import { Platform } from "react-native";

import type {
  MarkdownDocument,
  MarkdownRepository,
  OpenFileRequest,
} from "@/domain";

import {
  IntentMarkdownDataSource,
  type NewIntentPayload,
} from "./IntentMarkdownDataSource";
import { FileSystemDataSource } from "./FileSystemDataSource";
import { DocumentPickerDataSource } from "./DocumentPickerDataSource";
import { LinkingDataSource } from "./LinkingDataSource";

/**
 * WEB only: decide whether a `Linking.getInitialURL()` result is an actual
 * markdown deep link rather than the app's own page URL. We accept a URL when
 * its path ends in a markdown extension, or it carries a `?file=`/`?url=` query
 * param that points at a markdown document (the deep-link shape the app could
 * be launched with on web). A bare origin like `http://localhost:8082/` → false.
 */
function isWebMarkdownDeepLink(rawUrl: string): boolean {
  const mdExt = /\.(md|markdown|mdown|mkd)(?:$|[?#])/i;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    // Non-absolute/odd URL — treat a bare `.md`-looking string as a deep link.
    return mdExt.test(rawUrl);
  }

  if (mdExt.test(url.pathname)) {
    return true;
  }

  const param =
    url.searchParams.get("file") ?? url.searchParams.get("url") ?? "";
  return param.length > 0 && (mdExt.test(param) || /^https?:\/\//i.test(param));
}

export class MarkdownRepositoryImpl implements MarkdownRepository {
  constructor(
    private readonly intent: IntentMarkdownDataSource,
    private readonly fileSystem: FileSystemDataSource,
    private readonly picker: DocumentPickerDataSource,
    private readonly linking: LinkingDataSource,
  ) {}

  /**
   * Cold start: native IntentModule URL first, expo-linking fallback — exactly
   * the resolution order in legacy `App.tsx` (`handleDeepLink`).
   */
  async getInitialIntentUrl(): Promise<string | null> {
    let initialUrl: string | null = await this.intent.getInitialURL();

    // Fallback to expo-linking if the native module didn't return a URL.
    if (!initialUrl) {
      initialUrl = await this.linking.getInitialURL();
    }

    // WEB: `Linking.getInitialURL()` ALWAYS returns the app's own page URL
    // (e.g. `http://localhost:8082/`), which is NOT a markdown deep link. If we
    // forwarded it the cold-start probe would `fetch()` the app's own HTML page
    // (failing / hanging) and delay the picker. Only treat a web URL as a deep
    // link when it actually points at a markdown document; otherwise return null
    // so the probe resolves to "no pending intent" and drops straight to the
    // picker. Native is unchanged (returns the native intent / linking URL).
    if (
      Platform.OS === "web" &&
      initialUrl &&
      !isWebMarkdownDeepLink(initialUrl)
    ) {
      return null;
    }

    return initialUrl;
  }

  /**
   * Read a document, reproducing the legacy `loadFile` fallback chain verbatim.
   * The `fileName` of the returned document is `req.name || null`, identical to
   * the `name || null` the legacy store wrote into state on every branch.
   */
  async read(req: OpenFileRequest): Promise<MarkdownDocument> {
    const { uri, name, preReadContent } = req;
    const fileName = name ?? null;

    // 1. Hot-start payload fast path: caller already has freshly-read content.
    // On web this is also the picker's path (the File API content is read
    // up-front in `DocumentPickerDataSource.web.ts` and forwarded here).
    if (preReadContent != null && preReadContent.length > 0) {
      return { content: preReadContent, fileName };
    }

    // WEB: the native steps below (IntentModule.getContent /
    // readFileContent) reference native modules that don't exist on web and
    // would otherwise fall through to `FileSystemDataSource.copyAndRead`. On
    // web the only remaining sources are the picker (handled above via
    // preReadContent) and remote http(s) markdown URLs (fetched here). Skip
    // straight to the filesystem data source, whose web branch fetches http(s)
    // and throws a clear error for unsupported local URIs.
    if (Platform.OS === "web") {
      const content = await this.fileSystem.copyAndRead(uri, name);
      return { content, fileName };
    }

    // 2. Native pre-read content (IntentModule.getContent).
    const nativeContent = await this.intent.getContent();
    if (nativeContent) {
      return { content: nativeContent, fileName };
    }

    // 3. Native readFileContent (may work for some URIs).
    if (this.intent.canReadFileContent()) {
      const content = await this.intent.readFileContent(uri);
      return { content, fileName };
    }

    // 4. Last resort: expo-file-system/legacy copy + read.
    const content = await this.fileSystem.copyAndRead(uri, name);
    return { content, fileName };
  }

  /**
   * Hot start: subscribe to the native `onNewMarkdownIntent` event and adapt the
   * raw payload into an `OpenFileRequest`. Mirrors the legacy `handleNewIntent`:
   *   - drop events without a `uri`,
   *   - derive name as `payload.name || url.split('/').pop() || null`,
   *   - forward `payload.content` as the preReadContent fast path.
   * Returns an unsubscribe function.
   */
  subscribeToNewIntents(listener: (req: OpenFileRequest) => void): () => void {
    return this.intent.subscribeToNewIntents((payload: NewIntentPayload) => {
      const url = payload?.uri;
      if (!url) return;

      const fileName = payload?.name || url.split("/").pop() || null;
      console.log("[DeepLink] Hot start event:", url, "as", fileName);

      listener({
        uri: url,
        name: fileName,
        preReadContent: payload?.content ?? null,
      });
    });
  }

  /**
   * Hot start via `expo-linking` `url` events — the warm channel used when no
   * native `IntentModule` is registered (the common prebuild case). On Android
   * (singleTask) this fires for every foreground VIEW intent (`onNewIntent`).
   *
   * Adapts the raw url into an `OpenFileRequest` using the SAME name-derivation
   * as the native path (`url.split('/').pop()`), with no preReadContent so the
   * existing `read` fallback chain loads the file. On web we ignore non-markdown
   * urls (the app's own page url), mirroring `getInitialIntentUrl`.
   */
  subscribeToUrlIntents(listener: (req: OpenFileRequest) => void): () => void {
    return this.linking.subscribeToUrl((url: string) => {
      if (!url) return;

      // WEB: ignore the app's own page url; only react to real markdown links.
      if (Platform.OS === "web" && !isWebMarkdownDeepLink(url)) return;

      const fileName = url.split("/").pop() || null;
      console.log("[DeepLink] Hot start url:", url, "as", fileName);

      listener({ uri: url, name: fileName, preReadContent: null });
    });
  }

  /** File picker. Delegates to expo-document-picker; null when cancelled. */
  pickFile(): Promise<OpenFileRequest | null> {
    return this.picker.pick();
  }
}
