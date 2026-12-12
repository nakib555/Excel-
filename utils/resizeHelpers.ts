import { Sheet } from '../types';
import {
  parseCellId,
  numToChar,
  formatCellValue,
  measureTextWidth,
  calculateRotatedDimensions,
  calculateCellHeight,
} from './helpers';
import { buildMergeMap } from './gridFilter';

export type TextMeasureFn = (
  text: string,
  fontSize: number,
  fontFamily: string,
  bold: boolean,
  italic: boolean
) => number;

export interface AutoFitColumnOptions {
  colIdx: number;
  sheet: Sheet;
  defaultColWidth?: number;
  minColWidth?: number;
  maxColWidth?: number;
  showFormulas?: boolean;
  measureFn?: TextMeasureFn;
}

export interface AutoFitRowOptions {
  rowIdx: number;
  sheet: Sheet;
  defaultColWidth?: number;
  defaultRowHeight?: number;
  minRowHeight?: number;
  maxRowHeight?: number;
  showFormulas?: boolean;
  measureFn?: TextMeasureFn;
}

export const computeAutoFitColumnWidth = ({
  colIdx,
  sheet,
  defaultColWidth = 100,
  minColWidth = 40,
  maxColWidth = 500,
  showFormulas = false,
  measureFn = measureTextWidth,
}: AutoFitColumnOptions): number => {
  const colLabel = numToChar(colIdx);
  const headerWidth = measureFn(colLabel, 12, 'DM Sans', true, false) + 24;
  const mergeMap = buildMergeMap(sheet.merges || []);

  let maxContentWidth = 0;
  let hasContent = false;

  for (const cell of Object.values(sheet.cells || {})) {
    const coords = parseCellId(cell.id);
    if (!coords || coords.col !== colIdx) continue;
    if (mergeMap.coveredBy[cell.id]) continue;

    const masterSpan = mergeMap.masters[cell.id];
    if (masterSpan && masterSpan.maxCol > masterSpan.minCol) {
      // Multi-column horizontal merges should not over-expand a single constituent column.
      continue;
    }

    const style = cell.styleId ? sheet.styles?.[cell.styleId] || {} : {};
    const fontSize = style.fontSize || 13;
    const fontFamily = style.fontFamily || 'DM Sans';
    const bold = Boolean(style.bold);
    const italic = Boolean(style.italic);

    const hasListValidation = sheet.validations?.[cell.id]?.type === 'list';
    const rightActionInset = cell.filterButton || hasListValidation || cell.link ? 22 : 0;
    const indentPx = (style.indent || 0) * 10;

    const rawOrFormula = showFormulas && cell.raw?.startsWith('=') ? cell.raw : cell.value || '';
    if (!rawOrFormula && rightActionInset === 0 && !cell.isCheckbox) continue;

    hasContent = true;

    if (cell.isCheckbox && !rawOrFormula) {
      maxContentWidth = Math.max(maxContentWidth, 36 + rightActionInset);
      continue;
    }

    const displayText =
      showFormulas && cell.raw?.startsWith('=')
        ? rawOrFormula
        : formatCellValue(rawOrFormula, style);

    if (style.textRotation || style.verticalText) {
      const dims = calculateRotatedDimensions(rawOrFormula, style);
      maxContentWidth = Math.max(maxContentWidth, dims.width + indentPx + rightActionInset);
      continue;
    }

    const lines = displayText.split(/\r?\n/);
    for (const line of lines) {
      const textWidth = measureFn(line, fontSize, fontFamily, bold, italic);
      maxContentWidth = Math.max(maxContentWidth, textWidth + indentPx + rightActionInset + 20);
    }
  }

  if (!hasContent) {
    return Math.max(defaultColWidth, Math.ceil(headerWidth));
  }

  const effectiveMin = Math.max(minColWidth, 48, Math.ceil(headerWidth));
  return Math.max(effectiveMin, Math.min(maxColWidth, Math.ceil(maxContentWidth)));
};

export const computeAutoFitRowHeight = ({
  rowIdx,
  sheet,
  defaultColWidth = 100,
  defaultRowHeight = 28,
  minRowHeight = 22,
  maxRowHeight = 400,
  showFormulas = false,
  measureFn = measureTextWidth,
}: AutoFitRowOptions): number => {
  const mergeMap = buildMergeMap(sheet.merges || []);
  let maxHeight = Math.max(minRowHeight, defaultRowHeight);

  for (const cell of Object.values(sheet.cells || {})) {
    const coords = parseCellId(cell.id);
    if (!coords || coords.row !== rowIdx) continue;
    if (mergeMap.coveredBy[cell.id]) continue;

    const masterSpan = mergeMap.masters[cell.id];
    if (masterSpan && masterSpan.maxRow > masterSpan.minRow) {
      // Multi-row vertical merges span several rows; skip distorting just the first row.
      continue;
    }

    const style = cell.styleId ? sheet.styles?.[cell.styleId] || {} : {};
    let availableWidth = sheet.columnWidths?.[numToChar(coords.col)] ?? defaultColWidth;
    if (masterSpan && masterSpan.maxCol > masterSpan.minCol) {
      availableWidth = 0;
      for (let c = masterSpan.minCol; c <= masterSpan.maxCol; c++) {
        availableWidth += sheet.columnWidths?.[numToChar(c)] ?? defaultColWidth;
      }
    }

    const hasListValidation = sheet.validations?.[cell.id]?.type === 'list';
    const rightActionInset = cell.filterButton || hasListValidation || cell.link ? 22 : 0;
    const rawOrFormula = showFormulas && cell.raw?.startsWith('=') ? cell.raw : cell.value || '';

    const neededHeight = calculateCellHeight(rawOrFormula, style, availableWidth, {
      rightActionInset,
      measureFn,
    });
    if (neededHeight > maxHeight) {
      maxHeight = neededHeight;
    }
  }

  return Math.max(minRowHeight, Math.min(maxRowHeight, Math.ceil(maxHeight)));
};
