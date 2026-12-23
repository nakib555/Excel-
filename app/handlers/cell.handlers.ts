
import React, { useCallback, useRef } from 'react';
import {
    Sheet, CellData, CellStyle, ValidationRule, CellId, ColumnFilterCriteria, SheetChart, SheetChartType, SparklineType, MergeType, MergeExecutionOptions,
    ConditionalFormatRule, ConditionalFormatRuleType, ConditionalFormatIconStyle, PivotAggregationType, PivotSummaryMeta, Table
} from '../../types';
import { 
    validateCellValue, parseCellId, getCellId, adjustFormulaReferences, getRange, checkIntersect, getStyleId, calculateRotatedDimensions, numToChar, charToNum,
    updateCellInHF, getCellValueFromHF, extractDependencies, computeFilteredHiddenRows, resolveChartRangeBounds, extractChartDataset,
    renameSheetInHF, deleteSheetInHF, syncWorkbookToHyperFormula, recalculateSheetWithSpills, isValidCellOrRangeRef, formatSelectionReference, sanitizeTabColor,
    resolveMergeMasterId, expandBoundsWithMerges, computeAutoFillPatches, AutoFillMode,
    countDiscardableMergeCells, applyMergeToSheet, isCellLockedOnProtectedSheet,
    computeFlashFillPatches,
    CF_STYLE_PRESETS, evaluateSheetConditionalFormats, clearCFRulesForScope,
    extractSourceDataset, buildCrossTabPivot,
    buildSubtotalPlan, buildRemoveSubtotalsPlan,
    computeTextToColumnsPatches, TextToColumnsConfig,
    getEffectiveHiddenRows, setSheetContextForEvaluator
} from '../../utils';
import { DEFAULT_ROW_HEIGHT, DEFAULT_COL_WIDTH } from '../constants/grid.constants';

const STRICT_NUMERIC_DISPLAY_RE = /^[\s$€£¥+-]?\d[\d,]*(?:\.\d+)?%?$/;

const recalculateSheetFormulas = (
    nextCells: Record<CellId, CellData>,
    sheetName: string,
    gridSize: { rows: number; cols: number } = { rows: 1000, cols: 100 },
    merges: Array<string | { startCol: number; startRow: number; endCol: number; endRow: number }> = []
) => {
    const resolved = recalculateSheetWithSpills(nextCells, sheetName, gridSize, merges);
    for (const k of Object.keys(nextCells)) {
        if (!(k in resolved)) delete nextCells[k];
    }
    Object.assign(nextCells, resolved);
};

const sanitizeLinkInputUrl = (rawUrl: string): { valid: boolean; normalized: string } => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return { valid: true, normalized: '' };
    const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
        const parsed = new URL(candidate);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
            return { valid: true, normalized: parsed.href };
        }
        return { valid: false, normalized: '' };
    } catch {
        return { valid: false, normalized: '' };
    }
};

interface UseCellHandlersProps {
    sheets?: Sheet[];
    setSheets: React.Dispatch<React.SetStateAction<Sheet[]>>;
    activeSheetId: string;
    activeSheetName: string; 
    validations: Record<CellId, ValidationRule>;
    activeCell: CellId | null;
    selectionRange: CellId[] | null;
    cells: Record<CellId, CellData>;
    setActiveSheetId: (id: string) => void;
    gridSize: { rows: number, cols: number };
    onNotify?: (message: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
    onConfirm?: (opts: { title: string; message: string; confirmLabel?: string; destructive?: boolean }) => Promise<boolean>;
    onPrompt?: (opts: { title: string; label?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string }) => Promise<string | null>;
    onOpenCFDialog?: (mode: 'manage' | 'new', ruleType?: ConditionalFormatRuleType) => void;
    isWorkbookProtected?: boolean;
}

export const useCellHandlers = ({ 
    sheets, setSheets, activeSheetId, activeSheetName, validations, activeCell, selectionRange, cells, setActiveSheetId, gridSize,
    onNotify, onConfirm, onPrompt, onOpenCFDialog, isWorkbookProtected = false
}: UseCellHandlersProps) => {
    const sheetsRef = useRef<Sheet[]>(sheets || []);
    sheetsRef.current = sheets || [];

    const handleCellChange = useCallback((id: CellId, rawValue: string): boolean => {
        const currentSheet = sheetsRef.current.find(s => s.id === activeSheetId);
        if (currentSheet?.isProtected) {
            const cellStyleId = currentSheet.cells[id]?.styleId;
            const cellStyle = cellStyleId ? currentSheet.styles[cellStyleId] : undefined;
            if (isCellLockedOnProtectedSheet(true, cellStyle)) {
                onNotify?.(`Cell ${id} is locked on a protected sheet. Unprotect the sheet or unlock the cell in Format Cells → Protection.`, 'warning');
                return false;
            }
        }

        // Validation Logic
        const validationRule = validations[id];
        if (validationRule) {
            const isValid = validateCellValue(rawValue, validationRule);
            if (!isValid) {
                if (validationRule.showErrorMessage !== false) {
                    onNotify?.(
                        `${validationRule.errorTitle || 'Invalid Data'}: ${validationRule.errorMessage || 'The value you entered does not match the validation rule.'}`,
                        'error'
                    );
                }
                return false;
            }
        }

        updateCellInHF(id, rawValue, activeSheetName);

        setSheets(prevSheets => prevSheets.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;

            const nextCells = { ...sheet.cells };
            let nextRowHeights = { ...sheet.rowHeights };
            let nextColWidths = { ...sheet.columnWidths };

            const calculatedValue = getCellValueFromHF(id, activeSheetName);
            
            const oldCell = nextCells[id];
            const hasStyle = !!oldCell?.styleId;
            const hasSpecial = oldCell?.isCheckbox || oldCell?.link || oldCell?.comment || oldCell?.filterButton;

            if (!rawValue && !hasStyle && !hasSpecial) {
                delete nextCells[id];
            } else {
                nextCells[id] = {
                    ...(nextCells[id] || { id }),
                    raw: rawValue,
                    value: calculatedValue,
                    isSpill: undefined,
                    spillSource: undefined
                } as CellData;
            }

            recalculateSheetFormulas(nextCells, activeSheetName, gridSize, sheet.merges || []);

            return { ...sheet, cells: nextCells, rowHeights: nextRowHeights, columnWidths: nextColWidths };
        }));
        return true;
    }, [activeSheetId, activeSheetName, validations, gridSize, setSheets, onNotify]);

    const handleCellClick = useCallback((id: CellId, isShift: boolean) => {
        setSheets(prevSheets => prevSheets.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;

            const merges = sheet.merges || [];
            const targetMaster = resolveMergeMasterId(id, merges);

            let anchor = sheet.selectionAnchor;
            let active = sheet.activeCell;

            if (!isShift || !anchor) {
                anchor = targetMaster;
                active = targetMaster;
            } else {
                active = resolveMergeMasterId(sheet.activeCell || targetMaster, merges);
            }

            const pAnchor = parseCellId(anchor);
            const pTarget = parseCellId(targetMaster);
            let newSelection = [targetMaster];

            if (pAnchor && pTarget) {
                const startBounds = isShift ? pAnchor : pTarget;
                const expanded = expandBoundsWithMerges(
                    Math.min(startBounds.col, pTarget.col),
                    Math.max(startBounds.col, pTarget.col),
                    Math.min(startBounds.row, pTarget.row),
                    Math.max(startBounds.row, pTarget.row),
                    merges
                );
                newSelection = getRange(
                    getCellId(expanded.minCol, expanded.minRow),
                    getCellId(expanded.maxCol, expanded.maxRow)
                );
            }

            return {
                ...sheet,
                activeCell: active,
                selectionAnchor: anchor,
                selectionRange: newSelection
            };
        }));
    }, [activeSheetId, setSheets]);

    const handleSelectionDrag = useCallback((startId: string, endId: string) => {
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            const merges = s.merges || [];
            const startMaster = resolveMergeMasterId(startId, merges);
            const pStart = parseCellId(startMaster);
            const pEnd = parseCellId(endId);
            if (!pStart || !pEnd) {
                return {
                    ...s,
                    activeCell: startMaster,
                    selectionAnchor: startMaster,
                    selectionRange: getRange(startId, endId)
                };
            }
            const expanded = expandBoundsWithMerges(
                Math.min(pStart.col, pEnd.col),
                Math.max(pStart.col, pEnd.col),
                Math.min(pStart.row, pEnd.row),
                Math.max(pStart.row, pEnd.row),
                merges
            );
            return {
                ...s,
                activeCell: startMaster,
                selectionAnchor: startMaster,
                selectionRange: getRange(
                    getCellId(expanded.minCol, expanded.minRow),
                    getCellId(expanded.maxCol, expanded.maxRow)
                )
            };
        }));
    }, [activeSheetId, setSheets]);

    const handleCycleActiveCell = useCallback((nextActiveId: CellId) => {
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            return {
                ...s,
                activeCell: resolveMergeMasterId(nextActiveId, s.merges || [])
            };
        }));
    }, [activeSheetId, setSheets]);

    const handleBatchSelection = useCallback((ids: string[]) => {
        if (!ids.length) return;
        setSheets(prev => prev.map(s => {
            if (s.id !== activeSheetId) return s;
            const master = resolveMergeMasterId(ids[0], s.merges || []);
            return { 
                ...s, 
                activeCell: master, 
                selectionAnchor: master,
                selectionRange: ids 
            };
        }));
    }, [activeSheetId, setSheets]);

    const handleCellDoubleClick = useCallback((id: CellId) => {
        handleCellClick(id, false);
    }, [handleCellClick]);

    const handleAutoSum = useCallback((funcName: string = 'SUM') => {
        if (!activeCell) return;

        if (selectionRange && selectionRange.length > 1) {
            const coords = selectionRange.map(id => parseCellId(id)).filter(Boolean) as { col: number; row: number }[];
            if (coords.length > 0) {
                const minR = Math.min(...coords.map(c => c.row));
                const maxR = Math.max(...coords.map(c => c.row));
                const minC = Math.min(...coords.map(c => c.col));
                const maxC = Math.max(...coords.map(c => c.col));

                // Horizontal single-row selection -> place formula to the right if within bounds
                if (minR === maxR && maxC + 1 < gridSize.cols && (!cells[getCellId(maxC + 1, minR)]?.raw)) {
                    const targetId = getCellId(maxC + 1, minR);
                    const formula = `=${funcName}(${getCellId(minC, minR)}:${getCellId(maxC, maxR)})`;
                    handleCellChange(targetId, formula);
                    handleCellClick(targetId, false);
                    return;
                }

                // Multi-row or column selection -> place column-wise formulas in row maxR + 1
                const targetRow = Math.min(gridSize.rows - 1, maxR + 1);
                if (targetRow > maxR) {
                    const targets: CellId[] = [];
                    setSheets(prev => prev.map(sheet => {
                        if (sheet.id !== activeSheetId) return sheet;
                        const nextCells = { ...sheet.cells };
                        for (let c = minC; c <= maxC; c++) {
                            const targetId = getCellId(c, targetRow);
                            const formula = `=${funcName}(${getCellId(c, minR)}:${getCellId(c, maxR)})`;
                            updateCellInHF(targetId, formula, activeSheetName);
                            nextCells[targetId] = {
                                ...(nextCells[targetId] || { id: targetId, raw: '', value: '' }),
                                id: targetId,
                                raw: formula,
                                value: getCellValueFromHF(targetId, activeSheetName)
                            };
                            targets.push(targetId);
                        }
                        recalculateSheetFormulas(nextCells, activeSheetName);
                        return {
                            ...sheet,
                            cells: nextCells,
                            activeCell: targets[0] || sheet.activeCell,
                            selectionAnchor: targets[0] || sheet.selectionAnchor,
                            selectionRange: targets.length > 0 ? targets : sheet.selectionRange
                        };
                    }));
                    return;
                }
            }
        }

        const activeCoords = parseCellId(activeCell);
        let formula = `=${funcName}()`;
        if (activeCoords) {
            // Auto-detect contiguous populated range above, else to the left
            const hasCellVal = (c: number, r: number) => {
                const raw = cells[getCellId(c, r)]?.raw;
                return raw !== undefined && raw !== '';
            };
            if (activeCoords.row > 0 && hasCellVal(activeCoords.col, activeCoords.row - 1)) {
                let topR = activeCoords.row - 1;
                while (topR > 0 && hasCellVal(activeCoords.col, topR - 1)) topR--;
                formula = `=${funcName}(${getCellId(activeCoords.col, topR)}:${getCellId(activeCoords.col, activeCoords.row - 1)})`;
            } else if (activeCoords.col > 0 && hasCellVal(activeCoords.col - 1, activeCoords.row)) {
                let leftC = activeCoords.col - 1;
                while (leftC > 0 && hasCellVal(leftC - 1, activeCoords.row)) leftC--;
                formula = `=${funcName}(${getCellId(leftC, activeCoords.row)}:${getCellId(activeCoords.col - 1, activeCoords.row)})`;
            }
        }

        handleCellChange(activeCell, formula);
    }, [activeCell, selectionRange, gridSize.rows, gridSize.cols, cells, activeSheetId, activeSheetName, setSheets, handleCellChange, handleCellClick]);

    const executeMergeMutation = useCallback((type: MergeType, options?: MergeExecutionOptions) => {
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId || !sheet.selectionRange) return sheet;
            const res = applyMergeToSheet(sheet, type, options);
            if (!res.changed) return sheet;

            let hfMutated = false;
            res.clearedIds.forEach(cid => {
                updateCellInHF(cid, '', sheet.name);
                hfMutated = true;
            });
            res.updatedMasterValues.forEach(({ id, raw }) => {
                updateCellInHF(id, raw, sheet.name);
                hfMutated = true;
            });

            if (hfMutated) {
                const recalcCells = res.sheet.cells === sheet.cells ? { ...res.sheet.cells } : res.sheet.cells;
                recalculateSheetFormulas(recalcCells, sheet.name);
                return { ...res.sheet, cells: recalcCells };
            }

            return res.sheet;
        }));
    }, [activeSheetId, setSheets]);

    const handleMerge = useCallback((type: MergeType, options?: MergeExecutionOptions) => {
        const currentSheet = sheetsRef.current.find(s => s.id === activeSheetId);
        if (
            currentSheet &&
            type !== 'unmerge' &&
            !options?.keepAllValues &&
            !options?.confirmDiscard &&
            onConfirm
        ) {
            const discardInfo = countDiscardableMergeCells(currentSheet, type);
            if (discardInfo.count > 0) {
                void onConfirm({
                    title: 'Merge cells with multiple values?',
                    message: `Merging will keep only the upper-left value and clear ${discardInfo.count} other non-empty cell${discardInfo.count === 1 ? '' : 's'}. Cancel to open Merge Options and enable "Join all values" instead.`,
                    confirmLabel: 'Keep Top-Left & Merge',
                    destructive: false,
                }).then((confirmed) => {
                    if (confirmed) {
                        executeMergeMutation(type, { ...options, confirmDiscard: true });
                    }
                });
                return;
            }
        }

        executeMergeMutation(type, options);
    }, [activeSheetId, executeMergeMutation, onConfirm]);

    const handleFill = useCallback((sourceRange: CellId[], targetRange: CellId[], mode: AutoFillMode = 'auto') => {
        if (!sourceRange.length || !targetRange.length) return;

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;

            const nextCells = { ...sheet.cells };
            const patches = computeAutoFillPatches(sourceRange, targetRange, sheet.cells, mode);
            let blockedLocked = false;

            patches.forEach(patch => {
                const targetStyleId = nextCells[patch.targetId]?.styleId;
                const targetStyle = targetStyleId ? sheet.styles[targetStyleId] : undefined;
                if (isCellLockedOnProtectedSheet(sheet.isProtected, targetStyle)) {
                    blockedLocked = true;
                    return;
                }
                if (patch.shouldDelete) {
                    delete nextCells[patch.targetId];
                    updateCellInHF(patch.targetId, '', activeSheetName);
                    return;
                }

                const existing = nextCells[patch.targetId] || { id: patch.targetId, raw: '', value: '' };
                if (patch.preserveTargetValue) {
                    nextCells[patch.targetId] = {
                        ...existing,
                        styleId: patch.nextStyleId
                    };
                    return;
                }

                nextCells[patch.targetId] = {
                    ...existing,
                    id: patch.targetId,
                    raw: patch.nextRaw,
                    value: patch.nextRaw,
                    styleId: patch.preserveTargetStyle ? existing.styleId : patch.nextStyleId
                };
                updateCellInHF(patch.targetId, patch.nextRaw, activeSheetName);
            });

            if (blockedLocked) {
                onNotify?.('Protected sheet: locked cells were skipped during fill.', 'warning');
            }

            recalculateSheetFormulas(nextCells, activeSheetName);

            return {
                ...sheet,
                cells: nextCells,
                selectionRange: targetRange.length > 0 ? targetRange : sheet.selectionRange
            };
        }));
    }, [activeSheetId, activeSheetName, setSheets, onNotify]);

    const handleClear = useCallback((type: 'all' | 'formats' | 'contents' = 'all') => {
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            
            const targets = sheet.selectionRange && sheet.selectionRange.length > 0 
                ? sheet.selectionRange 
                : (sheet.activeCell ? [sheet.activeCell] : []);
            
            if (targets.length === 0) return sheet;

            const nextCells = { ...sheet.cells };
            let blockedLocked = false;
            
            targets.forEach(id => {
                const cell = nextCells[id];
                const cellStyle = cell?.styleId ? sheet.styles[cell.styleId] : undefined;
                if (isCellLockedOnProtectedSheet(sheet.isProtected, cellStyle)) {
                    blockedLocked = true;
                    return;
                }
                if (!cell) return;

                if (type === 'all') {
                    delete nextCells[id];
                    updateCellInHF(id, '', activeSheetName); 
                } else if (type === 'contents') {
                    nextCells[id] = { ...cell, value: '', raw: '' };
                    updateCellInHF(id, '', activeSheetName);
                } else if (type === 'formats') {
                    const { styleId, ...rest } = cell;
                    nextCells[id] = rest;
                    
                    const hasContent = rest.value || rest.raw || rest.comment || rest.link || rest.isCheckbox || rest.filterButton;
                    if (!hasContent) {
                        delete nextCells[id];
                    }
                }
            });

            if (blockedLocked) {
                onNotify?.('Protected sheet: locked cells cannot be cleared until unlocked or unprotected.', 'warning');
            }

            if (type === 'all' || type === 'contents') {
                recalculateSheetFormulas(nextCells, activeSheetName);
            }

            return { ...sheet, cells: nextCells };
        }));
    }, [activeSheetId, activeSheetName, setSheets, onNotify]);

    const handleAddSheet = useCallback(() => { 
        if (isWorkbookProtected) {
            onNotify?.('Workbook structure is protected. Unprotect the workbook to add sheets.', 'warning');
            return;
        }
        setSheets(prev => {
            const id = `sheet${Date.now()}`; 
            let sheetNum = prev.length + 1;
            while (prev.some(s => s.name.toLowerCase() === `sheet ${sheetNum}`.toLowerCase())) {
                sheetNum++;
            }
            const name = `Sheet ${sheetNum}`;
            const newSheet: Sheet = { 
                id, 
                name, 
                cells: {}, 
                styles: {}, 
                merges: [], 
                tables: {}, 
                validations: {}, 
                dependentsMap: {}, 
                activeCell: 'A1', 
                selectionAnchor: 'A1', 
                selectionRange: ['A1'], 
                columnWidths: {}, 
                rowHeights: {} 
            };
            setActiveSheetId(id);
            return [...prev, newSheet];
        });
    }, [isWorkbookProtected, setSheets, setActiveSheetId, onNotify]);

    const handleRenameSheet = useCallback((sheetId: string, newName: string) => {
        if (isWorkbookProtected) {
            onNotify?.('Workbook structure is protected. Unprotect the workbook to rename sheets.', 'warning');
            return false;
        }
        const trimmed = newName.trim();
        if (!trimmed) return false;
        
        let success = true;
        let previousName: string | null = null;
        setSheets(prev => {
            const exists = prev.some(s => s.id !== sheetId && s.name.toLowerCase() === trimmed.toLowerCase());
            if (exists) {
                onNotify?.(`A sheet named "${trimmed}" already exists.`, 'warning');
                success = false;
                return prev;
            }
            return prev.map(sheet => {
                if (sheet.id !== sheetId) return sheet;
                previousName = sheet.name;
                return { ...sheet, name: trimmed };
            });
        });
        if (success && previousName && previousName !== trimmed) {
            renameSheetInHF(previousName, trimmed);
        }
        return success;
    }, [isWorkbookProtected, setSheets, onNotify]);

    const handleDeleteSheet = useCallback(async (sheetId?: string) => {
        if (isWorkbookProtected) {
            onNotify?.('Workbook structure is protected. Unprotect the workbook to delete sheets.', 'warning');
            return;
        }
        const targetId = sheetId || activeSheetId;
        const currentSheets = sheetsRef.current;

        if (currentSheets.length > 0 && currentSheets.length <= 1) {
            onNotify?.('A workbook must keep at least one visible sheet.', 'warning');
            return;
        }

        const targetSheet = currentSheets.find(s => s.id === targetId);
        const targetName = targetSheet?.name || 'this sheet';
        const confirmed = onConfirm
            ? await onConfirm({
                title: `Delete "${targetName}"?`,
                message: 'All cells and formatting in this sheet will be permanently removed.',
                confirmLabel: 'Delete Sheet',
                destructive: true
              })
            : true;
        if (!confirmed) return;

        if (targetSheet?.name) {
            deleteSheetInHF(targetSheet.name);
        }

        setSheets(prev => {
            if (prev.length <= 1) return prev;
            const targetIdx = prev.findIndex(s => s.id === targetId);
            if (targetIdx === -1) return prev;
            const removed = prev[targetIdx];
            if (!targetSheet?.name && removed?.name) {
                deleteSheetInHF(removed.name);
            }
            const remaining = prev.filter(s => s.id !== targetId);
            
            if (targetId === activeSheetId && remaining.length > 0) {
                const newIdx = Math.min(targetIdx, remaining.length - 1);
                setActiveSheetId(remaining[newIdx].id);
            }
            return remaining;
        });
    }, [isWorkbookProtected, activeSheetId, setActiveSheetId, setSheets, onConfirm, onNotify]);

    const handleDuplicateSheet = useCallback((sheetId?: string) => {
        if (isWorkbookProtected) {
            onNotify?.('Workbook structure is protected. Unprotect the workbook to duplicate sheets.', 'warning');
            return;
        }
        const targetId = sheetId || activeSheetId;
        setSheets(prev => {
            const source = prev.find(s => s.id === targetId);
            if (!source) return prev;
            
            const newId = `sheet${Date.now()}`;
            let baseName = `${source.name} (Copy)`;
            let count = 1;
            while (prev.some(s => s.name === baseName)) {
                count++;
                baseName = `${source.name} (Copy ${count})`;
            }

            const copy: Sheet = {
                ...JSON.parse(JSON.stringify(source)),
                id: newId,
                name: baseName,
                tabColor: sanitizeTabColor(source.tabColor)
            };
            syncWorkbookToHyperFormula([{ name: copy.name, cells: copy.cells }], { clearSheetContents: true });
            recalculateSheetFormulas(copy.cells, copy.name);

            const targetIdx = prev.findIndex(s => s.id === targetId);
            const next = [...prev];
            next.splice(targetIdx + 1, 0, copy);
            setActiveSheetId(newId);
            return next;
        });
    }, [isWorkbookProtected, activeSheetId, setActiveSheetId, setSheets, onNotify]);

    const handleMoveSheet = useCallback((sheetId: string, direction: 'left' | 'right') => {
        if (isWorkbookProtected) {
            onNotify?.('Workbook structure is protected. Unprotect the workbook to reorder sheets.', 'warning');
            return;
        }
        setSheets(prev => {
            const idx = prev.findIndex(s => s.id === sheetId);
            if (idx === -1) return prev;
            const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
            if (targetIdx < 0 || targetIdx >= prev.length) return prev;
            const next = [...prev];
            const [moved] = next.splice(idx, 1);
            next.splice(targetIdx, 0, moved);
            return next;
        });
    }, [isWorkbookProtected, setSheets, onNotify]);

    const handleSetSheetColor = useCallback((sheetId: string, color?: string) => {
        const cleanColor = sanitizeTabColor(color);
        setSheets(prev => prev.map(sheet => (
            sheet.id === sheetId ? { ...sheet, tabColor: cleanColor } : sheet
        )));
    }, [setSheets]);

    const handleDataValidationSave = useCallback((rule: ValidationRule | null) => {
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId || !sheet.selectionRange) return sheet;
            const nextValidations = { ...sheet.validations };
            sheet.selectionRange.forEach(id => {
                if (rule) nextValidations[id] = rule;
                else delete nextValidations[id];
            });
            return { ...sheet, validations: nextValidations };
        }));
    }, [activeSheetId, setSheets]);

    const handleSaveComment = useCallback((cellId: string, comment: string) => {
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells = { ...sheet.cells };
            nextCells[cellId] = { ...(nextCells[cellId] || { id: cellId, raw: '', value: '' }), comment: comment.trim() };
            return { ...sheet, cells: nextCells };
        }));
    }, [activeSheetId, setSheets]);

    const handleDeleteComment = useCallback(() => {
        if (!activeCell) return;
        handleSaveComment(activeCell, '');
    }, [activeCell, handleSaveComment]);

    // Handle Drag and Drop Moving Cells
    const handleMoveCells = useCallback((sourceRange: string[], targetStartId: string) => {
        if (!sourceRange.length) return;

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;

            const nextCells = { ...sheet.cells };
            const nextValidations = { ...sheet.validations };
            
            const sourceStart = parseCellId(sourceRange[0]);
            const targetStart = parseCellId(targetStartId);
            
            if (!sourceStart || !targetStart) return sheet;

            const rowDelta = targetStart.row - sourceStart.row;
            const colDelta = targetStart.col - sourceStart.col;

            // 1. Verify all destinations stay inside valid grid bounds and stage data
            const movedData: Array<{ id: string, cell: CellData, validation?: ValidationRule }> = [];
            for (const srcId of sourceRange) {
                const p = parseCellId(srcId);
                if (!p) continue;
                const nextCol = p.col + colDelta;
                const nextRow = p.row + rowDelta;
                if (nextCol < 0 || nextRow < 0 || nextCol >= gridSize.cols || nextRow >= gridSize.rows) {
                    return sheet;
                }
                const cell = nextCells[srcId];
                const validation = nextValidations[srcId];
                const newId = getCellId(nextCol, nextRow);

                if (cell) {
                    movedData.push({ id: newId, cell: { ...cell, id: newId }, validation });
                } else {
                    movedData.push({ id: newId, cell: null as any, validation: undefined });
                }
            }

            // 2. Clear Source Range
            sourceRange.forEach(srcId => {
                delete nextCells[srcId];
                delete nextValidations[srcId];
                updateCellInHF(srcId, '', activeSheetName);
            });

            // 3. Write to Target
            const newSelection: string[] = [];
            movedData.forEach(({ id, cell, validation }) => {
                newSelection.push(id);
                if (cell) {
                    nextCells[id] = cell;
                    updateCellInHF(id, cell.raw, activeSheetName);
                } else {
                    delete nextCells[id];
                    updateCellInHF(id, '', activeSheetName);
                }

                if (validation) nextValidations[id] = validation;
                else delete nextValidations[id];
            });

            recalculateSheetFormulas(nextCells, activeSheetName);

            return { 
                ...sheet, 
                cells: nextCells, 
                validations: nextValidations,
                activeCell: newSelection[0],
                selectionAnchor: newSelection[0],
                selectionRange: newSelection
            };
        }));
    }, [activeSheetId, activeSheetName, gridSize.cols, gridSize.rows, setSheets]);

    const handleSelectAll = useCallback(() => {
        setSheets(prevSheets => prevSheets.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const startId = 'A1';
            const endId = getCellId(gridSize.cols - 1, gridSize.rows - 1);
            const allCells = getRange(startId, endId);
            return {
                ...sheet,
                activeCell: 'A1',
                selectionAnchor: 'A1',
                selectionRange: allCells
            };
        }));
    }, [activeSheetId, gridSize, setSheets]);

    const handleInsertRow = useCallback(() => {
        const targetRow = activeCell ? (parseCellId(activeCell)?.row ?? 0) : 0;
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells: Record<CellId, CellData> = {};
            Object.values(sheet.cells).forEach(cell => {
                const pos = parseCellId(cell.id);
                if (!pos) return;
                if (pos.row >= targetRow) {
                    const newId = getCellId(pos.col, pos.row + 1);
                    let newRaw = cell.raw;
                    if (newRaw.startsWith('=')) {
                        newRaw = adjustFormulaReferences(newRaw, 1, 0);
                    }
                    nextCells[newId] = { ...cell, id: newId, raw: newRaw };
                } else {
                    nextCells[cell.id] = cell;
                }
            });

            syncWorkbookToHyperFormula([{ name: sheet.name, cells: nextCells }], { clearSheetContents: true });
            recalculateSheetFormulas(nextCells, sheet.name);

            const nextRowHeights: Record<number, number> = {};
            Object.entries(sheet.rowHeights || {}).forEach(([rStr, h]) => {
                const r = parseInt(rStr, 10);
                if (r >= targetRow) {
                    nextRowHeights[r + 1] = h;
                } else {
                    nextRowHeights[r] = h;
                }
            });

            return {
                ...sheet,
                cells: nextCells,
                rowHeights: nextRowHeights
            };
        }));
    }, [activeCell, activeSheetId, setSheets]);

    const handleInsertColumn = useCallback(() => {
        const targetCol = activeCell ? (parseCellId(activeCell)?.col ?? 0) : 0;
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells: Record<CellId, CellData> = {};
            Object.values(sheet.cells).forEach(cell => {
                const pos = parseCellId(cell.id);
                if (!pos) return;
                if (pos.col >= targetCol) {
                    const newId = getCellId(pos.col + 1, pos.row);
                    let newRaw = cell.raw;
                    if (newRaw.startsWith('=')) {
                        newRaw = adjustFormulaReferences(newRaw, 0, 1);
                    }
                    nextCells[newId] = { ...cell, id: newId, raw: newRaw };
                } else {
                    nextCells[cell.id] = cell;
                }
            });

            syncWorkbookToHyperFormula([{ name: sheet.name, cells: nextCells }], { clearSheetContents: true });
            recalculateSheetFormulas(nextCells, sheet.name);

            const nextColWidths: Record<string, number> = {};
            Object.entries(sheet.columnWidths || {}).forEach(([colChar, w]) => {
                const c = charToNum(colChar);
                if (c >= targetCol) {
                    nextColWidths[numToChar(c + 1)] = w;
                } else {
                    nextColWidths[colChar] = w;
                }
            });

            return {
                ...sheet,
                cells: nextCells,
                columnWidths: nextColWidths
            };
        }));
    }, [activeCell, activeSheetId, setSheets]);

    const handleDeleteRow = useCallback(() => {
        const targetRow = activeCell ? (parseCellId(activeCell)?.row ?? 0) : 0;
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells: Record<CellId, CellData> = {};
            Object.values(sheet.cells).forEach(cell => {
                const pos = parseCellId(cell.id);
                if (!pos) return;
                if (pos.row === targetRow) {
                    return; // deleted
                }
                if (pos.row > targetRow) {
                    const newId = getCellId(pos.col, pos.row - 1);
                    let newRaw = cell.raw;
                    if (newRaw.startsWith('=')) {
                        newRaw = adjustFormulaReferences(newRaw, -1, 0);
                    }
                    nextCells[newId] = { ...cell, id: newId, raw: newRaw };
                } else {
                    nextCells[cell.id] = cell;
                }
            });

            syncWorkbookToHyperFormula([{ name: sheet.name, cells: nextCells }], { clearSheetContents: true });
            recalculateSheetFormulas(nextCells, sheet.name);

            const nextRowHeights: Record<number, number> = {};
            Object.entries(sheet.rowHeights || {}).forEach(([rStr, h]) => {
                const r = parseInt(rStr, 10);
                if (r < targetRow) {
                    nextRowHeights[r] = h;
                } else if (r > targetRow) {
                    nextRowHeights[r - 1] = h;
                }
            });

            return {
                ...sheet,
                cells: nextCells,
                rowHeights: nextRowHeights
            };
        }));
    }, [activeCell, activeSheetId, setSheets]);

    const handleDeleteColumn = useCallback(() => {
        const targetCol = activeCell ? (parseCellId(activeCell)?.col ?? 0) : 0;
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells: Record<CellId, CellData> = {};
            Object.values(sheet.cells).forEach(cell => {
                const pos = parseCellId(cell.id);
                if (!pos) return;
                if (pos.col === targetCol) {
                    return; // deleted
                }
                if (pos.col > targetCol) {
                    const newId = getCellId(pos.col - 1, pos.row);
                    let newRaw = cell.raw;
                    if (newRaw.startsWith('=')) {
                        newRaw = adjustFormulaReferences(newRaw, 0, -1);
                    }
                    nextCells[newId] = { ...cell, id: newId, raw: newRaw };
                } else {
                    nextCells[cell.id] = cell;
                }
            });

            syncWorkbookToHyperFormula([{ name: sheet.name, cells: nextCells }], { clearSheetContents: true });
            recalculateSheetFormulas(nextCells, sheet.name);

            const nextColWidths: Record<string, number> = {};
            Object.entries(sheet.columnWidths || {}).forEach(([colChar, w]) => {
                const c = charToNum(colChar);
                if (c < targetCol) {
                    nextColWidths[colChar] = w;
                } else if (c > targetCol) {
                    nextColWidths[numToChar(c - 1)] = w;
                }
            });

            return {
                ...sheet,
                cells: nextCells,
                columnWidths: nextColWidths
            };
        }));
    }, [activeCell, activeSheetId, setSheets]);

    const handleInsertCells = useCallback(() => {
        if (!selectionRange || selectionRange.length === 0) {
            handleInsertRow();
            return;
        }
        const coords = selectionRange.map(id => parseCellId(id)).filter(Boolean) as { col: number; row: number }[];
        const minRow = Math.min(...coords.map(c => c.row));
        const maxRow = Math.max(...coords.map(c => c.row));
        const numRows = maxRow - minRow + 1;
        const minCol = Math.min(...coords.map(c => c.col));
        const maxCol = Math.max(...coords.map(c => c.col));

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells: Record<CellId, CellData> = { ...sheet.cells };

            for (let c = minCol; c <= maxCol; c++) {
                for (let r = gridSize.rows - 1; r >= minRow; r--) {
                    const currId = getCellId(c, r);
                    if (r + numRows >= gridSize.rows) {
                        if (nextCells[currId]) {
                            delete nextCells[currId];
                            updateCellInHF(currId, '', sheet.name);
                        }
                        continue;
                    }
                    const newId = getCellId(c, r + numRows);
                    if (nextCells[currId]) {
                        let newRaw = nextCells[currId].raw || '';
                        if (newRaw.startsWith('=')) {
                            newRaw = adjustFormulaReferences(newRaw, numRows, 0);
                        }
                        nextCells[newId] = { ...nextCells[currId], id: newId, raw: newRaw };
                        updateCellInHF(newId, newRaw, sheet.name);
                        delete nextCells[currId];
                        updateCellInHF(currId, '', sheet.name);
                    } else if (nextCells[newId]) {
                        delete nextCells[newId];
                        updateCellInHF(newId, '', sheet.name);
                    }
                }
            }

            Object.keys(nextCells).forEach(cid => {
                if (nextCells[cid]?.raw?.startsWith('=')) {
                    nextCells[cid] = { ...nextCells[cid], value: getCellValueFromHF(cid, sheet.name) };
                }
            });

            return { ...sheet, cells: nextCells };
        }));
    }, [selectionRange, handleInsertRow, activeSheetId, gridSize.rows, setSheets]);

    const handleDeleteCells = useCallback(() => {
        if (!selectionRange || selectionRange.length === 0) {
            handleDeleteRow();
            return;
        }
        const coords = selectionRange.map(id => parseCellId(id)).filter(Boolean) as { col: number; row: number }[];
        const minRow = Math.min(...coords.map(c => c.row));
        const maxRow = Math.max(...coords.map(c => c.row));
        const numRows = maxRow - minRow + 1;
        const minCol = Math.min(...coords.map(c => c.col));
        const maxCol = Math.max(...coords.map(c => c.col));

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells: Record<CellId, CellData> = { ...sheet.cells };

            for (let c = minCol; c <= maxCol; c++) {
                for (let r = minRow; r < gridSize.rows; r++) {
                    const currId = getCellId(c, r);
                    const shiftedId = getCellId(c, r + numRows);
                    if (nextCells[shiftedId]) {
                        let newRaw = nextCells[shiftedId].raw || '';
                        if (newRaw.startsWith('=')) {
                            newRaw = adjustFormulaReferences(newRaw, -numRows, 0);
                        }
                        nextCells[currId] = { ...nextCells[shiftedId], id: currId, raw: newRaw };
                        updateCellInHF(currId, newRaw, sheet.name);
                    } else {
                        delete nextCells[currId];
                        updateCellInHF(currId, '', sheet.name);
                    }
                }
            }

            Object.keys(nextCells).forEach(cid => {
                if (nextCells[cid]?.raw?.startsWith('=')) {
                    nextCells[cid] = { ...nextCells[cid], value: getCellValueFromHF(cid, sheet.name) };
                }
            });

            return { ...sheet, cells: nextCells };
        }));
    }, [selectionRange, handleDeleteRow, activeSheetId, gridSize.rows, setSheets]);

    const handleDirectionalFill = useCallback((direction: 'down' | 'right' | 'up' | 'left') => {
        if (!activeCell) return;
        const range = selectionRange && selectionRange.length > 1 ? selectionRange : [activeCell];
        const coords = range.map(id => parseCellId(id)).filter(Boolean) as { col: number; row: number }[];
        const minCol = Math.min(...coords.map(c => c.col));
        const maxCol = Math.max(...coords.map(c => c.col));
        const minRow = Math.min(...coords.map(c => c.row));
        const maxRow = Math.max(...coords.map(c => c.row));

        if (range.length === 1) {
            let sourceId: CellId | null = null;
            if (direction === 'down' && minRow > 0) sourceId = getCellId(minCol, minRow - 1);
            else if (direction === 'right' && minCol > 0) sourceId = getCellId(minCol - 1, minRow);
            else if (direction === 'up' && minRow < gridSize.rows - 1) sourceId = getCellId(minCol, minRow + 1);
            else if (direction === 'left' && minCol < gridSize.cols - 1) sourceId = getCellId(minCol + 1, minRow);

            if (sourceId) {
                handleFill([sourceId], [activeCell]);
            }
            return;
        }

        const sourceRange: CellId[] = [];
        const targetRange: CellId[] = [];

        if (direction === 'down') {
            for (let c = minCol; c <= maxCol; c++) {
                sourceRange.push(getCellId(c, minRow));
                for (let r = minRow + 1; r <= maxRow; r++) {
                    targetRange.push(getCellId(c, r));
                }
            }
        } else if (direction === 'right') {
            for (let r = minRow; r <= maxRow; r++) {
                sourceRange.push(getCellId(minCol, r));
                for (let c = minCol + 1; c <= maxCol; c++) {
                    targetRange.push(getCellId(c, r));
                }
            }
        } else if (direction === 'up') {
            for (let c = minCol; c <= maxCol; c++) {
                sourceRange.push(getCellId(c, maxRow));
                for (let r = minRow; r < maxRow; r++) {
                    targetRange.push(getCellId(c, r));
                }
            }
        } else if (direction === 'left') {
            for (let r = minRow; r <= maxRow; r++) {
                sourceRange.push(getCellId(maxCol, r));
                for (let c = minCol; c < maxCol; c++) {
                    targetRange.push(getCellId(c, r));
                }
            }
        }

        if (sourceRange.length && targetRange.length) {
            handleFill(sourceRange, targetRange);
        }
    }, [activeCell, selectionRange, gridSize, handleFill]);

    const handleSort = useCallback((order: 'asc' | 'desc') => {
        if (!activeCell) return;
        const activePos = parseCellId(activeCell);
        if (!activePos) return;

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;

            let minCol = activePos.col;
            let maxCol = activePos.col;
            let minRow = activePos.row;
            let maxRow = activePos.row;

            if (selectionRange && selectionRange.length > 1) {
                const coords = selectionRange.map(id => parseCellId(id)).filter(Boolean) as { col: number; row: number }[];
                minCol = Math.min(...coords.map(c => c.col));
                maxCol = Math.max(...coords.map(c => c.col));
                minRow = Math.min(...coords.map(c => c.row));
                maxRow = Math.max(...coords.map(c => c.row));
            } else {
                const populated = Object.keys(sheet.cells).map(id => parseCellId(id)).filter(Boolean) as { col: number; row: number }[];
                const connected = populated.filter(p => Math.abs(p.col - activePos.col) <= 3 && Math.abs(p.row - activePos.row) <= 15);
                if (connected.length > 0) {
                    minCol = Math.min(...connected.map(c => c.col));
                    maxCol = Math.max(...connected.map(c => c.col));
                    minRow = Math.min(...connected.map(c => c.row));
                    maxRow = Math.max(...connected.map(c => c.row));
                }
            }

            if (maxRow <= minRow) return sheet;

            const sortCol = activePos.col >= minCol && activePos.col <= maxCol ? activePos.col : minCol;

            const rowData: { rowIndex: number; sortVal: string; cells: Record<number, CellData> }[] = [];
            for (let r = minRow; r <= maxRow; r++) {
                const sortCellId = getCellId(sortCol, r);
                const sortVal = sheet.cells[sortCellId]?.value || sheet.cells[sortCellId]?.raw || '';
                const cellsInRow: Record<number, CellData> = {};
                for (let c = minCol; c <= maxCol; c++) {
                    const cid = getCellId(c, r);
                    if (sheet.cells[cid]) {
                        cellsInRow[c] = sheet.cells[cid];
                    }
                }
                rowData.push({ rowIndex: r, sortVal, cells: cellsInRow });
            }

            rowData.sort((a, b) => {
                const trimA = a.sortVal.trim();
                const trimB = b.sortVal.trim();
                const isNumA = STRICT_NUMERIC_DISPLAY_RE.test(trimA);
                const isNumB = STRICT_NUMERIC_DISPLAY_RE.test(trimB);
                const numA = isNumA ? parseFloat(trimA.replace(/[^0-9.-]+/g, '')) : NaN;
                const numB = isNumB ? parseFloat(trimB.replace(/[^0-9.-]+/g, '')) : NaN;
                const bothNumeric = isNumA && isNumB && !isNaN(numA) && !isNaN(numB);

                let cmp = 0;
                if (bothNumeric) {
                    cmp = numA - numB;
                } else {
                    cmp = a.sortVal.localeCompare(b.sortVal);
                }
                return order === 'desc' ? -cmp : cmp;
            });

            const nextCells = { ...sheet.cells };
            for (let i = 0; i < rowData.length; i++) {
                const targetRow = minRow + i;
                const source = rowData[i];
                for (let c = minCol; c <= maxCol; c++) {
                    const targetId = getCellId(c, targetRow);
                    const sourceCell = source.cells[c];
                    if (sourceCell) {
                        nextCells[targetId] = { ...sourceCell, id: targetId };
                        updateCellInHF(targetId, sourceCell.raw, sheet.name);
                    } else {
                        delete nextCells[targetId];
                        updateCellInHF(targetId, '', sheet.name);
                    }
                }
            }

            recalculateSheetFormulas(nextCells, sheet.name);

            return { ...sheet, cells: nextCells };
        }));
    }, [activeCell, selectionRange, activeSheetId, setSheets]);

    const handleToggleFilter = useCallback(() => {
        if (!activeCell) return;
        const range = selectionRange && selectionRange.length > 1 ? selectionRange : [activeCell];
        const coords = range.map(id => parseCellId(id)).filter(Boolean) as { col: number; row: number }[];
        const minRow = Math.min(...coords.map(c => c.row));
        const minCol = Math.min(...coords.map(c => c.col));
        const maxCol = Math.max(...coords.map(c => c.col));

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells = { ...sheet.cells };
            const firstCell = nextCells[getCellId(minCol, minRow)];
            const enable = !firstCell?.filterButton;

            for (let c = minCol; c <= maxCol; c++) {
                const id = getCellId(c, minRow);
                nextCells[id] = {
                    ...(nextCells[id] || { id, raw: '', value: '' }),
                    filterButton: enable
                };
            }
            return { ...sheet, cells: nextCells };
        }));
    }, [activeCell, selectionRange, activeSheetId, setSheets]);

    const handleClearRules = useCallback((scope: 'selection' | 'sheet') => {
        const targets = selectionRange && selectionRange.length > 0
            ? selectionRange
            : (activeCell ? [activeCell] : []);
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextRules = clearCFRulesForScope(sheet.conditionalFormats, scope, targets);
            return { ...sheet, conditionalFormats: nextRules };
        }));
        onNotify?.(
            scope === 'sheet'
                ? 'Cleared all conditional formatting rules on this sheet.'
                : 'Cleared conditional formatting rules for selected cells.',
            'info'
        );
    }, [activeCell, selectionRange, activeSheetId, setSheets, onNotify]);

    const handleSaveCFRules = useCallback((nextRules: ConditionalFormatRule[]) => {
        setSheets(prev => prev.map(sheet => (
            sheet.id === activeSheetId ? { ...sheet, conditionalFormats: nextRules } : sheet
        )));
        onNotify?.(`Updated conditional formatting rules (${nextRules.length} active).`, 'success');
    }, [activeSheetId, setSheets, onNotify]);

    const handleApplyCFRule = useCallback((ruleType: string, customVal?: any) => {
        const targets = selectionRange && selectionRange.length > 0
            ? selectionRange
            : (activeCell ? [activeCell] : []);
        if (!targets.length) {
            onNotify?.('Select a cell or range before adding conditional formatting.', 'info');
            return;
        }

        const MODAL_THRESHOLD_TYPES = new Set([
            'greaterThan',
            'lessThan',
            'between',
            'equal',
            'containsText',
            'dateOccurring',
        ]);

        if (MODAL_THRESHOLD_TYPES.has(ruleType) && customVal === undefined && onOpenCFDialog) {
            onOpenCFDialog('new', ruleType as ConditionalFormatRuleType);
            return;
        }

        const formattedRef = formatSelectionReference(targets, activeCell || targets[0]);
        const rangeStr = targets.length === 1
            ? targets[0]
            : formattedRef.includes(':')
            ? formattedRef
            : targets.join(', ');

        const id = `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        let newRule: ConditionalFormatRule;

        if (ruleType === 'databar') {
            const barColor =
                typeof customVal === 'string' && customVal.startsWith('#')
                    ? customVal
                    : typeof customVal === 'object' && customVal !== null && typeof customVal.color === 'string'
                    ? customVal.color
                    : '#2563eb';
            const barGradient =
                typeof customVal === 'object' && customVal !== null && typeof customVal.gradient === 'boolean'
                    ? customVal.gradient
                    : true;
            newRule = {
                id,
                range: rangeStr,
                type: 'databar',
                enabled: true,
                priority: 1,
                barColor,
                barGradient,
            };
        } else if (ruleType === 'colorscale') {
            let stops: string[] = ['#22c55e', '#facc15', '#ef4444'];
            if (Array.isArray(customVal) && customVal.length >= 2) {
                const rawStops = customVal.filter((c: unknown): c is string => typeof c === 'string' && c.startsWith('#'));
                const nonWhite = rawStops.filter((c) => c.toLowerCase() !== '#ffffff');
                if (nonWhite.length >= 3) {
                    stops = [nonWhite[0], nonWhite[1], nonWhite[2]];
                } else if (nonWhite.length === 2) {
                    stops = [nonWhite[0], nonWhite[1]];
                } else if (rawStops.length >= 2) {
                    stops = [rawStops[0], rawStops[1]];
                }
            }
            newRule = {
                id,
                range: rangeStr,
                type: 'colorscale',
                enabled: true,
                priority: 1,
                scaleColors: stops,
            };
        } else if (ruleType === 'iconset') {
            const validIconStyles: ConditionalFormatIconStyle[] = ['arrows', 'trafficLights', 'stars', 'signalDots'];
            const iconStyle: ConditionalFormatIconStyle = validIconStyles.includes(customVal)
                ? customVal
                : 'arrows';
            newRule = {
                id,
                range: rangeStr,
                type: 'iconset',
                enabled: true,
                priority: 1,
                iconStyle,
            };
        } else if (ruleType === 'topN' || ruleType === 'topPercent' || ruleType === 'bottomN' || ruleType === 'bottomPercent') {
            const isBottom = ruleType.startsWith('bottom');
            newRule = {
                id,
                range: rangeStr,
                type: ruleType as ConditionalFormatRuleType,
                enabled: true,
                priority: 1,
                rank: typeof customVal === 'number' && customVal > 0 ? customVal : 10,
                style: CF_STYLE_PRESETS[isBottom ? 0 : 1].style,
            };
        } else if (ruleType === 'aboveAverage' || ruleType === 'belowAverage') {
            newRule = {
                id,
                range: rangeStr,
                type: ruleType as ConditionalFormatRuleType,
                enabled: true,
                priority: 1,
                style: CF_STYLE_PRESETS[ruleType === 'aboveAverage' ? 1 : 2].style,
            };
        } else if (ruleType === 'duplicate' || ruleType === 'unique') {
            newRule = {
                id,
                range: rangeStr,
                type: ruleType as ConditionalFormatRuleType,
                enabled: true,
                priority: 1,
                style: CF_STYLE_PRESETS[ruleType === 'duplicate' ? 0 : 3].style,
            };
        } else {
            const stylePresetIndex =
                ruleType === 'lessThan' || ruleType === 'highlight-green'
                    ? 1
                    : ruleType === 'between' || ruleType === 'highlight-yellow'
                    ? 2
                    : ruleType === 'equal'
                    ? 4
                    : 0;
            const resolvedType: ConditionalFormatRuleType =
                ruleType === 'highlight-red'
                    ? 'greaterThan'
                    : ruleType === 'highlight-green'
                    ? 'lessThan'
                    : ruleType === 'highlight-yellow'
                    ? 'between'
                    : (ruleType as ConditionalFormatRuleType);
            newRule = {
                id,
                range: rangeStr,
                type: resolvedType,
                enabled: true,
                priority: 1,
                value1: customVal !== undefined ? String(customVal) : '0',
                ...(resolvedType === 'between' ? { value2: '100' } : {}),
                style: CF_STYLE_PRESETS[stylePresetIndex].style,
            };
        }

        setSheets(prev => prev.map(sheet => (
            sheet.id === activeSheetId
                ? {
                    ...sheet,
                    conditionalFormats: [newRule, ...(sheet.conditionalFormats || [])].map((r, idx) => ({
                        ...r,
                        priority: idx + 1,
                    })),
                }
                : sheet
        )));
        onNotify?.(`Applied conditional formatting rule to ${rangeStr}.`, 'success');
    }, [activeCell, selectionRange, activeSheetId, setSheets, onOpenCFDialog, onNotify]);

    const handleInsertCheckbox = useCallback(() => {
        const targets = selectionRange && selectionRange.length > 0
            ? selectionRange
            : (activeCell ? [activeCell] : []);
        if (!targets.length) return;

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells = { ...sheet.cells };
            const first = nextCells[targets[0]];
            const enable = !first?.isCheckbox;

            targets.forEach(id => {
                const existing = nextCells[id] || { id, raw: '', value: '' };
                if (enable) {
                    const checked = existing.raw?.toUpperCase() === 'TRUE';
                    nextCells[id] = {
                        ...existing,
                        isCheckbox: true,
                        raw: checked ? 'TRUE' : 'FALSE',
                        value: checked ? 'TRUE' : 'FALSE'
                    };
                    updateCellInHF(id, checked ? 'TRUE' : 'FALSE', sheet.name);
                } else {
                    nextCells[id] = { ...existing, isCheckbox: undefined };
                }
            });
            recalculateSheetFormulas(nextCells, sheet.name);
            return { ...sheet, cells: nextCells };
        }));
    }, [activeCell, selectionRange, activeSheetId, setSheets]);

    const handleInsertLink = useCallback(async () => {
        if (!activeCell) return;
        const currentLink = cells[activeCell]?.link || '';
        const url = onPrompt
            ? await onPrompt({
                title: `Insert Link (${activeCell})`,
                label: 'Web URL (https://...)',
                defaultValue: currentLink,
                placeholder: 'https://example.com',
                confirmLabel: 'Save Link'
              })
            : null;
        if (url === null) return;
        const { valid, normalized: safeUrl } = sanitizeLinkInputUrl(url);
        if (!valid) {
            onNotify?.('Only http://, https://, or mailto: links are supported.', 'warning');
            return;
        }

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells = { ...sheet.cells };
            const existing = nextCells[activeCell] || { id: activeCell, raw: '', value: '' };
            if (!safeUrl) {
                const { link: _removed, ...rest } = existing;
                nextCells[activeCell] = rest;
            } else {
                nextCells[activeCell] = {
                    ...existing,
                    raw: existing.raw || safeUrl,
                    value: existing.value || safeUrl,
                    link: safeUrl
                };
            }
            return { ...sheet, cells: nextCells };
        }));
        onNotify?.(safeUrl ? `Link attached to ${activeCell}` : `Link removed from ${activeCell}`, 'success');
    }, [activeCell, cells, activeSheetId, setSheets, onPrompt, onNotify]);

    const handleSelectSpecial = useCallback((type: 'formulas' | 'comments' | 'constants' | 'validation' | 'conditional' | 'blanks' | 'errors') => {
        const currentSheet = sheetsRef.current.find(s => s.id === activeSheetId);
        const evaluatedCF = type === 'conditional'
            ? evaluateSheetConditionalFormats(cells, currentSheet?.conditionalFormats)
            : {};
        const cfMatchedSet = new Set(Object.keys(evaluatedCF));
        const matchedIds: string[] = [];

        if (type === 'validation') {
            Object.keys(validations).forEach(id => matchedIds.push(id));
        } else if (type === 'blanks') {
            const targets = selectionRange && selectionRange.length > 1
                ? selectionRange
                : getRange('A1', getCellId(Math.min(15, gridSize.cols - 1), Math.min(30, gridSize.rows - 1)));
            targets.forEach(id => {
                const c = cells[id];
                if (!c || (!c.raw && !c.value)) matchedIds.push(id);
            });
        } else {
            Object.values(cells).forEach((cell: CellData) => {
                const valStr = String(cell.value ?? '');
                if (type === 'formulas' && cell.raw?.startsWith('=')) matchedIds.push(cell.id);
                else if (type === 'comments' && cell.comment) matchedIds.push(cell.id);
                else if (type === 'constants' && cell.raw && !cell.raw.startsWith('=')) matchedIds.push(cell.id);
                else if (type === 'conditional' && (cfMatchedSet.has(cell.id) || cell.styleId)) matchedIds.push(cell.id);
                else if (type === 'errors' && /^#(DIV\/0!|N\/A|NAME\?|NULL!|NUM!|REF!|VALUE!|SPILL!|CALC!|ERR)/i.test(valStr)) matchedIds.push(cell.id);
            });
            if (type === 'conditional') {
                cfMatchedSet.forEach(cid => {
                    if (!cells[cid]) matchedIds.push(cid);
                });
            }
        }

        if (matchedIds.length === 0) {
            onNotify?.(`No matching ${type} cells found.`, 'info');
            return;
        }

        handleBatchSelection(matchedIds);
        onNotify?.(`Selected ${matchedIds.length} ${type} cell${matchedIds.length === 1 ? '' : 's'}.`, 'info');
    }, [activeSheetId, cells, validations, selectionRange, gridSize, handleBatchSelection, onNotify]);

    const handleRemoveDuplicates = useCallback(() => {
        const bounds = resolveChartRangeBounds(cells, selectionRange, activeCell);
        const { minCol, maxCol, minRow, maxRow } = bounds;
        if (maxRow <= minRow) {
            onNotify?.('Select a multi-row range to deduplicate.', 'info');
            return;
        }

        let removedCount = 0;
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells = { ...sheet.cells };
            const seenKeys = new Set<string>();
            const uniqueRows: Record<number, CellData>[] = [];

            for (let r = minRow; r <= maxRow; r++) {
                const rowCells: Record<number, CellData> = {};
                const keyParts: string[] = [];
                let isCompletelyEmpty = true;

                for (let c = minCol; c <= maxCol; c++) {
                    const cell = nextCells[getCellId(c, r)];
                    const val = cell ? String(cell.value ?? cell.raw ?? '').trim() : '';
                    if (val !== '') isCompletelyEmpty = false;
                    keyParts.push(val);
                    if (cell) rowCells[c] = cell;
                }

                if (isCompletelyEmpty) {
                    uniqueRows.push(rowCells);
                    continue;
                }

                const sig = keyParts.join('\u0001');
                if (seenKeys.has(sig)) {
                    removedCount++;
                } else {
                    seenKeys.add(sig);
                    uniqueRows.push(rowCells);
                }
            }

            if (removedCount === 0) return sheet;

            for (let offset = 0; offset <= maxRow - minRow; offset++) {
                const targetRow = minRow + offset;
                const rowSource = uniqueRows[offset];
                for (let c = minCol; c <= maxCol; c++) {
                    const targetId = getCellId(c, targetRow);
                    const srcCell = rowSource?.[c];
                    if (srcCell) {
                        nextCells[targetId] = { ...srcCell, id: targetId };
                        updateCellInHF(targetId, srcCell.raw || '', sheet.name);
                    } else {
                        delete nextCells[targetId];
                        updateCellInHF(targetId, '', sheet.name);
                    }
                }
            }

            return { ...sheet, cells: nextCells };
        }));

        onNotify?.(
            removedCount > 0
                ? `Removed ${removedCount} duplicate row${removedCount === 1 ? '' : 's'}.`
                : 'No duplicate rows found in selection.',
            removedCount > 0 ? 'success' : 'info'
        );
    }, [cells, selectionRange, activeCell, activeSheetId, setSheets, onNotify]);

    const handleApplyTextToColumns = useCallback((sourceCellIds: CellId[], config: TextToColumnsConfig) => {
        if (!sourceCellIds.length) {
            onNotify?.('Select cells containing delimited text first.', 'info');
            return;
        }

        let appliedCount = 0;
        let maxCols = 0;

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const res = computeTextToColumnsPatches(sheet.cells, sourceCellIds, config, gridSize.cols);
            if (res.patches.length === 0) return sheet;
            appliedCount = res.splitRowCount;
            maxCols = res.maxOutputCols;

            const nextCells = { ...sheet.cells };
            for (const patch of res.patches) {
                nextCells[patch.cellId] = {
                    ...(nextCells[patch.cellId] || { id: patch.cellId }),
                    raw: patch.value,
                    value: patch.value,
                    isSpill: false,
                    spillSource: undefined
                };
                updateCellInHF(patch.cellId, patch.value, sheet.name);
            }

            recalculateSheetFormulas(nextCells, sheet.name, gridSize, sheet.merges || []);
            return {
                ...sheet,
                cells: nextCells,
                selectionRange: res.patches.map(p => p.cellId)
            };
        }));

        onNotify?.(
            appliedCount > 0
                ? `Split ${appliedCount} row${appliedCount === 1 ? '' : 's'} into up to ${maxCols} column${maxCols === 1 ? '' : 's'}.`
                : 'No values were split with the selected settings.',
            appliedCount > 0 ? 'success' : 'info'
        );
    }, [activeSheetId, gridSize, setSheets, onNotify]);

    const handleCreatePivotSummary = useCallback((options: {
        sourceRange: string;
        rowFields: string[];
        colField?: string;
        valueField: string;
        aggregation: PivotAggregationType;
        sortBy: 'keyAsc' | 'keyDesc' | 'totalDesc';
        showRowGrandTotals: boolean;
        showColGrandTotals: boolean;
        destinationMode: 'newSheet' | 'existingCell';
        targetCellId: string;
        useDynamicFormula: boolean;
    }) => {
        const currentSheet = sheetsRef.current.find(s => s.id === activeSheetId);
        if (!currentSheet) return;
        const dataset = extractSourceDataset(currentSheet.cells, options.sourceRange, selectionRange, activeCell);
        if (!dataset) {
            onNotify?.('Could not read a valid table from the source range.', 'warning');
            return;
        }

        const startCell = options.destinationMode === 'newSheet' ? 'A1' : (options.targetCellId || 'A1').toUpperCase();
        const built = buildCrossTabPivot({
            dataset,
            sourceSheetName: currentSheet.name,
            rowFields: options.rowFields,
            colField: options.colField,
            valueField: options.valueField,
            aggregation: options.aggregation,
            sortBy: options.sortBy,
            showRowGrandTotals: options.showRowGrandTotals,
            showColGrandTotals: options.showColGrandTotals,
            targetStartCellId: startCell,
            useDynamicFormula: options.useDynamicFormula,
        });

        if (!built) {
            onNotify?.('Choose at least one Row Field and a Value Field to create the Pivot Summary.', 'warning');
            return;
        }

        let createdSheetId: string | null = null;
        let createdSheetName = currentSheet.name;

        setSheets(prev => {
            const writeIntoSheet = (targetSheet: Sheet): Sheet => {
                const nextCells: Record<CellId, CellData> = { ...targetSheet.cells };
                let stylesReg = { ...targetSheet.styles };

                const headerStyle = getStyleId(stylesReg, { bold: true, bg: '#1e3a8a', color: '#ffffff' });
                stylesReg = headerStyle.registry;
                const totalStyle = getStyleId(stylesReg, { bold: true, bg: '#eff6ff', color: '#1e3a8a' });
                stylesReg = totalStyle.registry;
                const rowLabelStyle = getStyleId(stylesReg, { bold: true });
                stylesReg = rowLabelStyle.registry;

                for (const w of built.cellWrites) {
                    const styleId =
                        w.role === 'header'
                            ? headerStyle.id
                            : w.role === 'total'
                            ? totalStyle.id
                            : w.role === 'rowLabel'
                            ? rowLabelStyle.id
                            : nextCells[w.cellId]?.styleId;

                    nextCells[w.cellId] = {
                        ...(nextCells[w.cellId] || { id: w.cellId }),
                        id: w.cellId,
                        raw: w.raw,
                        value: w.value,
                        ...(styleId ? { styleId } : {}),
                        isSpill: false,
                        spillSource: undefined
                    };
                }

                const tableId = `tbl_pivot_${Date.now()}`;
                const nextTable: Table = {
                    id: tableId,
                    name: `PivotSummary_${Object.keys(targetSheet.tables || {}).length + 1}`,
                    range: built.tableRange,
                    style: {
                        name: 'LatticePivotCobalt',
                        headerBg: '#1e3a8a',
                        headerColor: '#ffffff',
                        rowOddBg: '#f8fafc',
                        rowEvenBg: '#ffffff',
                        category: 'Medium',
                    },
                    headerRow: true,
                    totalRow: options.showColGrandTotals,
                    bandedRows: true,
                    bandedColumns: false,
                    firstColumn: true,
                    lastColumn: Boolean(options.colField && options.showRowGrandTotals),
                    filterButton: false,
                };

                const nextPivotMeta: PivotSummaryMeta[] = [
                    ...(targetSheet.pivotMeta || []).filter(pm => pm.targetRange !== built.meta.targetRange),
                    built.meta,
                ];

                return {
                    ...targetSheet,
                    cells: nextCells,
                    styles: stylesReg,
                    tables: { ...targetSheet.tables, [tableId]: nextTable },
                    pivotMeta: nextPivotMeta,
                    activeCell: startCell,
                    selectionAnchor: startCell,
                    selectionRange: [startCell],
                };
            };

            let updatedSheets: Sheet[];
            if (options.destinationMode === 'newSheet') {
                const existingNames = new Set(prev.map(s => s.name.toLowerCase()));
                let idx = 1;
                let sheetName = `Pivot ${idx}`;
                while (existingNames.has(sheetName.toLowerCase())) {
                    idx++;
                    sheetName = `Pivot ${idx}`;
                }
                createdSheetId = `sheet_pivot_${Date.now()}`;
                createdSheetName = sheetName;
                const blankSheet: Sheet = {
                    id: createdSheetId,
                    name: sheetName,
                    cells: {},
                    styles: {},
                    merges: [],
                    tables: {},
                    validations: {},
                    dependentsMap: {},
                    activeCell: startCell,
                    selectionAnchor: startCell,
                    selectionRange: [startCell],
                    columnWidths: { A: 180 },
                    rowHeights: {},
                };
                const populated = writeIntoSheet(blankSheet);
                updatedSheets = [...prev, populated];
            } else {
                updatedSheets = prev.map(s => (s.id === activeSheetId ? writeIntoSheet(s) : s));
            }

            syncWorkbookToHyperFormula(updatedSheets, { clearRemovedSheets: true, clearSheetContents: true });
            return updatedSheets.map(s => {
                if (s.name !== createdSheetName) return s;
                return {
                    ...s,
                    cells: recalculateSheetWithSpills(s.cells, s.name, gridSize, s.merges || [])
                };
            });
        });

        if (createdSheetId) {
            setActiveSheetId(createdSheetId);
        }
        onNotify?.(`Created Pivot Summary in ${createdSheetName}!${built.tableRange}.`, 'success');
    }, [activeSheetId, activeCell, selectionRange, gridSize, setSheets, setActiveSheetId, onNotify]);

    const handleApplySubtotals = useCallback((options: {
        groupByHeader: string;
        functionCode: number;
        subtotalHeaders: string[];
        replaceExisting: boolean;
        summaryBelowData: boolean;
    }) => {
        const currentSheet = sheetsRef.current.find(s => s.id === activeSheetId);
        if (!currentSheet) return;
        const dataset = extractSourceDataset(currentSheet.cells, null, selectionRange, activeCell);
        if (!dataset) {
            onNotify?.('Select a table with headers and data rows before inserting subtotals.', 'warning');
            return;
        }

        const plan = buildSubtotalPlan({
            cells: currentSheet.cells,
            dataset,
            groupByHeader: options.groupByHeader,
            functionCode: options.functionCode,
            subtotalHeaders: options.subtotalHeaders,
            replaceExisting: options.replaceExisting,
            summaryBelowData: options.summaryBelowData,
        });

        if (!plan) {
            onNotify?.('Select at least one value column to calculate subtotals.', 'warning');
            return;
        }

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells: Record<CellId, CellData> = { ...sheet.cells };
            let stylesReg = { ...sheet.styles };

            const subtotalStyle = getStyleId(stylesReg, { bold: true, bg: '#f1f5f9', color: '#0f172a' });
            stylesReg = subtotalStyle.registry;
            const grandTotalStyle = getStyleId(stylesReg, {
                bold: true,
                bg: '#dbeafe',
                color: '#1e3a8a',
                borders: { top: { style: 'thin', color: '#3b82f6' }, bottom: { style: 'double', color: '#1e3a8a' } }
            });
            stylesReg = grandTotalStyle.registry;

            for (const cid of plan.clearedCellIds) {
                delete nextCells[cid];
                updateCellInHF(cid, '', sheet.name);
            }

            for (const patch of plan.patches) {
                if (patch.styleKind === 'data') {
                    if (patch.sourceCell) {
                        nextCells[patch.cellId] = { ...patch.sourceCell, id: patch.cellId };
                    } else if (patch.raw !== '') {
                        nextCells[patch.cellId] = { id: patch.cellId, raw: patch.raw, value: patch.value };
                    } else {
                        delete nextCells[patch.cellId];
                    }
                    updateCellInHF(patch.cellId, patch.raw, sheet.name);
                } else {
                    const styleId = patch.styleKind === 'grandTotal' ? grandTotalStyle.id : subtotalStyle.id;
                    nextCells[patch.cellId] = {
                        id: patch.cellId,
                        raw: patch.raw,
                        value: patch.value,
                        styleId,
                    };
                    updateCellInHF(patch.cellId, patch.raw, sheet.name);
                }
            }

            setSheetContextForEvaluator(sheet.name, {
                cells: nextCells,
                hiddenRows: getEffectiveHiddenRows(sheet),
                ...(sheet.pivotMeta !== undefined ? { pivotMeta: sheet.pivotMeta } : {}),
            });
            recalculateSheetFormulas(nextCells, sheet.name, gridSize, sheet.merges || []);
            return { ...sheet, cells: nextCells, styles: stylesReg };
        }));

        onNotify?.(`Applied SUBTOTAL(${options.functionCode}) across ${plan.groupCount} group${plan.groupCount === 1 ? '' : 's'}.`, 'success');
    }, [activeSheetId, activeCell, selectionRange, gridSize, setSheets, onNotify]);

    const handleRemoveSubtotals = useCallback(() => {
        const currentSheet = sheetsRef.current.find(s => s.id === activeSheetId);
        if (!currentSheet) return;
        const dataset = extractSourceDataset(currentSheet.cells, null, selectionRange, activeCell);
        if (!dataset) {
            onNotify?.('No table detected to remove subtotals from.', 'info');
            return;
        }

        const plan = buildRemoveSubtotalsPlan(currentSheet.cells, dataset);
        if (!plan) {
            onNotify?.('No subtotal rows found in the selected table.', 'info');
            return;
        }

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells: Record<CellId, CellData> = { ...sheet.cells };

            for (const cid of plan.clearedCellIds) {
                delete nextCells[cid];
                updateCellInHF(cid, '', sheet.name);
            }
            for (const patch of plan.patches) {
                nextCells[patch.cellId] = patch.sourceCell;
                updateCellInHF(patch.cellId, patch.sourceCell.raw || '', sheet.name);
            }

            setSheetContextForEvaluator(sheet.name, {
                cells: nextCells,
                hiddenRows: getEffectiveHiddenRows(sheet),
                ...(sheet.pivotMeta !== undefined ? { pivotMeta: sheet.pivotMeta } : {}),
            });
            recalculateSheetFormulas(nextCells, sheet.name, gridSize, sheet.merges || []);
            return { ...sheet, cells: nextCells };
        }));

        onNotify?.(`Removed ${plan.removedRowsCount} subtotal row${plan.removedRowsCount === 1 ? '' : 's'}.`, 'success');
    }, [activeSheetId, activeCell, selectionRange, gridSize, setSheets, onNotify]);

    const handleApplyColumnFilter = useCallback((colIdx: number, criteria: ColumnFilterCriteria | null) => {
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextFilters = { ...(sheet.columnFilters || {}) };
            if (!criteria || (criteria.selectedValues === null && !criteria.condition)) {
                delete nextFilters[colIdx];
            } else {
                nextFilters[colIdx] = criteria;
            }
            const nextHiddenRows = computeFilteredHiddenRows(sheet.cells, nextFilters, gridSize.rows);
            const effectiveHidden = getEffectiveHiddenRows({ hiddenRows: nextHiddenRows, rowHeights: sheet.rowHeights });
            setSheetContextForEvaluator(sheet.name, {
                cells: sheet.cells,
                hiddenRows: effectiveHidden,
                ...(sheet.pivotMeta !== undefined ? { pivotMeta: sheet.pivotMeta } : {}),
            });
            const nextCells = { ...sheet.cells };
            recalculateSheetFormulas(nextCells, sheet.name, gridSize, sheet.merges || []);
            return {
                ...sheet,
                cells: nextCells,
                columnFilters: nextFilters,
                hiddenRows: nextHiddenRows
            };
        }));
    }, [activeSheetId, gridSize, setSheets]);

    const handleSortColumn = useCallback((colIdx: number, order: 'asc' | 'desc', headerRowHint?: number) => {
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;

            const bounds = resolveChartRangeBounds(sheet.cells, null, getCellId(colIdx, headerRowHint ?? 0));
            const startRow = typeof headerRowHint === 'number' ? headerRowHint + 1 : bounds.minRow;
            const endRow = bounds.maxRow;
            const minCol = Math.min(bounds.minCol, colIdx);
            const maxCol = Math.max(bounds.maxCol, colIdx);
            if (endRow <= startRow) return sheet;

            const rowData: { sortVal: string; cells: Record<number, CellData> }[] = [];
            for (let r = startRow; r <= endRow; r++) {
                const sortCell = sheet.cells[getCellId(colIdx, r)];
                const sortVal = String(sortCell?.value ?? sortCell?.raw ?? '');
                const cellsInRow: Record<number, CellData> = {};
                for (let c = minCol; c <= maxCol; c++) {
                    const cid = getCellId(c, r);
                    if (sheet.cells[cid]) cellsInRow[c] = sheet.cells[cid];
                }
                rowData.push({ sortVal, cells: cellsInRow });
            }

            rowData.sort((a, b) => {
                if (!a.sortVal && !b.sortVal) return 0;
                if (!a.sortVal) return 1;
                if (!b.sortVal) return -1;
                const trimA = a.sortVal.trim();
                const trimB = b.sortVal.trim();
                const isNumA = STRICT_NUMERIC_DISPLAY_RE.test(trimA);
                const isNumB = STRICT_NUMERIC_DISPLAY_RE.test(trimB);
                const numA = isNumA ? parseFloat(trimA.replace(/[^0-9.-]+/g, '')) : NaN;
                const numB = isNumB ? parseFloat(trimB.replace(/[^0-9.-]+/g, '')) : NaN;
                const bothNumeric = isNumA && isNumB && !isNaN(numA) && !isNaN(numB);
                const cmp = bothNumeric ? numA - numB : a.sortVal.localeCompare(b.sortVal);
                return order === 'desc' ? -cmp : cmp;
            });

            const nextCells = { ...sheet.cells };
            for (let i = 0; i < rowData.length; i++) {
                const targetRow = startRow + i;
                const source = rowData[i];
                for (let c = minCol; c <= maxCol; c++) {
                    const targetId = getCellId(c, targetRow);
                    const sourceCell = source.cells[c];
                    if (sourceCell) {
                        nextCells[targetId] = { ...sourceCell, id: targetId };
                        updateCellInHF(targetId, sourceCell.raw || '', sheet.name);
                    } else {
                        delete nextCells[targetId];
                        updateCellInHF(targetId, '', sheet.name);
                    }
                }
            }

            recalculateSheetFormulas(nextCells, sheet.name);
            const nextHiddenRows = computeFilteredHiddenRows(nextCells, sheet.columnFilters || {}, gridSize.rows);
            return { ...sheet, cells: nextCells, hiddenRows: nextHiddenRows };
        }));
    }, [activeSheetId, gridSize.rows, setSheets]);

    const handleInsertChart = useCallback((chartType: SheetChartType) => {
        const dataset = extractChartDataset(cells, undefined, selectionRange, activeCell);
        const typeTitleMap: Record<SheetChartType, string> = {
            column: 'Column Chart',
            bar: 'Bar Chart',
            line: 'Line Chart',
            area: 'Area Chart',
            pie: 'Distribution Pie',
            scatter: 'Scatter Plot'
        };

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const existing = sheet.charts || [];
            const offset = (existing.length % 5) * 28;
            const newChart: SheetChart = {
                id: `chart_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                type: chartType,
                title: dataset.series[0]?.name && dataset.series.length === 1
                    ? `${dataset.series[0].name} (${typeTitleMap[chartType]})`
                    : `${typeTitleMap[chartType]} — ${dataset.resolvedRange}`,
                range: dataset.resolvedRange,
                x: 84 + offset,
                y: 56 + offset,
                width: 420,
                height: 270
            };
            return { ...sheet, charts: [...existing, newChart] };
        }));

        onNotify?.(`Inserted ${typeTitleMap[chartType]} from ${dataset.resolvedRange}.`, 'success');
    }, [cells, selectionRange, activeCell, activeSheetId, setSheets, onNotify]);

    const handleUpdateChart = useCallback((chartId: string, patch: Partial<SheetChart>) => {
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            return {
                ...sheet,
                charts: (sheet.charts || []).map(ch => (ch.id === chartId ? { ...ch, ...patch } : ch))
            };
        }));
    }, [activeSheetId, setSheets]);

    const handleDeleteChart = useCallback((chartId: string) => {
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            return {
                ...sheet,
                charts: (sheet.charts || []).filter(ch => ch.id !== chartId)
            };
        }));
        onNotify?.('Chart removed.', 'info');
    }, [activeSheetId, setSheets, onNotify]);

    const handleInsertSparkline = useCallback(async (sparkType: SparklineType) => {
        const targetId = activeCell || 'A1';
        const pos = parseCellId(targetId) || { col: 0, row: 0 };
        const selectedRectRef = selectionRange && selectionRange.length > 1
            ? formatSelectionReference(selectionRange, targetId)
            : '';
        const defaultSource = selectedRectRef && selectedRectRef.includes(':')
            ? selectedRectRef
            : pos.col > 0
            ? `${getCellId(Math.max(0, pos.col - 3), pos.row)}:${getCellId(pos.col - 1, pos.row)}`
            : 'B2:D2';

        const sourceRange = onPrompt
            ? await onPrompt({
                title: `Insert ${sparkType === 'winloss' ? 'Win/Loss' : sparkType.charAt(0).toUpperCase() + sparkType.slice(1)} Sparkline (${targetId})`,
                label: 'Source numeric range (e.g. B2:D2)',
                defaultValue: defaultSource,
                placeholder: defaultSource,
                confirmLabel: 'Insert Sparkline'
              })
            : defaultSource;
        if (!sourceRange || !sourceRange.trim()) return;
        const validRange = isValidCellOrRangeRef(sourceRange);
        if (!validRange) {
            onNotify?.('Enter a valid source range (e.g. B2:D2).', 'warning');
            return;
        }

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            return {
                ...sheet,
                sparklines: {
                    ...(sheet.sparklines || {}),
                    [targetId]: { type: sparkType, sourceRange: validRange }
                }
            };
        }));
        onNotify?.(`Added ${sparkType} sparkline to ${targetId}.`, 'success');
    }, [activeCell, selectionRange, activeSheetId, setSheets, onPrompt, onNotify]);

    const handleSetFreezePanes = useCallback((rows: number, cols: number) => {
        const safeRows = Math.max(0, Math.min(20, Math.floor(rows)));
        const safeCols = Math.max(0, Math.min(12, Math.floor(cols)));
        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            return {
                ...sheet,
                freezePanes: { rows: safeRows, cols: safeCols }
            };
        }));
        if (safeRows === 0 && safeCols === 0) {
            onNotify?.('Unfroze all panes.', 'info');
        } else {
            onNotify?.(`Frozen ${safeRows} row${safeRows === 1 ? '' : 's'} & ${safeCols} column${safeCols === 1 ? '' : 's'}.`, 'success');
        }
    }, [activeSheetId, setSheets, onNotify]);

    const handleRecalculateWorkbook = useCallback(() => {
        setSheets(prev => {
            syncWorkbookToHyperFormula(prev, { clearRemovedSheets: true, clearSheetContents: true });
            return prev.map(sheet => ({
                ...sheet,
                cells: recalculateSheetWithSpills(sheet.cells || {}, sheet.name, gridSize, sheet.merges || [])
            }));
        });
        onNotify?.('Workbook formulas recalculated.', 'success');
    }, [gridSize, setSheets, onNotify]);

    const handleFlashFill = useCallback(() => {
        if (!activeCell) {
            onNotify?.('Select a cell in the column you want to Flash Fill.', 'info');
            return;
        }
        const res = computeFlashFillPatches(cells, activeCell, selectionRange || [activeCell], gridSize);
        if (res.patches.length === 0) {
            onNotify?.(res.reason || 'No Flash Fill pattern found.', 'warning');
            return;
        }

        let blockedCount = 0;
        let appliedCount = 0;

        setSheets(prev => prev.map(sheet => {
            if (sheet.id !== activeSheetId) return sheet;
            const nextCells: Record<CellId, CellData> = { ...sheet.cells };
            for (const patch of res.patches) {
                const existing = nextCells[patch.cellId];
                const style = existing?.styleId ? sheet.styles?.[existing.styleId] : undefined;
                if (isCellLockedOnProtectedSheet(sheet.isProtected, style)) {
                    blockedCount++;
                    continue;
                }
                nextCells[patch.cellId] = {
                    ...(existing || {}),
                    id: patch.cellId,
                    raw: patch.value,
                    value: patch.value,
                    isSpill: false,
                    spillSource: undefined
                };
                updateCellInHF(patch.cellId, patch.value, sheet.name);
                appliedCount++;
            }
            recalculateSheetFormulas(nextCells, sheet.name, gridSize, sheet.merges || []);
            return {
                ...sheet,
                cells: nextCells,
                selectionRange: appliedCount > 0 ? res.patches.map(p => p.cellId) : sheet.selectionRange
            };
        }));

        if (appliedCount > 0) {
            onNotify?.(`Flash Fill populated ${appliedCount} cell${appliedCount === 1 ? '' : 's'}.`, 'success');
        } else if (blockedCount > 0) {
            onNotify?.('Flash Fill skipped locked cells on this protected sheet.', 'warning');
        }
    }, [activeCell, cells, selectionRange, gridSize, activeSheetId, setSheets, onNotify]);

    const handleApplyGoalSeek = useCallback((args: {
        targetSheetId: string;
        targetCellId: CellId;
        changingSheetId: string;
        changingCellId: CellId;
        newValue: number;
    }) => {
        const valueStr = String(args.newValue);
        setSheets(prev => {
            const updated = prev.map(sheet => {
                if (sheet.id !== args.changingSheetId) return sheet;
                const existing = sheet.cells[args.changingCellId];
                const nextCells: Record<CellId, CellData> = {
                    ...sheet.cells,
                    [args.changingCellId]: {
                        ...(existing || {}),
                        id: args.changingCellId,
                        raw: valueStr,
                        value: valueStr,
                        isSpill: false,
                        spillSource: undefined
                    }
                };
                return { ...sheet, cells: nextCells };
            });

            syncWorkbookToHyperFormula(updated, { clearRemovedSheets: true, clearSheetContents: true });
            return updated.map(sheet => ({
                ...sheet,
                cells: recalculateSheetWithSpills(sheet.cells || {}, sheet.name, gridSize, sheet.merges || [])
            }));
        });
        onNotify?.(`Goal Seek updated ${args.changingCellId} to ${valueStr}.`, 'success');
    }, [gridSize, setSheets, onNotify]);

    const handleApplyScenario = useCallback((args: {
        sheetId: string;
        name: string;
        values: Record<CellId, string>;
    }) => {
        const entries = Object.entries(args.values);
        if (entries.length === 0) return;
        setSheets(prev => {
            const updated = prev.map(sheet => {
                if (sheet.id !== args.sheetId) return sheet;
                const nextCells: Record<CellId, CellData> = { ...sheet.cells };
                for (const [cellId, rawVal] of entries) {
                    const existing = nextCells[cellId];
                    nextCells[cellId] = {
                        ...(existing || {}),
                        id: cellId,
                        raw: rawVal,
                        value: rawVal,
                        isSpill: false,
                        spillSource: undefined
                    };
                }
                return { ...sheet, cells: nextCells };
            });

            syncWorkbookToHyperFormula(updated, { clearRemovedSheets: true, clearSheetContents: true });
            return updated.map(sheet => ({
                ...sheet,
                cells: recalculateSheetWithSpills(sheet.cells || {}, sheet.name, gridSize, sheet.merges || [])
            }));
        });
        onNotify?.(`Applied scenario "${args.name}".`, 'success');
    }, [gridSize, setSheets, onNotify]);

    return {
        handleCellChange,
        handleCellClick,
        handleSelectAll,
        handleSelectionDrag,
        handleCycleActiveCell,
        handleBatchSelection,
        handleCellDoubleClick,
        handleAutoSum,
        handleMerge,
        handleFill,
        handleDirectionalFill,
        handleInsertRow,
        handleInsertColumn,
        handleInsertCells,
        handleDeleteRow,
        handleDeleteColumn,
        handleDeleteCells,
        handleSort,
        handleSortColumn,
        handleToggleFilter,
        handleApplyColumnFilter,
        handleClearRules,
        handleApplyCFRule,
        handleSaveCFRules,
        handleClear,
        handleAddSheet,
        handleRenameSheet,
        handleDeleteSheet,
        handleDuplicateSheet,
        handleMoveSheet,
        handleSetSheetColor,
        handleDataValidationSave,
        handleSaveComment,
        handleDeleteComment,
        handleMoveCells,
        handleInsertCheckbox,
        handleInsertLink,
        handleSelectSpecial,
        handleRemoveDuplicates,
        handleApplyTextToColumns,
        handleCreatePivotSummary,
        handleApplySubtotals,
        handleRemoveSubtotals,
        handleInsertChart,
        handleUpdateChart,
        handleDeleteChart,
        handleInsertSparkline,
        handleSetFreezePanes,
        handleRecalculateWorkbook,
        handleFlashFill,
        handleApplyGoalSeek,
        handleApplyScenario
    };
};
