import { create } from 'zustand';
import { NativeModules } from 'react-native';

const { IntentModule } = NativeModules;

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
  loadFile: (uri: string, name?: string, preReadContent?: string | null) => Promise<void>;
  setContent: (content: string, fileName?: string) => void;
  clearContent: () => void;
  finishInitializing: () => void;
  // Synchronously flip into the loading state so the loading screen can paint
  // before any (potentially synchronous/fast) file read begins.
  beginLoading: () => void;
}

export const useMarkdownStore = create<MarkdownState & MarkdownActions>(
  (set) => ({
    content: '',
    fileName: null,
    initializing: true,
    isLoading: false,
    error: null,

    setContent: (content, fileName) => {
      set({ content, fileName: fileName || null, error: null, initializing: false });
    },

    finishInitializing: () => {
      set({ initializing: false });
    },

    beginLoading: () => {
      set({ isLoading: true, error: null, initializing: false });
    },

    loadFile: async (uri: string, name?: string, preReadContent?: string | null) => {
      try {
        // A real file is being loaded; leave the initial probe phase and
        // stay on the loading screen via isLoading.
        set({ isLoading: true, error: null, initializing: false });

        // If the caller already has the freshly-read content (e.g. the hot-start
        // event payload), use it directly to avoid racing on shared native state.
        if (preReadContent != null && preReadContent.length > 0) {
          set({
            content: preReadContent,
            fileName: name || null,
            isLoading: false,
            error: null,
          });
          return;
        }

        // First try to get pre-read content from native module
        if (IntentModule && typeof IntentModule.getContent === 'function') {
          const preReadContent = await IntentModule.getContent();
          if (preReadContent) {
            console.log('[Store] Loaded pre-read content:', preReadContent.length, 'chars');
            set({
              content: preReadContent,
              fileName: name || null,
              isLoading: false,
              error: null,
            });
            return;
          }
        }
        
        // Fallback: try native readFileContent (may work for some URIs)
        if (IntentModule && typeof IntentModule.readFileContent === 'function') {
          const content = await IntentModule.readFileContent(uri);
          set({
            content,
            fileName: name || null,
            isLoading: false,
            error: null,
          });
          return;
        }
        
        // Last resort fallback to expo-file-system
        const FileSystem = require('expo-file-system/legacy');
        const cacheUri = `${FileSystem.cacheDirectory}${name || 'temp-markdown.md'}`;
        await FileSystem.FileSystem.copyAsync({ from: uri, to: cacheUri });
        const content = await FileSystem.FileSystem.readAsStringAsync(cacheUri);
        
        set({
          content,
          fileName: name || null,
          isLoading: false,
          error: null,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to load file';
        console.error('[Store] loadFile error:', message);
        set({ isLoading: false, error: message });
      }
    },

    clearContent: () => {
      set({ content: '', fileName: null, error: null });
    },
  })
);
