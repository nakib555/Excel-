
import { create } from 'zustand';
import { temporal } from 'zundo';
import { Sheet, GridSize, CellData } from '../../types';
import { getInitialSheets } from '../state/sheet.initial';
import { INITIAL_ROWS, INITIAL_COLS } from '../constants/grid.constants';
import { updateCellInHF, getCellValueFromHF, parseCellId, getCellId } from '../../utils';

export const WORKBOOK_STORAGE_KEY = 'lattice_workbook_v1';

const loadSavedWorkbook = (): { sheets: Sheet[]; activeSheetId: string } => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(WORKBOOK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.sheets) && parsed.sheets.length > 0) {
          const validActive = parsed.sheets.some((s: Sheet) => s.id === parsed.activeSheetId)
            ? parsed.activeSheetId
            : parsed.sheets[0].id;
          // Hydrate HyperFormula engine with restored cells
          parsed.sheets.forEach((sheet: Sheet) => {
            Object.values(sheet.cells || {}).forEach((cell: CellData) => {
              if (!cell.raw?.startsWith('=')) {
                updateCellInHF(cell.id, cell.raw || '', sheet.name);
              }
            });
            Object.values(sheet.cells || {}).forEach((cell: CellData) => {
              if (cell.raw?.startsWith('=')) {
                updateCellInHF(cell.id, cell.raw, sheet.name);
                cell.value = getCellValueFromHF(cell.id, sheet.name);
              }
            });
          });
          return { sheets: parsed.sheets, activeSheetId: validActive };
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

// Ensure stable store creation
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
      
      setZoom: (zoomArg) => set((state) => ({
        zoom: typeof zoomArg === 'function' ? zoomArg(state.zoom) : zoomArg
      })),

      setSheets: (sheetsArg) => set((state) => ({
        sheets: typeof sheetsArg === 'function' ? sheetsArg(state.sheets) : sheetsArg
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
          rowHeights: {}
        };
        set({
          sheets: [freshSheet],
          activeSheetId: freshSheet.id,
          gridSize: { rows: INITIAL_ROWS, cols: INITIAL_COLS },
          zoom: 1
        });
      },

      updateCell: (id, rawValue) => {
        const state = get();
        const activeSheet = state.sheets.find(s => s.id === state.activeSheetId);
        if (!activeSheet) return;

        // 1. Update HyperFormula
        updateCellInHF(id, rawValue, activeSheet.name);
        
        // 2. Calculate Value
        let calculatedValue = rawValue;
        if (rawValue.startsWith('=')) {
            calculatedValue = getCellValueFromHF(id, activeSheet.name);
        }

        // 3. Update Store
        set((prev) => ({
          sheets: prev.sheets.map((sheet) => {
            if (sheet.id !== prev.activeSheetId) return sheet;
            
            const nextCells = { ...sheet.cells };
            
            nextCells[id] = {
              ...(nextCells[id] || { id }),
              raw: rawValue,
              value: calculatedValue
            };

            // Re-evaluate simple dependencies
            Object.keys(nextCells).forEach(cid => {
                if(nextCells[cid].raw.startsWith('=')) {
                    nextCells[cid].value = getCellValueFromHF(cid, activeSheet.name);
                }
            });

            return { ...sheet, cells: nextCells };
          })
        }));
      },

      importCSV: (rows, startCellId, overwriteSheet) => {
        const state = get();
        const activeSheet = state.sheets.find(s => s.id === state.activeSheetId);
        if (!activeSheet) return;

        const startPos = parseCellId(startCellId) || { row: 0, col: 0 };
        const nextCells = overwriteSheet ? {} : { ...activeSheet.cells };

        // 1. Batch update HyperFormula and prepare cell state
        rows.forEach((row, rIdx) => {
          const targetRow = startPos.row + rIdx;
          if (targetRow >= state.gridSize.rows) return;

          row.forEach((value, cIdx) => {
            const targetCol = startPos.col + cIdx;
            if (targetCol >= state.gridSize.cols) return;

            const cellId = getCellId(targetCol, targetRow);
            
            // Update HyperFormula
            updateCellInHF(cellId, value, activeSheet.name);

            // Calculate Value
            let calculatedValue = value;
            if (value.startsWith('=')) {
                calculatedValue = getCellValueFromHF(cellId, activeSheet.name);
            }

            nextCells[cellId] = {
              ...(nextCells[cellId] || { id: cellId }),
              raw: value,
              value: calculatedValue
            };
          });
        });

        // 2. Re-evaluate simple dependencies
        Object.keys(nextCells).forEach(cid => {
            if (nextCells[cid].raw.startsWith('=')) {
                nextCells[cid].value = getCellValueFromHF(cid, activeSheet.name);
            }
        });

        // 3. Update Store
        set((prev) => ({
          sheets: prev.sheets.map((sheet) => {
            if (sheet.id !== prev.activeSheetId) return sheet;
            return { ...sheet, cells: nextCells };
          })
        }));
      },

      importWorkbook: (sheetsMap) => {
        const state = get();
        const newSheets: Sheet[] = [];

        Object.entries(sheetsMap).forEach(([sheetName, rows]) => {
          const sheetId = sheetName.toLowerCase().replace(/[^a-z0-9]/g, '_') || `sheet_${Date.now()}`;
          const nextCells: Record<string, CellData> = {};

          rows.forEach((row, rIdx) => {
            if (rIdx >= state.gridSize.rows) return;
            row.forEach((value, cIdx) => {
              if (cIdx >= state.gridSize.cols) return;
              const cellId = getCellId(cIdx, rIdx);

              // Update HyperFormula for this sheet context
              updateCellInHF(cellId, value, sheetName);

              // Calculate Value
              let calculatedValue = value;
              if (value.startsWith('=')) {
                  calculatedValue = getCellValueFromHF(cellId, sheetName);
              }

              nextCells[cellId] = {
                id: cellId,
                raw: value,
                value: calculatedValue
              };
            });
          });

          // Re-evaluate dependencies for this sheet
          Object.keys(nextCells).forEach(cid => {
              if (nextCells[cid].raw.startsWith('=')) {
                  nextCells[cid].value = getCellValueFromHF(cid, sheetName);
              }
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
            rowHeights: {}
          };

          newSheets.push(newSheet);
        });

        if (newSheets.length > 0) {
          set({
            sheets: newSheets,
            activeSheetId: newSheets[0].id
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
            
            let newSelection = [id];
            
            return {
                ...sheet,
                activeCell: active,
                selectionAnchor: anchor,
                selectionRange: newSelection
            };
          })
        }));
      },

      selectRange: (startId, endId) => {
         // Placeholder for logic if needed
      }
    }),
    {
      limit: 50,
      partialize: (state) => ({ sheets: state.sheets }),
      equality: (a: any, b: any) => a?.sheets === b?.sheets,
      wrapTemporal: (store: any) => (set: any, get: any, api: any) => {
        const originalState = store(set, get, api);
        return {
          ...originalState,
          undo: (steps = 1) => {
            const numSteps = typeof steps === 'number' && !isNaN(steps) && steps > 0 ? Math.floor(steps) : 1;
            if (get().pastStates && get().pastStates.length > 0) {
              originalState.undo(numSteps);
            }
          },
          redo: (steps = 1) => {
            const numSteps = typeof steps === 'number' && !isNaN(steps) && steps > 0 ? Math.floor(steps) : 1;
            if (get().futureStates && get().futureStates.length > 0) {
              originalState.redo(numSteps);
            }
          }
        };
      }
    }
  )
);
