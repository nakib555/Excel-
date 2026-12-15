
import { CellId, CellStyle, FillPatternType, NavigationDirection } from '../types';

/**
 * Converts a 0-based column index to Excel letter format (0 -> A, 25 -> Z, 26 -> AA)
 */
export const numToChar = (num: number): string => {
  let s = '';
  let t;
  while (num > -1) {
    t = (num) % 26;
    s = String.fromCharCode(t + 65) + s;
    num = (num - t) / 26 - 1;
  }
  return s;
};

/**
 * Converts Excel letter format to 0-based column index (A -> 0, Z -> 25, AA -> 26)
 */
export const charToNum = (s: string): number => {
  let num = 0;
  for (let i = 0; i < s.length; i++) {
    num = num * 26 + (s.charCodeAt(i) - 64);
  }
  return num - 1;
};

/**
 * Parses a cell ID (e.g., "A1") into { col: 0, row: 0 }
 */
export const parseCellId = (id: CellId): { col: number; row: number } | null => {
  const match = id.match(/^([A-Z]+)([0-9]+)$/);
  if (!match) return null;
  
  const colStr = match[1];
  const rowStr = match[2];
  
  return {
    col: charToNum(colStr),
    row: parseInt(rowStr, 10) - 1
  };
};

/**
 * Generates a cell ID from coordinates (e.g., 0, 0 -> "A1")
 */
export const getCellId = (col: number, row: number): CellId => {
  return `${numToChar(col)}${row + 1}`;
};

/**
 * Generates a range of cell IDs between two cells (inclusive)
 */
export const getRange = (start: CellId, end: CellId): CellId[] => {
  const s = parseCellId(start);
  const e = parseCellId(end);
  if (!s || !e) return [];

  const minCol = Math.min(s.col, e.col);
  const maxCol = Math.max(s.col, e.col);
  const minRow = Math.min(s.row, e.row);
  const maxRow = Math.max(s.row, e.row);

  const range: CellId[] = [];
  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      range.push(getCellId(c, r));
    }
  }
  return range;
};

/**
 * Calculates the next cell ID based on a direction vector
 */
export const getNextCellId = (currentId: string, dRow: number, dCol: number, maxRows: number, maxCols: number): string => {
  const coords = parseCellId(currentId);
  if (!coords) return currentId;
  
  const newRow = Math.max(0, Math.min(maxRows - 1, coords.row + dRow));
  const newCol = Math.max(0, Math.min(maxCols - 1, coords.col + dCol));
  
  return getCellId(newCol, newRow);
};

/**
 * Parses a merge string like "F3:F12" into normalized coordinate bounds.
 */
export const parseMergeRangeBounds = (mergeStr: string): { minCol: number; maxCol: number; minRow: number; maxRow: number; masterId: string } | null => {
  const parts = mergeStr.split(':');
  const p1 = parseCellId(parts[0]);
  const p2 = parts[1] ? parseCellId(parts[1]) : p1;
  if (!p1 || !p2) return null;
  const minCol = Math.min(p1.col, p2.col);
  const maxCol = Math.max(p1.col, p2.col);
  const minRow = Math.min(p1.row, p2.row);
  const maxRow = Math.max(p1.row, p2.row);
  return { minCol, maxCol, minRow, maxRow, masterId: getCellId(minCol, minRow) };
};

/**
 * Finds the merge master ID if `cellId` falls inside a merged region; otherwise returns `cellId`.
 */
export const resolveMergeMasterId = (cellId: string, merges: string[] = []): string => {
  const p = parseCellId(cellId);
  if (!p || !merges.length) return cellId;
  for (const m of merges) {
    const b = parseMergeRangeBounds(m);
    if (b && p.col >= b.minCol && p.col <= b.maxCol && p.row >= b.minRow && p.row <= b.maxRow) {
      return b.masterId;
    }
  }
  return cellId;
};

/**
 * Expands a rectangular selection box iteratively so intersecting merged cells are included completely (Excel behavior).
 */
export const expandBoundsWithMerges = (
  minCol: number,
  maxCol: number,
  minRow: number,
  maxRow: number,
  merges: string[] = []
): { minCol: number; maxCol: number; minRow: number; maxRow: number } => {
  let c1 = Math.min(minCol, maxCol);
  let c2 = Math.max(minCol, maxCol);
  let r1 = Math.min(minRow, maxRow);
  let r2 = Math.max(minRow, maxRow);
  if (!merges.length) return { minCol: c1, maxCol: c2, minRow: r1, maxRow: r2 };

  const parsedMerges = merges.map(parseMergeRangeBounds).filter(Boolean) as NonNullable<ReturnType<typeof parseMergeRangeBounds>>[];
  let changed = true;
  while (changed) {
    changed = false;
    for (const m of parsedMerges) {
      const overlaps = !(m.maxCol < c1 || m.minCol > c2 || m.maxRow < r1 || m.minRow > r2);
      if (overlaps) {
        if (m.minCol < c1) { c1 = m.minCol; changed = true; }
        if (m.maxCol > c2) { c2 = m.maxCol; changed = true; }
        if (m.minRow < r1) { r1 = m.minRow; changed = true; }
        if (m.maxRow > r2) { r2 = m.maxRow; changed = true; }
      }
    }
  }
  return { minCol: c1, maxCol: c2, minRow: r1, maxRow: r2 };
};

/**
 * Cycles the active cell within a multi-cell selection on Enter/Shift+Enter/Tab/Shift+Tab without clearing selectionRange.
 * Returns null if selection has <= 1 logical cell (or merged single block).
 */
export const getNextCellInSelection = (
  activeCell: string,
  selectionRange: string[],
  direction: NavigationDirection,
  merges: string[] = []
): string | null => {
  if (!selectionRange || selectionRange.length <= 1) return null;

  // Build deduplicated logical focus cells (skipping covered cells inside merges)
  const seenMasters = new Set<string>();
  const logicalCells: { id: string; col: number; row: number }[] = [];
  for (const id of selectionRange) {
    const masterId = resolveMergeMasterId(id, merges);
    if (seenMasters.has(masterId)) continue;
    seenMasters.add(masterId);
    const p = parseCellId(masterId);
    if (p) logicalCells.push({ id: masterId, col: p.col, row: p.row });
  }
  if (logicalCells.length <= 1) return null;

  const isHorizontal = direction === 'left' || direction === 'right';
  const ordered = [...logicalCells].sort((a, b) => {
    if (isHorizontal) {
      return a.row !== b.row ? a.row - b.row : a.col - b.col;
    }
    return a.col !== b.col ? a.col - b.col : a.row - b.row;
  });

  const currentMaster = resolveMergeMasterId(activeCell, merges);
  const currentIdx = ordered.findIndex((c) => c.id === currentMaster);
  const step = direction === 'up' || direction === 'left' ? -1 : 1;
  if (currentIdx === -1) return ordered[0].id;
  const nextIdx = (currentIdx + step + ordered.length) % ordered.length;
  return ordered[nextIdx].id;
};

/**
 * FORMATTER CACHE (Flyweight)
 * drastically reduces garbage collection during scrolling by reusing Intl objects
 */
const formatterCache = new Map<string, Intl.NumberFormat>();
const dateTimeFormatterCache = new Map<string, Intl.DateTimeFormat>();

export const normalizeFormatLocale = (locale?: string): string => {
  if (!locale || locale === 'en-US') return 'en-US';
  if (locale === 'en-UK') return 'en-GB';
  return locale;
};

const getFormatter = (
  type: string,
  decimals: number,
  currency: string = 'USD',
  locale: string = 'en-US',
  useGrouping: boolean = true
): Intl.NumberFormat => {
  const safeLocale = normalizeFormatLocale(locale);
  const key = `${type}:${decimals}:${currency}:${safeLocale}:${useGrouping}`;
  if (!formatterCache.has(key)) {
    const options: Intl.NumberFormatOptions = {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping,
    };

    if ((type === 'currency' || type === 'accounting') && currency) {
      options.style = 'currency';
      options.currency = currency;
      if (type === 'accounting') {
        options.currencySign = 'accounting';
      }
    } else if (type === 'percent') {
      options.style = 'percent';
    } else if (type === 'scientific') {
      options.notation = 'scientific';
    }

    try {
      formatterCache.set(key, new Intl.NumberFormat(safeLocale, options));
    } catch {
      if (options.style === 'currency') {
        options.currency = 'USD';
        try {
          formatterCache.set(key, new Intl.NumberFormat('en-US', options));
        } catch {
          formatterCache.set(key, new Intl.NumberFormat('en-US'));
        }
      } else {
        formatterCache.set(key, new Intl.NumberFormat('en-US'));
      }
    }
  }
  return formatterCache.get(key)!;
};

const getDateFormatter = (
  type: 'shortDate' | 'longDate' | 'monthDay' | 'dateTime' | 'time' | 'time24',
  locale: string = 'en-US'
): Intl.DateTimeFormat => {
  const safeLocale = normalizeFormatLocale(locale);
  const key = `${type}:${safeLocale}`;
  if (!dateTimeFormatterCache.has(key)) {
    const options: Intl.DateTimeFormatOptions = {};
    if (type === 'shortDate') {
      options.month = 'numeric';
      options.day = 'numeric';
      options.year = 'numeric';
    } else if (type === 'longDate') {
      options.weekday = 'long';
      options.month = 'long';
      options.day = 'numeric';
      options.year = 'numeric';
    } else if (type === 'monthDay') {
      options.month = 'numeric';
      options.day = 'numeric';
    } else if (type === 'dateTime') {
      options.month = 'numeric';
      options.day = 'numeric';
      options.year = '2-digit';
      options.hour = 'numeric';
      options.minute = '2-digit';
      options.hour12 = true;
    } else if (type === 'time') {
      options.hour = 'numeric';
      options.minute = '2-digit';
      options.second = '2-digit';
      options.hour12 = true;
    } else if (type === 'time24') {
      options.hour = '2-digit';
      options.minute = '2-digit';
      options.hour12 = false;
    }
    try {
      dateTimeFormatterCache.set(key, new Intl.DateTimeFormat(safeLocale, options));
    } catch {
      dateTimeFormatterCache.set(key, new Intl.DateTimeFormat('en-US', options));
    }
  }
  return dateTimeFormatterCache.get(key)!;
};

// Excel Serial Date Conversion preserving fractional time (1 = 1900-01-01)
const excelDateToJSDate = (serial: number): Date => {
  const wholeDays = Math.floor(serial);
  const fracDay = serial - wholeDays;
  const totalSeconds = Math.round(fracDay * 86400);
  const utcMs = (wholeDays - 25569) * 86400 * 1000 + totalSeconds * 1000;
  const dateInfo = new Date(utcMs);
  return new Date(dateInfo.getTime() + dateInfo.getTimezoneOffset() * 60 * 1000);
};

const formatFractionValue = (num: number, precision: number = 2): string => {
  if (!Number.isFinite(num)) return String(num);
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  const whole = Math.floor(abs);
  const frac = abs - whole;
  if (frac < 1e-6) return `${sign}${whole}`;

  // Fixed denominators (e.g. 2, 4, 8, 16, 10, 100) vs max-digit mode (1, 2, 3)
  if ([2, 4, 8, 16, 10, 100].includes(precision)) {
    const den = precision;
    const numer = Math.round(frac * den);
    if (numer === 0) return `${sign}${whole}`;
    if (numer === den) return `${sign}${whole + 1}`;
    const prefix = whole > 0 ? `${whole} ` : '';
    return `${sign}${prefix}${numer}/${den}`;
  }

  const maxDen = precision === 1 ? 9 : precision === 3 ? 999 : 99;
  let bestNumer = 1;
  let bestDenom = 1;
  let minErr = Math.abs(frac - 1);

  for (let d = 1; d <= maxDen; d++) {
    const n = Math.round(frac * d);
    const err = Math.abs(frac - n / d);
    if (err < minErr - 1e-10) {
      minErr = err;
      bestNumer = n;
      bestDenom = d;
      if (err < 1e-7) break;
    }
  }

  if (bestNumer === 0) return `${sign}${whole}`;
  if (bestNumer === bestDenom) return `${sign}${whole + 1}`;
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const div = gcd(bestNumer, bestDenom);
  const n = bestNumer / div;
  const d = bestDenom / div;
  const prefix = whole > 0 ? `${whole} ` : '';
  return `${sign}${prefix}${n}/${d}`;
};

const splitCustomSections = (formatStr: string): string[] => {
  const sections: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < formatStr.length; i++) {
    const ch = formatStr[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      cur += ch;
    } else if (ch === ';' && !inQuotes) {
      sections.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  sections.push(cur);
  return sections;
};

const formatCustomPattern = (
  rawValue: string,
  num: number | null,
  formatStr: string,
  locale: string
): { text: string; isNegativeRed: boolean } => {
  const sections = splitCustomSections(formatStr);
  if (num === null) {
    const textSec = sections[3] || sections[0] || '@';
    const isRed = /\[red\]/i.test(textSec);
    const cleaned = textSec.replace(/\[[^\]]+\]/g, '').replace(/"([^"]*)"/g, '$1');
    return {
      text: cleaned.includes('@') ? cleaned.replace(/@/g, rawValue) : rawValue,
      isNegativeRed: isRed,
    };
  }

  const isNeg = num < 0;
  const isZero = num === 0;
  let sec = sections[0] || 'General';
  if (isNeg && sections[1]) sec = sections[1];
  else if (isZero && sections[2]) sec = sections[2];

  const isNegativeRed = /\[red\]/i.test(sec);
  // Strip color/condition brackets like [Red], [Blue], [$-409]
  let pattern = sec.replace(/\[[^\]]+\]/g, '').trim();
  if (!pattern || /^general$/i.test(pattern)) {
    return { text: String(num), isNegativeRed };
  }
  if (pattern === '@') {
    return { text: rawValue, isNegativeRed };
  }

  // Date/time token check
  if (/(yyyy|yy|mm|dd|hh|ss|am\/pm|h:mm)/i.test(pattern)) {
    const d = excelDateToJSDate(num);
    if (!Number.isNaN(d.getTime())) {
      const pad2 = (n: number) => String(n).padStart(2, '0');
      const yyyy = String(d.getFullYear());
      const yy = yyyy.slice(-2);
      const m = d.getMonth() + 1;
      const mm = pad2(m);
      const dd = pad2(d.getDate());
      const day = String(d.getDate());
      const h24 = d.getHours();
      const use12h = /am\/pm/i.test(pattern);
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      const hh = pad2(use12h ? h12 : h24);
      const h = String(use12h ? h12 : h24);
      const min = pad2(d.getMinutes());
      const ss = pad2(d.getSeconds());
      const ampm = h24 >= 12 ? 'PM' : 'AM';

      let out = pattern.replace(/"([^"]*)"/g, '$1');
      out = out.replace(/AM\/PM/gi, ampm);
      out = out.replace(/yyyy/gi, yyyy).replace(/yy/gi, yy);
      out = out.replace(/mmmm/gi, d.toLocaleString(normalizeFormatLocale(locale), { month: 'long' }));
      out = out.replace(/mmm/gi, d.toLocaleString(normalizeFormatLocale(locale), { month: 'short' }));
      // Disambiguate mm (minutes after : vs month)
      out = out.replace(/:mm/gi, `:${min}`).replace(/mm:/gi, `${min}:`);
      out = out.replace(/\bmm\b/gi, mm).replace(/\bm\b/gi, String(m));
      out = out.replace(/\bdd\b/gi, dd).replace(/\bd\b/gi, day);
      out = out.replace(/\bhh\b/gi, hh).replace(/\bh\b/gi, h);
      out = out.replace(/\bss\b/gi, ss);
      return { text: out, isNegativeRed };
    }
  }

  // Numeric pattern
  const hasExplicitNegSection = Boolean(isNeg && sections[1]);
  const workNum = hasExplicitNegSection ? Math.abs(num) : num;
  const hasPercent = pattern.includes('%');
  const scaled = hasPercent ? workNum * 100 : workNum;
  const isSci = /E[+-]0+/i.test(pattern);

  // Extract literals from pattern outside numeric placeholders
  const unquoted = pattern.replace(/"([^"]*)"/g, '$1');
  const decMatch = unquoted.match(/\.([0#]+)/);
  const decimals = decMatch ? decMatch[1].length : 0;
  const useGrouping = /[#0],[#0]/.test(unquoted);

  let coreFormatted: string;
  if (isSci) {
    coreFormatted = Math.abs(scaled).toExponential(decimals).replace('e', 'E');
    if (scaled < 0 && !hasExplicitNegSection) coreFormatted = `-${coreFormatted}`;
  } else {
    coreFormatted = getFormatter('number', decimals, 'USD', locale, useGrouping).format(
      hasExplicitNegSection ? Math.abs(scaled) : scaled
    );
  }

  // Replace the numeric placeholder block with formatted digits while preserving prefix/suffix currency/parens
  const numTokenRe = /[#0,]+(?:\.[0#]+)?(?:E[+-]0+)?/i;
  if (numTokenRe.test(unquoted)) {
    // Handle leading minus if negative is not handled by parens or explicit negative section
    const hasParens = /\([^)]*[#0]/.test(unquoted);
    if (hasParens) {
      coreFormatted = getFormatter('number', decimals, 'USD', locale, useGrouping).format(Math.abs(scaled));
    }
    const text = unquoted.replace(numTokenRe, coreFormatted);
    return { text, isNegativeRed };
  }

  return { text: coreFormatted, isNegativeRed };
};

export interface FormattedCellResult {
  text: string;
  isNegativeRed: boolean;
}

const STRICT_NUMERIC_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * Formats a cell value and returns styling metadata (e.g. red negative formatting).
 */
export const formatCellValueWithMeta = (value: string, style: CellStyle = {}): FormattedCellResult => {
  if (!value || value === '#ERR' || value.startsWith('#')) {
    return { text: value, isNegativeRed: false };
  }

  if (style.format === 'text') {
    return { text: value, isNegativeRed: false };
  }

  const trimmed = value.trim();
  const locale = normalizeFormatLocale(style.locale);
  const isNumeric = STRICT_NUMERIC_RE.test(trimmed);
  const num = isNumeric ? Number(trimmed) : NaN;

  if (style.format === 'custom' && style.formatString) {
    return formatCustomPattern(value, isNumeric && !Number.isNaN(num) ? num : null, style.formatString, locale);
  }

  if ((!style.format || style.format === 'general') && /^[a-zA-Z\s]+$/.test(value)) {
    return { text: value, isNegativeRed: false };
  }

  if (!isNumeric || Number.isNaN(num)) {
    return { text: value, isNegativeRed: false };
  }

  const decimals = style.decimalPlaces ?? 2;
  const hasExplicitEmptyCurrency = style.currencySymbol === '';
  const currency = style.currencySymbol || 'USD';
  const negFmt = style.negativeFormat || 'minus';

  const applyNegativeRule = (formattedAbs: string): FormattedCellResult => {
    if (num >= 0) return { text: formattedAbs, isNegativeRed: false };
    switch (negFmt) {
      case 'red':
        return { text: formattedAbs, isNegativeRed: true };
      case 'parens':
        return { text: `(${formattedAbs})`, isNegativeRed: false };
      case 'redParens':
        return { text: `(${formattedAbs})`, isNegativeRed: true };
      case 'minus':
      default:
        return { text: `-${formattedAbs}`, isNegativeRed: false };
    }
  };

  switch (style.format) {
    case 'currency': {
      const absFormatted = hasExplicitEmptyCurrency
        ? getFormatter('comma', decimals, '', locale, true).format(Math.abs(num))
        : getFormatter('currency', decimals, currency, locale, true).format(Math.abs(num));
      return applyNegativeRule(absFormatted);
    }
    case 'accounting': {
      const text = hasExplicitEmptyCurrency
        ? getFormatter('comma', decimals, '', locale, true).format(num)
        : getFormatter('accounting', decimals, currency, locale, true).format(num);
      return { text, isNegativeRed: false };
    }
    case 'comma':
    case 'number': {
      const useGrouping = style.format === 'comma';
      const absFormatted = getFormatter('number', decimals, '', locale, useGrouping).format(Math.abs(num));
      return applyNegativeRule(absFormatted);
    }
    case 'percent':
      return {
        text: getFormatter('percent', decimals, '', locale, true).format(num),
        isNegativeRed: false,
      };
    case 'scientific':
      return {
        text: getFormatter('scientific', decimals, '', locale, false).format(num),
        isNegativeRed: false,
      };
    case 'isoDate': {
      const date = excelDateToJSDate(num);
      if (Number.isNaN(date.getTime())) return { text: value, isNegativeRed: false };
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return { text: `${y}-${m}-${d}`, isNegativeRed: false };
    }
    case 'shortDate':
    case 'longDate':
    case 'monthDay':
    case 'dateTime':
    case 'time':
    case 'time24': {
      const date = excelDateToJSDate(num);
      if (Number.isNaN(date.getTime())) return { text: value, isNegativeRed: false };
      return { text: getDateFormatter(style.format, locale).format(date), isNegativeRed: false };
    }
    case 'fraction':
      return {
        text: formatFractionValue(num, style.fractionDigits ?? 2),
        isNegativeRed: false,
      };
    default:
      return { text: value, isNegativeRed: false };
  }
};

/**
 * Formats a cell value based on its style configuration
 */
export const formatCellValue = (value: string, style: CellStyle = {}): string => {
  return formatCellValueWithMeta(value, style).text;
};

/**
 * Returns deterministic CSS properties for Excel-style fill patterns.
 */
export const getFillPatternCss = (
  fillPattern?: FillPatternType | string,
  fillPatternColor?: string
): Record<string, string> => {
  if (!fillPattern || fillPattern === 'none') return {};
  const c = !fillPatternColor || fillPatternColor === 'automatic' ? '#0f172a' : fillPatternColor;
  switch (fillPattern) {
    case 'solid':
      return { backgroundColor: c };
    case '75_gray':
      return { backgroundImage: `radial-gradient(${c} 1.5px, transparent 0)`, backgroundSize: '3px 3px' };
    case '50_gray':
      return { backgroundImage: `radial-gradient(${c} 1px, transparent 0)`, backgroundSize: '3px 3px' };
    case '25_gray':
      return { backgroundImage: `radial-gradient(${c} 1px, transparent 0)`, backgroundSize: '5px 5px' };
    case 'horiz_stripe':
      return {
        backgroundImage: `linear-gradient(0deg, ${c} 25%, transparent 25%, transparent 50%, ${c} 50%, ${c} 75%, transparent 75%, transparent)`,
        backgroundSize: '4px 4px',
      };
    case 'vert_stripe':
      return {
        backgroundImage: `linear-gradient(90deg, ${c} 25%, transparent 25%, transparent 50%, ${c} 50%, ${c} 75%, transparent 75%, transparent)`,
        backgroundSize: '4px 4px',
      };
    case 'rev_diag_stripe':
      return { backgroundImage: `repeating-linear-gradient(45deg, ${c}, ${c} 1px, transparent 1px, transparent 4px)` };
    case 'diag_stripe':
      return { backgroundImage: `repeating-linear-gradient(-45deg, ${c}, ${c} 1px, transparent 1px, transparent 4px)` };
    case 'diag_cross':
      return {
        backgroundImage: `linear-gradient(45deg, ${c} 25%, transparent 25%, transparent 75%, ${c} 75%, ${c}), linear-gradient(-45deg, ${c} 25%, transparent 25%, transparent 75%, ${c} 75%, ${c})`,
        backgroundSize: '4px 4px',
      };
    case 'thick_diag_cross':
      return {
        backgroundImage: `linear-gradient(45deg, ${c} 35%, transparent 35%, transparent 65%, ${c} 65%, ${c}), linear-gradient(-45deg, ${c} 35%, transparent 35%, transparent 65%, ${c} 65%, ${c})`,
        backgroundSize: '6px 6px',
      };
    case 'thin_horiz_stripe':
      return { backgroundImage: `linear-gradient(0deg, ${c} 1px, transparent 1px)`, backgroundSize: '100% 3px' };
    case 'thin_vert_stripe':
      return { backgroundImage: `linear-gradient(90deg, ${c} 1px, transparent 1px)`, backgroundSize: '3px 100%' };
    case 'thin_rev_diag_stripe':
      return { backgroundImage: `repeating-linear-gradient(45deg, ${c}, ${c} 0.5px, transparent 0.5px, transparent 4px)` };
    case 'thin_diag_stripe':
      return { backgroundImage: `repeating-linear-gradient(-45deg, ${c}, ${c} 0.5px, transparent 0.5px, transparent 4px)` };
    case 'thin_horiz_cross':
      return {
        backgroundImage: `linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`,
        backgroundSize: '4px 4px',
      };
    case 'thin_diag_cross':
      return {
        backgroundImage: `linear-gradient(45deg, ${c} 0.5px, transparent 0.5px), linear-gradient(-45deg, ${c} 0.5px, transparent 0.5px)`,
        backgroundSize: '6px 6px',
      };
    default:
      return {};
  }
};

export const isCellLockedOnProtectedSheet = (
  isSheetProtected: boolean | undefined,
  style: CellStyle | undefined
): boolean => {
  if (!isSheetProtected) return false;
  return style?.protection?.locked !== false;
};

export const isFormulaHiddenOnProtectedSheet = (
  isSheetProtected: boolean | undefined,
  style: CellStyle | undefined
): boolean => {
  if (!isSheetProtected) return false;
  return Boolean(style?.protection?.hidden);
};

/**
 * MEMORY COMPRESSION HELPERS (Flyweight Pattern)
 */

// Recursive deterministic stringify to handle nested objects (borders, protection)
const deterministicStringify = (obj: any): string => {
    if (obj === null || typeof obj !== 'object') {
        return String(obj);
    }
    if (Array.isArray(obj)) {
        return '[' + obj.map(deterministicStringify).join(',') + ']';
    }
    const keys = Object.keys(obj).sort();
    return '{' + keys.map(k => `${k}:${deterministicStringify(obj[k])}`).join(',') + '}';
};

// Generate a deterministic hash for a style object
export const hashStyle = (style: CellStyle): string => {
    return deterministicStringify(style);
};

// Find or Create a style in the registry
export const getStyleId = (
    registry: Record<string, CellStyle>, 
    newStyle: CellStyle
): { id: string, registry: Record<string, CellStyle> } => {
    const hash = hashStyle(newStyle);
    if (!hash) return { id: "", registry }; // Empty style

    // Implementation: Search for existing value
    // This O(N) lookup is fine because N (number of unique styles) is typically small (< 1000) even in large sheets.
    for (const [id, style] of Object.entries(registry)) {
        if (hashStyle(style) === hash) {
            return { id, registry };
        }
    }

    // Create new ID
    const newId = `s${Object.keys(registry).length + 1}`; // e.g. "s1", "s2"
    return {
        id: newId,
        registry: { ...registry, [newId]: newStyle }
    };
};

/**
 * MERGE HELPERS
 */
export const checkIntersect = (range1: string, range2: string): boolean => {
    const s1 = parseCellId(range1.split(':')[0]);
    const e1 = parseCellId(range1.split(':')[1] || range1.split(':')[0]);
    const s2 = parseCellId(range2.split(':')[0]);
    const e2 = parseCellId(range2.split(':')[1] || range2.split(':')[0]);
    
    if (!s1 || !e1 || !s2 || !e2) return false;

    // Check overlaps
    return !(
        e1.col < s2.col || 
        s1.col > e2.col || 
        e1.row < s2.row || 
        s1.row > e2.row
    );
};

export const getMergeRangeDimensions = (
    range: string, 
    colWidths: Record<string, number>, 
    rowHeights: Record<number, number>,
    defaultW: number,
    defaultH: number
) => {
    const s = parseCellId(range.split(':')[0]);
    const e = parseCellId(range.split(':')[1] || range.split(':')[0]);
    if (!s || !e) return { width: defaultW, height: defaultH, top: 0, left: 0 };

    let width = 0;
    let height = 0;

    for (let c = s.col; c <= e.col; c++) {
        width += colWidths[numToChar(c)] ?? defaultW;
    }
    for (let r = s.row; r <= e.row; r++) {
        height += rowHeights[r] ?? defaultH;
    }

    return { width, height };
};

// Canvas context for text measurement
let measureCtx: CanvasRenderingContext2D | null = null;

export const measureTextWidth = (text: string, fontSize: number = 13, fontFamily: string = 'Inter, sans-serif', bold: boolean = false, italic: boolean = false): number => {
    if (!text) return 0;
    if (typeof document !== 'undefined') {
        if (!measureCtx) {
            const canvas = document.createElement('canvas');
            measureCtx = canvas.getContext('2d');
        }
        if (measureCtx) {
            measureCtx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${fontSize}px ${fontFamily}`;
            const measured = measureCtx.measureText(text).width;
            if (measured > 0) return measured;
        }
    }
    return text.length * fontSize * (bold ? 0.62 : 0.56);
};

// --- AUTO-RESIZE CALCULATION ---
export const calculateRotatedDimensions = (text: string, style: CellStyle): { width: number, height: number } => {
    const rotation = style.textRotation || 0;
    const isVertical = style.verticalText;
    const shrinkToFit = style.shrinkToFit;
    
    // If no content, return 0
    if (!text) return { width: 0, height: 0 };

    const fontSize = style.fontSize || 13;
    const fontFamily = style.fontFamily || 'Inter, sans-serif';
    const bold = !!style.bold;
    const italic = !!style.italic;

    // Use the formatted text to calculate actual visible dimensions
    const formattedText = formatCellValue(text, style);
    const lines = formattedText.split(/\r?\n/);

    // If standard text (no rotation/vertical) AND no shrinkToFit, return 0 (no forced resize)
    if (rotation === 0 && !isVertical && !shrinkToFit) return { width: 0, height: 0 };

    const textWidth = Math.max(0, ...lines.map((line) => measureTextWidth(line, fontSize, fontFamily, bold, italic)));
    // Line height estimation (Excel is roughly 1.3-1.5x)
    const lineHeight = fontSize * 1.4;
    const blockHeight = lineHeight * Math.max(1, lines.length);

    // Handle ShrinkToFit (Behaves as AutoFit) when not rotated
    if (rotation === 0 && !isVertical && shrinkToFit) {
        return { 
            width: Math.ceil(textWidth) + 16, // + padding
            height: Math.ceil(blockHeight) + 6
        }; 
    }

    if (isVertical) {
        // Stacked text vertical height
        const charCount = formattedText.replace(/\r?\n/g, '').length;
        const h = (charCount * fontSize) + (charCount * 2) + 10;
        // Width is roughly one char width per column line + padding
        const w = (fontSize * Math.max(1, lines.length)) + 10; 
        return { width: w, height: h }; 
    }

    const rad = (Math.abs(rotation) * Math.PI) / 180;
    // Bounding box: 
    // Height = Width * sin(theta) + Height * cos(theta)
    // Width = Width * cos(theta) + Height * sin(theta)
    
    const h = (textWidth * Math.sin(rad)) + (blockHeight * Math.cos(rad));
    const w = (textWidth * Math.cos(rad)) + (blockHeight * Math.sin(rad));
    
    // Add comfortable padding like Excel
    return { 
        width: Math.ceil(w) + 14, 
        height: Math.ceil(h) + 10 
    }; 
};

// --- ROW AUTO-FIT HELPER ---
// Calculates required height for a cell including explicit newlines, wrapped text, and insets
export const calculateCellHeight = (
    text: string,
    style: CellStyle,
    colWidth: number,
    options?: {
        rightActionInset?: number;
        measureFn?: (text: string, fontSize: number, fontFamily: string, bold: boolean, italic: boolean) => number;
    }
): number => {
    if (!text) return 0;
    
    // Formatting
    const formattedText = formatCellValue(text, style);
    
    // Style Props
    const fontSize = style.fontSize || 13;
    const fontFamily = style.fontFamily || 'DM Sans, Inter, sans-serif';
    const bold = !!style.bold;
    const italic = !!style.italic;
    const lineHeight = fontSize * 1.4;
    const measure = options?.measureFn || measureTextWidth;
    
    // 1. Rotation takes precedence
    if (style.textRotation || style.verticalText) {
        const dims = calculateRotatedDimensions(text, style);
        return dims.height;
    }

    const explicitLines = formattedText.split(/\r?\n/);
    
    // 2. Wrap Text (respects both explicit newlines and soft line wraps)
    if (style.wrapText) {
        const padding = 12 + (style.indent || 0) * 10 + (options?.rightActionInset || 0);
        const avail = Math.max(16, colWidth - padding);
        let totalLines = 0;
        for (const line of explicitLines) {
            if (!line) {
                totalLines += 1;
                continue;
            }
            const lineWidth = measure(line, fontSize, fontFamily, bold, italic);
            totalLines += Math.max(1, Math.ceil(lineWidth / avail));
        }
        return Math.ceil(totalLines * lineHeight) + 8;
    }
    
    // 3. Default (respects explicit newlines)
    return Math.ceil(Math.max(1, explicitLines.length) * lineHeight) + 6;
};

// Kept for backward compatibility if needed, wrapping new function
export const calculateRequiredHeight = (text: string, style: CellStyle): number => {
    return calculateRotatedDimensions(text, style).height;
};
