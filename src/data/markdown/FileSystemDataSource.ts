/**
 * FileSystemDataSource — `expo-file-system/legacy` copy+read fallback.
 *
 * This is the LAST-RESORT branch of the `loadFile` fallback chain orchestrated
 * by `MarkdownRepositoryImpl.read` (step 4). It copies `uri` into the cache
 * directory then reads it back as a string:
 *
 *   const FileSystem = require('expo-file-system/legacy');
 *   const cacheUri = `${FileSystem.cacheDirectory}${name || 'temp-markdown.md'}`;
 *   await FileSystem.copyAsync({ from: uri, to: cacheUri });
 *   const content = await FileSystem.readAsStringAsync(cacheUri);
 *
 * NOTE on the API shape: in SDK 56 the `expo-file-system/legacy` entry point
 * re-exports `cacheDirectory`, `copyAsync` and `readAsStringAsync` as TOP-LEVEL
 * named exports (see node_modules/expo-file-system/src/legacy/FileSystem.ts).
 * There is NO nested `.FileSystem` member — a previous version of this file
 * read `FileSystem.FileSystem.copyAsync`, which is `undefined` and threw
 * "Cannot read property 'copyAsync' of undefined" at runtime whenever this
 * fallback branch was actually reached (release builds, where the native
 * IntentModule fast-path does not satisfy the read first).
 *
 * `expo-file-system/legacy` is the v56 backwards-compatible API surface
 * (https://docs.expo.dev/versions/v56.0.0/sdk/filesystem-legacy/). Confined to
 * the data layer.
 *
 * Uses `require` (not `import`) intentionally: the module is resolved lazily so
 * it is only loaded when the fallback path is actually hit (and never on web,
 * where it resolves to `{}`).
 */

import { Platform } from "react-native";

/**
 * Loosely-typed shape of the legacy module's TOP-LEVEL exports, as the v56
 * `expo-file-system/legacy` entry point actually exposes them.
 */
interface LegacyFileSystemModule {
  cacheDirectory?: string | null;
  copyAsync: (options: { from: string; to: string }) => Promise<void>;
  readAsStringAsync: (uri: string) => Promise<string>;
}

/** True for remote URIs we can read with `fetch()` on web. */
function isHttpUri(uri: string): boolean {
  return /^https?:\/\//i.test(uri);
}

export class FileSystemDataSource {
  /**
   * Copy `uri` into the cache directory then read it as a string, exactly as the
   * legacy last-resort fallback did. `name` is used to derive the cache file
   * name, defaulting to `temp-markdown.md` when absent.
   *
   * WEB: `expo-file-system/legacy` resolves to `{}` on web, so the native
   * `FileSystem.copyAsync(...)` access throws
   * `Cannot read properties of undefined (reading 'copyAsync')`. We therefore
   * branch on `Platform.OS === 'web'`:
   *   - `http(s)://`  -> read the remote markdown via `fetch()` (returns text);
   *   - anything else (`file://`, `content://`, arbitrary local URIs) -> there
   *     is no web API to read it from a bare URI (the browser sandbox forbids
   *     filesystem reads), so throw a clear, actionable error instead of the
   *     opaque `copyAsync` crash. (The web file picker supplies content via
   *     `preReadContent`, so this branch is only reached for unsupported URIs.)
   */
  async copyAndRead(uri: string, name?: string | null): Promise<string> {
    if (Platform.OS === "web") {
      if (isHttpUri(uri)) {
        return this.fetchText(uri);
      }
      throw new Error(
        `Cannot read local file on web from URI "${uri}". ` +
          "Use the file picker to select a file, or open a http(s) markdown URL.",
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const FileSystem =
      require("expo-file-system/legacy") as LegacyFileSystemModule;
    const cacheUri = `${FileSystem.cacheDirectory}${name || "temp-markdown.md"}`;
    await FileSystem.copyAsync({ from: uri, to: cacheUri });
    const content = await FileSystem.readAsStringAsync(cacheUri);
    return content;
  }

  /** Fetch a remote markdown URL and return its text body (web read path). */
  private async fetchText(uri: string): Promise<string> {
    const res = await fetch(uri);
    if (!res.ok) {
      throw new Error(`Failed to fetch "${uri}": HTTP ${res.status}`);
    }
    return res.text();
  }
}
