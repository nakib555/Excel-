export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface HSL {
  h: number; // 0-360
  s: number; // 0-100
  l: number; // 0-100
}

export interface HSV {
  h: number; // 0-360
  s: number; // 0-100
  v: number; // 0-100
}

export type WcagLevel = 'AAA' | 'AA' | 'Low Contrast';

export interface WcagBadge {
  level: WcagLevel;
  label: string;
}

export interface ColorPreset {
  name: string;
  hex: string;
}

export const SAVED_PALETTE_STORAGE_KEY = 'lattice-color-saved-v1';
export const RECENT_COLORS_STORAGE_KEY = 'lattice-color-recent-v1';

export const DEFAULT_SAVED_PALETTE: string[] = [
  '#0F172A',
  '#1E3A8A',
  '#2563EB',
  '#107C41',
  '#D97706',
  '#DC2626',
];

/**
 * 10 columns x 6 rows = 60 Theme Colors (Base & 5 shades), aligned with Excel / Format Cells.
 */
export const THEME_COLOR_ROWS: string[][] = [
  ['#FFFFFF', '#000000', '#E7E6E6', '#44546A', '#5B9BD5', '#ED7D31', '#A5A5A5', '#FFC000', '#4472C4', '#70AD47'],
  ['#F2F2F2', '#7F7F7F', '#D0CECE', '#D6DCE4', '#DDEBF7', '#FCE4D6', '#EDEDED', '#FFF2CC', '#D9E1F2', '#E2EFDA'],
  ['#D9D9D9', '#595959', '#AEAAAA', '#ADB9CA', '#BDD7EE', '#F8CBAD', '#DBDBDB', '#FFE699', '#B4C6E7', '#C6E0B4'],
  ['#BFBFBF', '#404040', '#767171', '#8497B0', '#9BC2E6', '#F4B084', '#C9C9C9', '#FFD966', '#8EA9DB', '#A9D08E'],
  ['#A6A6A6', '#262626', '#3A3838', '#333F4F', '#2F75B5', '#C65911', '#7B7B7B', '#BF8F00', '#305496', '#548235'],
  ['#808080', '#0D0D0D', '#161616', '#222B35', '#1F4E78', '#833C0C', '#525252', '#806000', '#203764', '#375623'],
];

export const STANDARD_COLORS_10: string[] = [
  '#C00000',
  '#FF0000',
  '#FFC000',
  '#FFFF00',
  '#92D050',
  '#00B050',
  '#00B0F0',
  '#0070C0',
  '#002060',
  '#7030A0',
];

export const GRAYSCALE_16_STEPS: string[] = [
  '#FFFFFF',
  '#F2F2F2',
  '#E5E5E5',
  '#D9D9D9',
  '#CCCCCC',
  '#BFBFBF',
  '#A6A6A6',
  '#8C8C8C',
  '#737373',
  '#595959',
  '#404040',
  '#333333',
  '#262626',
  '#1A1A1A',
  '#0D0D0D',
  '#000000',
];

export const DOCUMENT_READY_PRESETS: ColorPreset[] = [
  { name: 'Ink Slate', hex: '#0F172A' },
  { name: 'Executive Navy', hex: '#1E3A8A' },
  { name: 'Royal Blue', hex: '#2563EB' },
  { name: 'Forest Green', hex: '#107C41' },
  { name: 'Warm Amber', hex: '#D97706' },
  { name: 'Crimson Accent', hex: '#DC2626' },
];

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function normalizeHex(input: string | undefined | null): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'automatic') return null;

  const rgbMatch = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(trimmed);
  if (rgbMatch) {
    const r = clamp(parseInt(rgbMatch[1], 10), 0, 255);
    const g = clamp(parseInt(rgbMatch[2], 10), 0, 255);
    const b = clamp(parseInt(rgbMatch[3], 10), 0, 255);
    return rgbToHex(r, g, b);
  }

  const raw = trimmed.replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    return `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`.toUpperCase();
  }
  if (/^[0-9a-f]{6}$/i.test(raw)) {
    return `#${raw}`.toUpperCase();
  }
  if (/^[0-9a-f]{8}$/i.test(raw)) {
    return `#${raw.slice(0, 6)}`.toUpperCase();
  }
  return null;
}

export function hexToRgb(hex: string): RGB {
  const norm = normalizeHex(hex) || '#000000';
  const clean = norm.slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsl(r: number, g: number, b: number): HSL {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }

  return {
    h: Math.round(h) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb(h: number, s: number, l: number): RGB {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;

  if (sn === 0) {
    const val = Math.round(ln * 255);
    return { r: val, g: val, b: val };
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;

  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

export function hslToHex(h: number, s: number, l: number): string {
  const { r, g, b } = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

export function hexToHsl(hex: string): HSL {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsl(r, g, b);
}

export function rgbToHsv(r: number, g: number, b: number): HSV {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    switch (max) {
      case rn:
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
        break;
      case gn:
        h = ((bn - rn) / d + 2) * 60;
        break;
      case bn:
        h = ((rn - gn) / d + 4) * 60;
        break;
    }
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h: Math.round(h) % 360, s: Math.round(s), v: Math.round(v) };
}

export function hsvToRgb(h: number, s: number, v: number): RGB {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;

  const c = vn * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = vn - c;

  let rp = 0;
  let gp = 0;
  let bp = 0;

  if (hn < 60) {
    rp = c; gp = x; bp = 0;
  } else if (hn < 120) {
    rp = x; gp = c; bp = 0;
  } else if (hn < 180) {
    rp = 0; gp = c; bp = x;
  } else if (hn < 240) {
    rp = 0; gp = x; bp = c;
  } else if (hn < 300) {
    rp = x; gp = 0; bp = c;
  } else {
    rp = c; gp = 0; bp = x;
  }

  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

export function hexToHsv(hex: string): HSV {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getWcagBadge(ratio: number): WcagBadge {
  if (ratio >= 7) {
    return { level: 'AAA', label: 'WCAG AAA' };
  }
  if (ratio >= 4.5) {
    return { level: 'AA', label: 'WCAG AA' };
  }
  return { level: 'Low Contrast', label: 'Low Contrast' };
}

/**
 * Adjusts lightness in HSL away from `referenceHex` until WCAG AA (>= 4.5:1) is reached.
 */
export function adjustColorToAA(hex: string, referenceHex: string, targetRatio: number = 4.5): string {
  const currentNorm = normalizeHex(hex) || '#000000';
  const refNorm = normalizeHex(referenceHex) || '#FFFFFF';
  if (getContrastRatio(currentNorm, refNorm) >= targetRatio) {
    return currentNorm;
  }

  const refLum = getRelativeLuminance(refNorm);
  const { h, s } = hexToHsl(currentNorm);

  // Move toward black when background is bright, or toward white when background is dark
  const shouldDarken = refLum > 0.179;
  let low = shouldDarken ? 0 : hexToHsl(currentNorm).l;
  let high = shouldDarken ? hexToHsl(currentNorm).l : 100;
  let bestHex = shouldDarken ? '#000000' : '#FFFFFF';

  for (let i = 0; i < 18; i++) {
    const mid = (low + high) / 2;
    const candidate = hslToHex(h, s, mid);
    const ratio = getContrastRatio(candidate, refNorm);
    if (ratio >= targetRatio) {
      bestHex = candidate;
      if (shouldDarken) {
        low = mid;
      } else {
        high = mid;
      }
    } else {
      if (shouldDarken) {
        high = mid;
      } else {
        low = mid;
      }
    }
  }

  return bestHex;
}

const EXACT_COLOR_NAMES: Record<string, string> = {
  '#FFFFFF': 'Pure White',
  '#000000': 'Deep Black',
  '#E7E6E6': 'Warm Light Gray',
  '#44546A': 'Slate Navy',
  '#5B9BD5': 'Sky Blue',
  '#ED7D31': 'Tangerine',
  '#A5A5A5': 'Neutral Gray',
  '#FFC000': 'Marigold Gold',
  '#4472C4': 'Cornflower Blue',
  '#70AD47': 'Meadow Green',
  '#BFBFBF': 'Silver Gray',
  '#F2F2F2': 'Soft Porcelain',
  '#D9D9D9': 'Cloud Silver',
  '#A6A6A6': 'Ash Gray',
  '#808080': 'Classic Gray',
  '#7F7F7F': 'Medium Gray',
  '#595959': 'Charcoal Gray',
  '#404040': 'Graphite',
  '#262626': 'Rich Obsidian',
  '#0D0D0D': 'Midnight Ink',
  '#C00000': 'Dark Crimson',
  '#FF0000': 'Pure Red',
  '#FFFF00': 'Lemon Yellow',
  '#92D050': 'Lime Leaf',
  '#00B050': 'Emerald Green',
  '#00B0F0': 'Cerulean Cyan',
  '#0070C0': 'Cobalt Blue',
  '#002060': 'Deep Navy',
  '#7030A0': 'Royal Purple',
  '#0F172A': 'Ink Slate',
  '#1E3A8A': 'Executive Navy',
  '#2563EB': 'Royal Blue',
  '#107C41': 'Forest Green',
  '#D97706': 'Warm Amber',
  '#DC2626': 'Crimson Accent',
  '#FF6B1A': 'Ember Orange',
  '#22C55E': 'Cauldron Green',
  '#3B82F6': 'Azure Blue',
};

export function getColorName(hexInput: string | undefined | null): string {
  const norm = normalizeHex(hexInput);
  if (!norm) return 'Automatic';
  if (EXACT_COLOR_NAMES[norm]) return EXACT_COLOR_NAMES[norm];

  const { h, s, l } = hexToHsl(norm);
  if (s <= 9) {
    if (l >= 96) return 'Porcelain White';
    if (l >= 84) return 'Silver Mist';
    if (l >= 65) return 'Cool Pewter';
    if (l >= 42) return 'Slate Gray';
    if (l >= 22) return 'Charcoal Slate';
    return 'Obsidian Charcoal';
  }

  let baseHue = 'Red';
  if (h >= 15 && h < 42) baseHue = 'Orange';
  else if (h >= 42 && h < 65) baseHue = 'Amber';
  else if (h >= 65 && h < 85) baseHue = 'Lime';
  else if (h >= 85 && h < 155) baseHue = 'Green';
  else if (h >= 155 && h < 185) baseHue = 'Teal';
  else if (h >= 185 && h < 210) baseHue = 'Cyan';
  else if (h >= 210 && h < 252) baseHue = 'Blue';
  else if (h >= 252 && h < 285) baseHue = 'Indigo';
  else if (h >= 285 && h < 325) baseHue = 'Purple';
  else if (h >= 325 && h < 348) baseHue = 'Rose';

  if (l >= 82) return `Soft ${baseHue}`;
  if (l >= 64) return `Light ${baseHue}`;
  if (l <= 24) return `Deep ${baseHue}`;
  if (l <= 38) return `Dark ${baseHue}`;
  if (s >= 75) return `Vibrant ${baseHue}`;
  return `Muted ${baseHue}`;
}

/**
 * Generates 9 ordered tint-to-shade swatches preserving the source hue.
 */
export function getLighterToDarkerSteps(hexInput: string, count: number = 9): string[] {
  const norm = normalizeHex(hexInput) || '#2563EB';
  const { h, s } = hexToHsl(norm);
  const effSat = s < 8 ? 0 : clamp(s, 18, 92);
  const stepL = [92, 82, 72, 61, 50, 40, 31, 22, 14];
  return stepL.slice(0, count).map((l) => hslToHex(h, effSat, l));
}

export interface ColorSchemes {
  complementary: string[];
  analogous: string[];
  triadic: string[];
  splitComplementary: string[];
}

export function getColorSchemes(hexInput: string): ColorSchemes {
  const norm = normalizeHex(hexInput) || '#2563EB';
  const { h, s, l } = hexToHsl(norm);
  const safeSat = s < 12 ? 68 : s;
  const safeL = clamp(l, 28, 72);

  const atHue = (deg: number) => hslToHex((h + deg + 360) % 360, safeSat, safeL);

  return {
    complementary: [norm, atHue(180)],
    analogous: [atHue(-30), norm, atHue(30)],
    triadic: [norm, atHue(120), atHue(240)],
    splitComplementary: [norm, atHue(150), atHue(210)],
  };
}

export interface HoneycombCell {
  hex: string;
  row: number;
  col: number;
  cx: number;
  cy: number;
}

/**
 * Builds an authentic hexagonal spectral honeycomb (~91 cells in radius-5 axial coords)
 * suitable for SVG rendering inside the Standard tab.
 */
export function buildSpectralHoneycomb(radiusCells: number = 5, hexRadius: number = 11.5): HoneycombCell[] {
  const cells: HoneycombCell[] = [];
  const sqrt3 = Math.sqrt(3);
  const maxPixelDist = radiusCells * hexRadius * sqrt3;

  let rowIdx = 0;
  for (let r = -radiusCells; r <= radiusCells; r++) {
    const qMin = Math.max(-radiusCells, -r - radiusCells);
    const qMax = Math.min(radiusCells, -r + radiusCells);
    let colIdx = 0;

    for (let q = qMin; q <= qMax; q++) {
      // Pointy-top axial -> pixel
      const cx = hexRadius * sqrt3 * (q + r / 2);
      const cy = hexRadius * 1.5 * r;

      const dist = Math.hypot(cx, cy);
      const normDist = clamp(dist / (maxPixelDist || 1), 0, 1);

      let hex = '#FFFFFF';
      if (q === 0 && r === 0) {
        hex = '#FFFFFF';
      } else {
        const angleRad = Math.atan2(cy, cx);
        // Offset angle so top-right leans warm yellow/green and red sits on left/bottom-left nicely
        const deg = ((angleRad * 180) / Math.PI + 360) % 360;
        const sat = clamp(Math.round(normDist * 96), 14, 96);
        // Center bright pastel -> perimeter vivid rich tone
        const light = Math.round(92 - normDist * 42);
        hex = hslToHex(deg, sat, light);
      }

      cells.push({
        hex,
        row: rowIdx,
        col: colIdx,
        cx,
        cy,
      });
      colIdx++;
    }
    rowIdx++;
  }

  return cells;
}

export function loadSavedPalette(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [...DEFAULT_SAVED_PALETTE];
  }
  try {
    const raw = window.localStorage.getItem(SAVED_PALETTE_STORAGE_KEY);
    if (!raw) return [...DEFAULT_SAVED_PALETTE];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const normalized = parsed
        .map((c) => normalizeHex(c))
        .filter((c): c is string => Boolean(c));
      return normalized.length > 0 ? Array.from(new Set(normalized)).slice(0, 18) : [...DEFAULT_SAVED_PALETTE];
    }
  } catch {
    // Ignore storage restriction
  }
  return [...DEFAULT_SAVED_PALETTE];
}

export function saveSavedPalette(colors: string[]): string[] {
  const deduped = Array.from(
    new Set(colors.map((c) => normalizeHex(c)).filter((c): c is string => Boolean(c)))
  ).slice(0, 18);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(SAVED_PALETTE_STORAGE_KEY, JSON.stringify(deduped));
    } catch {
      // Ignore storage restriction
    }
  }
  return deduped;
}

export function loadRecentColors(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(RECENT_COLORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return Array.from(
        new Set(parsed.map((c) => normalizeHex(c)).filter((c): c is string => Boolean(c)))
      ).slice(0, 10);
    }
  } catch {
    // Ignore storage restriction
  }
  return [];
}

export function pushRecentColor(hexInput: string | undefined | null): string[] {
  const norm = normalizeHex(hexInput);
  if (!norm) return loadRecentColors();
  const prev = loadRecentColors();
  const next = [norm, ...prev.filter((c) => c !== norm)].slice(0, 10);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(RECENT_COLORS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage restriction
    }
  }
  return next;
}
