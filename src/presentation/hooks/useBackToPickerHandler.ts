/**
 * useBackToPickerHandler — Android hardware Back handling (V5).
 *
 * Extracted VERBATIM (behaviorally) from the `App.tsx` BackHandler effect:
 *   - When a document is open (`content`) OR the error screen is showing
 *     (`error`), Back returns to the "Select Markdown File" picker instead of
 *     exiting the app: it `clearContent()`s and resets `lastProcessedUrlRef` to
 *     null (so the same file can be reopened via deep link after going back),
 *     then returns `true` to consume the event.
 *   - On the picker itself (no content / no error), it returns `false` so Back
 *     falls through to the default Android behavior (the app is closed /
 *     backgrounded).
 *
 * The guard (`content || error`), the ref reset, and the consume/fall-through
 * return values are identical to the legacy handler, so the back-button Detox
 * suite behavior is preserved exactly. The `lastProcessedUrlRef` is shared with
 * `useFileIntents` (owned by `App`).
 */
import { useEffect, type MutableRefObject } from "react";
import { BackHandler, Platform } from "react-native";

import { useMarkdownStore } from "@/presentation/state/markdownStore";

interface UseBackToPickerHandlerOptions {
  lastProcessedUrlRef: MutableRefObject<string | null>;
}

/** Marker on the history state so we only handle our own pushed entry. */
const HISTORY_MARKER = "markdown-viewer-open";

export function useBackToPickerHandler({
  lastProcessedUrlRef,
}: UseBackToPickerHandlerOptions): void {
  const content = useMarkdownStore((s) => s.content);
  const error = useMarkdownStore((s) => s.error);
  const clearContent = useMarkdownStore((s) => s.clearContent);

  // --- Native (Android) hardware Back ---------------------------------------
  // `hardwareBackPress` never fires on web, so this effect is native-only. The
  // behavior here is byte-for-byte the legacy handler; native is unchanged.
  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }

    const onBackPress = () => {
      if (content || error) {
        clearContent();
        // Allow the same file to be reopened via deep link after going back.
        lastProcessedUrlRef.current = null;
        return true; // consume the event
      }
      return false; // default behavior (exit app from the picker)
    };

    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      onBackPress,
    );

    return () => {
      subscription.remove();
    };
  }, [content, error, clearContent, lastProcessedUrlRef]);

  // --- Web browser Back button ----------------------------------------------
  // The browser Back button emits `popstate`, not `hardwareBackPress`. When the
  // viewer/error screen is showing we push a history entry on entry; a `popstate`
  // (Back) then returns to the picker by clearing content — mirroring native.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") {
      return;
    }

    const showingViewer = Boolean(content || error);
    if (!showingViewer) {
      return;
    }

    // Push a dedicated history entry so the next Back returns to the picker
    // instead of leaving the app. Only push once per viewer entry.
    if (window.history.state?.marker !== HISTORY_MARKER) {
      window.history.pushState({ marker: HISTORY_MARKER }, "");
    }

    const onPopState = () => {
      clearContent();
      lastProcessedUrlRef.current = null;
    };

    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, [content, error, clearContent, lastProcessedUrlRef]);
}
