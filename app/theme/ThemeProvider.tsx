import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  applyThemeToDocument,
  getNextTheme,
  isDarkSurfaceTheme,
  parseStoredTheme,
  WORKSPACE_THEME_STORAGE_KEY,
  WorkspaceTheme,
} from './themeConfig';

export type ThemeTransitionOrigin =
  | { clientX: number; clientY: number }
  | { x: number; y: number }
  | null
  | undefined;

interface ThemeContextValue {
  theme: WorkspaceTheme;
  isDark: boolean;
  setTheme: (next: WorkspaceTheme, origin?: ThemeTransitionOrigin) => void;
  cycleTheme: (origin?: ThemeTransitionOrigin) => void;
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

function resolveWaveOrigin(origin?: ThemeTransitionOrigin): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 0, y: 0 };

  if (origin && 'clientX' in origin && Number.isFinite(origin.clientX) && Number.isFinite(origin.clientY)) {
    return { x: origin.clientX, y: origin.clientY };
  }
  if (origin && 'x' in origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)) {
    return { x: origin.x, y: origin.y };
  }

  if (typeof document !== 'undefined') {
    const triggerEl = document.querySelector('[data-theme-switcher-trigger="true"]') as HTMLElement | null;
    if (triggerEl) {
      const rect = triggerEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      }
    }
  }

  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<WorkspaceTheme>(readInitialTheme);
  const themeRef = useRef<WorkspaceTheme>(theme);
  themeRef.current = theme;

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

  const applyThemeWithWave = useCallback((resolvedNext: WorkspaceTheme, origin?: ThemeTransitionOrigin) => {
    if (resolvedNext === themeRef.current) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const startViewTransition =
      typeof document !== 'undefined'
        ? (document as Document & {
            startViewTransition?: (cb: () => void) => { ready: Promise<void> };
          }).startViewTransition
        : undefined;

    if (!startViewTransition || prefersReducedMotion || typeof window === 'undefined') {
      applyThemeToDocument(resolvedNext);
      setThemeState(resolvedNext);
      return;
    }

    const { x, y } = resolveWaveOrigin(origin);
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    try {
      const transition = startViewTransition.call(document, () => {
        flushSync(() => {
          applyThemeToDocument(resolvedNext);
          setThemeState(resolvedNext);
        });
      });

      transition?.ready
        ?.then(() => {
          try {
            document.documentElement.animate(
              {
                clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
              },
              {
                duration: 520,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              }
            );
          } catch {
            // Fallback cleanly if pseudo-element WAAPI is unsupported
          }
        })
        .catch(() => {
          // Ignore aborted view transitions
        });
    } catch {
      applyThemeToDocument(resolvedNext);
      setThemeState(resolvedNext);
    }
  }, []);

  const setTheme = useCallback(
    (next: WorkspaceTheme, origin?: ThemeTransitionOrigin) => {
      applyThemeWithWave(parseStoredTheme(next), origin);
    },
    [applyThemeWithWave]
  );

  const cycleTheme = useCallback(
    (origin?: ThemeTransitionOrigin) => {
      applyThemeWithWave(getNextTheme(themeRef.current), origin);
    },
    [applyThemeWithWave]
  );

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
