/**
 * DocumentPickerDataSource (WEB) — File API picker.
 *
 * `expo-document-picker` has NO web implementation, so on web we drive a
 * programmatic `<input type="file">` element and read the chosen file with the
 * File API (`file.text()` / `FileReader`). The content is read here, up-front,
 * and forwarded as `preReadContent` on the returned `OpenFileRequest` so the
 * read chain in `MarkdownRepositoryImpl` resolves it directly (step 1) without
 * ever touching the native-only data sources.
 *
 * This file is selected automatically by Metro/Expo bundler resolution on web
 * (`DocumentPickerDataSource.web.ts`); the native `DocumentPickerDataSource.ts`
 * (which imports `expo-document-picker`) is used unchanged on Android/iOS.
 *
 * Public surface (class name + `pick(): Promise<OpenFileRequest | null>`) is
 * identical to the native data source so the repository / container wiring is
 * platform-agnostic.
 */
import type { OpenFileRequest } from "@/domain";

/** Accept filter for the file input — markdown + plain text. */
const ACCEPT = ".md,.markdown,.mdown,.mkd,text/markdown,text/plain";

export class DocumentPickerDataSource {
  /**
   * Open the browser file chooser. Resolves to an `OpenFileRequest` carrying the
   * already-read file content (`preReadContent`) and filename, or `null` when the
   * user cancels.
   *
   * Cancellation detection: the `<input>` `change` event fires on selection;
   * there is no reliable cross-browser cancel event, so we resolve `null` if the
   * window regains focus without a selection (best-effort) and on an empty
   * selection.
   */
  async pick(): Promise<OpenFileRequest | null> {
    if (typeof document === "undefined") {
      // Non-DOM web runtime (SSR / tests without jsdom) — nothing to pick.
      return null;
    }

    const file = await this.chooseFile();
    if (!file) {
      return null;
    }

    const content = await this.readFileText(file);
    const name = file.name || null;

    // `uri` is informational on web (object URL); the read is satisfied by
    // `preReadContent`, so the URI is never dereferenced by the read chain.
    const uri =
      typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
        ? URL.createObjectURL(file)
        : `file:///${name ?? "document.md"}`;

    return { uri, name, preReadContent: content };
  }

  /** Present the native browser file chooser and resolve the selected File (or null). */
  private chooseFile(): Promise<File | null> {
    return new Promise<File | null>((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ACCEPT;
      input.style.position = "fixed";
      input.style.left = "-9999px";

      let settled = false;
      const settle = (value: File | null) => {
        if (settled) return;
        settled = true;
        window.removeEventListener("focus", onFocus);
        if (input.parentNode) {
          input.parentNode.removeChild(input);
        }
        resolve(value);
      };

      const onChange = () => {
        const files = input.files;
        settle(files && files.length > 0 ? files[0] : null);
      };

      // Best-effort cancel detection: when the chooser closes the window regains
      // focus; if no file was selected shortly after, treat it as a cancel.
      const onFocus = () => {
        window.setTimeout(() => {
          if (!settled && (!input.files || input.files.length === 0)) {
            settle(null);
          }
        }, 500);
      };

      input.addEventListener("change", onChange);
      window.addEventListener("focus", onFocus);

      document.body.appendChild(input);
      input.click();
    });
  }

  /** Read a File as UTF-8 text via the File API (`file.text()` with FileReader fallback). */
  private readFileText(file: File): Promise<string> {
    if (typeof file.text === "function") {
      return file.text();
    }
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () =>
        reject(reader.error ?? new Error("Failed to read file"));
      reader.readAsText(file);
    });
  }
}
