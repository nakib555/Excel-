import { CellData, CellId } from '../types';
import { getCellId, numToChar } from './helpers';
import type { SourceDataset } from './pivotEngine';

export interface SubtotalFunctionDef {
  code: number;
  label: string;
  suffix: string;
}

export const SUBTOTAL_FUNCTIONS: SubtotalFunctionDef[] = [
  { code: 9, label: 'Sum', suffix: 'Total' },
  { code: 1, label: 'Average', suffix: 'Average' },
  { code: 2, label: 'Count', suffix: 'Count' },
  { code: 3, label: 'CountA', suffix: 'Count' },
  { code: 4, label: 'Max', suffix: 'Max' },
  { code: 5, label: 'Min', suffix: 'Min' },
  { code: 6, label: 'Product', suffix: 'Product' },
  { code: 7, label: 'StDev', suffix: 'StDev' },
  { code: 109, label: 'Sum (Visible Only)', suffix: 'Total' },
  { code: 101, label: 'Average (Visible Only)', suffix: 'Average' },
  { code: 102, label: 'Count (Visible Only)', suffix: 'Count' },
  { code: 103, label: 'CountA (Visible Only)', suffix: 'Count' },
  { code: 104, label: 'Max (Visible Only)', suffix: 'Max' },
  { code: 105, label: 'Min (Visible Only)', suffix: 'Min' },
];

export interface SubtotalPatch {
  cellId: CellId;
  raw: string;
  value: string;
  styleKind: 'data' | 'subtotal' | 'grandTotal';
  sourceCell?: CellData;
}

export interface SubtotalPlan {
  clearedCellIds: CellId[];
  patches: SubtotalPatch[];
  groupCount: number;
}

export interface RemoveSubtotalsPlan {
  clearedCellIds: CellId[];
  patches: Array<{ cellId: CellId; sourceCell: CellData }>;
  removedRowsCount: number;
}

const isSubtotalRow = (
  cells: Record<CellId, CellData>,
  rowIdx: number,
  minCol: number,
  maxCol: number
): boolean => {
  for (let c = minCol; c <= maxCol; c++) {
    const raw = cells[getCellId(c, rowIdx)]?.raw || '';
    if (/^\s*=SUBTOTAL\s*\(/i.test(raw)) {
      return true;
    }
  }
  return false;
};

export const buildSubtotalPlan = (options: {
  cells: Record<CellId, CellData>;
  dataset: SourceDataset;
  groupByHeader: string;
  functionCode: number;
  subtotalHeaders: string[];
  replaceExisting: boolean;
  summaryBelowData: boolean;
}): SubtotalPlan | null => {
  const {
    cells,
    dataset,
    groupByHeader,
    functionCode,
    subtotalHeaders,
    replaceExisting,
    summaryBelowData,
  } = options;

  const groupColOffset = dataset.headers.indexOf(groupByHeader);
  if (groupColOffset < 0 || subtotalHeaders.length === 0) return null;

  const targetColOffsets = subtotalHeaders
    .map((h) => dataset.headers.indexOf(h))
    .filter((idx) => idx >= 0);
  if (targetColOffsets.length === 0) return null;

  const fnDef = SUBTOTAL_FUNCTIONS.find((f) => f.code === functionCode) || SUBTOTAL_FUNCTIONS[0];
  const { minCol, maxCol, minRow, maxRow } = dataset;
  const colCount = maxCol - minCol + 1;

  // Collect source data rows, stripping existing subtotal rows if replaceExisting is true
  const rawDataRows: Array<Array<CellData | undefined>> = [];
  for (let r = minRow + 1; r <= maxRow; r++) {
    if (replaceExisting && isSubtotalRow(cells, r, minCol, maxCol)) {
      continue;
    }
    const rowCells: Array<CellData | undefined> = [];
    let hasContent = false;
    for (let c = minCol; c <= maxCol; c++) {
      const cell = cells[getCellId(c, r)];
      if (cell && String(cell.value ?? cell.raw ?? '').trim() !== '') {
        hasContent = true;
      }
      rowCells.push(cell);
    }
    if (hasContent) rawDataRows.push(rowCells);
  }

  if (rawDataRows.length === 0) return null;

  const firstDataRowIdx = minRow + 1;
  let currentWriteRow = firstDataRowIdx;
  let groupCount = 0;

  const patches: SubtotalPatch[] = [];

  const getGroupValue = (rowArr: Array<CellData | undefined>): string => {
    const cell = rowArr[groupColOffset];
    return String(cell?.value ?? cell?.raw ?? '').trim() || '(Blank)';
  };

  let idx = 0;
  while (idx < rawDataRows.length) {
    const groupVal = getGroupValue(rawDataRows[idx]);
    const groupStartRow = currentWriteRow;
    let groupEndRow = currentWriteRow;

    while (idx < rawDataRows.length && getGroupValue(rawDataRows[idx]) === groupVal) {
      const rowArr = rawDataRows[idx];
      for (let offset = 0; offset < colCount; offset++) {
        const cid = getCellId(minCol + offset, currentWriteRow);
        const srcCell = rowArr[offset];
        patches.push({
          cellId: cid,
          raw: srcCell?.raw ?? '',
          value: srcCell?.value ?? '',
          styleKind: 'data',
          sourceCell: srcCell,
        });
      }
      groupEndRow = currentWriteRow;
      currentWriteRow++;
      idx++;
    }

    groupCount++;
    const subtotalRowIdx = currentWriteRow++;

    for (let offset = 0; offset < colCount; offset++) {
      const cid = getCellId(minCol + offset, subtotalRowIdx);
      if (targetColOffsets.includes(offset)) {
        const colChar = numToChar(minCol + offset);
        const formula = `=SUBTOTAL(${functionCode}, ${colChar}${groupStartRow + 1}:${colChar}${groupEndRow + 1})`;
        patches.push({
          cellId: cid,
          raw: formula,
          value: formula,
          styleKind: 'subtotal',
        });
      } else if (offset === groupColOffset) {
        const label = `${groupVal} ${fnDef.suffix}`;
        patches.push({
          cellId: cid,
          raw: label,
          value: label,
          styleKind: 'subtotal',
        });
      } else {
        patches.push({
          cellId: cid,
          raw: '',
          value: '',
          styleKind: 'subtotal',
        });
      }
    }
  }

  if (summaryBelowData) {
    const grandLastRangeRow = currentWriteRow - 1;
    const grandRowIdx = currentWriteRow++;
    for (let offset = 0; offset < colCount; offset++) {
      const cid = getCellId(minCol + offset, grandRowIdx);
      if (targetColOffsets.includes(offset)) {
        const colChar = numToChar(minCol + offset);
        const formula = `=SUBTOTAL(${functionCode}, ${colChar}${firstDataRowIdx + 1}:${colChar}${grandLastRangeRow + 1})`;
        patches.push({
          cellId: cid,
          raw: formula,
          value: formula,
          styleKind: 'grandTotal',
        });
      } else if (offset === groupColOffset) {
        const label = `Grand ${fnDef.suffix}`;
        patches.push({
          cellId: cid,
          raw: label,
          value: label,
          styleKind: 'grandTotal',
        });
      } else {
        patches.push({
          cellId: cid,
          raw: '',
          value: '',
          styleKind: 'grandTotal',
        });
      }
    }
  }

  const finalLastRow = currentWriteRow - 1;
  const maxClearRow = Math.max(maxRow, finalLastRow);
  const clearedCellIds: CellId[] = [];
  for (let r = firstDataRowIdx; r <= maxClearRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const cid = getCellId(c, r);
      if (cells[cid]) clearedCellIds.push(cid);
    }
  }

  return {
    clearedCellIds,
    patches,
    groupCount,
  };
};

export const buildRemoveSubtotalsPlan = (
  cells: Record<CellId, CellData>,
  dataset: SourceDataset
): RemoveSubtotalsPlan | null => {
  const { minCol, maxCol, minRow, maxRow } = dataset;
  const colCount = maxCol - minCol + 1;
  const keptRows: Array<Array<CellData | undefined>> = [];
  let removedRowsCount = 0;

  for (let r = minRow + 1; r <= maxRow; r++) {
    if (isSubtotalRow(cells, r, minCol, maxCol)) {
      removedRowsCount++;
      continue;
    }
    const rowCells: Array<CellData | undefined> = [];
    for (let c = minCol; c <= maxCol; c++) {
      rowCells.push(cells[getCellId(c, r)]);
    }
    keptRows.push(rowCells);
  }

  if (removedRowsCount === 0) return null;

  const clearedCellIds: CellId[] = [];
  for (let r = minRow + 1; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const cid = getCellId(c, r);
      if (cells[cid]) clearedCellIds.push(cid);
    }
  }

  const patches: RemoveSubtotalsPlan['patches'] = [];
  keptRows.forEach((rowCells, idx) => {
    const targetRow = minRow + 1 + idx;
    for (let offset = 0; offset < colCount; offset++) {
      const src = rowCells[offset];
      if (!src) continue;
      const targetId = getCellId(minCol + offset, targetRow);
      patches.push({
        cellId: targetId,
        sourceCell: { ...src, id: targetId },
      });
    }
  });

  return {
    clearedCellIds,
    patches,
    removedRowsCount,
  };
};
