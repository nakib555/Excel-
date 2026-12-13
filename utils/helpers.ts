
import { CellId, CellStyle, NavigationDirection } from '../types';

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

const getFormatter = (type: string, decimals: number, currency: string = 'USD'): Intl.NumberFormat => {
    const key = `${type}:${decimals}:${currency}`;
    if (!formatterCache.has(key)) {
        const options: Intl.NumberFormatOptions = {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        };
        
        if (type === 'currency' || type === 'accounting') {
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
        // 'comma' uses default decimal formatting

        try {
            formatterCache.set(key, new Intl.NumberFormat('en-US', options));
        } catch (e) {
            console.warn(`Formatting error for key "${key}":`, e);
            // Fallback for invalid currency codes
            if (options.style === 'currency') {
                options.currency = 'USD';
                try {
                    formatterCache.set(key, new Intl.NumberFormat('en-US', options));
                } catch {
                    // Total fallback if even USD fails (unlikely)
                    formatterCache.set(key, new Intl.NumberFormat('en-US'));
                }
            } else {
                formatterCache.set(key, new Intl.NumberFormat('en-US'));
            }
        }
    }
    return formatterCache.get(key)!;
};

const getDateFormatter = (type: 'shortDate' | 'longDate' | 'time'): Intl.DateTimeFormat => {
    const key = type;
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
        } else if (type === 'time') {
            options.hour = 'numeric';
            options.minute = 'numeric';
            options.second = 'numeric';
        }
        dateTimeFormatterCache.set(key, new Intl.DateTimeFormat('en-US', options));
    }
    return dateTimeFormatterCache.get(key)!;
};

// Excel Serial Date Conversion (1 = 1900-01-01)
// JS uses 1970-01-01. The diff is roughly 25569 days.
const excelDateToJSDate = (serial: number) => {
   // Adjust for Excel leap year bug and timezone (simplistic approach for visual parity)
   const utc_days  = Math.floor(serial - 25569);
   const utc_value = utc_days * 86400;
   const date_info = new Date(utc_value * 1000);
   // Adding timezone offset to force "local" appearance matching input usually
   return new Date(date_info.getTime() + date_info.getTimezoneOffset() * 60 * 1000);
};

/**
 * Formats a cell value based on its style configuration
 */
export const formatCellValue = (value: string, style: CellStyle = {}): string => {
  if (!value || value === '#ERR') return value;
  
  if (style.format === 'text') return value;
  
  // Quick check for simple text to avoid parseFloat overhead unless we are doing numeric formatting
  if (!style.format && /^[a-zA-Z\s]+$/.test(value)) return value;

  const num = parseFloat(value);
  if (isNaN(num)) return value;

  const decimals = style.decimalPlaces ?? 2;
  const currency = style.currencySymbol || 'USD';

  switch (style.format) {
    case 'currency':
      return getFormatter('currency', decimals, currency).format(num);
    case 'accounting':
      return getFormatter('accounting', decimals, currency).format(num);
    case 'comma':
      return getFormatter('comma', decimals).format(num);
    case 'percent':
      return getFormatter('percent', decimals).format(num);
    case 'scientific':
      return getFormatter('scientific', decimals).format(num);
    case 'number':
        // Standard number format with separators
      return new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(num);
    case 'shortDate':
    case 'longDate':
    case 'time':
        // Heuristic: If number is > 59 (post-1900 bug), treat as date serial
        // If it's small, it might just be a number, but if user forces Date format, we try to date-ify it.
        const date = excelDateToJSDate(num);
        if (date.toString() === 'Invalid Date') return value;
        return getDateFormatter(style.format).format(date);
    case 'fraction':
        // Simple fraction approximation (e.g. 0.25 -> 1/4)
        // For MVP, just showing decimal or simple logic
        const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
        const len = num.toString().length - 2;
        let denominator = Math.pow(10, len);
        let numerator = num * denominator;
        const divisor = gcd(numerator, denominator);
        numerator /= divisor;
        denominator /= divisor;
        if (denominator === 1) return String(numerator);
        if (denominator > 1000) return num.toFixed(decimals); // fallback if too complex
        return `${Math.floor(numerator)}/${Math.floor(denominator)}`; 
    default:
      return value;
  }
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
