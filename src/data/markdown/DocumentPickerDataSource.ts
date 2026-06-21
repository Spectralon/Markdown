/**
 * DocumentPickerDataSource — `expo-document-picker` wrapper.
 *
 * Reproduces the EXACT picker invocation from the legacy `handlePickFile` in
 * `App.tsx` (lines 143-156):
 *
 *   DocumentPicker.getDocumentAsync({
 *     copyToCacheDirectory: true,
 *     type: ['text/markdown', 'text/x-markdown', 'text/plain', 'text/*'],
 *   });
 *   if (result.canceled) return;        // -> null here
 *   const asset = result.assets[0];
 *   const uri = asset.uri;
 *   const name = asset.name || null;
 *
 * `getDocumentAsync` + the `canceled`/`assets` result shape match the v56 API
 * (https://docs.expo.dev/versions/v56.0.0/sdk/document-picker/). Confined to the
 * data layer.
 */
import * as DocumentPicker from "expo-document-picker";

import type { OpenFileRequest } from "@/domain";

/** MIME/type filter — identical array to the legacy picker call. */
const PICKER_TYPES = [
  "text/markdown",
  "text/x-markdown",
  "text/plain",
  "text/*",
];

export class DocumentPickerDataSource {
  /**
   * Open the system document picker. Resolves to an `OpenFileRequest` for the
   * chosen file, or `null` when the user cancels (`result.canceled`).
   *
   * Filename derivation matches the legacy code: `asset.name || null`.
   */
  async pick(): Promise<OpenFileRequest | null> {
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      type: PICKER_TYPES,
    });

    if (result.canceled) {
      return null;
    }

    const asset = result.assets[0];
    const uri = asset.uri;
    const name = asset.name || null;

    return { uri, name };
  }
}
