/**
 * Request describing a file to open/read.
 *
 * `preReadContent` is the hot-start fast path: when the native intent event
 * already carries the freshly-read content we use it directly instead of
 * re-reading shared native state (mirrors the `preReadContent` branch in the
 * legacy `store/markdownStore.ts` `loadFile`).
 */
export interface OpenFileRequest {
  uri: string;
  name?: string | null;
  preReadContent?: string | null;
}
