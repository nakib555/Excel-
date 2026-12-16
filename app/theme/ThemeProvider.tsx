import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  applyThemeToDocument,
  getNextTheme,
  isDarkSurfaceTheme,
  parseStoredTheme,
  WORKSPACE_THEME_STORAGE_KEY,
  WorkspaceTheme,
} from './themeConfig';

interface ThemeContextValue {
  theme: WorkspaceTheme;
  isDark: boolean;
  setTheme: (next: WorkspaceTheme) => void;
  cycleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  isDark: false,
  setTheme: () => {},
  cycleTheme: () => {},
});

function readInitialTheme(): WorkspaceTheme {
  if (typeof document !== 'undefined' && document.documentElement?.dataset?.theme) {
    return parseStoredTheme(document.documentElement.dataset.theme);
  }
  if (typeof window !== 'undefined') {
    try {
      return parseStoredTheme(window.localStorage.getItem(WORKSPACE_THEME_STORAGE_KEY));
    } catch {
      return 'light';
    }
  }
  return 'light';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<WorkspaceTheme>(readInitialTheme);

  useLayoutEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(WORKSPACE_THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore private-browsing storage restrictions
    }
  }, [theme]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === WORKSPACE_THEME_STORAGE_KEY) {
        setThemeState(parseStoredTheme(e.newValue));
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = useCallback((next: WorkspaceTheme) => {
    setThemeState(parseStoredTheme(next));
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeState((prev) => getNextTheme(prev));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: isDarkSurfaceTheme(theme),
      setTheme,
      cycleTheme,
    }),
    [theme, setTheme, cycleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
