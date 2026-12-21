
import React, { useCallback, useRef } from 'react';
import { Sheet, CellData, CellId } from '../../types';
import { parseCellId, getCellId, adjustFormulaReferences, updateCellInHF, getCellValueFromHF, recalculateSheetWithSpills, isCellLockedOnProtectedSheet } from '../../utils';

export type PasteSpecialMode = 'all' | 'formulas' | 'values' | 'formats' | 'transpose';
export type PasteSpecialOp = 'none' | 'add' | 'subtract' | 'multiply' | 'divide';
export interface PasteSpecialOptions {
    op?: PasteSpecialOp;
    skipBlanks?: boolean;
}

interface UseClipboardHandlersProps {
    setSheets: React.Dispatch<React.SetStateAction<Sheet[]>>;
    activeSheetId: string;
    activeSheetName: string;
    activeCell: string | null;
    selectionRange: string[] | null;
    cells: Record<string, CellData>;
    gridSize?: { rows: number; cols: number };
    onNotify?: (message: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

const applyArithmeticOp = (existingRawOrVal: string, copiedVal: string, op: PasteSpecialOp): string => {
    if (op === 'none') return copiedVal;
    const rhs = Number(copiedVal);
    if (Number.isNaN(rhs)) return copiedVal;
    const lhs = existingRawOrVal.trim() === '' ? 0 : Number(existingRawOrVal);
    if (Number.isNaN(lhs)) return copiedVal;
    if (op === 'add') return String(lhs + rhs);
    if (op === 'subtract') return String(lhs - rhs);
    if (op === 'multiply') return String(lhs * rhs);
    if (op === 'divide') return rhs === 0 ? '#DIV/0!' : String(lhs / rhs);
    return copiedVal;
};

export const useClipboardHandlers = ({
    setSheets,
    activeSheetId,
    activeSheetName,
    activeCell,
    selectionRange,
    cells,
    gridSize = { rows: 1000, cols: 100 },
    onNotify
}: UseClipboardHandlersProps) => {
    const clipboardRef = useRef<{ cells: Record<CellId, CellData>; baseRow: number; baseCol: number } | null>(null);
    const [hasClipboard, setHasClipboard] = React.useState(false);

    const handleCopy = useCallback(() => {
        const targets = selectionRange && selectionRange.length > 0
            ? selectionRange
            : (activeCell ? [activeCell] : []);
        if (targets.length === 0) return;

        const c: Record<string, CellData> = {};
        let minRow = Infinity;
        let minCol = Infinity;

        targets.forEach(id => {
            const coord = parseCellId(id);
            if (coord) {
                minRow = Math.min(minRow, coord.row);
                minCol = Math.min(minCol, coord.col);
            }
            if (cells[id]) {
                c[id] = JSON.parse(JSON.stringify(cells[id]));
            }
        });
        if (!Number.isFinite(minRow) || !Number.isFinite(minCol)) return;
        clipboardRef.current = { cells: c, baseRow: minRow, baseCol: minCol };
        setHasClipboard(true);
    }, [selectionRange, activeCell, cells]);

    const handleCut = useCallback(() => {
        const targets = selectionRange && selectionRange.length > 0
            ? selectionRange
            : (activeCell ? [activeCell] : []);
        if (targets.length === 0) return;

        handleCopy();
        setSheets(p => p.map(s => {
            if (s.id !== activeSheetId) return s;
            const newCells = { ...s.cells };
            let blockedLocked = false;
            targets.forEach(id => {
                const styleId = newCells[id]?.styleId;
                const cellStyle = styleId ? s.styles[styleId] : undefined;
                if (isCellLockedOnProtectedSheet(s.isProtected, cellStyle)) {
                    blockedLocked = true;
                    return;
                }
                delete newCells[id];
                updateCellInHF(id, '', activeSheetName);
            });
            if (blockedLocked) {
                onNotify?.('Protected sheet: locked cells could not be cut.', 'warning');
            }
            const resolved = recalculateSheetWithSpills(newCells, activeSheetName, gridSize, s.merges || []);
            return { ...s, cells: resolved };
        }));
    }, [handleCopy, activeSheetId, activeSheetName, selectionRange, activeCell, gridSize, setSheets, onNotify]);

    const handlePaste = useCallback(() => {
        if (!clipboardRef.current || !activeCell) return;
        const { cells: cc, baseRow, baseCol } = clipboardRef.current;
        const t = parseCellId(activeCell);
        if (!t) return;

        setSheets(p => p.map(s => {
            if (s.id !== activeSheetId) return s;

            const nextCells = { ...s.cells };
            let blockedLocked = false;
            Object.values(cc).forEach((c: CellData) => {
                const o = parseCellId(c.id);
                if (!o) return;
                const targetCol = t.col + (o.col - baseCol);
                const targetRow = t.row + (o.row - baseRow);
                if (targetCol < 0 || targetRow < 0 || targetCol >= gridSize.cols || targetRow >= gridSize.rows) {
                    return;
                }
                const nid = getCellId(targetCol, targetRow);
                const targetStyleId = nextCells[nid]?.styleId;
                const targetStyle = targetStyleId ? s.styles[targetStyleId] : undefined;
                if (isCellLockedOnProtectedSheet(s.isProtected, targetStyle)) {
                    blockedLocked = true;
                    return;
                }

                let nextRaw = c.raw || '';
                if (nextRaw.startsWith('=')) {
                    nextRaw = adjustFormulaReferences(nextRaw, targetRow - o.row, targetCol - o.col);
                } else if (c.isSpill && !c.raw) {
                    nextRaw = String(c.value ?? '');
                }
                updateCellInHF(nid, nextRaw, activeSheetName);
                nextCells[nid] = {
                    ...c,
                    id: nid,
                    raw: nextRaw,
                    value: nextRaw.startsWith('=') ? getCellValueFromHF(nid, activeSheetName) : (c.value ?? nextRaw),
                    isSpill: undefined,
                    spillSource: undefined
                };
            });

            if (blockedLocked) {
                onNotify?.('Protected sheet: locked destination cells cannot be overwritten.', 'warning');
            }

            const resolved = recalculateSheetWithSpills(nextCells, activeSheetName, gridSize, s.merges || []);
            return { ...s, cells: resolved };
        }));
    }, [activeCell, activeSheetId, activeSheetName, gridSize, setSheets, onNotify]);

    const [isFormatPainterActive, setIsFormatPainterActive] = React.useState(false);
    const formatPainterStyleIdRef = useRef<string | undefined>(undefined);

    const handleStartFormatPainter = useCallback(() => {
        if (activeCell && cells[activeCell]) {
            formatPainterStyleIdRef.current = cells[activeCell].styleId;
            setIsFormatPainterActive(true);
        }
    }, [activeCell, cells]);

    const handleApplyFormatPainter = useCallback((targetRange?: CellId[]) => {
        if (!isFormatPainterActive) return;
        const targets = targetRange || (selectionRange && selectionRange.length > 0 ? selectionRange : (activeCell ? [activeCell] : []));
        const styleId = formatPainterStyleIdRef.current;
        setSheets(p => p.map(s => {
            if (s.id !== activeSheetId) return s;
            const nextCells = { ...s.cells };
            targets.forEach(id => {
                nextCells[id] = {
                    ...(nextCells[id] || { id, raw: '', value: '' }),
                    styleId
                };
            });
            return { ...s, cells: nextCells };
        }));
        setIsFormatPainterActive(false);
    }, [isFormatPainterActive, selectionRange, activeCell, activeSheetId, setSheets]);

    const handlePasteSpecial = useCallback((mode: PasteSpecialMode, options?: PasteSpecialOptions) => {
        if (!clipboardRef.current || !activeCell) return;
        const { cells: cc, baseRow, baseCol } = clipboardRef.current;
        const t = parseCellId(activeCell);
        if (!t) return;
        const op = options?.op || 'none';
        const skipBlanks = Boolean(options?.skipBlanks);

        setSheets(p => p.map(s => {
            if (s.id !== activeSheetId) return s;
            let newCells = { ...s.cells };
            let blockedLocked = false;

            Object.values(cc).forEach((c: CellData) => {
                const o = parseCellId(c.id);
                if (!o) return;
                if (skipBlanks && (c.raw === '' || c.raw === undefined) && (c.value === '' || c.value === undefined)) {
                    return;
                }

                const dCol = o.col - baseCol;
                const dRow = o.row - baseRow;
                const targetCol = mode === 'transpose' ? t.col + dRow : t.col + dCol;
                const targetRow = mode === 'transpose' ? t.row + dCol : t.row + dRow;

                if (targetCol < 0 || targetRow < 0 || targetCol >= gridSize.cols || targetRow >= gridSize.rows) {
                    return;
                }

                const nid = getCellId(targetCol, targetRow);
                const existing = newCells[nid] || { id: nid, raw: '', value: '' };
                const targetStyle = existing.styleId ? s.styles[existing.styleId] : undefined;
                if (isCellLockedOnProtectedSheet(s.isProtected, targetStyle)) {
                    blockedLocked = true;
                    return;
                }

                const rowShift = targetRow - o.row;
                const colShift = targetCol - o.col;

                if (mode === 'values') {
                    const baseValStr = c.value !== undefined && c.value !== null ? String(c.value) : String(c.raw ?? '');
                    const valStr = applyArithmeticOp(String(existing.value ?? existing.raw ?? ''), baseValStr, op);
                    updateCellInHF(nid, valStr, activeSheetName);
                    newCells[nid] = { ...existing, raw: valStr, value: valStr, isSpill: undefined, spillSource: undefined };
                } else if (mode === 'formats') {
                    newCells[nid] = { ...existing, styleId: c.styleId };
                } else if (mode === 'formulas') {
                    const nextRaw = c.raw?.startsWith('=')
                        ? adjustFormulaReferences(c.raw, rowShift, colShift)
                        : applyArithmeticOp(String(existing.value ?? existing.raw ?? ''), c.raw || '', op);
                    updateCellInHF(nid, nextRaw, activeSheetName);
                    newCells[nid] = {
                        ...existing,
                        raw: nextRaw,
                        value: nextRaw.startsWith('=') ? getCellValueFromHF(nid, activeSheetName) : nextRaw,
                        isSpill: undefined,
                        spillSource: undefined
                    };
                } else {
                    const rawOrVal = c.isSpill && !c.raw ? String(c.value ?? '') : (c.raw || '');
                    const nextRaw = rawOrVal.startsWith('=')
                        ? adjustFormulaReferences(rawOrVal, rowShift, colShift)
                        : applyArithmeticOp(String(existing.value ?? existing.raw ?? ''), rawOrVal, op);
                    updateCellInHF(nid, nextRaw, activeSheetName);
                    newCells[nid] = {
                        ...c,
                        id: nid,
                        raw: nextRaw,
                        value: nextRaw.startsWith('=') ? getCellValueFromHF(nid, activeSheetName) : nextRaw,
                        isSpill: undefined,
                        spillSource: undefined
                    };
                }
            });

            if (blockedLocked) {
                onNotify?.('Protected sheet: locked destination cells were skipped.', 'warning');
            }

            if (mode !== 'formats') {
                newCells = recalculateSheetWithSpills(newCells, activeSheetName, gridSize, s.merges || []);
            }

            return { ...s, cells: newCells };
        }));
    }, [activeCell, activeSheetId, activeSheetName, gridSize, setSheets, onNotify]);

    return {
        handleCopy,
        handleCut,
        handlePaste,
        handlePasteSpecial,
        handleStartFormatPainter,
        handleApplyFormatPainter,
        isFormatPainterActive,
        hasClipboard
    };
};
