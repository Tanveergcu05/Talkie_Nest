import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
} from 'react';
import {
  AppColorPalette, darkColors, lightColors,
} from '../theme';
import {
  AppThemeMode, loadAppThemeMode, saveAppThemeMode,
} from '../services/appThemeStorage';
import { saveChatThemeId } from '../services/chatThemeStorage';

interface ThemeContextValue {
  mode: AppThemeMode;
  isDark: boolean;
  colors: AppColorPalette;
  setMode: (mode: AppThemeMode) => void;
  toggleMode: () => void;
  ready: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<AppThemeMode>('light');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadAppThemeMode().then((saved) => {
      if (!cancelled) {
        setModeState(saved);
        setReady(true);
      }
    }).catch(() => {
      if (!cancelled) setReady(true);
    });
    return () => { cancelled = true; };
  }, []);

  const setMode = useCallback((next: AppThemeMode) => {
    setModeState(next);
    void saveAppThemeMode(next);
    void saveChatThemeId(next);
  }, []);

  const toggleMode = useCallback(() => {
    setMode(mode === 'dark' ? 'light' : 'dark');
  }, [mode, setMode]);

  const value = useMemo<ThemeContextValue>(() => ({
    mode,
    isDark: mode === 'dark',
    colors: mode === 'dark' ? darkColors : lightColors,
    setMode,
    toggleMode,
    ready,
  }), [mode, setMode, toggleMode, ready]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      mode: 'light',
      isDark: false,
      colors: lightColors,
      setMode: () => {},
      toggleMode: () => {},
      ready: true,
    };
  }
  return ctx;
}
