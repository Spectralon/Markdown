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
import { BackHandler } from "react-native";

import { useMarkdownStore } from "@/presentation/state/markdownStore";

interface UseBackToPickerHandlerOptions {
  lastProcessedUrlRef: MutableRefObject<string | null>;
}

export function useBackToPickerHandler({
  lastProcessedUrlRef,
}: UseBackToPickerHandlerOptions): void {
  const content = useMarkdownStore((s) => s.content);
  const error = useMarkdownStore((s) => s.error);
  const clearContent = useMarkdownStore((s) => s.clearContent);

  useEffect(() => {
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
}
