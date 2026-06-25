/**
 * useFileIntents — cold-start + hot-start file-intent wiring (V5/V7).
 *
 * Extracted VERBATIM (behaviorally) from the two `App.tsx` effects:
 *   1. Cold start (`handleDeepLink`): probe for a pending file intent and load
 *      it, or leave the initial loading screen if there is none.
 *   2. Hot start (`onNewMarkdownIntent`): the app is already running and the
 *      user opens another `.md` file; reload immediately on the native event.
 *
 * All I/O now flows through the DI container use-cases / repository (DIP):
 *   - cold start  -> `container.resolveInitialIntent.execute()` (native
 *     IntentModule URL first, expo-linking fallback, then read — same order as
 *     the legacy `App.tsx` probe + `markdownStore.loadFile`).
 *   - hot start   -> `container.subscribeIntents(listener)` (the native
 *     `onNewMarkdownIntent` emitter, adapted to an `OpenFileRequest`).
 *
 * Store transitions are preserved exactly:
 *   - cold start: stay on the loading screen (`initializing` is already true)
 *     while the probe runs; on a resolved document `setContent(...)` flips to
 *     the viewer; on no pending intent `finishInitializing()` drops to the
 *     picker. The cold-start `finishInitializing()` fall-through (incl. the
 *     error path) is kept so the loading screen always resolves within the
 *     Detox 25s budget.
 *   - hot start: set the dedupe ref, `beginLoading()`, YIELD ONE FRAME
 *     (`requestAnimationFrame`) so the loading screen paints before the read,
 *     then `openFile(req)`.
 *
 * The `lastProcessedUrlRef` is owned by `App` and shared with
 * `useBackToPickerHandler` (which resets it on Back so the same file can be
 * reopened via deep link). Hot start sets it before loading, mirroring the
 * legacy behavior.
 */
import { useEffect, type MutableRefObject } from "react";

import type { OpenFileRequest } from "@/domain";

import { container } from "@/app/container";
import { useMarkdownStore } from "@/presentation/state/markdownStore";

interface UseFileIntentsOptions {
  lastProcessedUrlRef: MutableRefObject<string | null>;
}

export function useFileIntents({
  lastProcessedUrlRef,
}: UseFileIntentsOptions): void {
  const setContent = useMarkdownStore((s) => s.setContent);
  const finishInitializing = useMarkdownStore((s) => s.finishInitializing);
  const beginLoading = useMarkdownStore((s) => s.beginLoading);
  const openFile = useMarkdownStore((s) => s.openFile);

  // Cold start: probe for a pending file intent (user tapped a .md file). While
  // this runs the app stays on the loading screen (`initializing` is true);
  // only once we confirm there is no pending file do we drop to the picker.
  useEffect(() => {
    let cancelled = false;

    const handleDeepLink = async () => {
      try {
        const doc = await container.resolveInitialIntent.execute();
        if (cancelled) return;

        if (doc) {
          // A pending file intent resolved to a document — show it.
          setContent(doc.content, doc.fileName);
          return;
        }

        // No pending file intent: leave the initial loading screen.
        finishInitializing();
      } catch (e) {
        console.error("Deep link error:", e);
        if (!cancelled) finishInitializing();
      }
    };

    void handleDeepLink();

    return () => {
      cancelled = true;
    };
  }, [setContent, finishInitializing]);

  // Hot start: app already running, user opens another .md file. Two possible
  // warm channels are wired (whichever the build provides):
  //   - native `onNewMarkdownIntent` (when a native IntentModule is registered);
  //   - `expo-linking` `url` events, which fire on every Android singleTask
  //     `onNewIntent` VIEW intent — the channel that actually delivers the warm
  //     intent in the default prebuild (no custom native module).
  // Both feed ONE handler. A short same-uri dedupe window prevents a double
  // load if both channels ever deliver the same intent.
  useEffect(() => {
    let lastHandledAt = 0;
    let lastHandledUri: string | null = null;

    const handleNewIntent = async (req: OpenFileRequest) => {
      // De-dupe only near-simultaneous duplicates of the SAME uri (both channels
      // firing for one intent). Re-opening the same file later still reloads.
      const now = Date.now();
      if (req.uri === lastHandledUri && now - lastHandledAt < 1000) {
        return;
      }
      lastHandledAt = now;
      lastHandledUri = req.uri;

      // Always reload on a hot-start intent, even if the URI matches the
      // currently shown file: the user explicitly tapped a file to open it.
      lastProcessedUrlRef.current = req.uri;
      // Paint the loading screen before the read so the previously open
      // document/picker doesn't linger when the read is fast.
      beginLoading();
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
      await openFile(req);
    };

    const onReq = (req: OpenFileRequest) => {
      void handleNewIntent(req);
    };

    const unsubscribeNative = container.subscribeIntents(onReq);
    const unsubscribeUrl = container.subscribeUrlIntents(onReq);

    return () => {
      unsubscribeNative();
      unsubscribeUrl();
    };
  }, [openFile, beginLoading, lastProcessedUrlRef]);
}
