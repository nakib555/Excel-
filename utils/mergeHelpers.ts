import { CellData, CellStyle, MergeExecutionOptions, MergeType, Sheet } from '../types';
import { checkIntersect, getCellId, getStyleId, parseCellId } from './helpers';

export interface DiscardableMergeInfo {
  count: number;
  coveredIds: string[];
}

export interface SheetMergeResult {
  sheet: Sheet;
  clearedIds: string[];
  updatedMasterValues: Array<{ id: string; raw: string }>;
  changed: boolean;
}

const getSelectionBounds = (selection: string[] | null | undefined) => {
  if (!selection || selection.length === 0) return null;
  const coords = selection.map((id) => parseCellId(id)).filter(Boolean) as { col: number; row: number }[];
  if (coords.length === 0) return null;
  return {
    minCol: Math.min(...coords.map((c) => c.col)),
    maxCol: Math.max(...coords.map((c) => c.col)),
    minRow: Math.min(...coords.map((c) => c.row)),
    maxRow: Math.max(...coords.map((c) => c.row)),
  };
};

const isNonEmptyCell = (cell: CellData | undefined): boolean => {
  if (!cell) return false;
  return String(cell.raw ?? '').trim() !== '' || String(cell.value ?? '').trim() !== '';
};

/**
 * Counts non-empty covered cells that would be cleared if merging without keepAllValues.
 */
export const countDiscardableMergeCells = (
  sheet: Pick<Sheet, 'selectionRange' | 'cells'>,
  type: MergeType
): DiscardableMergeInfo => {
  if (type === 'unmerge' || !sheet.selectionRange || sheet.selectionRange.length < 2) {
    return { count: 0, coveredIds: [] };
  }
  const bounds = getSelectionBounds(sheet.selectionRange);
  if (!bounds) return { count: 0, coveredIds: [] };

  const { minCol, maxCol, minRow, maxRow } = bounds;
  const coveredIds: string[] = [];

  if (type === 'across') {
    if (maxCol <= minCol) return { count: 0, coveredIds: [] };
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol + 1; c <= maxCol; c++) {
        const cid = getCellId(c, r);
        if (isNonEmptyCell(sheet.cells[cid])) {
          coveredIds.push(cid);
        }
      }
    }
  } else {
    const masterId = getCellId(minCol, minRow);
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const cid = getCellId(c, r);
        if (cid !== masterId && isNonEmptyCell(sheet.cells[cid])) {
          coveredIds.push(cid);
        }
      }
    }
  }

  return { count: coveredIds.length, coveredIds };
};

/**
 * Pure merge/unmerge state transition on a Sheet.
 * - Preserves master formulas, styles, and values (or joins values cleanly if keepAllValues=true).
 * - Always clears discarded covered cells from sheet.cells so phantom values cannot linger in formulas or post-unmerge.
 * - Keeps unmerge non-destructive to the master cell value/formula/style.
 */
export const applyMergeToSheet = (
  sheet: Sheet,
  type: MergeType,
  options?: MergeExecutionOptions
): SheetMergeResult => {
  const selection = sheet.selectionRange;
  if (!selection || (selection.length < 2 && type !== 'unmerge')) {
    return { sheet, clearedIds: [], updatedMasterValues: [], changed: false };
  }

  const bounds = getSelectionBounds(selection);
  if (!bounds) {
    return { sheet, clearedIds: [], updatedMasterValues: [], changed: false };
  }

  const { minCol, maxCol, minRow, maxRow } = bounds;
  const fullRangeStr = `${getCellId(minCol, minRow)}:${getCellId(maxCol, maxRow)}`;

  let newMerges = [...sheet.merges];
  let nextCells = sheet.cells;
  let nextStyles = sheet.styles;
  const clearedIds: string[] = [];
  const updatedMasterValues: Array<{ id: string; raw: string }> = [];

  const ensureCellsCopy = () => {
    if (nextCells === sheet.cells) {
      nextCells = { ...sheet.cells };
    }
  };

  const applyMasterAndClearCovered = (
    masterId: string,
    coveredIds: string[],
    defaultAlign?: CellStyle['align'],
    defaultVerticalAlign?: CellStyle['verticalAlign']
  ) => {
    const existing = nextCells[masterId] || { id: masterId, raw: '', value: '' };
    const existingHasStyleNeed =
      Boolean(options?.align ?? defaultAlign) ||
      Boolean(options?.verticalAlign ?? defaultVerticalAlign) ||
      options?.wrapText !== undefined ||
      Boolean(options?.addBorder);

    // Clear all covered cells from the sheet model so hidden values never affect SUM/COUNT or resurrect on unmerge
    const nonEmptyCoveredParts: string[] = [];
    for (const cid of coveredIds) {
      const coveredCell = nextCells[cid];
      if (!coveredCell) continue;
      if (options?.keepAllValues) {
        const txt = String(coveredCell.value || coveredCell.raw || '').trim();
        if (txt) nonEmptyCoveredParts.push(txt);
      }
      if (isNonEmptyCell(coveredCell)) {
        clearedIds.push(cid);
      }
      ensureCellsCopy();
      delete nextCells[cid];
    }

    if (!options?.keepAllValues && !existingHasStyleNeed) {
      return;
    }

    ensureCellsCopy();
    let nextMaster: CellData = { ...existing };

    if (options?.keepAllValues) {
      const parts: string[] = [];
      const masterText = String(existing.value || existing.raw || '').trim();
      if (masterText) parts.push(masterText);
      parts.push(...nonEmptyCoveredParts);

      if (parts.length > 0 && nonEmptyCoveredParts.length > 0) {
        const joined = parts.join(' ');
        nextMaster = { ...nextMaster, raw: joined, value: joined };
        updatedMasterValues.push({ id: masterId, raw: joined });
      }
    }

    const curStyle =
      nextMaster.styleId && nextStyles[nextMaster.styleId] ? nextStyles[nextMaster.styleId] : {};
    const nextAlign = options?.align ?? defaultAlign ?? curStyle.align;
    const nextVAlign = options?.verticalAlign ?? defaultVerticalAlign ?? curStyle.verticalAlign;
    const nextWrap = options?.wrapText !== undefined ? options.wrapText : curStyle.wrapText;
    const outlineBorder = options?.addBorder
      ? {
          top: curStyle.borders?.top || { style: 'thin' as const, color: '#94a3b8' },
          bottom: curStyle.borders?.bottom || { style: 'thin' as const, color: '#94a3b8' },
          left: curStyle.borders?.left || { style: 'thin' as const, color: '#94a3b8' },
          right: curStyle.borders?.right || { style: 'thin' as const, color: '#94a3b8' },
        }
      : curStyle.borders;

    const styleRes = getStyleId(nextStyles, {
      ...curStyle,
      ...(nextAlign !== undefined ? { align: nextAlign } : {}),
      ...(nextVAlign !== undefined ? { verticalAlign: nextVAlign } : {}),
      ...(nextWrap !== undefined ? { wrapText: nextWrap } : {}),
      ...(outlineBorder ? { borders: outlineBorder } : {}),
    });
    nextStyles = styleRes.registry;
    nextMaster.styleId = styleRes.id;
    nextCells[masterId] = nextMaster;
  };

  if (type === 'unmerge') {
    newMerges = newMerges.filter((m) => !checkIntersect(m, fullRangeStr));
  } else if (type === 'across') {
    newMerges = newMerges.filter((m) => !checkIntersect(m, fullRangeStr));
    for (let r = minRow; r <= maxRow; r++) {
      if (maxCol > minCol) {
        newMerges.push(`${getCellId(minCol, r)}:${getCellId(maxCol, r)}`);
        const rowMasterId = getCellId(minCol, r);
        const rowCovered: string[] = [];
        for (let c = minCol + 1; c <= maxCol; c++) {
          rowCovered.push(getCellId(c, r));
        }
        applyMasterAndClearCovered(rowMasterId, rowCovered, undefined, undefined);
      }
    }
  } else {
    newMerges = newMerges.filter((m) => !checkIntersect(m, fullRangeStr));
    newMerges.push(fullRangeStr);

    const masterId = getCellId(minCol, minRow);
    const coveredIds: string[] = [];
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const cid = getCellId(c, r);
        if (cid !== masterId) coveredIds.push(cid);
      }
    }

    if (type === 'center') {
      const existing = nextCells[masterId];
      const curStyle =
        existing?.styleId && nextStyles[existing.styleId] ? nextStyles[existing.styleId] : {};
      applyMasterAndClearCovered(
        masterId,
        coveredIds,
        'center',
        curStyle.verticalAlign || 'middle'
      );
    } else {
      applyMasterAndClearCovered(masterId, coveredIds, undefined, undefined);
    }
  }

  const masterFocus = getCellId(minCol, minRow);
  const nextSheet: Sheet = {
    ...sheet,
    merges: newMerges,
    cells: nextCells,
    styles: nextStyles,
    ...(type !== 'unmerge' ? { activeCell: masterFocus, selectionAnchor: masterFocus } : {}),
  };

  return {
    sheet: nextSheet,
    clearedIds,
    updatedMasterValues,
    changed: true,
  };
};
