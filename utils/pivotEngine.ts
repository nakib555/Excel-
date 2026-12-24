import {
  CellData,
  CellId,
  PivotAggregationType,
  PivotSummaryMeta,
} from '../types';
import { getCellId, numToChar, parseCellId } from './helpers';

export interface SourceDataset {
  rangeRef: string;
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  headers: string[];
  numericHeaders: string[];
  rows: Array<{
    rowIndex: number;
    values: Record<string, string>;
    cells: Record<string, CellData>;
  }>;
}

const isNonEmptyCell = (cell: CellData | undefined): boolean => {
  if (!cell) return false;
  const v = String(cell.value ?? cell.raw ?? '').trim();
  return v !== '';
};

const parseStrictNumber = (val: unknown): number | null => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  const clean = trimmed.replace(/[$,\s]/g, '');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(clean)) return null;
  const num = Number(clean);
  return Number.isFinite(num) ? num : null;
};

const parseRangeBounds = (
  rangeStr: string | null | undefined
): { minCol: number; maxCol: number; minRow: number; maxRow: number } | null => {
  if (!rangeStr || typeof rangeStr !== 'string') return null;
  const clean = rangeStr.trim().toUpperCase().replace(/\$/g, '');
  const parts = clean.split(':').map((p) => p.trim());
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const start = parseCellId(parts[0]);
  const end = parseCellId(parts[1]);
  if (!start || !end) return null;
  return {
    minCol: Math.min(start.col, end.col),
    maxCol: Math.max(start.col, end.col),
    minRow: Math.min(start.row, end.row),
    maxRow: Math.max(start.row, end.row),
  };
};

const detectContiguousRegion = (
  cells: Record<CellId, CellData>,
  seedCellId: CellId | null
): { minCol: number; maxCol: number; minRow: number; maxRow: number } | null => {
  let seed = seedCellId ? parseCellId(seedCellId) : null;
  if (!seed || !isNonEmptyCell(cells[getCellId(seed.col, seed.row)])) {
    const firstNonEmpty = Object.keys(cells)
      .map((id) => ({ id, coords: parseCellId(id), cell: cells[id] }))
      .filter((entry): entry is { id: string; coords: { col: number; row: number }; cell: CellData } =>
        Boolean(entry.coords && isNonEmptyCell(entry.cell))
      )
      .sort((a, b) => (a.coords.row !== b.coords.row ? a.coords.row - b.coords.row : a.coords.col - b.coords.col))[0];
    if (!firstNonEmpty) return null;
    seed = firstNonEmpty.coords;
  }

  let minCol = seed.col;
  let maxCol = seed.col;
  let minRow = seed.row;
  let maxRow = seed.row;

  const hasAnyInRow = (r: number, c0: number, c1: number) => {
    for (let c = c0; c <= c1; c++) {
      if (isNonEmptyCell(cells[getCellId(c, r)])) return true;
    }
    return false;
  };
  const hasAnyInCol = (c: number, r0: number, r1: number) => {
    for (let r = r0; r <= r1; r++) {
      if (isNonEmptyCell(cells[getCellId(c, r)])) return true;
    }
    return false;
  };

  let changed = true;
  while (changed) {
    changed = false;
    if (minCol > 0 && hasAnyInCol(minCol - 1, minRow, maxRow)) {
      minCol--;
      changed = true;
    }
    if (hasAnyInCol(maxCol + 1, minRow, maxRow)) {
      maxCol++;
      changed = true;
    }
    if (minRow > 0 && hasAnyInRow(minRow - 1, minCol, maxCol)) {
      minRow--;
      changed = true;
    }
    if (hasAnyInRow(maxRow + 1, minCol, maxCol)) {
      maxRow++;
      changed = true;
    }
  }

  return { minCol, maxCol, minRow, maxRow };
};

export const extractSourceDataset = (
  cells: Record<CellId, CellData>,
  explicitRange: string | null,
  selectionRange: CellId[] | null,
  activeCell: CellId | null
): SourceDataset | null => {
  let bounds = parseRangeBounds(explicitRange);

  if (!bounds && selectionRange && selectionRange.length > 1) {
    let minCol = Infinity;
    let maxCol = -Infinity;
    let minRow = Infinity;
    let maxRow = -Infinity;
    for (const cid of selectionRange) {
      const p = parseCellId(cid);
      if (!p) continue;
      minCol = Math.min(minCol, p.col);
      maxCol = Math.max(maxCol, p.col);
      minRow = Math.min(minRow, p.row);
      maxRow = Math.max(maxRow, p.row);
    }
    if (Number.isFinite(minCol) && maxRow > minRow) {
      bounds = { minCol, maxCol, minRow, maxRow };
    }
  }

  if (!bounds) {
    bounds = detectContiguousRegion(cells, activeCell);
  }

  if (!bounds || bounds.maxRow <= bounds.minRow) return null;

  const { minCol, maxCol, minRow, maxRow } = bounds;
  const headers: string[] = [];
  const usedHeaders = new Set<string>();

  for (let c = minCol; c <= maxCol; c++) {
    const hCell = cells[getCellId(c, minRow)];
    let base = String(hCell?.value ?? hCell?.raw ?? '').trim();
    if (!base) base = `Column ${numToChar(c)}`;
    let unique = base;
    let suffix = 2;
    while (usedHeaders.has(unique.toLowerCase())) {
      unique = `${base} (${suffix++})`;
    }
    usedHeaders.add(unique.toLowerCase());
    headers.push(unique);
  }

  const rows: SourceDataset['rows'] = [];
  const colNumCounts: Record<string, { numeric: number; nonEmpty: number }> = {};
  headers.forEach((h) => {
    colNumCounts[h] = { numeric: 0, nonEmpty: 0 };
  });

  for (let r = minRow + 1; r <= maxRow; r++) {
    const rowValues: Record<string, string> = {};
    const rowCells: Record<string, CellData> = {};
    let rowHasValue = false;

    for (let c = minCol; c <= maxCol; c++) {
      const header = headers[c - minCol];
      const cid = getCellId(c, r);
      const cell = cells[cid];
      const val = cell ? String(cell.value ?? cell.raw ?? '').trim() : '';
      if (val !== '') {
        rowHasValue = true;
        colNumCounts[header].nonEmpty++;
        if (parseStrictNumber(val) !== null) {
          colNumCounts[header].numeric++;
        }
      }
      rowValues[header] = val;
      if (cell) rowCells[header] = cell;
    }

    if (rowHasValue) {
      rows.push({ rowIndex: r, values: rowValues, cells: rowCells });
    }
  }

  if (rows.length === 0) return null;

  const numericHeaders = headers.filter((h) => {
    const stats = colNumCounts[h];
    return stats.nonEmpty > 0 && stats.numeric >= Math.ceil(stats.nonEmpty * 0.5);
  });

  return {
    rangeRef: `${getCellId(minCol, minRow)}:${getCellId(maxCol, maxRow)}`,
    minCol,
    maxCol,
    minRow,
    maxRow,
    headers,
    numericHeaders,
    rows,
  };
};

const computeAggregate = (rawValues: string[], aggregation: PivotAggregationType): number => {
  const nonEmpty = rawValues.filter((v) => v.trim() !== '');
  if (aggregation === 'COUNTA') return nonEmpty.length;
  if (aggregation === 'COUNTDISTINCT') {
    return new Set(nonEmpty.map((v) => v.trim())).size;
  }
  const nums = nonEmpty
    .map((v) => parseStrictNumber(v))
    .filter((n): n is number => n !== null);
  if (aggregation === 'COUNT') return nums.length;
  if (nums.length === 0) return 0;
  switch (aggregation) {
    case 'AVERAGE':
      return nums.reduce((a, b) => a + b, 0) / nums.length;
    case 'MIN':
      return Math.min(...nums);
    case 'MAX':
      return Math.max(...nums);
    case 'SUM':
    default:
      return nums.reduce((a, b) => a + b, 0);
  }
};

export interface PivotWriteCell {
  cellId: CellId;
  raw: string;
  value: string;
  role: 'header' | 'rowLabel' | 'value' | 'total';
}

export interface BuiltCrossTabPivot {
  matrix: Array<Array<string | number>>;
  cellWrites: PivotWriteCell[];
  tableRange: string;
  formulaPreview: string;
  meta: PivotSummaryMeta;
}

const formatSheetColSlice = (
  sheetName: string,
  colIdx: number,
  minRow: number,
  maxRow: number
): string => {
  const col = numToChar(colIdx);
  const needsQuote = /[^A-Za-z0-9_]/.test(sheetName);
  const quoted = needsQuote ? `'${sheetName.replace(/'/g, "''")}'` : sheetName;
  return `${quoted}!${col}${minRow + 1}:${col}${maxRow + 1}`;
};

export const buildCrossTabPivot = (options: {
  dataset: SourceDataset;
  sourceSheetName: string;
  rowFields: string[];
  colField?: string;
  valueField: string;
  aggregation: PivotAggregationType;
  sortBy: 'keyAsc' | 'keyDesc' | 'totalDesc';
  showRowGrandTotals: boolean;
  showColGrandTotals: boolean;
  targetStartCellId: string;
  useDynamicFormula: boolean;
  title?: string;
}): BuiltCrossTabPivot | null => {
  const {
    dataset,
    sourceSheetName,
    rowFields,
    colField,
    valueField,
    aggregation,
    sortBy,
    showRowGrandTotals,
    showColGrandTotals,
    targetStartCellId,
    useDynamicFormula,
    title,
  } = options;

  if (!dataset || rowFields.length === 0 || !valueField) return null;
  const startCoords = parseCellId(targetStartCellId || 'A1') || { col: 0, row: 0 };

  const rowKeyMap = new Map<string, string[]>();
  const colKeySet = new Set<string>();
  const cellBuckets = new Map<string, string[]>();
  const rowAllBuckets = new Map<string, string[]>();
  const colAllBuckets = new Map<string, string[]>();
  const grandAllValues: string[] = [];

  for (const row of dataset.rows) {
    const rKey = rowFields.map((f) => row.values[f] || '(Blank)').join(' · ');
    const cKey = colField ? row.values[colField] || '(Blank)' : '__ALL__';
    const valStr = row.values[valueField] ?? '';

    if (colField) colKeySet.add(cKey);
    if (!rowKeyMap.has(rKey)) rowKeyMap.set(rKey, []);
    rowKeyMap.get(rKey)!.push(valStr);

    if (!rowAllBuckets.has(rKey)) rowAllBuckets.set(rKey, []);
    rowAllBuckets.get(rKey)!.push(valStr);

    if (colField) {
      const ckBucketKey = `${rKey}\u0000${cKey}`;
      if (!cellBuckets.has(ckBucketKey)) cellBuckets.set(ckBucketKey, []);
      cellBuckets.get(ckBucketKey)!.push(valStr);

      if (!colAllBuckets.has(cKey)) colAllBuckets.set(cKey, []);
      colAllBuckets.get(cKey)!.push(valStr);
    }

    grandAllValues.push(valStr);
  }

  const colKeys = colField
    ? Array.from(colKeySet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    : [];

  const rowKeys = Array.from(rowKeyMap.keys()).sort((a, b) => {
    if (sortBy === 'totalDesc') {
      const ta = computeAggregate(rowAllBuckets.get(a) || [], aggregation);
      const tb = computeAggregate(rowAllBuckets.get(b) || [], aggregation);
      if (tb !== ta) return tb - ta;
    }
    const cmp = a.localeCompare(b, undefined, { numeric: true });
    return sortBy === 'keyDesc' ? -cmp : cmp;
  });

  const cornerHeader = colField ? `${rowFields.join(' / ')} / ${colField}` : rowFields.join(' · ');
  const singleMetricHeader = `${aggregation} of ${valueField}`;
  const includeRowTotals = Boolean(colField && showRowGrandTotals);

  const headerRow: Array<string | number> = colField
    ? [cornerHeader, ...colKeys, ...(includeRowTotals ? ['Grand Total'] : [])]
    : [cornerHeader, singleMetricHeader];

  const matrix: Array<Array<string | number>> = [headerRow];

  for (const rKey of rowKeys) {
    if (colField) {
      const rowNums = colKeys.map((cKey) => {
        const bucket = cellBuckets.get(`${rKey}\u0000${cKey}`);
        return bucket && bucket.length > 0 ? computeAggregate(bucket, aggregation) : 0;
      });
      const rowTotal = computeAggregate(rowAllBuckets.get(rKey) || [], aggregation);
      matrix.push([rKey, ...rowNums, ...(includeRowTotals ? [rowTotal] : [])]);
    } else {
      const val = computeAggregate(rowAllBuckets.get(rKey) || [], aggregation);
      matrix.push([rKey, val]);
    }
  }

  if (showColGrandTotals) {
    if (colField) {
      const colTotals = colKeys.map((cKey) =>
        computeAggregate(colAllBuckets.get(cKey) || [], aggregation)
      );
      const grandTotal = computeAggregate(grandAllValues, aggregation);
      matrix.push(['Grand Total', ...colTotals, ...(includeRowTotals ? [grandTotal] : [])]);
    } else {
      const grandTotal = computeAggregate(grandAllValues, aggregation);
      matrix.push(['Grand Total', grandTotal]);
    }
  }

  // Dynamic formula preview
  const rowFieldIdx = dataset.headers.indexOf(rowFields[0]);
  const colFieldIdx = colField ? dataset.headers.indexOf(colField) : -1;
  const valFieldIdx = dataset.headers.indexOf(valueField);
  const firstRowColIdx = dataset.minCol + Math.max(0, rowFieldIdx);
  const lastRowColIdx =
    rowFields.length > 1
      ? Math.max(firstRowColIdx, dataset.minCol + Math.max(...rowFields.map((f) => dataset.headers.indexOf(f))))
      : firstRowColIdx;
  const rowSlice =
    firstRowColIdx === lastRowColIdx
      ? formatSheetColSlice(sourceSheetName, firstRowColIdx, dataset.minRow, dataset.maxRow)
      : `${sourceSheetName.includes(' ') ? `'${sourceSheetName}'` : sourceSheetName}!${numToChar(firstRowColIdx)}${dataset.minRow + 1}:${numToChar(lastRowColIdx)}${dataset.maxRow + 1}`;
  const valSlice = formatSheetColSlice(sourceSheetName, dataset.minCol + Math.max(0, valFieldIdx), dataset.minRow, dataset.maxRow);
  const aggToken = aggregation === 'COUNTDISTINCT' ? 'COUNTA' : aggregation;

  let formulaPreview: string;
  if (colField && colFieldIdx >= 0) {
    const colSlice = formatSheetColSlice(sourceSheetName, dataset.minCol + colFieldIdx, dataset.minRow, dataset.maxRow);
    formulaPreview = `=PIVOTBY(${rowSlice}, ${colSlice}, ${valSlice}, ${aggToken}, 3, ${showRowGrandTotals ? 1 : 0})`;
  } else {
    const sortDir = sortBy === 'keyDesc' ? -1 : 1;
    formulaPreview = `=GROUPBY(${rowSlice}, ${valSlice}, ${aggToken}, 3, ${showColGrandTotals ? 1 : 0}, ${sortDir})`;
  }

  const endRow = startCoords.row + matrix.length - 1;
  const endCol = startCoords.col + (matrix[0]?.length || 1) - 1;
  const tableRange = `${getCellId(startCoords.col, startCoords.row)}:${getCellId(endCol, endRow)}`;

  const cellWrites: PivotWriteCell[] = [];
  if (useDynamicFormula) {
    cellWrites.push({
      cellId: getCellId(startCoords.col, startCoords.row),
      raw: formulaPreview,
      value: String(cornerHeader),
      role: 'header',
    });
  } else {
    for (let rIdx = 0; rIdx < matrix.length; rIdx++) {
      const rowArr = matrix[rIdx];
      const isHeader = rIdx === 0;
      const isGrandRow = showColGrandTotals && rIdx === matrix.length - 1;

      for (let cIdx = 0; cIdx < rowArr.length; cIdx++) {
        const cid = getCellId(startCoords.col + cIdx, startCoords.row + rIdx);
        const val = rowArr[cIdx];
        const isGrandCol = includeRowTotals && cIdx === rowArr.length - 1;
        const role: PivotWriteCell['role'] = isHeader
          ? 'header'
          : isGrandRow || isGrandCol
          ? 'total'
          : cIdx === 0
          ? 'rowLabel'
          : 'value';

        let raw = typeof val === 'number' ? String(Number(val.toFixed(6))) : String(val);
        if (!isHeader && aggregation === 'SUM') {
          if (isGrandRow && cIdx > 0 && rowKeys.length > 0) {
            const cChar = numToChar(startCoords.col + cIdx);
            raw = `=SUM(${cChar}${startCoords.row + 2}:${cChar}${startCoords.row + 1 + rowKeys.length})`;
          } else if (isGrandCol && !isGrandRow && colKeys.length > 0) {
            const firstC = numToChar(startCoords.col + 1);
            const lastC = numToChar(startCoords.col + colKeys.length);
            const row1 = startCoords.row + rIdx + 1;
            raw = `=SUM(${firstC}${row1}:${lastC}${row1})`;
          }
        }

        const displayVal = typeof val === 'number' ? String(Number(val.toFixed(6))) : String(val);
        cellWrites.push({
          cellId: cid,
          raw,
          value: displayVal,
          role,
        });
      }
    }
  }

  const meta: PivotSummaryMeta = {
    id: `pivot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: title || `${valueField} Pivot Summary`,
    sourceSheetName,
    sourceRange: dataset.rangeRef,
    targetRange: tableRange,
    rowFields,
    colField,
    valueField,
    aggregation,
    rowKeys,
    colKeys,
    grandTotalRowLabel: showColGrandTotals ? 'Grand Total' : undefined,
    grandTotalColLabel: includeRowTotals ? 'Grand Total' : undefined,
    cornerHeader,
  };

  return {
    matrix,
    cellWrites,
    tableRange,
    formulaPreview,
    meta,
  };
};
