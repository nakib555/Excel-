export type WorkspaceTheme = 'light' | 'dark' | 'halloween';

export const WORKSPACE_THEME_STORAGE_KEY = 'lattice-workspace-theme';

export interface WorkspaceThemeOption {
  id: WorkspaceTheme;
  label: string;
  shortLabel: string;
  description: string;
  isDark: boolean;
  preview: {
    canvas: string;
    surface: string;
    accent: string;
    secondary: string;
  };
}

export const THEME_OPTIONS: WorkspaceThemeOption[] = [
  {
    id: 'light',
    label: 'Light Studio',
    shortLabel: 'Light',
    description: 'Crisp daylight ledger',
    isDark: false,
    preview: {
      canvas: '#f8fafc',
      surface: '#ffffff',
      accent: '#2563eb',
      secondary: '#107c41',
    },
  },
  {
    id: 'dark',
    label: 'Dark Obsidian',
    shortLabel: 'Dark',
    description: 'Low-glare sapphire slate',
    isDark: true,
    preview: {
      canvas: '#0b1120',
      surface: '#111827',
      accent: '#3b82f6',
      secondary: '#38bdf8',
    },
  },
  {
    id: 'halloween',
    label: 'Halloween Night',
    shortLabel: 'Halloween',
    description: 'Nocturnal violet & candlelit ember',
    isDark: true,
    preview: {
      canvas: '#0b0812',
      surface: '#130e1c',
      accent: '#ff731d',
      secondary: '#a855f7',
    },
  },
];

const THEME_OPTION_MAP: Record<WorkspaceTheme, WorkspaceThemeOption> = {
  light: THEME_OPTIONS[0],
  dark: THEME_OPTIONS[1],
  halloween: THEME_OPTIONS[2],
};

export function parseStoredTheme(raw: unknown): WorkspaceTheme {
  if (raw === 'dark' || raw === 'halloween' || raw === 'light') {
    return raw;
  }
  return 'light';
}

export function isDarkSurfaceTheme(theme: WorkspaceTheme): boolean {
  return THEME_OPTION_MAP[theme].isDark;
}

export function getThemeOption(theme: WorkspaceTheme): WorkspaceThemeOption {
  return THEME_OPTION_MAP[theme];
}

export function getNextTheme(current: WorkspaceTheme): WorkspaceTheme {
  const idx = THEME_OPTIONS.findIndex((item) => item.id === current);
  if (idx === -1) return 'light';
  return THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length].id;
}

export function applyThemeToDocument(theme: WorkspaceTheme, doc?: Document): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!targetDoc) return;
  const root = targetDoc.documentElement;
  const dark = isDarkSurfaceTheme(theme);
  root.dataset.theme = theme;
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  root.style.backgroundColor =
    theme === 'halloween' ? '#0b0812' : theme === 'dark' ? '#0b1120' : '#f8fafc';
}

/**
 * Returns high-contrast foreground text ink (#0f172a or #f8fafc) for any hex fill color.
 * Falls back to '#0f172a' if the input cannot be parsed as a valid hex color.
 */
export function getContrastTextForHex(hexColor: string): '#0f172a' | '#f8fafc' {
  const cleaned = hexColor.trim().replace(/^#/, '');
  let r: number;
  let g: number;
  let b: number;

  if (/^[0-9a-f]{3}$/i.test(cleaned)) {
    r = parseInt(cleaned[0] + cleaned[0], 16);
    g = parseInt(cleaned[1] + cleaned[1], 16);
    b = parseInt(cleaned[2] + cleaned[2], 16);
  } else if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    r = parseInt(cleaned.slice(0, 2), 16);
    g = parseInt(cleaned.slice(2, 4), 16);
    b = parseInt(cleaned.slice(4, 6), 16);
  } else if (/^[0-9a-f]{8}$/i.test(cleaned)) {
    r = parseInt(cleaned.slice(0, 2), 16);
    g = parseInt(cleaned.slice(2, 4), 16);
    b = parseInt(cleaned.slice(4, 6), 16);
  } else {
    return '#0f172a';
  }

  // WCAG relative luminance
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.32 ? '#0f172a' : '#f8fafc';
}
