
import React, { useCallback } from 'react';
import { Sheet, CellData } from '../../types';
import { parseCellId, numToChar, measureTextWidth, calculateCellHeight } from '../../utils';
import { MIN_ROW_HEIGHT, MIN_COL_WIDTH, DEFAULT_ROW_HEIGHT, DEFAULT_COL_WIDTH } from '../constants/grid.constants';

interface UseResizeHandlersProps {
    setSheets: React.Dispatch<React.SetStateAction<Sheet[]>>;
    activeSheetId: string;
    activeSheet: Sheet;
    activeCell: string | null;
    onPrompt?: (opts: { title: string; label?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string }) => Promise<string | null>;
}

export const useResizeHandlers = ({ setSheets, activeSheetId, activeSheet, activeCell, onPrompt }: UseResizeHandlersProps) => {

    const handleColumnResize = useCallback((colId: string, width: number) => {
        setSheets(prev => prev.map(s => s.id === activeSheetId ? { ...s, columnWidths: { ...s.columnWidths, [colId]: width } } : s));
    }, [activeSheetId, setSheets]);

    const handleRowResize = useCallback((rowIdx: number, height: number) => {
        setSheets(prev => prev.map(s => s.id === activeSheetId ? { ...s, rowHeights: { ...s.rowHeights, [rowIdx]: height } } : s));
    }, [activeSheetId, setSheets]);

    const handleAutoFitColumn = useCallback((colIdx: number) => {
        const colChar = numToChar(colIdx);
        let maxWidth = 0;
        Object.values(activeSheet.cells).forEach((cell: CellData) => {
            const { col } = parseCellId(cell.id)!;
            if (col === colIdx) {
                const style = cell.styleId ? activeSheet.styles[cell.styleId] : {};
                const fontSize = style.fontSize || 13;
                const fontFamily = style.fontFamily || 'DM Sans';
                const bold = style.bold || false;
                const val = cell.value || '';
                const width = measureTextWidth(val, fontSize, fontFamily, bold);
                if (width > maxWidth) maxWidth = width;
            }
        });
        const padding = 12; 
        const finalWidth = Math.max(MIN_COL_WIDTH, Math.min(500, maxWidth + padding));
        handleColumnResize(colChar, finalWidth);
    }, [activeSheet, handleColumnResize]);

    const handleAutoFitRow = useCallback((rowIdx: number) => {
        let maxH = DEFAULT_ROW_HEIGHT;
        const rowCells = Object.values(activeSheet.cells).filter(c => {
            const p = parseCellId(c.id);
            return p && p.row === rowIdx;
        });

        rowCells.forEach(cell => {
            const p = parseCellId(cell.id)!;
            const colChar = numToChar(p.col);
            const width = activeSheet.columnWidths[colChar] || DEFAULT_COL_WIDTH;
            const style = cell.styleId ? activeSheet.styles[cell.styleId] : {};
            
            const dims = calculateCellHeight(cell.value, style, width);
            if (dims > maxH) maxH = dims;
        });
        
        handleRowResize(rowIdx, maxH);
    }, [activeSheet, handleRowResize]);

    const resizeActiveRow = useCallback((delta: number) => { 
        if (activeCell) { 
            const { row } = parseCellId(activeCell)!; 
            handleRowResize(row, Math.max(MIN_ROW_HEIGHT, (activeSheet.rowHeights[row] || DEFAULT_ROW_HEIGHT) + delta)); 
        } 
    }, [activeCell, activeSheet.rowHeights, handleRowResize]);

    const resizeActiveCol = useCallback((delta: number) => { 
        if (activeCell) { 
            const { col } = parseCellId(activeCell)!; 
            const c = numToChar(col); 
            handleColumnResize(c, Math.max(MIN_COL_WIDTH, (activeSheet.columnWidths[c] || DEFAULT_COL_WIDTH) + delta)); 
        } 
    }, [activeCell, activeSheet.columnWidths, handleColumnResize]);
  
    const handleResetActiveResize = useCallback(() => { 
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            
            const newColWidths = { ...s.columnWidths };
            const newRowHeights = { ...s.rowHeights };
            
            const targets = s.selectionRange && s.selectionRange.length > 0 
                ? s.selectionRange 
                : (activeCell ? [activeCell] : []);

            targets.forEach(id => {
                const p = parseCellId(id);
                if (p) {
                    const c = numToChar(p.col);
                    delete newColWidths[c];
                    delete newRowHeights[p.row];
                }
            });
            
            return { 
                ...s, 
                columnWidths: newColWidths, 
                rowHeights: newRowHeights 
            };
        })); 
    }, [activeSheetId, activeCell, setSheets]);

    const autoFitSelectionCols = useCallback(() => {
        const targets = activeSheet.selectionRange || (activeCell ? [activeCell] : []);
        const cols = new Set<number>();
        
        targets.forEach(id => {
            const p = parseCellId(id);
            if(p) cols.add(p.col);
        });
        
        cols.forEach(c => handleAutoFitColumn(c));
    }, [activeSheet, activeCell, handleAutoFitColumn]);

    const autoFitSelectionRows = useCallback(() => {
        const targets = activeSheet.selectionRange || (activeCell ? [activeCell] : []);
        const rows = new Set<number>();
        
        targets.forEach(id => {
            const p = parseCellId(id);
            if(p) rows.add(p.row);
        });
        
        rows.forEach(r => handleAutoFitRow(r));
    }, [activeSheet, activeCell, handleAutoFitRow]);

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
                rows.forEach(r => { nextRowHeights[r] = Math.min(400, Math.max(0, parsed)); });
                return { ...s, rowHeights: nextRowHeights };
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
        const p = activeCell ? parseCellId(activeCell) : null;
        if (!p) return;
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            return { ...s, rowHeights: { ...s.rowHeights, [p.row]: 0 } };
        }));
    }, [activeCell, activeSheetId, setSheets]);

    const handleUnhideRow = useCallback(() => {
        const p = activeCell ? parseCellId(activeCell) : null;
        if (!p) return;
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            const nextHeights = { ...s.rowHeights };
            delete nextHeights[p.row];
            return { ...s, rowHeights: nextHeights };
        }));
    }, [activeCell, activeSheetId, setSheets]);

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
        const p = activeCell ? parseCellId(activeCell) : null;
        if (!p) return;
        const colChar = numToChar(p.col);
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            const nextWidths = { ...s.columnWidths };
            delete nextWidths[colChar];
            return { ...s, columnWidths: nextWidths };
        }));
    }, [activeCell, activeSheetId, setSheets]);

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