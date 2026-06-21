/**
 * Markdown UI Zustand store — UI state ONLY (V1). Replaces the state half of
 * `store/markdownStore.ts`. ALL file I/O is removed and now flows through the
 * injected `LoadMarkdownUseCase` on the DI container (DIP) — this module has NO
 * `react-native` / Expo / native imports.
 *
 * State fields and their semantics are IDENTICAL to the legacy store so the
 * Detox screen branching (`app-loading` via initializing/isLoading, `app-error`
 * via error, viewer via content) behaves the same:
 *   - content / fileName : current document
 *   - initializing       : true until the cold-start probe completes (keeps the
 *                          loading screen up so the picker never flashes)
 *   - isLoading          : true while a file read is in flight
 *   - error              : last load error message, or null
 *
 * Action delegation:
 *   - openFile(req) -> container.loadMarkdown.execute(req). Mirrors the legacy
 *     `loadFile` control flow EXACTLY: synchronously flip into the loading state
 *     (isLoading:true, error:null, initializing:false) BEFORE awaiting, then on
 *     success write { content, fileName, isLoading:false, error:null }; on
 *     failure write { isLoading:false, error:message }. The use-case reproduces
 *     the preRead -> getContent -> readFileContent -> fs fallback chain.
 *   - beginLoading / finishInitializing / setContent / clearContent: pure state
 *     transitions, unchanged from legacy.
 */
import { create } from "zustand";

import type { MarkdownDocument, OpenFileRequest } from "@/domain";

import { container } from "@/app/container";

interface MarkdownState {
  content: string;
  fileName: string | null;
  // True until the initial deep-link probe completes. Keeps the app on a
  // loading screen on cold start so the "Select Markdown File" button never
  // flashes before a pending file intent has a chance to load.
  initializing: boolean;
  isLoading: boolean;
  error: string | null;
}

interface MarkdownActions {
  /** Load a document via LoadMarkdownUseCase (replaces legacy `loadFile` I/O). */
  openFile: (req: OpenFileRequest) => Promise<void>;
  /** Set content directly (cold-start probe result / hot-start fast path). */
  setContent: (content: string, fileName?: string | null) => void;
  /** Clear current document (back-to-picker). */
  clearContent: () => void;
  /** Alias of clearContent matching the ARCHITECTURE.md store sketch. */
  clear: () => void;
  /** Leave the initial probe phase without changing other state. */
  finishInitializing: () => void;
  /**
   * Synchronously flip into the loading state so the loading screen can paint
   * before any (potentially synchronous/fast) file read begins.
   */
  beginLoading: () => void;
}

export const useMarkdownStore = create<MarkdownState & MarkdownActions>(
  (set) => ({
    content: "",
    fileName: null,
    initializing: true,
    isLoading: false,
    error: null,

    setContent: (content, fileName) => {
      set({
        content,
        fileName: fileName || null,
        error: null,
        initializing: false,
      });
    },

    finishInitializing: () => {
      set({ initializing: false });
    },

    beginLoading: () => {
      set({ isLoading: true, error: null, initializing: false });
    },

    openFile: async (req: OpenFileRequest) => {
      try {
        // A real file is being loaded; leave the initial probe phase and stay
        // on the loading screen via isLoading. Synchronous flip (same as legacy
        // `loadFile`) so the loading screen paints before the read resolves.
        set({ isLoading: true, error: null, initializing: false });

        const doc: MarkdownDocument = await container.loadMarkdown.execute(req);

        set({
          content: doc.content,
          fileName: doc.fileName,
          isLoading: false,
          error: null,
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Failed to load file";
        console.error("[Store] openFile error:", message);
        set({ isLoading: false, error: message });
      }
    },

    clearContent: () => {
      set({ content: "", fileName: null, error: null });
    },

    clear: () => {
      set({ content: "", fileName: null, error: null });
    },
  }),
);

// --- Selectors (granularity matches legacy App.tsx consumption) -------------

export const selectContent = (s: MarkdownState & MarkdownActions): string =>
  s.content;
export const selectFileName = (
  s: MarkdownState & MarkdownActions,
): string | null => s.fileName;
export const selectInitializing = (
  s: MarkdownState & MarkdownActions,
): boolean => s.initializing;
export const selectIsLoading = (s: MarkdownState & MarkdownActions): boolean =>
  s.isLoading;
export const selectError = (
  s: MarkdownState & MarkdownActions,
): string | null => s.error;

export type { MarkdownState, MarkdownActions };
