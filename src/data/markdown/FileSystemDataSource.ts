/**
 * FileSystemDataSource — `expo-file-system/legacy` copy+read fallback.
 *
 * This is the LAST-RESORT branch of the legacy `loadFile` fallback chain in
 * `store/markdownStore.ts` (lines 92-96). It is reproduced byte-for-byte in
 * behavior, including the slightly unusual access pattern of the legacy module:
 *
 *   const FileSystem = require('expo-file-system/legacy');
 *   const cacheUri = `${FileSystem.cacheDirectory}${name || 'temp-markdown.md'}`;
 *   await FileSystem.FileSystem.copyAsync({ from: uri, to: cacheUri });
 *   const content = await FileSystem.FileSystem.readAsStringAsync(cacheUri);
 *
 * Note: `cacheDirectory` is read off the top-level legacy export while
 * `copyAsync`/`readAsStringAsync` are read off the nested `.FileSystem` member.
 * We must NOT "fix" this — the current app relies on whatever this resolves to,
 * and Detox file-open parity depends on identical runtime behavior.
 *
 * `expo-file-system/legacy` is the v56 backwards-compatible API surface
 * (https://docs.expo.dev/versions/v56.0.0/sdk/filesystem-legacy/). Confined to
 * the data layer.
 *
 * Uses `require` (not `import`) intentionally: the legacy store loaded the
 * legacy FS module lazily via `require` inside `loadFile`, so the module is only
 * resolved when the fallback path is actually hit. Preserved here.
 */

import { Platform } from "react-native";

/**
 * Loosely-typed shape of the legacy module as the legacy code accesses it.
 * Kept intentionally permissive to mirror the untyped `require(...)` usage.
 */
interface LegacyFileSystemModule {
  cacheDirectory?: string | null;
  FileSystem: {
    copyAsync: (options: { from: string; to: string }) => Promise<void>;
    readAsStringAsync: (uri: string) => Promise<string>;
  };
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
   * `FileSystem.FileSystem.copyAsync(...)` access throws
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
    await FileSystem.FileSystem.copyAsync({ from: uri, to: cacheUri });
    const content = await FileSystem.FileSystem.readAsStringAsync(cacheUri);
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
