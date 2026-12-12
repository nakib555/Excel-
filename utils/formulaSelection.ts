import { parseCellId, getCellId, numToChar } from './helpers';
import { FUNCTION_DEFINITIONS, FUNCTION_NAMES, FunctionDefinition } from '../app/constants/functionDefinitions';

export interface FormulaPointContext {
  canPoint: boolean;
  mode: 'insert' | 'replace';
  replaceStart: number;
  replaceEnd: number;
}

export interface FormulaPointSession {
  cellId: string;
  draft: string;
  cursor: number;
  source: 'grid' | 'formulabar' | 'mobile';
  pointStart?: number;
  pointEnd?: number;
  isPickingOnGrid?: boolean;
}

export interface FormulaReferenceSpan {
  ref: string;
  start: number;
  end: number;
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  color: string;
  fillColor: string;
}

export interface ActiveFunctionHelp {
  name: string;
  definition: FunctionDefinition;
  activeParamIndex: number;
}

export const REFERENCE_PALETTE: { stroke: string; fill: string }[] = [
  { stroke: '#2563EB', fill: 'rgba(37, 99, 235, 0.10)' }, // Cobalt
  { stroke: '#059669', fill: 'rgba(5, 150, 105, 0.10)' }, // Emerald
  { stroke: '#7C3AED', fill: 'rgba(124, 58, 237, 0.10)' }, // Violet
  { stroke: '#D97706', fill: 'rgba(217, 119, 6, 0.10)' }, // Amber
  { stroke: '#E11D48', fill: 'rgba(225, 29, 72, 0.10)' }, // Rose
  { stroke: '#0891B2', fill: 'rgba(8, 145, 178, 0.10)' }, // Cyan
];

/**
 * Checks whether cursorPos falls inside an unclosed double-quoted string literal.
 */
export const isInsideStringLiteral = (text: string, cursorPos: number): boolean => {
  let inQuotes = false;
  const limit = Math.min(cursorPos, text.length);
  for (let i = 0; i < limit; i++) {
    if (text[i] === '"') {
      inQuotes = !inQuotes;
    }
  }
  return inQuotes;
};

/**
 * Normalizes two cell IDs (e.g. D4, B2) into canonical Excel range notation (B2:D4 or B2).
 */
export const formatCellRangeRef = (startId: string, endId?: string): string => {
  const s = parseCellId(startId.toUpperCase());
  if (!s) return startId.toUpperCase();
  if (!endId || endId.toUpperCase() === startId.toUpperCase()) {
    return getCellId(s.col, s.row);
  }
  const e = parseCellId(endId.toUpperCase());
  if (!e) return getCellId(s.col, s.row);

  const minCol = Math.min(s.col, e.col);
  const maxCol = Math.max(s.col, e.col);
  const minRow = Math.min(s.row, e.row);
  const maxRow = Math.max(s.row, e.row);

  const topLeft = getCellId(minCol, minRow);
  const bottomRight = getCellId(maxCol, maxRow);
  return topLeft === bottomRight ? topLeft : `${topLeft}:${bottomRight}`;
};

const DELIMITER_END_REGEX = /[=(,;+\-*/^&<>:]\s*$/;
const DELIMITER_CHAR_REGEX = /[=(,;+\-*/^&<>\s]/;
const CELL_REF_TOKEN_REGEX = /(\$?[A-Z]{1,3}\$?[1-9][0-9]*(?::\$?[A-Z]{1,3}\$?[1-9][0-9]*)?)$/i;

/**
 * Determines whether clicking/dragging cells in the grid should point a cell/range reference
 * into the formula at `cursorPos`, and returns the exact slice range `[replaceStart, replaceEnd]`.
 */
export const isFormulaPointContext = (formula: string, cursorPos: number): FormulaPointContext => {
  const clamped = Math.max(0, Math.min(cursorPos, formula.length));
  if (!formula || !formula.startsWith('=')) {
    return { canPoint: false, mode: 'insert', replaceStart: clamped, replaceEnd: clamped };
  }

  if (isInsideStringLiteral(formula, clamped)) {
    return { canPoint: false, mode: 'insert', replaceStart: clamped, replaceEnd: clamped };
  }

  const before = formula.slice(0, clamped);
  const after = formula.slice(clamped);

  if (DELIMITER_END_REGEX.test(before)) {
    return {
      canPoint: true,
      mode: 'insert',
      replaceStart: clamped,
      replaceEnd: clamped,
    };
  }

  const afterTailMatch = after.match(/^[:$A-Z0-9]*/i);
  const tailLen = afterTailMatch ? afterTailMatch[0].length : 0;
  const combinedSlice = before + after.slice(0, tailLen);

  const charRightOfToken = after[tailLen] || '';
  if (charRightOfToken && /[A-Z0-9_(]/i.test(charRightOfToken)) {
    return { canPoint: false, mode: 'insert', replaceStart: clamped, replaceEnd: clamped };
  }

  const tokenMatch = combinedSlice.match(CELL_REF_TOKEN_REGEX);
  if (tokenMatch && tokenMatch.index !== undefined) {
    const tokenStart = tokenMatch.index;
    const prevChar = tokenStart > 0 ? combinedSlice[tokenStart - 1] : '';
    if (tokenStart > 0 && DELIMITER_CHAR_REGEX.test(prevChar)) {
      return {
        canPoint: true,
        mode: 'replace',
        replaceStart: tokenStart,
        replaceEnd: tokenStart + tokenMatch[0].length,
      };
    }
  }

  return { canPoint: false, mode: 'insert', replaceStart: clamped, replaceEnd: clamped };
};

/**
 * Inserts or replaces a pointed range token inside a formula string and returns the new formula & caret index.
 */
export const applyPointedRangeToFormula = (
  formula: string,
  replaceStart: number,
  replaceEnd: number,
  rangeRef: string
): { nextFormula: string; nextCursor: number; tokenStart: number; tokenEnd: number } => {
  const safeStart = Math.max(0, Math.min(replaceStart, formula.length));
  const safeEnd = Math.max(safeStart, Math.min(replaceEnd, formula.length));
  const nextFormula = formula.slice(0, safeStart) + rangeRef + formula.slice(safeEnd);
  const tokenEnd = safeStart + rangeRef.length;
  return {
    nextFormula,
    nextCursor: tokenEnd,
    tokenStart: safeStart,
    tokenEnd,
  };
};

/**
 * Extracts all cell & range references outside quoted strings in a formula for Grid color-coded highlights.
 */
export const extractFormulaReferences = (formula: string): FormulaReferenceSpan[] => {
  if (!formula || !formula.startsWith('=')) return [];

  const spans: FormulaReferenceSpan[] = [];
  let masked = '';
  let inQuotes = false;
  for (let i = 0; i < formula.length; i++) {
    const ch = formula[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      masked += ' ';
    } else {
      masked += inQuotes ? ' ' : ch;
    }
  }

  const regex = /(^|[^A-Z0-9_!])(\$?[A-Z]{1,3}\$?[1-9][0-9]*(?::\$?[A-Z]{1,3}\$?[1-9][0-9]*)?)(?![A-Z0-9_(])/gi;
  let match: RegExpExecArray | null;
  let colorIdx = 0;

  while ((match = regex.exec(masked)) !== null) {
    const prefix = match[1] || '';
    const rawRef = match[2];
    const start = match.index + prefix.length;
    const end = start + rawRef.length;

    const cleaned = rawRef.replace(/\$/g, '').toUpperCase();
    const parts = cleaned.split(':');
    const p1 = parseCellId(parts[0]);
    const p2 = parts[1] ? parseCellId(parts[1]) : p1;
    if (!p1 || !p2) continue;

    if (p1.col > 16383 || p2.col > 16383 || p1.row > 1048575 || p2.row > 1048575) continue;

    const palette = REFERENCE_PALETTE[colorIdx % REFERENCE_PALETTE.length];
    colorIdx++;

    spans.push({
      ref: `${numToChar(Math.min(p1.col, p2.col))}${Math.min(p1.row, p2.row) + 1}${
        parts[1] ? `:${numToChar(Math.max(p1.col, p2.col))}${Math.max(p1.row, p2.row) + 1}` : ''
      }`,
      start,
      end,
      minCol: Math.min(p1.col, p2.col),
      maxCol: Math.max(p1.col, p2.col),
      minRow: Math.min(p1.row, p2.row),
      maxRow: Math.max(p1.row, p2.row),
      color: palette.stroke,
      fillColor: palette.fill,
    });
  }

  return spans;
};

/**
 * Extracts matching Excel function autocomplete suggestions at `cursorPos` (supports dotted/numbered names like STDEV.S, LOG10).
 */
export const getFunctionAutocompleteToken = (
  text: string,
  cursor: number,
  maxCount = 20
): { start: number; end: number; token: string; matches: string[] } | null => {
  if (!text || !text.startsWith('=')) return null;
  const clamped = Math.max(0, Math.min(cursor, text.length));
  if (isInsideStringLiteral(text, clamped)) return null;

  let start = clamped;
  while (start > 0 && !/[\s=+\-*/^&<>;(),:]/.test(text[start - 1])) {
    start--;
  }
  const token = text.slice(start, clamped);
  if (!token || !/^[a-zA-Z][a-zA-Z0-9_.]*$/.test(token)) return null;

  const upper = token.toUpperCase();
  const matches = FUNCTION_NAMES.filter((fn) => fn.startsWith(upper)).slice(0, maxCount);
  if (matches.length === 0) return null;

  return { start, end: clamped, token, matches };
};

/**
 * Returns active enclosing function metadata and argument index at `cursorPos` (ignoring quoted parens/commas and supporting dotted function names).
 */
export const getActiveFunctionContext = (text: string, cursor: number): ActiveFunctionHelp | null => {
  if (!text || !text.startsWith('=')) return null;
  const clamped = Math.max(0, Math.min(cursor, text.length));
  const upToCursor = text.slice(0, clamped);

  // Build quote-status map left-to-right so backwards scan accurately ignores characters inside quotes
  const inQuoteAt: boolean[] = new Array(upToCursor.length).fill(false);
  let q = false;
  for (let i = 0; i < upToCursor.length; i++) {
    if (upToCursor[i] === '"') {
      inQuoteAt[i] = true;
      q = !q;
    } else {
      inQuoteAt[i] = q;
    }
  }

  let parenDepth = 0;
  let commaCount = 0;
  let openParenIdx = -1;

  for (let i = upToCursor.length - 1; i >= 0; i--) {
    if (inQuoteAt[i]) continue;
    const char = upToCursor[i];
    if (char === ')') {
      parenDepth++;
    } else if (char === '(') {
      if (parenDepth > 0) {
        parenDepth--;
      } else {
        openParenIdx = i;
        break;
      }
    } else if (char === ',' && parenDepth === 0) {
      commaCount++;
    }
  }

  if (openParenIdx === -1) return null;

  let fnStart = openParenIdx - 1;
  while (fnStart >= 0 && /[a-zA-Z0-9_.]/.test(upToCursor[fnStart])) {
    fnStart--;
  }
  const fnName = upToCursor.slice(fnStart + 1, openParenIdx).toUpperCase();
  const definition = FUNCTION_DEFINITIONS[fnName];
  if (!definition) return null;

  return {
    name: fnName,
    definition,
    activeParamIndex: commaCount,
  };
};

/**
 * Auto-closes trailing unclosed parentheses outside double-quoted string literals.
 */
export const autoCloseFormulaParens = (formula: string): string => {
  if (!formula || !formula.startsWith('=')) return formula;
  let openCount = 0;
  let inQuotes = false;
  for (let i = 0; i < formula.length; i++) {
    const ch = formula[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === '(') openCount++;
      else if (ch === ')' && openCount > 0) openCount--;
    }
  }
  return openCount > 0 ? formula + ')'.repeat(openCount) : formula;
};

/**
 * Checks whether a live formula draft is clearly unfinished (empty '=', unclosed '(', or trailing operator).
 */
export const isIncompleteFormula = (formula: string): boolean => {
  if (!formula || !formula.startsWith('=')) return false;
  const trimmed = formula.trimEnd();
  if (trimmed === '=') return true;

  let openCount = 0;
  let inQuotes = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === '(') openCount++;
      else if (ch === ')' && openCount > 0) openCount--;
    }
  }
  if (openCount > 0) return true;
  if (!inQuotes && /[+\-*/^&<>=,(;:]$/.test(trimmed)) return true;
  return false;
};


