import { create } from 'zustand';
import { NativeModules } from 'react-native';

const { IntentModule } = NativeModules;

interface MarkdownState {
  content: string;
  fileName: string | null;
  isLoading: boolean;
  error: string | null;
}

interface MarkdownActions {
  loadFile: (uri: string, name?: string) => Promise<void>;
  setContent: (content: string, fileName?: string) => void;
  clearContent: () => void;
}

export const useMarkdownStore = create<MarkdownState & MarkdownActions>(
  (set) => ({
    content: '',
    fileName: null,
    isLoading: false,
    error: null,

    setContent: (content, fileName) => {
      set({ content, fileName: fileName || null, error: null });
    },

    loadFile: async (uri: string, name?: string) => {
      try {
        set({ isLoading: true, error: null });
        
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
