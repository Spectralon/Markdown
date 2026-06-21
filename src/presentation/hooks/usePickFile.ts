/**
 * usePickFile — document-picker orchestration extracted from `App.tsx`
 * `handlePickFile` ([`App.tsx`](App.tsx:143)).
 *
 * Shared by `PickerScreen` (`app-select-file-btn`) and `ErrorScreen`
 * (`app-pick-file-btn`): both buttons ran the identical picker flow.
 *
 * Behavior preserved EXACTLY from the legacy handler:
 *   1. open the system picker (now `container.pickFile()`, which wraps
 *      `expo-document-picker` with `copyToCacheDirectory` + the markdown mime
 *      types in `DocumentPickerDataSource`).
 *   2. bail silently when the user cancels (picker resolves to `null`).
 *   3. `beginLoading()` synchronously, then YIELD ONE FRAME
 *      (`requestAnimationFrame`) so the LoadingScreen actually paints before the
 *      (potentially synchronous/fast) read inside `openFile` runs — without this
 *      React batches the isLoading + content updates into a single render and
 *      the loading screen never shows.
 *   4. `openFile(req)` (delegates the read to `LoadMarkdownUseCase`).
 *   5. on a thrown error, `Alert.alert('Error', message)` — the picker itself
 *      throwing (not a read failure, which `openFile` routes to the error
 *      screen) is surfaced via Alert exactly as before.
 *
 * `Alert` is the only `react-native` import here; it is UI-lifecycle glue, kept
 * in the presentation layer (the actual picker I/O lives in the data layer).
 */
import { useCallback } from "react";
import { Alert } from "react-native";

import { container } from "@/app/container";
import { useMarkdownStore } from "@/presentation/state/markdownStore";

export function usePickFile(): () => Promise<void> {
  const beginLoading = useMarkdownStore((s) => s.beginLoading);
  const openFile = useMarkdownStore((s) => s.openFile);

  return useCallback(async () => {
    try {
      const req = await container.pickFile();

      // User cancelled the picker.
      if (!req) {
        return;
      }

      // Flip into the loading state synchronously and yield one frame so the
      // LoadingScreen paints before the read inside openFile runs.
      beginLoading();
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );

      await openFile(req);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to pick file";
      Alert.alert("Error", message);
    }
  }, [beginLoading, openFile]);
}
