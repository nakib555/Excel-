import { CellData, CellId, ColumnFilterCriteria } from '../types';
import { getCellId, parseCellId } from './helpers';

export interface MergeMap {
  // Master cell -> span dimensions (rows >= 1, cols >= 1)
  masters: Record<CellId, { colSpan: number; rowSpan: number; minCol: number; minRow: number; maxCol: number; maxRow: number }>;
  // Slave cell -> master cell id
  coveredBy: Record<CellId, CellId>;
}

export const buildMergeMap = (merges: string[] = []): MergeMap => {
  const masters: MergeMap['masters'] = {};
  const coveredBy: MergeMap['coveredBy'] = {};

  merges.forEach((rangeStr) => {
    const parts = rangeStr.split(':');
    const p1 = parseCellId(parts[0]);
    const p2 = parseCellId(parts[1] || parts[0]);
    if (!p1 || !p2) return;

    const minCol = Math.min(p1.col, p2.col);
    const maxCol = Math.max(p1.col, p2.col);
    const minRow = Math.min(p1.row, p2.row);
    const maxRow = Math.max(p1.row, p2.row);
    const colSpan = maxCol - minCol + 1;
    const rowSpan = maxRow - minRow + 1;
    if (colSpan <= 1 && rowSpan <= 1) return;

    const masterId = getCellId(minCol, minRow);
    masters[masterId] = { colSpan, rowSpan, minCol, minRow, maxCol, maxRow };

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const id = getCellId(c, r);
        if (id !== masterId) {
          coveredBy[id] = masterId;
        }
      }
    }
  });

  return { masters, coveredBy };
};

export const getColumnFilterDataRange = (
  cells: Record<CellId, CellData>,
  headerRow: number,
  colIdx: number
): { startRow: number; endRow: number } => {
  const colPositions = Object.keys(cells)
    .map((id) => parseCellId(id))
    .filter((p): p is { col: number; row: number } => Boolean(p));

  // Find max populated row in the contiguous block starting at headerRow
  let maxPopulatedRow = headerRow;
  colPositions.forEach((p) => {
    const cell = cells[getCellId(p.col, p.row)];
    const hasVal = cell && (String(cell.value ?? '').trim() !== '' || String(cell.raw ?? '').trim() !== '');
    if (hasVal && p.row > headerRow) {
      maxPopulatedRow = Math.max(maxPopulatedRow, p.row);
    }
  });

  // Also ensure we inspect at least through last row with any data in colIdx
  colPositions.forEach((p) => {
    if (p.col === colIdx && p.row > maxPopulatedRow) {
      maxPopulatedRow = p.row;
    }
  });

  return { startRow: headerRow + 1, endRow: maxPopulatedRow };
};

export const extractUniqueColumnValues = (
  cells: Record<CellId, CellData>,
  headerRow: number,
  colIdx: number
): string[] => {
  const { startRow, endRow } = getColumnFilterDataRange(cells, headerRow, colIdx);
  if (endRow < startRow) return [];

  const values = new Set<string>();
  let hasBlanks = false;

  for (let r = startRow; r <= endRow; r++) {
    const cell = cells[getCellId(colIdx, r)];
    const val = cell ? String(cell.value ?? cell.raw ?? '').trim() : '';
    if (val === '') {
      hasBlanks = true;
    } else {
      values.add(val);
    }
  }

  const sorted = Array.from(values).sort((a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });

  if (hasBlanks) sorted.push('(Blanks)');
  return sorted;
};

export const matchesFilterCondition = (
  rawVal: string,
  condition: ColumnFilterCriteria['condition']
): boolean => {
  if (!condition) return true;
  const trimmed = rawVal.trim();
  const target = condition.value.trim();

  switch (condition.operator) {
    case 'equals':
      return trimmed.toLowerCase() === target.toLowerCase();
    case 'notEquals':
      return trimmed.toLowerCase() !== target.toLowerCase();
    case 'contains':
      return trimmed.toLowerCase().includes(target.toLowerCase());
    case 'greaterThan': {
      const a = Number(trimmed);
      const b = Number(target);
      return !Number.isNaN(a) && !Number.isNaN(b) && a > b;
    }
    case 'lessThan': {
      const a = Number(trimmed);
      const b = Number(target);
      return !Number.isNaN(a) && !Number.isNaN(b) && a < b;
    }
    default:
      return true;
  }
};

export const computeFilteredHiddenRows = (
  cells: Record<CellId, CellData>,
  columnFilters: Record<number, ColumnFilterCriteria> = {},
  totalRows: number
): number[] => {
  const activeCols = Object.entries(columnFilters)
    .map(([colStr, crit]) => ({ col: Number(colStr), crit }))
    .filter(({ crit }) => crit.selectedValues !== null || Boolean(crit.condition));

  if (activeCols.length === 0) return [];

  // Determine the filter header row (minimum row that has filterButton=true, or 0)
  let headerRow = 0;
  const filterHeaderRows = Object.values(cells)
    .filter((c) => c.filterButton)
    .map((c) => parseCellId(c.id)?.row)
    .filter((r): r is number => typeof r === 'number');
  if (filterHeaderRows.length > 0) {
    headerRow = Math.min(...filterHeaderRows);
  }

  let maxDataRow = headerRow;
  Object.values(cells).forEach((c) => {
    const pos = parseCellId(c.id);
    if (pos && (String(c.value ?? '').trim() !== '' || String(c.raw ?? '').trim() !== '')) {
      maxDataRow = Math.max(maxDataRow, pos.row);
    }
  });

  const limitRow = Math.min(totalRows - 1, maxDataRow);
  const hidden: number[] = [];

  for (let r = headerRow + 1; r <= limitRow; r++) {
    let rowVisible = true;
    for (const { col, crit } of activeCols) {
      const cell = cells[getCellId(col, r)];
      const val = cell ? String(cell.value ?? cell.raw ?? '').trim() : '';
      const displayToken = val === '' ? '(Blanks)' : val;

      if (crit.selectedValues !== null && !crit.selectedValues.includes(displayToken)) {
        rowVisible = false;
        break;
      }
      if (crit.condition && !matchesFilterCondition(val, crit.condition)) {
        rowVisible = false;
        break;
      }
    }
    if (!rowVisible) {
      hidden.push(r);
    }
  }

  return hidden;
};
