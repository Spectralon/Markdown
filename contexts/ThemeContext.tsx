import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme as rnUseColorScheme } from 'react-native';

import { ThemeMode, useThemeStore, loadThemeMode } from '../store/themeStore';

// Dracula dark theme colors (https://draculatheme.com/)
const draculaColors = {
  background: '#282a36',
  surface: '#343746',
  surfaceVariant: '#404559',
  primaryText: '#f8f8f2',
  secondaryText: '#bd97f9',
  tertiaryText: '#6272a4',
  border: '#6272a4',
  borderLight: '#404559',
  accentBlue: '#8be9fd',
  accentGreen: '#50fa7b',
  accentOrange: '#ffb86c',
  accentRed: '#ff5555',
  accentPink: '#ff79c6',
  accentYellow: '#f1fa8c',
  code: '#a6b8ee',
  codeInline: '#ff79c6',
  codeBackground: '#44475a',
  inlineCodeBg: '#44475a',
  tableHeaderBg: '#404559',
  tableBorder: '#6272a4',
  blockquoteBg: '#343746',
  blockquoteBorder: '#bd97f9',
  horizontalRule: '#6272a4',
};

// Light theme colors (clean, modern)
const lightColors = {
  background: '#ffffff',
  surface: '#f0f2f5',
  surfaceVariant: '#e8eaed',
  primaryText: '#1a1a2e',
  secondaryText: '#6c757d',
  tertiaryText: '#adb5bd',
  border: '#dee2e6',
  borderLight: '#f0f0f0',
  accentBlue: '#0366d6',
  accentGreen: '#1a7f37',
  accentOrange: '#bc4c00',
  accentRed: '#cf222e',
  accentPink: '#bf3989',
  accentYellow: '#9a6700',
  code: '#8d9ba7',
  codeInline: '#d63384',
  codeBackground: '#f6f8fa',
  inlineCodeBg: '#eff1f3',
  tableHeaderBg: '#f6f8fa',
  tableBorder: '#d0d7de',
  blockquoteBg: '#f6f8fa',
  blockquoteBorder: '#0969da',
  horizontalRule: '#d0d7de',
};

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceVariant: string;
  primaryText: string;
  secondaryText: string;
  tertiaryText: string;
  border: string;
  borderLight: string;
  accentBlue: string;
  accentGreen: string;
  accentOrange: string;
  accentRed: string;
  accentPink: string;
  accentYellow: string;
  code: string;
  codeInline: string;
  codeBackground: string;
  inlineCodeBg: string;
  tableHeaderBg: string;
  tableBorder: string;
  blockquoteBg: string;
  blockquoteBorder: string;
  horizontalRule: string;
}

interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  cycleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}

function resolveColors(mode: ThemeMode, systemScheme: 'dark' | 'light'): ThemeColors {
  if (mode === 'auto') {
    return systemScheme === 'dark' ? draculaColors : lightColors;
  }
  return mode === 'dark' ? draculaColors : lightColors;
}

function resolveEffectiveMode(mode: ThemeMode, systemScheme: 'dark' | 'light'): 'dark' | 'light' {
  if (mode === 'auto') return systemScheme;
  return mode as 'dark' | 'light';
}

const themeModes: ThemeMode[] = ['auto', 'dark', 'light'];

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // ALL hooks must be called unconditionally in the same order every render
  const store = useThemeStore();
  const systemScheme = rnUseColorScheme();
  const [initialized, setInitialized] = useState(false);

  // Resolve theme values unconditionally (hooks inside must also be called consistently)
  const effectiveSystemScheme: 'dark' | 'light' = (systemScheme === 'dark') ? 'dark' : 'light';
  const isDark = resolveEffectiveMode(store.mode, effectiveSystemScheme) === 'dark';
  const colors = resolveColors(store.mode, effectiveSystemScheme);

  useEffect(() => {
    // Hydrate from AsyncStorage on mount - update store but don't block rendering
    loadThemeMode().then((saved) => {
      if (saved !== store.mode) {
        useThemeStore.setState({ mode: saved });
      }
      setInitialized(true);
    });
  }, []);

  const cycleTheme = () => {
    const currentIndex = themeModes.indexOf(store.mode);
    const nextMode = themeModes[(currentIndex + 1) % themeModes.length];
    store.setMode(nextMode);
  };

  // Render immediately with current store values - don't block children from rendering
  // This is critical for deep link handling: AppContent must render so that
  // Linking.getInitialURL() can be called before the initial URL event is consumed
  return (
    <ThemeContext.Provider value={{ mode: store.mode, isDark, colors, cycleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
