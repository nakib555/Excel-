
import React, { useCallback } from 'react';
import { Sheet } from '../../types';
import {
    parseCellId,
    numToChar,
    computeAutoFitColumnWidth,
    computeAutoFitRowHeight,
    getEffectiveHiddenRows,
    setSheetContextForEvaluator,
    recalculateSheetWithSpills
} from '../../utils';
import { MIN_ROW_HEIGHT, MIN_COL_WIDTH, DEFAULT_ROW_HEIGHT, DEFAULT_COL_WIDTH } from '../constants/grid.constants';

const recalculateAfterVisibilityChange = (sheet: Sheet, nextRowHeights: Record<number, number>): Sheet => {
    const nextHidden = getEffectiveHiddenRows({ hiddenRows: sheet.hiddenRows, rowHeights: nextRowHeights });
    setSheetContextForEvaluator(sheet.name, {
        cells: sheet.cells || {},
        hiddenRows: nextHidden,
        ...(sheet.pivotMeta !== undefined ? { pivotMeta: sheet.pivotMeta } : {}),
    });
    const nextCells = recalculateSheetWithSpills(
        sheet.cells || {},
        sheet.name,
        { rows: 1000, cols: 100 },
        sheet.merges || []
    );
    return { ...sheet, rowHeights: nextRowHeights, cells: nextCells };
};

interface UseResizeHandlersProps {
    setSheets: React.Dispatch<React.SetStateAction<Sheet[]>>;
    activeSheetId: string;
    activeSheet: Sheet;
    activeCell: string | null;
    showFormulas?: boolean;
    onPrompt?: (opts: { title: string; label?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string }) => Promise<string | null>;
}

export const useResizeHandlers = ({ setSheets, activeSheetId, activeSheet, activeCell, showFormulas = false, onPrompt }: UseResizeHandlersProps) => {

    const handleColumnResize = useCallback((colId: string, width: number) => {
        const clamped = Math.max(MIN_COL_WIDTH, Math.min(600, Math.round(width)));
        setSheets(prev => prev.map(s => s.id === activeSheetId ? { ...s, columnWidths: { ...s.columnWidths, [colId]: clamped } } : s));
    }, [activeSheetId, setSheets]);

    const handleRowResize = useCallback((rowIdx: number, height: number) => {
        const clamped = Math.max(MIN_ROW_HEIGHT, Math.min(400, Math.round(height)));
        setSheets(prev => prev.map(s => s.id === activeSheetId ? { ...s, rowHeights: { ...s.rowHeights, [rowIdx]: clamped } } : s));
    }, [activeSheetId, setSheets]);

    const handleAutoFitColumn = useCallback((colIdx: number) => {
        const colChar = numToChar(colIdx);
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            const fittedWidth = computeAutoFitColumnWidth({
                colIdx,
                sheet: s,
                defaultColWidth: DEFAULT_COL_WIDTH,
                minColWidth: MIN_COL_WIDTH,
                maxColWidth: 500,
                showFormulas,
            });
            return {
                ...s,
                columnWidths: { ...s.columnWidths, [colChar]: fittedWidth }
            };
        }));
    }, [activeSheetId, showFormulas, setSheets]);

    const handleAutoFitRow = useCallback((rowIdx: number) => {
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            const fittedHeight = computeAutoFitRowHeight({
                rowIdx,
                sheet: s,
                defaultColWidth: DEFAULT_COL_WIDTH,
                defaultRowHeight: DEFAULT_ROW_HEIGHT,
                minRowHeight: MIN_ROW_HEIGHT,
                maxRowHeight: 400,
                showFormulas,
            });
            return {
                ...s,
                rowHeights: { ...s.rowHeights, [rowIdx]: fittedHeight }
            };
        }));
    }, [activeSheetId, showFormulas, setSheets]);

    const resizeActiveRow = useCallback((delta: number) => { 
        const parsed = activeCell ? parseCellId(activeCell) : null;
        if (!parsed) return;
        handleRowResize(parsed.row, Math.max(MIN_ROW_HEIGHT, (activeSheet.rowHeights[parsed.row] || DEFAULT_ROW_HEIGHT) + delta)); 
    }, [activeCell, activeSheet.rowHeights, handleRowResize]);

    const resizeActiveCol = useCallback((delta: number) => { 
        const parsed = activeCell ? parseCellId(activeCell) : null;
        if (!parsed) return;
        const c = numToChar(parsed.col); 
        handleColumnResize(c, Math.max(MIN_COL_WIDTH, (activeSheet.columnWidths[c] || DEFAULT_COL_WIDTH) + delta)); 
    }, [activeCell, activeSheet.columnWidths, handleColumnResize]);
  
    const handleResetActiveResize = useCallback(() => { 
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            
            const newColWidths = { ...s.columnWidths };
            const newRowHeights = { ...s.rowHeights };
            let unhidAny = false;
            
            const targets = s.selectionRange && s.selectionRange.length > 0 
                ? s.selectionRange 
                : (activeCell ? [activeCell] : []);

            targets.forEach(id => {
                const p = parseCellId(id);
                if (p) {
                    const c = numToChar(p.col);
                    delete newColWidths[c];
                    if (newRowHeights[p.row] === 0) unhidAny = true;
                    delete newRowHeights[p.row];
                }
            });
            
            const nextSheet = { 
                ...s, 
                columnWidths: newColWidths, 
                rowHeights: newRowHeights 
            };
            return unhidAny ? recalculateAfterVisibilityChange(nextSheet, newRowHeights) : nextSheet;
        })); 
    }, [activeSheetId, activeCell, setSheets]);

    const autoFitSelectionCols = useCallback(() => {
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            const targets = s.selectionRange && s.selectionRange.length > 0
                ? s.selectionRange
                : (activeCell ? [activeCell] : []);
            const cols = new Set<number>();
            targets.forEach(id => {
                const p = parseCellId(id);
                if (p) cols.add(p.col);
            });
            if (cols.size === 0) return s;

            const nextColWidths = { ...s.columnWidths };
            cols.forEach(colIdx => {
                nextColWidths[numToChar(colIdx)] = computeAutoFitColumnWidth({
                    colIdx,
                    sheet: s,
                    defaultColWidth: DEFAULT_COL_WIDTH,
                    minColWidth: MIN_COL_WIDTH,
                    maxColWidth: 500,
                    showFormulas,
                });
            });
            return { ...s, columnWidths: nextColWidths };
        }));
    }, [activeSheetId, activeCell, showFormulas, setSheets]);

    const autoFitSelectionRows = useCallback(() => {
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            const targets = s.selectionRange && s.selectionRange.length > 0
                ? s.selectionRange
                : (activeCell ? [activeCell] : []);
            const rows = new Set<number>();
            targets.forEach(id => {
                const p = parseCellId(id);
                if (p) rows.add(p.row);
            });
            if (rows.size === 0) return s;

            const nextRowHeights = { ...s.rowHeights };
            rows.forEach(rowIdx => {
                nextRowHeights[rowIdx] = computeAutoFitRowHeight({
                    rowIdx,
                    sheet: s,
                    defaultColWidth: DEFAULT_COL_WIDTH,
                    defaultRowHeight: DEFAULT_ROW_HEIGHT,
                    minRowHeight: MIN_ROW_HEIGHT,
                    maxRowHeight: 400,
                    showFormulas,
                });
            });
            return { ...s, rowHeights: nextRowHeights };
        }));
    }, [activeSheetId, activeCell, showFormulas, setSheets]);

    const handleFormatRowHeight = useCallback(async () => {
        const p = activeCell ? parseCellId(activeCell) : null;
        const currentH = p && activeSheet.rowHeights[p.row] ? activeSheet.rowHeights[p.row] : DEFAULT_ROW_HEIGHT;
        const val = onPrompt
            ? await onPrompt({ title: 'Set Row Height', label: 'Row height in pixels (16–400)', defaultValue: String(currentH), confirmLabel: 'Apply' })
            : null;
        if (!val) return;
        const parsed = parseInt(val, 10);
        if (!isNaN(parsed) && parsed >= 0) {
            const targets = activeSheet.selectionRange || (activeCell ? [activeCell] : []);
            const rows = new Set<number>();
            targets.forEach(id => {
                const cp = parseCellId(id);
                if (cp) rows.add(cp.row);
            });
            setSheets(prev => prev.map(s => {
                if (s.id !== activeSheetId) return s;
                const nextRowHeights = { ...s.rowHeights };
                let visibilityChanged = false;
                const clamped = Math.min(400, Math.max(0, parsed));
                rows.forEach(r => {
                    if ((nextRowHeights[r] === 0) !== (clamped === 0)) visibilityChanged = true;
                    nextRowHeights[r] = clamped;
                });
                return visibilityChanged
                    ? recalculateAfterVisibilityChange(s, nextRowHeights)
                    : { ...s, rowHeights: nextRowHeights };
            }));
        }
    }, [activeCell, activeSheet, activeSheetId, setSheets, onPrompt]);

    const handleFormatColWidth = useCallback(async () => {
        const p = activeCell ? parseCellId(activeCell) : null;
        const colChar = p ? numToChar(p.col) : 'A';
        const currentW = activeSheet.columnWidths[colChar] || DEFAULT_COL_WIDTH;
        const val = onPrompt
            ? await onPrompt({ title: 'Set Column Width', label: 'Column width in pixels (24–600)', defaultValue: String(currentW), confirmLabel: 'Apply' })
            : null;
        if (!val) return;
        const parsed = parseInt(val, 10);
        if (!isNaN(parsed) && parsed >= 0) {
            const targets = activeSheet.selectionRange || (activeCell ? [activeCell] : []);
            const cols = new Set<string>();
            targets.forEach(id => {
                const cp = parseCellId(id);
                if (cp) cols.add(numToChar(cp.col));
            });
            setSheets(prev => prev.map(s => {
                if (s.id !== activeSheetId) return s;
                const nextColWidths = { ...s.columnWidths };
                cols.forEach(c => { nextColWidths[c] = Math.min(600, Math.max(0, parsed)); });
                return { ...s, columnWidths: nextColWidths };
            }));
        }
    }, [activeCell, activeSheet, activeSheetId, setSheets, onPrompt]);

    const handleHideRow = useCallback(() => {
        const targets = activeSheet.selectionRange && activeSheet.selectionRange.length > 0
            ? activeSheet.selectionRange
            : (activeCell ? [activeCell] : []);
        const rows = new Set<number>();
        targets.forEach(id => {
            const parsed = parseCellId(id);
            if (parsed) rows.add(parsed.row);
        });
        if (rows.size === 0) return;

        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            const nextHeights = { ...s.rowHeights };
            rows.forEach(r => { nextHeights[r] = 0; });
            return recalculateAfterVisibilityChange(s, nextHeights);
        }));
    }, [activeCell, activeSheet.selectionRange, activeSheetId, setSheets]);

    const handleUnhideRow = useCallback(() => {
        const targets = activeSheet.selectionRange && activeSheet.selectionRange.length > 0
            ? activeSheet.selectionRange
            : (activeCell ? [activeCell] : []);
        const selectedRows = new Set<number>();
        targets.forEach(id => {
            const parsed = parseCellId(id);
            if (parsed) selectedRows.add(parsed.row);
        });

        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            const nextHeights = { ...s.rowHeights };
            const hiddenSelected = Array.from(selectedRows).filter(r => nextHeights[r] === 0);
            if (hiddenSelected.length > 0) {
                hiddenSelected.forEach(r => { delete nextHeights[r]; });
            } else {
                Object.keys(nextHeights).forEach(key => {
                    if (nextHeights[Number(key)] === 0) {
                        delete nextHeights[Number(key)];
                    }
                });
            }
            return recalculateAfterVisibilityChange(s, nextHeights);
        }));
    }, [activeCell, activeSheet.selectionRange, activeSheetId, setSheets]);

    const handleHideCol = useCallback(() => {
        const p = activeCell ? parseCellId(activeCell) : null;
        if (!p) return;
        const colChar = numToChar(p.col);
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            return { ...s, columnWidths: { ...s.columnWidths, [colChar]: 0 } };
        }));
    }, [activeCell, activeSheetId, setSheets]);

    const handleUnhideCol = useCallback(() => {
        const targets = activeSheet.selectionRange && activeSheet.selectionRange.length > 0
            ? activeSheet.selectionRange
            : (activeCell ? [activeCell] : []);
        const selectedCols = new Set<string>();
        targets.forEach(id => {
            const parsed = parseCellId(id);
            if (parsed) selectedCols.add(numToChar(parsed.col));
        });

        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            const nextWidths = { ...s.columnWidths };
            const hiddenSelected = Array.from(selectedCols).filter(c => nextWidths[c] === 0);
            if (hiddenSelected.length > 0) {
                hiddenSelected.forEach(c => { delete nextWidths[c]; });
            } else {
                Object.keys(nextWidths).forEach(key => {
                    if (nextWidths[key] === 0) {
                        delete nextWidths[key];
                    }
                });
            }
            return { ...s, columnWidths: nextWidths };
        }));
    }, [activeCell, activeSheet.selectionRange, activeSheetId, setSheets]);

    return { 
        handleColumnResize, 
        handleRowResize, 
        handleAutoFitColumn,
        handleAutoFitRow,
        resizeActiveRow, 
        resizeActiveCol, 
        handleResetActiveResize,
        autoFitSelectionCols,
        autoFitSelectionRows,
        handleFormatRowHeight,
        handleFormatColWidth,
        handleHideRow,
        handleUnhideRow,
        handleHideCol,
        handleUnhideCol
    };
};