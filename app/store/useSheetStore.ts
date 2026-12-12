
import { create } from 'zustand';
import { temporal } from 'zundo';
import { Sheet, GridSize, CellData } from '../../types';
import { getInitialSheets } from '../state/sheet.initial';
import { INITIAL_ROWS, INITIAL_COLS } from '../constants/grid.constants';
import {
  updateCellInHF,
  getCellValueFromHF,
  parseCellId,
  getCellId,
  syncWorkbookToHyperFormula,
  hasWorkbookContentChanged,
  resolveValidActiveSheetId,
  sanitizeRestoredSheets,
} from '../../utils';

export const WORKBOOK_STORAGE_KEY = 'lattice_workbook_v1';

const recalcFormulaValuesInSheets = (sheets: Sheet[]) => {
  sheets.forEach((sheet) => {
    Object.keys(sheet.cells || {}).forEach((cid) => {
      const cell = sheet.cells[cid];
      if (cell?.raw?.startsWith('=')) {
        sheet.cells[cid] = {
          ...cell,
          value: getCellValueFromHF(cid, sheet.name),
        };
      }
    });
  });
};

const loadSavedWorkbook = (): { sheets: Sheet[]; activeSheetId: string } => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(WORKBOOK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const restoredSheets = sanitizeRestoredSheets(parsed?.sheets);
        if (restoredSheets.length > 0) {
          const validActive = resolveValidActiveSheetId(restoredSheets, parsed?.activeSheetId);
          syncWorkbookToHyperFormula(restoredSheets, { clearRemovedSheets: true, clearSheetContents: true });
          recalcFormulaValuesInSheets(restoredSheets);
          return { sheets: restoredSheets, activeSheetId: validActive };
        }
      }
    }
  } catch (err) {
    console.warn('Failed to restore saved workbook:', err);
  }
  const initial = getInitialSheets();
  return { sheets: initial, activeSheetId: initial[0].id };
};

const initialWorkbook = loadSavedWorkbook();

interface SheetState {
  sheets: Sheet[];
  activeSheetId: string;
  gridSize: GridSize;
  zoom: number;

  // Actions
  setActiveSheetId: (id: string) => void;
  setGridSize: (size: GridSize) => void;
  setZoom: (zoom: number | ((prev: number) => number)) => void;
  setSheets: (sheets: Sheet[] | ((prev: Sheet[]) => Sheet[])) => void;
  resetWorkbook: () => void;

  // Cell Operations
  updateCell: (id: string, value: string) => void;
  importCSV: (rows: string[][], startCellId: string, overwriteSheet: boolean) => void;
  importWorkbook: (sheetsMap: Record<string, string[][]>) => void;
  selectCell: (id: string, isShift?: boolean) => void;
  selectRange: (startId: string, endId: string) => void;

  // Computed helpers (optional, can be selectors)
  getActiveSheet: () => Sheet | undefined;
}

export const useSheetStore = create<SheetState>()(
  temporal(
    (set, get) => ({
      sheets: initialWorkbook.sheets,
      activeSheetId: initialWorkbook.activeSheetId,
      gridSize: { rows: INITIAL_ROWS, cols: INITIAL_COLS },
      zoom: 1,

      getActiveSheet: () => {
        const { sheets, activeSheetId } = get();
        return sheets.find((s) => s.id === activeSheetId);
      },

      setActiveSheetId: (id) => set({ activeSheetId: id }),

      setGridSize: (size) => set({ gridSize: size }),

      setZoom: (zoomArg) =>
        set((state) => ({
          zoom: typeof zoomArg === 'function' ? zoomArg(state.zoom) : zoomArg,
        })),

      setSheets: (sheetsArg) =>
        set((state) => ({
          sheets: typeof sheetsArg === 'function' ? sheetsArg(state.sheets) : sheetsArg,
        })),

      resetWorkbook: () => {
        const freshSheet: Sheet = {
          id: `sheet_${Date.now()}`,
          name: 'Sheet 1',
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
          rowHeights: {},
        };
        syncWorkbookToHyperFormula([freshSheet], { clearRemovedSheets: true, clearSheetContents: true });
        set({
          sheets: [freshSheet],
          activeSheetId: freshSheet.id,
          gridSize: { rows: INITIAL_ROWS, cols: INITIAL_COLS },
          zoom: 1,
        });
      },

      updateCell: (id, rawValue) => {
        const state = get();
        const activeSheet = state.sheets.find((s) => s.id === state.activeSheetId);
        if (!activeSheet) return;

        updateCellInHF(id, rawValue, activeSheet.name);

        const calculatedValue = rawValue.startsWith('=')
          ? getCellValueFromHF(id, activeSheet.name)
          : rawValue;

        set((prev) => ({
          sheets: prev.sheets.map((sheet) => {
            if (sheet.id !== prev.activeSheetId) return sheet;

            const nextCells = { ...sheet.cells };
            nextCells[id] = {
              ...(nextCells[id] || { id }),
              raw: rawValue,
              value: calculatedValue,
            };

            Object.keys(nextCells).forEach((cid) => {
              if (nextCells[cid].raw?.startsWith('=')) {
                nextCells[cid] = {
                  ...nextCells[cid],
                  value: getCellValueFromHF(cid, activeSheet.name),
                };
              }
            });

            return { ...sheet, cells: nextCells };
          }),
        }));
      },

      importCSV: (rows, startCellId, overwriteSheet) => {
        const state = get();
        const activeSheet = state.sheets.find((s) => s.id === state.activeSheetId);
        if (!activeSheet) return;

        const startPos = parseCellId(startCellId) || { row: 0, col: 0 };
        const nextCells = overwriteSheet ? {} : { ...activeSheet.cells };

        rows.forEach((row, rIdx) => {
          const targetRow = startPos.row + rIdx;
          if (targetRow >= state.gridSize.rows) return;

          row.forEach((value, cIdx) => {
            const targetCol = startPos.col + cIdx;
            if (targetCol >= state.gridSize.cols) return;

            const cellId = getCellId(targetCol, targetRow);
            nextCells[cellId] = {
              ...(nextCells[cellId] || { id: cellId }),
              raw: value,
              value,
            };
          });
        });

        if (overwriteSheet) {
          syncWorkbookToHyperFormula([{ name: activeSheet.name, cells: nextCells }], {
            clearSheetContents: true,
          });
        } else {
          Object.values(nextCells).forEach((cell) => {
            if (!cell.raw?.startsWith('=')) updateCellInHF(cell.id, cell.raw || '', activeSheet.name);
          });
          Object.values(nextCells).forEach((cell) => {
            if (cell.raw?.startsWith('=')) updateCellInHF(cell.id, cell.raw, activeSheet.name);
          });
        }

        Object.keys(nextCells).forEach((cid) => {
          if (nextCells[cid].raw?.startsWith('=')) {
            nextCells[cid] = {
              ...nextCells[cid],
              value: getCellValueFromHF(cid, activeSheet.name),
            };
          }
        });

        set((prev) => ({
          sheets: prev.sheets.map((sheet) => {
            if (sheet.id !== prev.activeSheetId) return sheet;
            return { ...sheet, cells: nextCells };
          }),
        }));
      },

      importWorkbook: (sheetsMap) => {
        const state = get();
        const newSheets: Sheet[] = [];
        const usedIds = new Set<string>();

        Object.entries(sheetsMap).forEach(([sheetName, rows], sheetIdx) => {
          const baseSlug = sheetName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'sheet';
          let sheetId = `${baseSlug}_${Date.now()}_${sheetIdx}`;
          while (usedIds.has(sheetId)) {
            sheetId = `${baseSlug}_${Date.now()}_${sheetIdx}_${usedIds.size}`;
          }
          usedIds.add(sheetId);

          const nextCells: Record<string, CellData> = {};

          rows.forEach((row, rIdx) => {
            if (rIdx >= state.gridSize.rows) return;
            row.forEach((value, cIdx) => {
              if (cIdx >= state.gridSize.cols) return;
              const cellId = getCellId(cIdx, rIdx);
              nextCells[cellId] = {
                id: cellId,
                raw: value,
                value,
              };
            });
          });

          const newSheet: Sheet = {
            id: sheetId,
            name: sheetName,
            cells: nextCells,
            styles: {},
            merges: [],
            validations: {},
            dependentsMap: {},
            tables: {},
            activeCell: 'A1',
            selectionAnchor: 'A1',
            selectionRange: ['A1'],
            columnWidths: {},
            rowHeights: {},
          };

          newSheets.push(newSheet);
        });

        if (newSheets.length > 0) {
          syncWorkbookToHyperFormula(newSheets, { clearRemovedSheets: true, clearSheetContents: true });
          recalcFormulaValuesInSheets(newSheets);
          set({
            sheets: newSheets,
            activeSheetId: newSheets[0].id,
          });
        }
      },

      selectCell: (id, isShift = false) => {
        set((prev) => ({
          sheets: prev.sheets.map((sheet) => {
            if (sheet.id !== prev.activeSheetId) return sheet;

            let anchor = sheet.selectionAnchor;
            let active = sheet.activeCell;

            if (!isShift || !anchor) {
              anchor = id;
              active = id;
            }

            const newSelection = [id];

            return {
              ...sheet,
              activeCell: active,
              selectionAnchor: anchor,
              selectionRange: newSelection,
            };
          }),
        }));
      },

      selectRange: (_startId, _endId) => {
        // Placeholder for logic if needed
      },
    }),
    {
      limit: 50,
      partialize: (state) => ({ sheets: state.sheets }),
      equality: (a: any, b: any) => !hasWorkbookContentChanged(a?.sheets, b?.sheets),
      wrapTemporal: (store: any) => (set: any, get: any, api: any) => {
        const originalState = store(set, get, api);
        const syncRestoredState = () => {
          const storeState = useSheetStore.getState();
          const restored = storeState.sheets;
          const nextActiveId = resolveValidActiveSheetId(restored, storeState.activeSheetId);
          if (nextActiveId !== storeState.activeSheetId) {
            useSheetStore.setState({ activeSheetId: nextActiveId });
          }
          syncWorkbookToHyperFormula(restored, { clearRemovedSheets: true, clearSheetContents: true });
        };
        return {
          ...originalState,
          undo: (steps = 1) => {
            const numSteps = typeof steps === 'number' && !isNaN(steps) && steps > 0 ? Math.floor(steps) : 1;
            if (get().pastStates && get().pastStates.length > 0) {
              originalState.undo(numSteps);
              syncRestoredState();
            }
          },
          redo: (steps = 1) => {
            const numSteps = typeof steps === 'number' && !isNaN(steps) && steps > 0 ? Math.floor(steps) : 1;
            if (get().futureStates && get().futureStates.length > 0) {
              originalState.redo(numSteps);
              syncRestoredState();
            }
          },
        };
      },
    }
  )
);
