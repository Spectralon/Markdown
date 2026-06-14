import { create } from 'zustand';
import * as FileSystem from 'expo-file-system/legacy';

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
        
        // Copy to cache directory if needed for reliable access
        const cacheUri = `${FileSystem.cacheDirectory}${name || 'temp-markdown.md'}`;
        await FileSystem.copyAsync({ from: uri, to: cacheUri });
        
        const content = await FileSystem.readAsStringAsync(cacheUri);
        
        set({
          content,
          fileName: name || null,
          isLoading: false,
          error: null,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to load file';
        set({ isLoading: false, error: message });
      }
    },

    clearContent: () => {
      set({ content: '', fileName: null, error: null });
    },
  })
);
