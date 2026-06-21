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

export class FileSystemDataSource {
  /**
   * Copy `uri` into the cache directory then read it as a string, exactly as the
   * legacy last-resort fallback did. `name` is used to derive the cache file
   * name, defaulting to `temp-markdown.md` when absent.
   */
  async copyAndRead(uri: string, name?: string | null): Promise<string> {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const FileSystem =
      require("expo-file-system/legacy") as LegacyFileSystemModule;
    const cacheUri = `${FileSystem.cacheDirectory}${name || "temp-markdown.md"}`;
    await FileSystem.FileSystem.copyAsync({ from: uri, to: cacheUri });
    const content = await FileSystem.FileSystem.readAsStringAsync(cacheUri);
    return content;
  }
}
