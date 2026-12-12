import { CellData } from '../types';
import { parseCellId, getCellId } from './helpers';

const PLAIN_SIGNED_NUMBER_RE = /^[+-]\d+(?:\.\d+)?$/;
const CSV_FORMULA_PREFIX_RE = /^[=@\t\r]/;
const CSV_LEADING_WS_FORMULA_RE = /^[ \t\r\n]+[=@+-]/;

/**
 * Neutralizes spreadsheet formula triggers in exported CSV cells
 * while leaving legitimate plain signed numbers (e.g. -42.5) intact.
 */
export const sanitizeCsvCell = (rawValue: unknown): string => {
  const str = String(rawValue ?? '');
  if (!str) return '';

  const needsPrefix =
    CSV_FORMULA_PREFIX_RE.test(str) ||
    CSV_LEADING_WS_FORMULA_RE.test(str) ||
    ((str.startsWith('+') || str.startsWith('-')) && !PLAIN_SIGNED_NUMBER_RE.test(str.trim()));

  const safe = needsPrefix ? `'${str}` : str;
  if (safe.search(/[",\r\n]/) >= 0) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};

export const generateCsv = (cells: Record<string, CellData>): string => {
  let maxRow = 0;
  let maxCol = 0;
  let hasData = false;

  // 1. Calculate Bounds
  Object.keys(cells).forEach(key => {
    const coords = parseCellId(key);
    if (coords) {
      hasData = true;
      maxRow = Math.max(maxRow, coords.row);
      maxCol = Math.max(maxCol, coords.col);
    }
  });

  if (!hasData) return "";

  // 2. Build CSV Content
  let csvContent = "";

  for (let r = 0; r <= maxRow; r++) {
    const rowValues: string[] = [];
    for (let c = 0; c <= maxCol; c++) {
      const cellId = getCellId(c, r);
      const cell = cells[cellId];
      rowValues.push(sanitizeCsvCell(cell?.value ?? ''));
    }
    csvContent += rowValues.join(",") + "\n";
  }

  return csvContent;
};

export const downloadCsv = (content: string, filename: string) => {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
