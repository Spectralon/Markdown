import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeMode = 'auto' | 'dark' | 'light';

const THEME_MODE_KEY = '@markdown_theme_mode';

interface ThemeState {
  mode: ThemeMode;
}

interface ThemeActions {
  setMode: (mode: ThemeMode) => Promise<void>;
}

export const useThemeStore = create<ThemeState & ThemeActions>((set, get) => ({
  mode: 'auto',

  setMode: async (mode: ThemeMode) => {
    set({ mode });
    try {
      await AsyncStorage.setItem(THEME_MODE_KEY, mode);
    } catch (e) {
      console.error('Failed to save theme mode:', e);
    }
  },
}));

// Load persisted theme mode on first import
export async function loadThemeMode(): Promise<ThemeMode> {
  try {
    const stored = await AsyncStorage.getItem(THEME_MODE_KEY);
    if (stored === 'auto' || stored === 'dark' || stored === 'light') {
      return stored;
    }
  } catch (e) {
    console.error('Failed to load theme mode:', e);
  }
  return 'auto';
}
