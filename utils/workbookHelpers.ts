import { CellData, NamedRange, Sheet } from '../types';
import { parseCellId } from './helpers';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const isSafeObjectKey = (key: string): boolean => !DANGEROUS_KEYS.has(key);

export const NAMED_RANGES_STORAGE_KEY = 'lattice_named_ranges_v1';

export const isValidNamedRangeName = (raw: string): boolean => {
  const name = String(raw || '').trim();
  if (!name || name.length > 255) return false;
  if (!isSafeObjectKey(name)) return false;
  if (!/^[A-Za-z_\\][A-Za-z0-9_.\\]*$/.test(name)) return false;
  // Cannot look like an A1 cell reference (e.g., A1, XFD1048576) or R1C1 token
  if (/^[A-Za-z]{1,3}\d+$/.test(name)) return false;
  if (/^R\d*C\d*$/i.test(name) || /^[RC]\d*$/i.test(name)) return false;
  const upper = name.toUpperCase();
  if (upper === 'TRUE' || upper === 'FALSE') return false;
  return true;
};

export const sanitizeNamedRanges = (rawList: unknown): NamedRange[] => {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: NamedRange[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<NamedRange>;
    const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
    const ref = typeof candidate.ref === 'string' ? candidate.ref.trim() : '';
    if (!name || !ref || !isValidNamedRangeName(name)) continue;
    const scopeKey = `${candidate.sheetId || ''}:${name.toUpperCase()}`;
    if (seen.has(scopeKey)) continue;
    seen.add(scopeKey);
    out.push({
      name,
      ref,
      sheetId: typeof candidate.sheetId === 'string' && candidate.sheetId.trim() ? candidate.sheetId.trim() : undefined,
      comment: typeof candidate.comment === 'string' ? candidate.comment.slice(0, 500) : undefined,
    });
  }
  return out;
};

export const sanitizePlainRecord = <T>(record: unknown): Record<string, T> => {
  const clean: Record<string, T> = {};
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return clean;
  }
  for (const key of Object.keys(record as Record<string, T>)) {
    if (!isSafeObjectKey(key)) continue;
    clean[key] = (record as Record<string, T>)[key];
  }
  return clean;
};

export const isValidCellOrRangeRef = (raw: string): string | null => {
  const cleaned = String(raw || '').trim().toUpperCase().replace(/\$/g, '');
  if (!cleaned) return null;
  const parts = cleaned.split(':').map((p) => p.trim());
  if (parts.length > 2 || parts.some((p) => !p)) return null;
  const start = parseCellId(parts[0]);
  const end = parseCellId(parts[1] || parts[0]);
  if (!start || !end) return null;
  return parts.length === 2 ? `${parts[0]}:${parts[1]}` : parts[0];
};

const HEX_OR_SAFE_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

export const sanitizeTabColor = (color: unknown): string | undefined => {
  if (typeof color !== 'string') return undefined;
  const trimmed = color.trim();
  return HEX_OR_SAFE_COLOR_RE.test(trimmed) ? trimmed : undefined;
};

/**
 * Formats a clean Excel-style Name Box reference.
 * Returns "A1:D1" when the selection is a contiguous rectangle of >1 cell,
 * or falls back to activeCell for single-cell or non-contiguous selections.
 */
export const formatSelectionReference = (
  selectionRange: string[] | null | undefined,
  activeCell: string | null | undefined
): string => {
  if (!selectionRange || selectionRange.length <= 1) {
    return activeCell || selectionRange?.[0] || '';
  }

  let minRow = Infinity;
  let maxRow = -Infinity;
  let minCol = Infinity;
  let maxCol = -Infinity;
  const uniqueCoords = new Set<string>();

  for (const cid of selectionRange) {
    const p = parseCellId(cid);
    if (!p) return activeCell || '';
    if (p.row < minRow) minRow = p.row;
    if (p.row > maxRow) maxRow = p.row;
    if (p.col < minCol) minCol = p.col;
    if (p.col > maxCol) maxCol = p.col;
    uniqueCoords.add(`${p.col}:${p.row}`);
  }

  const expectedCount = (maxRow - minRow + 1) * (maxCol - minCol + 1);
  if (uniqueCoords.size !== expectedCount) {
    return activeCell || selectionRange[0] || '';
  }

  const numToCol = (num: number): string => {
    let s = '';
    let n = num;
    while (n > -1) {
      const t = n % 26;
      s = String.fromCharCode(t + 65) + s;
      n = (n - t) / 26 - 1;
    }
    return s;
  };

  return `${numToCol(minCol)}${minRow + 1}:${numToCol(maxCol)}${maxRow + 1}`;
};

/**
 * Compares two sheet arrays strictly on persistent workbook content and sheet metadata,
 * intentionally ignoring cursor/selection-only updates (activeCell, selectionAnchor, selectionRange)
 * so cell clicking and arrow navigation do not pollute Undo/Redo history.
 */
export const hasWorkbookContentChanged = (
  prevSheets: Sheet[] | undefined,
  nextSheets: Sheet[] | undefined
): boolean => {
  if (prevSheets === nextSheets) return false;
  if (!Array.isArray(prevSheets) || !Array.isArray(nextSheets)) return true;
  if (prevSheets.length !== nextSheets.length) return true;

  for (let i = 0; i < prevSheets.length; i++) {
    const a = prevSheets[i];
    const b = nextSheets[i];
    if (!a || !b) return true;
    if (
      a.id !== b.id ||
      a.name !== b.name ||
      a.tabColor !== b.tabColor ||
      a.cells !== b.cells ||
      a.styles !== b.styles ||
      a.merges !== b.merges ||
      a.tables !== b.tables ||
      a.validations !== b.validations ||
      a.columnWidths !== b.columnWidths ||
      a.rowHeights !== b.rowHeights ||
      a.hiddenRows !== b.hiddenRows ||
      a.columnFilters !== b.columnFilters ||
      a.sparklines !== b.sparklines ||
      a.conditionalFormats !== b.conditionalFormats ||
      a.pivotMeta !== b.pivotMeta ||
      a.charts !== b.charts ||
      Boolean(a.isProtected) !== Boolean(b.isProtected) ||
      (a.freezePanes?.rows ?? 0) !== (b.freezePanes?.rows ?? 0) ||
      (a.freezePanes?.cols ?? 0) !== (b.freezePanes?.cols ?? 0)
    ) {
      return true;
    }
  }
  return false;
};

export const resolveValidActiveSheetId = (sheets: Sheet[], candidateActiveId: string): string => {
  if (!Array.isArray(sheets) || sheets.length === 0) return candidateActiveId;
  return sheets.some((s) => s.id === candidateActiveId) ? candidateActiveId : sheets[0].id;
};

export const sanitizeRestoredSheets = (rawSheets: unknown): Sheet[] => {
  if (!Array.isArray(rawSheets)) return [];
  const sanitized: Sheet[] = [];

  for (let idx = 0; idx < rawSheets.length; idx++) {
    const raw = rawSheets[idx] as Partial<Sheet> | null | undefined;
    if (!raw || typeof raw !== 'object') continue;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `sheet_restored_${idx}`;
    const name = typeof raw.name === 'string' && raw.name.trim() && isSafeObjectKey(raw.name)
      ? raw.name.trim()
      : `Sheet ${idx + 1}`;
    const cells = sanitizePlainRecord<CellData>(raw.cells);
    const activeCell =
      typeof raw.activeCell === 'string' && parseCellId(raw.activeCell) ? raw.activeCell : 'A1';
    const selectionAnchor =
      typeof raw.selectionAnchor === 'string' && parseCellId(raw.selectionAnchor)
        ? raw.selectionAnchor
        : activeCell;
    const selectionRange =
      Array.isArray(raw.selectionRange) && raw.selectionRange.length > 0
        ? raw.selectionRange.filter((cid): cid is string => typeof cid === 'string' && Boolean(parseCellId(cid)))
        : [activeCell];

    const rawFreeze = raw.freezePanes;
    const freezeRows =
      rawFreeze && typeof rawFreeze.rows === 'number' && Number.isInteger(rawFreeze.rows) && rawFreeze.rows >= 0
        ? rawFreeze.rows
        : 0;
    const freezeCols =
      rawFreeze && typeof rawFreeze.cols === 'number' && Number.isInteger(rawFreeze.cols) && rawFreeze.cols >= 0
        ? rawFreeze.cols
        : 0;

    sanitized.push({
      id,
      name,
      tabColor: sanitizeTabColor(raw.tabColor),
      cells,
      styles: sanitizePlainRecord(raw.styles),
      merges: Array.isArray(raw.merges) ? raw.merges.filter((m): m is string => typeof m === 'string') : [],
      tables: sanitizePlainRecord(raw.tables),
      validations: sanitizePlainRecord(raw.validations),
      dependentsMap: sanitizePlainRecord(raw.dependentsMap),
      activeCell,
      selectionAnchor,
      selectionRange: selectionRange.length > 0 ? selectionRange : [activeCell],
      columnWidths: sanitizePlainRecord(raw.columnWidths),
      rowHeights: (raw.rowHeights && typeof raw.rowHeights === 'object' ? { ...raw.rowHeights } : {}) as Record<number, number>,
      hiddenRows: Array.isArray(raw.hiddenRows)
        ? raw.hiddenRows.filter((r): r is number => typeof r === 'number' && Number.isInteger(r) && r >= 0)
        : undefined,
      columnFilters: raw.columnFilters && typeof raw.columnFilters === 'object' ? { ...raw.columnFilters } : undefined,
      sparklines: raw.sparklines ? sanitizePlainRecord(raw.sparklines) : undefined,
      conditionalFormats: Array.isArray(raw.conditionalFormats) ? raw.conditionalFormats : undefined,
      pivotMeta: Array.isArray(raw.pivotMeta) ? raw.pivotMeta : undefined,
      charts: Array.isArray(raw.charts) ? raw.charts : undefined,
      isProtected: Boolean(raw.isProtected),
      freezePanes: freezeRows > 0 || freezeCols > 0 ? { rows: freezeRows, cols: freezeCols } : undefined,
    });
  }

  return sanitized;
};
