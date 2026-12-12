
import React, { useCallback, useRef } from 'react';
import { Sheet, CellData, CellId } from '../../types';
import { parseCellId, getCellId, adjustFormulaReferences, updateCellInHF, getCellValueFromHF } from '../../utils';

interface UseClipboardHandlersProps {
    setSheets: React.Dispatch<React.SetStateAction<Sheet[]>>;
    activeSheetId: string;
    activeSheetName: string;
    activeCell: string | null;
    selectionRange: string[] | null;
    cells: Record<string, CellData>;
}

const recalculateFormulaCells = (nextCells: Record<string, CellData>, sheetName: string) => {
    Object.keys(nextCells).forEach((cid) => {
        if (nextCells[cid]?.raw?.startsWith('=')) {
            nextCells[cid] = {
                ...nextCells[cid],
                value: getCellValueFromHF(cid, sheetName)
            };
        }
    });
};

export const useClipboardHandlers = ({ setSheets, activeSheetId, activeSheetName, activeCell, selectionRange, cells }: UseClipboardHandlersProps) => {
    const clipboardRef = useRef<{ cells: Record<CellId, CellData>; baseRow: number; baseCol: number } | null>(null);
    const [hasClipboard, setHasClipboard] = React.useState(false);

    const handleCopy = useCallback(() => {
        const targets = selectionRange && selectionRange.length > 0
            ? selectionRange
            : (activeCell ? [activeCell] : []);
        if (targets.length === 0) return;

        const c: Record<string, CellData> = {};
        targets.forEach(id => {
            if (cells[id]) {
                c[id] = JSON.parse(JSON.stringify(cells[id]));
            }
        });
        const p = parseCellId(targets[0]);
        if (!p) return;
        clipboardRef.current = { cells: c, baseRow: p.row, baseCol: p.col };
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
            targets.forEach(id => {
                delete newCells[id];
                updateCellInHF(id, '', activeSheetName);
            });
            recalculateFormulaCells(newCells, activeSheetName);
            return { ...s, cells: newCells };
        }));
    }, [handleCopy, activeSheetId, activeSheetName, selectionRange, activeCell, setSheets]);

    const handlePaste = useCallback(() => {
        if (!clipboardRef.current || !activeCell) return;
        const { cells: cc, baseRow, baseCol } = clipboardRef.current;
        const t = parseCellId(activeCell);
        if (!t) return;

        setSheets(p => p.map(s => {
            if (s.id !== activeSheetId) return s;

            const nextCells = { ...s.cells };
            Object.values(cc).forEach((c: CellData) => {
                const o = parseCellId(c.id);
                if (!o) return;
                const dRow = o.row - baseRow;
                const dCol = o.col - baseCol;
                const nid = getCellId(t.col + dCol, t.row + dRow);

                let nextRaw = c.raw || '';
                if (nextRaw.startsWith('=')) {
                    nextRaw = adjustFormulaReferences(nextRaw, dRow, dCol);
                }
                updateCellInHF(nid, nextRaw, activeSheetName);
                nextCells[nid] = {
                    ...c,
                    id: nid,
                    raw: nextRaw,
                    value: nextRaw.startsWith('=') ? getCellValueFromHF(nid, activeSheetName) : c.value
                };
            });

            recalculateFormulaCells(nextCells, activeSheetName);
            return { ...s, cells: nextCells };
        }));
    }, [activeCell, activeSheetId, activeSheetName, setSheets]);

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

    const handlePasteSpecial = useCallback((mode: 'all' | 'formulas' | 'values' | 'formats' | 'transpose') => {
        if (!clipboardRef.current || !activeCell) return;
        const { cells: cc, baseRow, baseCol } = clipboardRef.current;
        const t = parseCellId(activeCell);
        if (!t) return;

        setSheets(p => p.map(s => {
            if (s.id !== activeSheetId) return s;
            const newCells = { ...s.cells };

            Object.values(cc).forEach((c: CellData) => {
                const o = parseCellId(c.id);
                if (!o) return;

                const dCol = o.col - baseCol;
                const dRow = o.row - baseRow;
                let nid: CellId;
                if (mode === 'transpose') {
                    nid = getCellId(t.col + dRow, t.row + dCol);
                } else {
                    nid = getCellId(t.col + dCol, t.row + dRow);
                }

                const existing = newCells[nid] || { id: nid, raw: '', value: '' };

                if (mode === 'values') {
                    const valStr = c.value || c.raw || '';
                    updateCellInHF(nid, valStr, activeSheetName);
                    newCells[nid] = { ...existing, raw: valStr, value: valStr };
                } else if (mode === 'formats') {
                    newCells[nid] = { ...existing, styleId: c.styleId };
                } else if (mode === 'formulas') {
                    const nextRaw = c.raw?.startsWith('=')
                        ? adjustFormulaReferences(c.raw, dRow, dCol)
                        : (c.raw || '');
                    updateCellInHF(nid, nextRaw, activeSheetName);
                    newCells[nid] = {
                        ...existing,
                        raw: nextRaw,
                        value: nextRaw.startsWith('=') ? getCellValueFromHF(nid, activeSheetName) : c.value
                    };
                } else {
                    const nextRaw = c.raw || '';
                    updateCellInHF(nid, nextRaw, activeSheetName);
                    newCells[nid] = {
                        ...c,
                        id: nid,
                        raw: nextRaw,
                        value: nextRaw.startsWith('=') ? getCellValueFromHF(nid, activeSheetName) : c.value
                    };
                }
            });

            if (mode !== 'formats') {
                recalculateFormulaCells(newCells, activeSheetName);
            }

            return { ...s, cells: newCells };
        }));
    }, [activeCell, activeSheetId, activeSheetName, setSheets]);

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
