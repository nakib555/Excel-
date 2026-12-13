import { parseCellId, getCellId, numToChar } from './helpers';
import { FUNCTION_DEFINITIONS, FUNCTION_NAMES, FunctionDefinition } from '../app/constants/functionDefinitions';

export type FormulaPickMode = 'replace' | 'multi';

export type RefAbsolutismMode = 'relative' | 'absolute' | 'rowAbsolute' | 'colAbsolute';

export interface FormulaPointContext {
  canPoint: boolean;
  mode: 'insert' | 'replace' | 'append-multi';
  replaceStart: number;
  replaceEnd: number;
  prefixText?: string;
}

export interface FormulaPointSession {
  cellId: string;
  draft: string;
  cursor: number;
  source: 'grid' | 'formulabar' | 'mobile';
  pointStart?: number;
  pointEnd?: number;
  isPickingOnGrid?: boolean;
  pickMode?: FormulaPickMode;
}

export interface FormulaReferenceSpan {
  ref: string;
  rawRef: string;
  sheetName?: string;
  start: number;
  end: number;
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  color: string;
  fillColor: string;
  lockMode: RefAbsolutismMode;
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

const maskDoubleQuotedStrings = (formula: string): string => {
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
  return masked;
};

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
const FORMULA_REF_GLOBAL_REGEX =
  /(^|[^A-Z0-9_!'])((?:(?:'[^']+'|[A-Z0-9_.]+)!)?\$?[A-Z]{1,3}\$?[1-9][0-9]*(?::\$?[A-Z]{1,3}\$?[1-9][0-9]*)?)(?![A-Z0-9_(!])/gi;

const splitSheetPrefixAndBody = (rawRef: string): { prefix: string; sheetName?: string; body: string } => {
  const bangIdx = rawRef.indexOf('!');
  if (bangIdx === -1) {
    return { prefix: '', body: rawRef };
  }
  const prefix = rawRef.slice(0, bangIdx + 1);
  const rawSheet = rawRef.slice(0, bangIdx);
  const sheetName =
    rawSheet.startsWith("'") && rawSheet.endsWith("'") && rawSheet.length >= 2
      ? rawSheet.slice(1, -1)
      : rawSheet;
  return {
    prefix,
    sheetName,
    body: rawRef.slice(bangIdx + 1),
  };
};

export const getSingleCellAbsolutismMode = (cellToken: string): RefAbsolutismMode => {
  const m = cellToken.trim().match(/^(\$?)([A-Z]{1,3})(\$?)([1-9][0-9]*)$/i);
  if (!m) return 'relative';
  const hasCol = m[1] === '$';
  const hasRow = m[3] === '$';
  if (hasCol && hasRow) return 'absolute';
  if (!hasCol && hasRow) return 'rowAbsolute';
  if (hasCol && !hasRow) return 'colAbsolute';
  return 'relative';
};

export const getRawRefAbsolutismMode = (rawRef: string): RefAbsolutismMode => {
  const { body } = splitSheetPrefixAndBody(rawRef);
  const firstPart = body.split(':')[0] || body;
  return getSingleCellAbsolutismMode(firstPart);
};

export const formatAbsolutismLabel = (mode: RefAbsolutismMode): string => {
  switch (mode) {
    case 'absolute':
      return '$A$1';
    case 'rowAbsolute':
      return 'A$1';
    case 'colAbsolute':
      return '$A1';
    default:
      return 'A1';
  }
};

export const applyAbsolutismModeToCellToken = (cellToken: string, mode: RefAbsolutismMode): string => {
  const m = cellToken.trim().match(/^\$?([A-Z]{1,3})\$?([1-9][0-9]*)$/i);
  if (!m) return cellToken;
  const col = m[1].toUpperCase();
  const row = m[2];
  switch (mode) {
    case 'absolute':
      return `$${col}$${row}`;
    case 'rowAbsolute':
      return `${col}$${row}`;
    case 'colAbsolute':
      return `$${col}${row}`;
    default:
      return `${col}${row}`;
  }
};

const cycleSingleCellRefToken = (token: string): string => {
  const m = token.match(/^(\$?)([A-Z]{1,3})(\$?)([1-9][0-9]*)$/i);
  if (!m) return token;
  const hasColDollar = m[1] === '$';
  const col = m[2].toUpperCase();
  const hasRowDollar = m[3] === '$';
  const row = m[4];

  // Excel F4 sequence: A1 -> $A$1 -> A$1 -> $A1 -> A1
  if (!hasColDollar && !hasRowDollar) return `$${col}$${row}`;
  if (hasColDollar && hasRowDollar) return `${col}$${row}`;
  if (!hasColDollar && hasRowDollar) return `$${col}${row}`;
  return `${col}${row}`;
};

export const applyAbsolutismModeToRawRef = (rawRef: string, mode: RefAbsolutismMode | 'cycle'): string => {
  const { prefix, body } = splitSheetPrefixAndBody(rawRef);
  const parts = body.split(':');
  const nextBody = parts
    .map((part) => (mode === 'cycle' ? cycleSingleCellRefToken(part) : applyAbsolutismModeToCellToken(part, mode)))
    .join(':');
  return `${prefix}${nextBody}`;
};

/**
 * Extracts all cell & range references outside quoted strings in a formula for Grid color-coded highlights & editable chips.
 * Supports single-sheet and sheet-qualified references (e.g. Sheet2!A1, 'Q1 Sales'!$B$2:$C$5).
 */
export const extractFormulaReferences = (formula: string): FormulaReferenceSpan[] => {
  if (!formula || !formula.startsWith('=')) return [];

  const spans: FormulaReferenceSpan[] = [];
  const masked = maskDoubleQuotedStrings(formula);
  const regex = new RegExp(FORMULA_REF_GLOBAL_REGEX.source, 'gi');
  let match: RegExpExecArray | null;
  let colorIdx = 0;

  while ((match = regex.exec(masked)) !== null) {
    const prefix = match[1] || '';
    const rawRef = match[2];
    const start = match.index + prefix.length;
    const end = start + rawRef.length;

    const { prefix: sheetPrefix, sheetName, body } = splitSheetPrefixAndBody(rawRef);
    const cleaned = body.replace(/\$/g, '').toUpperCase();
    const parts = cleaned.split(':');
    const p1 = parseCellId(parts[0]);
    const p2 = parts[1] ? parseCellId(parts[1]) : p1;
    if (!p1 || !p2) continue;

    if (p1.col > 16383 || p2.col > 16383 || p1.row > 1048575 || p2.row > 1048575) continue;

    const palette = REFERENCE_PALETTE[colorIdx % REFERENCE_PALETTE.length];
    colorIdx++;

    const canonicalCoords = `${numToChar(Math.min(p1.col, p2.col))}${Math.min(p1.row, p2.row) + 1}${
      parts[1] ? `:${numToChar(Math.max(p1.col, p2.col))}${Math.max(p1.row, p2.row) + 1}` : ''
    }`;

    spans.push({
      ref: sheetPrefix ? `${sheetPrefix}${canonicalCoords}` : canonicalCoords,
      rawRef,
      sheetName,
      start,
      end,
      minCol: Math.min(p1.col, p2.col),
      maxCol: Math.max(p1.col, p2.col),
      minRow: Math.min(p1.row, p2.row),
      maxRow: Math.max(p1.row, p2.row),
      color: palette.stroke,
      fillColor: palette.fill,
      lockMode: getRawRefAbsolutismMode(rawRef),
    });
  }

  return spans;
};

/**
 * Determines whether clicking/dragging cells in the grid should point a cell/range reference
 * into the formula at `cursorPos`, and returns the exact slice range `[replaceStart, replaceEnd]`.
 *
 * When `pickMode === 'multi'` and cursor rests on/at the end of an existing reference token,
 * returns `mode: 'append-multi'` so picking another individual cell inserts `,NEW_REF` cleanly.
 */
export const isFormulaPointContext = (
  formula: string,
  cursorPos: number,
  pickMode: FormulaPickMode = 'replace'
): FormulaPointContext => {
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

  // Prefer span-accurate matching (handles both single-sheet and sheet-qualified references cleanly)
  const spans = extractFormulaReferences(formula);
  const spanAtCursor = spans.find((span) => clamped >= span.start && clamped <= span.end);
  if (spanAtCursor) {
    if (pickMode === 'multi') {
      return {
        canPoint: true,
        mode: 'append-multi',
        replaceStart: spanAtCursor.end,
        replaceEnd: spanAtCursor.end,
        prefixText: ',',
      };
    }
    return {
      canPoint: true,
      mode: 'replace',
      replaceStart: spanAtCursor.start,
      replaceEnd: spanAtCursor.end,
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
    const tokenEnd = tokenStart + tokenMatch[0].length;
    const prevChar = tokenStart > 0 ? combinedSlice[tokenStart - 1] : '';
    if (tokenStart > 0 && DELIMITER_CHAR_REGEX.test(prevChar)) {
      if (pickMode === 'multi') {
        return {
          canPoint: true,
          mode: 'append-multi',
          replaceStart: tokenEnd,
          replaceEnd: tokenEnd,
          prefixText: ',',
        };
      }
      return {
        canPoint: true,
        mode: 'replace',
        replaceStart: tokenStart,
        replaceEnd: tokenEnd,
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
  rangeRef: string,
  prefixText = ''
): { nextFormula: string; nextCursor: number; tokenStart: number; tokenEnd: number } => {
  const safeStart = Math.max(0, Math.min(replaceStart, formula.length));
  const safeEnd = Math.max(safeStart, Math.min(replaceEnd, formula.length));
  const inserted = prefixText + rangeRef;
  const nextFormula = formula.slice(0, safeStart) + inserted + formula.slice(safeEnd);
  const tokenStart = safeStart + prefixText.length;
  const tokenEnd = safeStart + inserted.length;
  return {
    nextFormula,
    nextCursor: tokenEnd,
    tokenStart,
    tokenEnd,
  };
};

/**
 * Returns the reference span targeted by `cursorPos` (either containing the cursor, or directly before trailing spaces/')').
 */
export const getReferenceTargetAtCursor = (
  formula: string,
  cursorPos: number,
  explicitSpan?: { pointStart?: number; pointEnd?: number }
): (FormulaReferenceSpan & { index: number }) | null => {
  if (!formula || !formula.startsWith('=')) return null;
  const spans = extractFormulaReferences(formula);
  if (spans.length === 0) return null;

  const clamped = Math.max(0, Math.min(cursorPos, formula.length));
  if (isInsideStringLiteral(formula, clamped)) return null;

  // Match cursor inside/touching a specific reference span first
  for (let i = 0; i < spans.length; i++) {
    const span = spans[i];
    if (clamped >= span.start && clamped <= span.end) {
      return { ...span, index: i };
    }
  }

  // Match explicit active point span when available
  if (explicitSpan?.pointStart !== undefined && explicitSpan?.pointEnd !== undefined) {
    const exactIdx = spans.findIndex(
      (s) => s.start === explicitSpan.pointStart && s.end === explicitSpan.pointEnd
    );
    if (exactIdx !== -1) {
      return { ...spans[exactIdx], index: exactIdx };
    }
  }

  // Handle cursor right after trailing parens/spaces, e.g. "=SUM(B2:B4)|"
  const masked = maskDoubleQuotedStrings(formula);
  let lastPrecedingIdx = -1;
  for (let i = 0; i < spans.length; i++) {
    if (spans[i].end <= clamped) {
      lastPrecedingIdx = i;
    }
  }
  if (lastPrecedingIdx !== -1) {
    const lastSpan = spans[lastPrecedingIdx];
    const between = masked.slice(lastSpan.end, clamped);
    if (/^[\s)]*$/.test(between)) {
      return { ...lastSpan, index: lastPrecedingIdx };
    }
  }

  return null;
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

/**
 * Sets or cycles relative/absolute ($) reference notation at cursorPos (Excel F4 behavior).
 * Supports single refs (A1 -> $A$1 -> A$1 -> $A1 -> A1), ranges (A1:B5), and sheet-qualified refs (Sheet2!A1).
 */
export const setRefAbsolutismModeAtCursor = (
  formula: string,
  cursorPos: number,
  mode: RefAbsolutismMode | 'cycle'
): { nextFormula: string; nextCursor: number; changed: boolean; appliedMode?: RefAbsolutismMode } => {
  if (!formula || !formula.startsWith('=')) {
    return { nextFormula: formula, nextCursor: cursorPos, changed: false };
  }
  const clamped = Math.max(0, Math.min(cursorPos, formula.length));
  const target = getReferenceTargetAtCursor(formula, clamped);
  if (!target) {
    return { nextFormula: formula, nextCursor: clamped, changed: false };
  }

  const nextToken = applyAbsolutismModeToRawRef(target.rawRef, mode);
  if (nextToken === target.rawRef) {
    return {
      nextFormula: formula,
      nextCursor: clamped,
      changed: false,
      appliedMode: getRawRefAbsolutismMode(nextToken),
    };
  }

  const nextFormula = formula.slice(0, target.start) + nextToken + formula.slice(target.end);
  const delta = nextToken.length - target.rawRef.length;
  const cursorWasInsideTarget = clamped >= target.start && clamped <= target.end;
  const nextCursor = cursorWasInsideTarget ? target.start + nextToken.length : clamped + delta;

  return {
    nextFormula,
    nextCursor,
    changed: true,
    appliedMode: getRawRefAbsolutismMode(nextToken),
  };
};

/**
 * Cycles relative/absolute ($) reference notation at cursorPos (Excel F4 shortcut).
 */
export const toggleRefAbsolutismAtCursor = (
  formula: string,
  cursorPos: number
): { nextFormula: string; nextCursor: number; changed: boolean } => {
  const res = setRefAbsolutismModeAtCursor(formula, cursorPos, 'cycle');
  return { nextFormula: res.nextFormula, nextCursor: res.nextCursor, changed: res.changed };
};

/**
 * Sets or cycles relative/absolute ($) lock notation for a specific picked reference chip by index.
 */
export const setRefAbsolutismModeAtSpan = (
  formula: string,
  spanIndex: number,
  mode: RefAbsolutismMode | 'cycle'
): { nextFormula: string; nextCursor: number; pointStart: number; pointEnd: number; changed: boolean } => {
  const spans = extractFormulaReferences(formula);
  const span = spans[spanIndex];
  if (!span) {
    return { nextFormula: formula, nextCursor: formula.length, pointStart: 0, pointEnd: 0, changed: false };
  }
  const nextToken = applyAbsolutismModeToRawRef(span.rawRef, mode);
  const nextFormula = formula.slice(0, span.start) + nextToken + formula.slice(span.end);
  const pointEnd = span.start + nextToken.length;
  return {
    nextFormula,
    nextCursor: pointEnd,
    pointStart: span.start,
    pointEnd,
    changed: nextToken !== span.rawRef,
  };
};

/**
 * Applies a reference lock mode across every reference inside the formula.
 */
export const setAllRefsAbsolutismMode = (
  formula: string,
  mode: RefAbsolutismMode
): { nextFormula: string; nextCursor: number; changed: boolean } => {
  const spans = extractFormulaReferences(formula);
  if (spans.length === 0) {
    return { nextFormula: formula, nextCursor: formula.length, changed: false };
  }

  let nextFormula = formula;
  let changed = false;
  for (let i = spans.length - 1; i >= 0; i--) {
    const span = spans[i];
    const nextToken = applyAbsolutismModeToRawRef(span.rawRef, mode);
    if (nextToken !== span.rawRef) {
      nextFormula = nextFormula.slice(0, span.start) + nextToken + nextFormula.slice(span.end);
      changed = true;
    }
  }

  return {
    nextFormula,
    nextCursor: nextFormula.length,
    changed,
  };
};

/**
 * Cleanly deletes a specific picked reference chip from a formula, tidying surrounding commas/operators.
 */
export const removeFormulaReferenceSpan = (
  formula: string,
  spanIndex: number
): { nextFormula: string; nextCursor: number; removed: boolean } => {
  const spans = extractFormulaReferences(formula);
  const span = spans[spanIndex];
  if (!span) {
    return { nextFormula: formula, nextCursor: formula.length, removed: false };
  }

  let cutStart = span.start;
  let cutEnd = span.end;

  const beforeTrimmed = formula.slice(0, cutStart);
  const afterTrimmed = formula.slice(cutEnd);

  // Case 1: followed by a comma, e.g. "=SUM(B2, D4)" removing B2 -> "=SUM(D4)"
  const afterCommaMatch = afterTrimmed.match(/^\s*,\s*/);
  if (afterCommaMatch) {
    cutEnd += afterCommaMatch[0].length;
  } else {
    // Case 2: preceded by a comma, e.g. "=SUM(B2, D4)" removing D4 -> "=SUM(B2)"
    const beforeCommaMatch = beforeTrimmed.match(/,\s*$/);
    if (beforeCommaMatch) {
      cutStart -= beforeCommaMatch[0].length;
    } else {
      // Case 3: binary operator immediately before, e.g. "=A1+B2" removing B2 -> "=A1"
      const beforeOpMatch = beforeTrimmed.match(/\s*[+\-*/^&]\s*$/);
      if (beforeOpMatch && !/[=(,]\s*$/.test(beforeTrimmed.slice(0, beforeTrimmed.length - beforeOpMatch[0].length))) {
        cutStart -= beforeOpMatch[0].length;
      } else {
        // Case 4: binary operator after first operand, e.g. "=A1+B2" removing A1 -> "=B2"
        const afterOpMatch = afterTrimmed.match(/^\s*[+*/^&]\s*/);
        if (afterOpMatch && /[=(,]\s*$/.test(beforeTrimmed)) {
          cutEnd += afterOpMatch[0].length;
        }
      }
    }
  }

  const nextFormula = formula.slice(0, cutStart) + formula.slice(cutEnd);
  const nextCursor = Math.max(0, Math.min(cutStart, nextFormula.length));
  return {
    nextFormula,
    nextCursor,
    removed: true,
  };
};




