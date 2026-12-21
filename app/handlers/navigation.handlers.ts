import React, { useCallback } from 'react';
import { getNextCellId, parseCellId, getCellId, getRange, parseMergeRangeBounds, resolveMergeMasterId, getNextCellInSelection } from '../../utils';
import { MAX_ROWS, MAX_COLS } from '../constants/grid.constants';
import { CellData, GridSize, NamedRange, NavigationDirection } from '../../types';

interface UseNavigationHandlersProps {
  activeCell: string | null;
  selectionAnchor: string | null;
  selectionRange: string[] | null;
  cells: Record<string, CellData>;
  merges?: string[];
  gridSize: GridSize;
  namedRanges?: NamedRange[];
  activeSheetId?: string;
  sheets?: Array<{ id: string; name: string }>;
  onSwitchSheet?: (sheetId: string) => void;
  handleCellClick: (id: string, isShift: boolean) => void;
  handleSelectionDrag?: (startId: string, endId: string) => void;
  handleCycleActiveCell?: (id: string) => void;
  setGridSize: React.Dispatch<React.SetStateAction<GridSize>>;
  onNotify?: (message: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const useNavigationHandlers = ({
  activeCell,
  selectionAnchor,
  selectionRange,
  cells,
  merges = [],
  gridSize,
  namedRanges = [],
  activeSheetId,
  sheets = [],
  onSwitchSheet,
  handleCellClick,
  handleSelectionDrag,
  handleCycleActiveCell,
  setGridSize,
  onNotify,
}: UseNavigationHandlersProps) => {
  const getLeadCell = useCallback(
    (isShift: boolean) => {
      if (!activeCell) return null;
      if (isShift && selectionAnchor && selectionRange && selectionRange.length > 0) {
        const first = parseCellId(selectionRange[0]);
        const last = parseCellId(selectionRange[selectionRange.length - 1]);
        const anchor = parseCellId(selectionAnchor);
        if (first && last && anchor) {
          const leadR = anchor.row === first.row ? last.row : first.row;
          const leadC = anchor.col === first.col ? last.col : first.col;
          return getCellId(leadC, leadR);
        }
      }
      return activeCell;
    },
    [activeCell, selectionAnchor, selectionRange]
  );

  const handleNavigate = useCallback(
    (direction: NavigationDirection, isShift: boolean) => {
      const cursorCell = getLeadCell(isShift);
      if (!cursorCell) return;

      let stepFrom = cursorCell;
      if (!isShift && merges.length > 0) {
        const coords = parseCellId(cursorCell);
        if (coords) {
          for (const m of merges) {
            const b = parseMergeRangeBounds(m);
            if (b && coords.col >= b.minCol && coords.col <= b.maxCol && coords.row >= b.minRow && coords.row <= b.maxRow) {
              if (direction === 'down') stepFrom = getCellId(coords.col, b.maxRow);
              else if (direction === 'up') stepFrom = getCellId(coords.col, b.minRow);
              else if (direction === 'right') stepFrom = getCellId(b.maxCol, coords.row);
              else if (direction === 'left') stepFrom = getCellId(b.minCol, coords.row);
              break;
            }
          }
        }
      }

      let dRow = 0;
      let dCol = 0;
      switch (direction) {
        case 'up':
          dRow = -1;
          break;
        case 'down':
          dRow = 1;
          break;
        case 'left':
          dCol = -1;
          break;
        case 'right':
          dCol = 1;
          break;
      }

      const nextId = getNextCellId(stepFrom, dRow, dCol, gridSize.rows, gridSize.cols);
      const resolvedNext = isShift ? nextId : resolveMergeMasterId(nextId, merges);
      if (resolvedNext && resolvedNext !== cursorCell) {
        handleCellClick(resolvedNext, isShift);
      }
    },
    [getLeadCell, merges, gridSize, handleCellClick]
  );

  const handleEnterOrTabNavigate = useCallback(
    (direction: NavigationDirection) => {
      if (activeCell && selectionRange && selectionRange.length > 1 && handleCycleActiveCell) {
        const nextInSelection = getNextCellInSelection(activeCell, selectionRange, direction, merges);
        if (nextInSelection) {
          handleCycleActiveCell(nextInSelection);
          return;
        }
      }
      handleNavigate(direction, false);
    },
    [activeCell, selectionRange, merges, handleCycleActiveCell, handleNavigate]
  );

  /**
   * Excel Ctrl+Arrow / Ctrl+Shift+Arrow: jump or extend selection to edge of contiguous data block.
   */
  const handleJumpToEdge = useCallback(
    (direction: NavigationDirection, isShift: boolean) => {
      const cursorCell = getLeadCell(isShift);
      if (!cursorCell) return;
      const start = parseCellId(cursorCell);
      if (!start) return;

      let dRow = 0;
      let dCol = 0;
      if (direction === 'up') dRow = -1;
      else if (direction === 'down') dRow = 1;
      else if (direction === 'left') dCol = -1;
      else if (direction === 'right') dCol = 1;
      else return;

      const hasVal = (c: number, r: number) => {
        const cell = cells[getCellId(c, r)];
        return Boolean(cell && cell.raw !== undefined && cell.raw !== '');
      };

      let r = start.row;
      let c = start.col;
      const inBounds = (nc: number, nr: number) =>
        nr >= 0 && nr < gridSize.rows && nc >= 0 && nc < gridSize.cols;

      const nr1 = r + dRow;
      const nc1 = c + dCol;
      if (!inBounds(nc1, nr1)) return;

      if (hasVal(c, r) && hasVal(nc1, nr1)) {
        while (inBounds(c + dCol, r + dRow) && hasVal(c + dCol, r + dRow)) {
          r += dRow;
          c += dCol;
        }
      } else {
        r = nr1;
        c = nc1;
        while (inBounds(c + dCol, r + dRow) && !hasVal(c, r)) {
          r += dRow;
          c += dCol;
        }
      }

      const targetId = getCellId(c, r);
      if (targetId !== cursorCell) {
        handleCellClick(targetId, isShift);
      }
    },
    [getLeadCell, cells, gridSize, handleCellClick]
  );

  /**
   * Excel Ctrl+Space: select entire column(s) intersecting current selection.
   */
  const handleSelectColumns = useCallback(() => {
    if (!handleSelectionDrag || !activeCell) return;
    const range = selectionRange && selectionRange.length > 0 ? selectionRange : [activeCell];
    const p1 = parseCellId(range[0]);
    const p2 = parseCellId(range[range.length - 1]);
    if (!p1 || !p2) return;
    const minC = Math.min(p1.col, p2.col);
    const maxC = Math.max(p1.col, p2.col);
    handleSelectionDrag(getCellId(minC, 0), getCellId(maxC, gridSize.rows - 1));
  }, [activeCell, selectionRange, gridSize.rows, handleSelectionDrag]);

  /**
   * Excel Shift+Space: select entire row(s) intersecting current selection.
   */
  const handleSelectRows = useCallback(() => {
    if (!handleSelectionDrag || !activeCell) return;
    const range = selectionRange && selectionRange.length > 0 ? selectionRange : [activeCell];
    const p1 = parseCellId(range[0]);
    const p2 = parseCellId(range[range.length - 1]);
    if (!p1 || !p2) return;
    const minR = Math.min(p1.row, p2.row);
    const maxR = Math.max(p1.row, p2.row);
    handleSelectionDrag(getCellId(0, minR), getCellId(gridSize.cols - 1, maxR));
  }, [activeCell, selectionRange, gridSize.cols, handleSelectionDrag]);

  /**
   * Excel Ctrl+A: select contiguous non-empty block around activeCell first; if already selected or blank, select all.
   */
  const handleSmartSelectAll = useCallback(
    (fallbackSelectAll: () => void) => {
      if (!handleSelectionDrag || !activeCell) {
        fallbackSelectAll();
        return;
      }
      const start = parseCellId(activeCell);
      if (!start) {
        fallbackSelectAll();
        return;
      }
      const hasVal = (c: number, r: number) => {
        if (c < 0 || r < 0 || c >= gridSize.cols || r >= gridSize.rows) return false;
        const cell = cells[getCellId(c, r)];
        return Boolean(cell && cell.raw !== undefined && cell.raw !== '');
      };

      if (!hasVal(start.col, start.row)) {
        fallbackSelectAll();
        return;
      }

      let minR = start.row;
      let maxR = start.row;
      let minC = start.col;
      let maxC = start.col;
      let expanded = true;

      while (expanded) {
        expanded = false;
        if (minR > 0) {
          for (let c = Math.max(0, minC - 1); c <= Math.min(gridSize.cols - 1, maxC + 1); c++) {
            if (hasVal(c, minR - 1)) {
              minR--;
              expanded = true;
              break;
            }
          }
        }
        if (maxR < gridSize.rows - 1) {
          for (let c = Math.max(0, minC - 1); c <= Math.min(gridSize.cols - 1, maxC + 1); c++) {
            if (hasVal(c, maxR + 1)) {
              maxR++;
              expanded = true;
              break;
            }
          }
        }
        if (minC > 0) {
          for (let r = Math.max(0, minR - 1); r <= Math.min(gridSize.rows - 1, maxR + 1); r++) {
            if (hasVal(minC - 1, r)) {
              minC--;
              expanded = true;
              break;
            }
          }
        }
        if (maxC < gridSize.cols - 1) {
          for (let r = Math.max(0, minR - 1); r <= Math.min(gridSize.rows - 1, maxR + 1); r++) {
            if (hasVal(maxC + 1, r)) {
              maxC++;
              expanded = true;
              break;
            }
          }
        }
      }

      const blockRange = getRange(getCellId(minC, minR), getCellId(maxC, maxR));
      const alreadySelected =
        selectionRange &&
        selectionRange.length === blockRange.length &&
        selectionRange[0] === blockRange[0] &&
        selectionRange[selectionRange.length - 1] === blockRange[blockRange.length - 1];

      if (alreadySelected || blockRange.length <= 1) {
        fallbackSelectAll();
      } else {
        handleSelectionDrag(getCellId(minC, minR), getCellId(maxC, maxR));
      }
    },
    [activeCell, cells, gridSize, selectionRange, handleSelectionDrag]
  );

  const jumpToRefString = useCallback(
    (rawRef: string) => {
      const cleaned = rawRef.trim().toUpperCase().replace(/\$/g, '');
      const rangeParts = cleaned.split(':');

      if (rangeParts.length === 2 && handleSelectionDrag) {
        const p1 = parseCellId(rangeParts[0]);
        const p2 = parseCellId(rangeParts[1]);
        if (!p1 || !p2) {
          onNotify?.('Enter a valid cell, range, or named reference like A1 or B2:D10.', 'warning');
          return;
        }
        const maxR = Math.max(p1.row, p2.row);
        const maxC = Math.max(p1.col, p2.col);
        if (maxR >= MAX_ROWS || maxC >= MAX_COLS) {
          onNotify?.('Range reference is outside the maximum grid bounds.', 'warning');
          return;
        }
        if (maxR >= gridSize.rows || maxC >= gridSize.cols) {
          setGridSize((prev) => ({
            rows: Math.max(prev.rows, maxR + 100),
            cols: Math.max(prev.cols, maxC + 50),
          }));
        }
        handleSelectionDrag(
          getCellId(Math.min(p1.col, p2.col), Math.min(p1.row, p2.row)),
          getCellId(maxC, maxR)
        );
        return;
      }

      const coords = parseCellId(cleaned);
      if (!coords) {
        onNotify?.('Enter a valid cell, range, or named reference like A1 or B2:D10.', 'warning');
        return;
      }

      const { row, col } = coords;
      if (row >= MAX_ROWS || col >= MAX_COLS) {
        onNotify?.('Cell reference is outside the maximum grid bounds.', 'warning');
        return;
      }

      if (row >= gridSize.rows || col >= gridSize.cols) {
        setGridSize((prev) => ({
          rows: Math.max(prev.rows, row + 100),
          cols: Math.max(prev.cols, col + 50),
        }));
      }

      const id = getCellId(col, row);
      handleCellClick(id, false);
    },
    [handleCellClick, handleSelectionDrag, setGridSize, gridSize, onNotify]
  );

  const handleNameBoxSubmit = useCallback(
    (input: string) => {
      const trimmed = input.trim();
      if (!trimmed) return;
      const upper = trimmed.toUpperCase();

      // 1. Check Named Ranges / Named Lambdas (prefer current sheet scope, then workbook global)
      if (namedRanges.length > 0) {
        const matched =
          namedRanges.find((nr) => nr.sheetId === activeSheetId && nr.name.trim().toUpperCase() === upper) ||
          namedRanges.find((nr) => !nr.sheetId && nr.name.trim().toUpperCase() === upper) ||
          namedRanges.find((nr) => nr.name.trim().toUpperCase() === upper);

        if (matched) {
          if (/^=?\s*LAMBDA\s*\(/i.test(matched.ref)) {
            onNotify?.(`${matched.name} is a named LAMBDA function.`, 'info');
            return;
          }
          let refBody = matched.ref.trim().replace(/^=/, '');
          let targetSheetId = matched.sheetId;

          const bangIdx = refBody.indexOf('!');
          if (bangIdx !== -1) {
            const rawSheetPart = refBody.slice(0, bangIdx).trim().replace(/^'|'$/g, '').replace(/''/g, "'");
            refBody = refBody.slice(bangIdx + 1).trim();
            const foundSheet = sheets.find((s) => s.name.toLowerCase() === rawSheetPart.toLowerCase() || s.id === rawSheetPart);
            if (foundSheet) targetSheetId = foundSheet.id;
          }

          if (targetSheetId && targetSheetId !== activeSheetId && onSwitchSheet) {
            onSwitchSheet(targetSheetId);
            window.setTimeout(() => jumpToRefString(refBody), 30);
            return;
          }
          jumpToRefString(refBody);
          return;
        }
      }

      // 2. Check cross-sheet reference like Sheet2!A1 or 'Budget 2024'!B2:D5
      const bangIdx = trimmed.indexOf('!');
      if (bangIdx !== -1) {
        const rawSheetPart = trimmed.slice(0, bangIdx).trim().replace(/^'|'$/g, '').replace(/''/g, "'");
        const refBody = trimmed.slice(bangIdx + 1).trim();
        const foundSheet = sheets.find((s) => s.name.toLowerCase() === rawSheetPart.toLowerCase() || s.id === rawSheetPart);
        if (foundSheet && onSwitchSheet) {
          if (foundSheet.id !== activeSheetId) {
            onSwitchSheet(foundSheet.id);
            window.setTimeout(() => jumpToRefString(refBody), 30);
            return;
          }
          jumpToRefString(refBody);
          return;
        }
      }

      // 3. Direct cell or range reference
      jumpToRefString(trimmed);
    },
    [namedRanges, activeSheetId, sheets, onSwitchSheet, jumpToRefString, onNotify]
  );

  const handleJumpHome = useCallback(
    (isShift: boolean = false) => {
      if (!activeCell) return;
      const coords = parseCellId(activeCell);
      if (!coords) return;
      const rowHome = getCellId(0, coords.row);
      handleCellClick(rowHome, isShift);
    },
    [activeCell, handleCellClick]
  );

  const handleJumpCtrlHome = useCallback(() => {
    handleCellClick('A1', false);
  }, [handleCellClick]);

  const handleJumpCtrlEnd = useCallback(() => {
    let maxRow = 0;
    let maxCol = 0;
    let hasAny = false;
    for (const [cid, cell] of Object.entries(cells)) {
      if (!cell || (cell.raw === undefined && cell.value === undefined) || (cell.raw === '' && cell.value === '')) continue;
      const coords = parseCellId(cid);
      if (!coords) continue;
      hasAny = true;
      if (coords.row > maxRow) maxRow = coords.row;
      if (coords.col > maxCol) maxCol = coords.col;
    }
    const targetId = hasAny ? getCellId(maxCol, maxRow) : 'A1';
    handleCellClick(targetId, false);
  }, [cells, handleCellClick]);

  return {
    handleNavigate,
    handleEnterOrTabNavigate,
    handleJumpToEdge,
    handleJumpHome,
    handleJumpCtrlHome,
    handleJumpCtrlEnd,
    handleSelectColumns,
    handleSelectRows,
    handleSmartSelectAll,
    handleNameBoxSubmit,
  };
};
