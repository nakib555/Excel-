
import React, { useCallback } from 'react';
import { Sheet, CellStyle, CellData, ApplyStyleOptions, CellBorder } from '../../types';
import { getStyleId, parseCellId, calculateRotatedDimensions, numToChar, isCellLockedOnProtectedSheet } from '../../utils';
import { DEFAULT_ROW_HEIGHT, DEFAULT_COL_WIDTH } from '../constants/grid.constants';

interface UseStyleHandlersProps {
    setSheets: React.Dispatch<React.SetStateAction<Sheet[]>>;
    activeSheetId: string;
    onNotify?: (message: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

const applyBorderChange = (
    cur: NonNullable<CellStyle['borders']>,
    side: keyof NonNullable<CellStyle['borders']>,
    val: CellBorder | null | undefined
) => {
    if (val === undefined) return;
    if (val === null || val.style === 'none') {
        delete cur[side];
    } else {
        cur[side] = val;
    }
};

export const useStyleHandlers = ({ setSheets, activeSheetId, onNotify }: UseStyleHandlersProps) => {
    
    const handleStyleChange = useCallback((key: keyof CellStyle, value: any) => {
        setSheets(prevSheets => prevSheets.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const targetRange = sheet.selectionRange && sheet.selectionRange.length > 0
                ? sheet.selectionRange
                : (sheet.activeCell ? [sheet.activeCell] : []);
            if (targetRange.length === 0) return sheet;
            
            const nextCells: Record<string, CellData> = { ...sheet.cells };
            let nextStyles: Record<string, CellStyle> = { ...sheet.styles };
            const nextRowHeights = { ...sheet.rowHeights };
            const nextColWidths = { ...sheet.columnWidths };
            let blockedProtected = false;
            
            targetRange.forEach(id => {
                const existing = nextCells[id];
                const cell: CellData = existing ? { ...existing } : { id, raw: '', value: '' };
                
                const styleId = cell.styleId;
                const currentStyle: CellStyle = styleId && nextStyles[styleId] ? nextStyles[styleId] : {};
                if (key !== 'protection' && isCellLockedOnProtectedSheet(sheet.isProtected, currentStyle)) {
                    blockedProtected = true;
                    return;
                }
                
                const resolvedValue = value === undefined && typeof currentStyle[key] === 'boolean'
                    ? !currentStyle[key]
                    : value;
                const newStyle: CellStyle = { ...currentStyle, [key]: resolvedValue };
                
                // --- Sync related / mutually exclusive properties ---
                if (key === 'verticalText' && resolvedValue === true) {
                    newStyle.textRotation = 0;
                } else if (key === 'textRotation' && resolvedValue !== 0) {
                    newStyle.verticalText = false;
                } else if (key === 'underline') {
                    newStyle.underlineStyle = resolvedValue ? (currentStyle.underlineStyle && currentStyle.underlineStyle !== 'none' ? currentStyle.underlineStyle : 'single') : 'none';
                } else if (key === 'underlineStyle') {
                    newStyle.underline = Boolean(resolvedValue && resolvedValue !== 'none');
                } else if (key === 'wrapText' && resolvedValue === true) {
                    newStyle.shrinkToFit = false;
                } else if (key === 'shrinkToFit' && resolvedValue === true) {
                    newStyle.wrapText = false;
                }

                const res = getStyleId(nextStyles, newStyle);
                nextStyles = res.registry;
                const newStyleId = res.id;
                
                nextCells[id] = {
                    ...cell,
                    styleId: newStyleId || undefined
                };

                // --- Auto-Resize Logic ---
                const resizeTriggers = ['textRotation', 'verticalText', 'fontSize', 'fontFamily', 'bold', 'format', 'decimalPlaces', 'currencySymbol', 'shrinkToFit'];
                
                if (resizeTriggers.includes(key as string) && cell.value) {
                    const dims = calculateRotatedDimensions(cell.value, newStyle);
                    
                    if (dims.height > 0 || dims.width > 0) {
                        const { row, col } = parseCellId(id)!;
                        const colChar = numToChar(col);

                        const minH = DEFAULT_ROW_HEIGHT;
                        const requiredH = Math.max(minH, dims.height);
                        if (requiredH > 0) {
                            nextRowHeights[row] = requiredH;
                        }

                        const minW = DEFAULT_COL_WIDTH;
                        const requiredW = Math.max(minW, dims.width);
                        if (requiredW > 0) {
                            nextColWidths[colChar] = requiredW;
                        }
                    }
                }
            });

            if (blockedProtected) {
                onNotify?.('Some locked cells could not be formatted while the sheet is protected.', 'warning');
            }
            
            return { ...sheet, cells: nextCells, styles: nextStyles, rowHeights: nextRowHeights, columnWidths: nextColWidths };
        }));
    }, [activeSheetId, setSheets, onNotify]);

    const handleApplyFullStyle = useCallback((newStyle: CellStyle, options?: ApplyStyleOptions) => {
        setSheets(prevSheets => prevSheets.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const targetRange = sheet.selectionRange && sheet.selectionRange.length > 0
                ? sheet.selectionRange
                : (sheet.activeCell ? [sheet.activeCell] : []);
            if (targetRange.length === 0) return sheet;
            
            const nextCells: Record<string, CellData> = { ...sheet.cells };
            let nextStyles: Record<string, CellStyle> = { ...sheet.styles };
            const nextRowHeights = { ...sheet.rowHeights };
            const nextColWidths = { ...sheet.columnWidths };
            let blockedProtected = false;

            // Compute selection bounds for perimeter vs interior borders
            let minCol = Infinity, maxCol = -Infinity, minRow = Infinity, maxRow = -Infinity;
            targetRange.forEach(id => {
                const parsed = parseCellId(id);
                if (parsed) {
                    minCol = Math.min(minCol, parsed.col);
                    maxCol = Math.max(maxCol, parsed.col);
                    minRow = Math.min(minRow, parsed.row);
                    maxRow = Math.max(maxRow, parsed.row);
                }
            });
            const isMultiCell = targetRange.length > 1 && Number.isFinite(minCol);
            const bCfg = options?.borderRangeConfig;
            
            targetRange.forEach(id => {
                const existing = nextCells[id];
                const cell: CellData = existing ? { ...existing } : { id, raw: '', value: '' };
                const styleId = cell.styleId;
                const currentStyle: CellStyle = styleId && nextStyles[styleId] ? nextStyles[styleId] : {};

                if (sheet.isProtected && isCellLockedOnProtectedSheet(sheet.isProtected, currentStyle)) {
                    const keys = Object.keys(newStyle);
                    const onlyProtectionChange = !options?.resetAll && !bCfg && keys.length > 0 && keys.every(k => k === 'protection');
                    if (!onlyProtectionChange) {
                        blockedProtected = true;
                        return;
                    }
                }

                if (options?.resetAll) {
                    const { styleId: _removed, ...restCell } = cell;
                    if (restCell.raw || restCell.value || restCell.comment || restCell.link || restCell.isCheckbox || restCell.filterButton) {
                        nextCells[id] = restCell;
                    } else {
                        delete nextCells[id];
                    }
                    return;
                }
                
                const mergedStyle: CellStyle = { ...currentStyle, ...newStyle };

                // Remove explicitly cleared fields (`undefined`)
                (Object.keys(mergedStyle) as (keyof CellStyle)[]).forEach((k) => {
                    if (mergedStyle[k] === undefined) {
                        delete mergedStyle[k];
                    }
                });

                // Sync underline / underlineStyle
                if (newStyle.underlineStyle !== undefined) {
                    mergedStyle.underline = newStyle.underlineStyle !== 'none';
                } else if (newStyle.underline !== undefined) {
                    mergedStyle.underlineStyle = newStyle.underline
                        ? (mergedStyle.underlineStyle && mergedStyle.underlineStyle !== 'none' ? mergedStyle.underlineStyle : 'single')
                        : 'none';
                }
                
                // Consistency for rotation vs vertical text & wrap vs shrink
                if (newStyle.textRotation !== undefined && newStyle.textRotation !== 0) mergedStyle.verticalText = false;
                if (newStyle.verticalText === true) mergedStyle.textRotation = 0;
                if (newStyle.wrapText === true) mergedStyle.shrinkToFit = false;
                if (newStyle.shrinkToFit === true) mergedStyle.wrapText = false;

                // Range-aware borders when borderRangeConfig is supplied
                if (bCfg) {
                    const parsed = parseCellId(id);
                    const curBorders = { ...(currentStyle.borders || {}) };
                    if (bCfg.clearAll) {
                        delete mergedStyle.borders;
                    } else if (parsed) {
                        if (!isMultiCell) {
                            applyBorderChange(curBorders, 'top', bCfg.top);
                            applyBorderChange(curBorders, 'bottom', bCfg.bottom);
                            applyBorderChange(curBorders, 'left', bCfg.left);
                            applyBorderChange(curBorders, 'right', bCfg.right);
                        } else {
                            if (parsed.row === minRow) applyBorderChange(curBorders, 'top', bCfg.top);
                            if (parsed.row === maxRow) applyBorderChange(curBorders, 'bottom', bCfg.bottom);
                            if (parsed.col === minCol) applyBorderChange(curBorders, 'left', bCfg.left);
                            if (parsed.col === maxCol) applyBorderChange(curBorders, 'right', bCfg.right);

                            if (bCfg.insideHorizontal !== undefined) {
                                if (parsed.row < maxRow) applyBorderChange(curBorders, 'bottom', bCfg.insideHorizontal);
                                if (parsed.row > minRow) applyBorderChange(curBorders, 'top', bCfg.insideHorizontal);
                            }
                            if (bCfg.insideVertical !== undefined) {
                                if (parsed.col < maxCol) applyBorderChange(curBorders, 'right', bCfg.insideVertical);
                                if (parsed.col > minCol) applyBorderChange(curBorders, 'left', bCfg.insideVertical);
                            }
                        }
                        applyBorderChange(curBorders, 'diagonalUp', bCfg.diagonalUp);
                        applyBorderChange(curBorders, 'diagonalDown', bCfg.diagonalDown);

                        if (Object.keys(curBorders).length > 0) {
                            mergedStyle.borders = curBorders;
                        } else {
                            delete mergedStyle.borders;
                        }
                    }
                } else if (mergedStyle.borders && Object.keys(mergedStyle.borders).length === 0) {
                    delete mergedStyle.borders;
                }

                const res = getStyleId(nextStyles, mergedStyle);
                nextStyles = res.registry;
                nextCells[id] = { ...cell, styleId: res.id || undefined };

                // --- Auto-Resize Logic ---
                if ((mergedStyle.textRotation || mergedStyle.verticalText || mergedStyle.shrinkToFit) && cell.value) {
                    const dims = calculateRotatedDimensions(cell.value, mergedStyle);
                    if (dims.height > 0 || dims.width > 0) {
                        const parsed = parseCellId(id);
                        if (parsed) {
                            const { row, col } = parsed;
                            const colChar = numToChar(col);
                            const requiredH = Math.max(DEFAULT_ROW_HEIGHT, dims.height);
                            if (requiredH > 0) nextRowHeights[row] = requiredH;
                            const requiredW = Math.max(DEFAULT_COL_WIDTH, dims.width);
                            if (requiredW > 0) nextColWidths[colChar] = requiredW;
                        }
                    }
                }
            });

            if (blockedProtected) {
                onNotify?.('Protected sheet: unlock cells or unprotect the sheet to change formatting.', 'warning');
            }
            return { ...sheet, cells: nextCells, styles: nextStyles, rowHeights: nextRowHeights, columnWidths: nextColWidths };
        }));
    }, [activeSheetId, setSheets, onNotify]);

    const handleApplyBorder = useCallback((
        placement: 'bottom' | 'top' | 'left' | 'right' | 'all' | 'outside' | 'thick-outside' | 'none' | 'bottom-double' | 'thick-bottom' | 'top-bottom' | 'top-double-bottom',
        lineStyle: 'thin' | 'medium' | 'thick' | 'double' | 'dashed' | 'dotted' = 'thin',
        lineColor: string = '#000000'
    ) => {
        setSheets(prevSheets => prevSheets.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;

            const targetRange = sheet.selectionRange && sheet.selectionRange.length > 0 
                ? sheet.selectionRange 
                : (sheet.activeCell ? [sheet.activeCell] : []);

            if (targetRange.length === 0) return sheet;

            const nextCells: Record<string, CellData> = { ...sheet.cells };
            let nextStyles: Record<string, CellStyle> = { ...sheet.styles };

            // Determine bounding box
            let minCol = Infinity, maxCol = -Infinity, minRow = Infinity, maxRow = -Infinity;
            targetRange.forEach(id => {
                const parsed = parseCellId(id);
                if (parsed) {
                    minCol = Math.min(minCol, parsed.col);
                    maxCol = Math.max(maxCol, parsed.col);
                    minRow = Math.min(minRow, parsed.row);
                    maxRow = Math.max(maxRow, parsed.row);
                }
            });

            const borderDef = { style: lineStyle, color: lineColor };
            const thickDef = { style: 'thick' as const, color: lineColor };
            const doubleDef = { style: 'double' as const, color: lineColor };

            targetRange.forEach(id => {
                const parsed = parseCellId(id);
                if (!parsed) return;
                const { col, row } = parsed;

                const existing = nextCells[id];
                const cell: CellData = existing ? { ...existing } : { id, raw: '', value: '' };
                const styleId = cell.styleId;
                const currentStyle: CellStyle = styleId && nextStyles[styleId] ? nextStyles[styleId] : {};
                const curBorders = { ...(currentStyle.borders || {}) };

                if (placement === 'none') {
                    delete curBorders.top;
                    delete curBorders.bottom;
                    delete curBorders.left;
                    delete curBorders.right;
                    delete curBorders.diagonalUp;
                    delete curBorders.diagonalDown;
                } else if (placement === 'all') {
                    curBorders.top = borderDef;
                    curBorders.bottom = borderDef;
                    curBorders.left = borderDef;
                    curBorders.right = borderDef;
                } else if (placement === 'outside') {
                    if (row === minRow) curBorders.top = borderDef;
                    if (row === maxRow) curBorders.bottom = borderDef;
                    if (col === minCol) curBorders.left = borderDef;
                    if (col === maxCol) curBorders.right = borderDef;
                } else if (placement === 'thick-outside') {
                    if (row === minRow) curBorders.top = thickDef;
                    if (row === maxRow) curBorders.bottom = thickDef;
                    if (col === minCol) curBorders.left = thickDef;
                    if (col === maxCol) curBorders.right = thickDef;
                } else if (placement === 'bottom') {
                    if (row === maxRow) curBorders.bottom = borderDef;
                } else if (placement === 'thick-bottom') {
                    if (row === maxRow) curBorders.bottom = thickDef;
                } else if (placement === 'bottom-double') {
                    if (row === maxRow) curBorders.bottom = doubleDef;
                } else if (placement === 'top') {
                    if (row === minRow) curBorders.top = borderDef;
                } else if (placement === 'left') {
                    if (col === minCol) curBorders.left = borderDef;
                } else if (placement === 'right') {
                    if (col === maxCol) curBorders.right = borderDef;
                } else if (placement === 'top-bottom') {
                    if (row === minRow) curBorders.top = borderDef;
                    if (row === maxRow) curBorders.bottom = borderDef;
                } else if (placement === 'top-double-bottom') {
                    if (row === minRow) curBorders.top = borderDef;
                    if (row === maxRow) curBorders.bottom = doubleDef;
                }

                const newStyle: CellStyle = { ...currentStyle };
                if (Object.keys(curBorders).length > 0) {
                    newStyle.borders = curBorders;
                } else {
                    delete newStyle.borders;
                }
                const res = getStyleId(nextStyles, newStyle);
                nextStyles = res.registry;
                nextCells[id] = { ...cell, styleId: res.id || undefined };
            });

            return { ...sheet, cells: nextCells, styles: nextStyles };
        }));
    }, [activeSheetId, setSheets]);

    return { handleStyleChange, handleApplyFullStyle, handleApplyBorder };
};