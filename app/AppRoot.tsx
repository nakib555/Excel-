import React, { Suspense, useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { useStore } from 'zustand';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Clock, Eye, RotateCcw, X } from 'lucide-react';
import { MAX_ROWS, MAX_COLS } from './constants/grid.constants';
import {
  parseCellId,
  getCellId,
  getRange,
  generateCsv,
  downloadCsv,
  updateCellInHF,
  getCellValueFromHF,
  syncWorkbookToHyperFormula,
  exportToXlsx,
  formatCellRangeRef,
  isFormulaPointContext,
  applyPointedRangeToFormula,
  isSafeObjectKey,
  formatSelectionReference,
  getPostCommitFormulaNotice,
  autoCloseFormulaParens,
  checkIntersect,
  parseMergeRangeBounds,
  expandBoundsWithMerges,
  resolveMergeMasterId,
  isCellLockedOnProtectedSheet,
  isFormulaHiddenOnProtectedSheet,
  cn,
  clampZoom,
  FormulaPointSession,
  NAMED_RANGES_STORAGE_KEY,
  sanitizeNamedRanges,
  syncNamedRangesToHF,
  traceFormulaPrecedents,
  traceFormulaDependents,
  explainFormulaError,
  loadStoredScenarios,
  saveStoredScenarios
} from '../utils';
import { ApplyStyleOptions, CellData, CellStyle, NamedRange, Revision, ScenarioSnapshot, Sheet, WatchEntry } from '../types';

// State Management
import { useSheetStore, WORKBOOK_STORAGE_KEY } from './store/useSheetStore';

// Hooks
import { useActiveSheet } from './hooks/useActiveSheet';
import { useSelectionStats } from './hooks/useSelectionStats';
import { useDialogState } from './dialogs/dialog.state';
import { useCellHandlers } from './handlers/cell.handlers';
import { useStyleHandlers } from './handlers/style.handlers';
import { useTableHandlers } from './handlers/table.handlers';
import { useClipboardHandlers } from './handlers/clipboard.handlers';
import { useNavigationHandlers } from './handlers/navigation.handlers';
import { useResizeHandlers } from './handlers/resize.handlers';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useWorkspaceFeedback } from '../components/ui/WorkspaceFeedback';

// Components
import {
  ToolbarSkeleton,
  FormulaBarSkeleton,
  GridSkeleton,
  SheetTabsSkeleton,
  StatusBarSkeleton
} from '../components/Skeletons';

import Toolbar from '../components/Toolbar';
import FormulaBar, { FormulaBarLiveEdit } from '../components/FormulaBar';
import Grid from '../components/Grid';
import SheetTabs from '../components/SheetTabs';
import StatusBar from '../components/StatusBar';
import { MobileTopNav } from '../components/MobileBottomBar';
import MobileCellEditorSheet, { MobileLiveEdit } from '../components/MobileCellEditorSheet';
import MobileToolsDrawer, { MobileDrawerTab } from '../components/MobileToolsDrawer';

import AIAssistant from '../components/AIAssistant';
import MobileResizeTool from '../components/MobileResizeTool';
import FormatCellsDialog from '../components/dialogs/FormatCellsDialog';
import FindReplaceDialog from '../components/dialogs/FindReplaceDialog';
import MergeStylesDialog from '../components/dialogs/MergeStylesDialog';
import CreateTableDialog from '../components/dialogs/CreateTableDialog';
import DataValidationDialog from '../components/dialogs/DataValidationDialog';
import CommentDialog from '../components/dialogs/CommentDialog';
import HistorySidebar from '../components/HistorySidebar';
import GridContextMenu from '../components/menus/GridContextMenu';
import KeyboardShortcutsDialog from '../components/dialogs/KeyboardShortcutsDialog';
import CSVImportDialog from '../components/dialogs/CSVImportDialog';
import NameManagerDialog from '../components/dialogs/NameManagerDialog';
import EvaluateFormulaDialog from '../components/dialogs/EvaluateFormulaDialog';
import GoalSeekDialog from '../components/dialogs/GoalSeekDialog';
import ScenarioSnapshotsDialog from '../components/dialogs/ScenarioSnapshotsDialog';
import WatchWindowPanel from '../components/WatchWindowPanel';
import ConditionalFormatDialog from '../components/dialogs/ConditionalFormatDialog';
import PivotBuilderDialog from '../components/dialogs/PivotBuilderDialog';
import SubtotalDialog from '../components/dialogs/SubtotalDialog';
import TextToColumnsDialog from '../components/dialogs/TextToColumnsDialog';

const REVISIONS_STORAGE_KEY = 'lattice_revisions_v1';
const AUTOSAVE_STORAGE_KEY = 'lattice_autosave_v1';
const WORKBOOK_PROTECTED_STORAGE_KEY = 'lattice_workbook_protected_v1';
const WATCH_WINDOW_STORAGE_KEY = 'lattice_watch_window_v1';

const loadStoredWatchEntries = (): WatchEntry[] => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(WATCH_WINDOW_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is WatchEntry =>
          Boolean(
            item &&
              typeof item.id === 'string' &&
              typeof item.sheetId === 'string' &&
              typeof item.cellId === 'string' &&
              Boolean(parseCellId(item.cellId))
          )
      );
    }
  } catch {
    return [];
  }
  return [];
};

const loadStoredNamedRanges = (): NamedRange[] => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(NAMED_RANGES_STORAGE_KEY);
      if (raw) return sanitizeNamedRanges(JSON.parse(raw));
    }
  } catch (err) {
    console.warn('Failed to load named ranges:', err);
  }
  return [];
};

const loadWorkbookProtectedSetting = (): boolean => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(WORKBOOK_PROTECTED_STORAGE_KEY) === 'true';
    }
  } catch {
    return false;
  }
  return false;
};

const loadStoredRevisions = (): Revision[] => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(REVISIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch (err) {
    console.warn('Failed to load revisions:', err);
  }
  return [];
};

const loadAutoSaveSetting = (): boolean => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const val = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
      return val === null ? true : val === 'true';
    }
  } catch {
    return true;
  }
  return true;
};

const syncSheetsToHyperFormula = (sheetList: Sheet[]) => {
  syncWorkbookToHyperFormula(sheetList, { clearRemovedSheets: true, clearSheetContents: true });
};

export const AppRoot: React.FC = () => {
  const { notify, openConfirm, openPrompt } = useWorkspaceFeedback();

  // Async Promise bridges over WorkspaceFeedback modals
  const confirmAsync = useCallback(
    (opts: { title: string; message: string; confirmLabel?: string; destructive?: boolean }) =>
      new Promise<boolean>((resolve) => {
        openConfirm({
          title: opts.title,
          description: opts.message,
          confirmLabel: opts.confirmLabel,
          danger: opts.destructive,
          onConfirm: () => resolve(true),
          onCancel: () => resolve(false)
        });
      }),
    [openConfirm]
  );

  const promptAsync = useCallback(
    (opts: { title: string; label?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string }) =>
      new Promise<string | null>((resolve) => {
        openPrompt({
          title: opts.title,
          description: opts.label,
          defaultValue: opts.defaultValue,
          placeholder: opts.placeholder,
          confirmLabel: opts.confirmLabel,
          onConfirm: (val) => resolve(val),
          onCancel: () => resolve(null)
        });
      }),
    [openPrompt]
  );

  // 1. Core State from Zustand
  const {
    sheets,
    setSheets,
    activeSheetId,
    setActiveSheetId,
    gridSize,
    setGridSize,
    zoom,
    setZoom,
    updateCell,
    importCSV,
    importWorkbook,
    resetWorkbook
  } = useSheetStore();

  const [gridContextMenu, setGridContextMenu] = useState<{ x: number; y: number; cellId: string; open: boolean } | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showImportCSV, setShowImportCSV] = useState(false);
  const [showGridlines, setShowGridlines] = useState(true);
  const [showFormulas, setShowFormulas] = useState(false);
  const [freezeHeaderRow, setFreezeHeaderRow] = useState(false);
  const [isAutoSave, setIsAutoSave] = useState<boolean>(loadAutoSaveSetting);
  const [isWorkbookProtected, setIsWorkbookProtected] = useState<boolean>(loadWorkbookProtectedSetting);
  const [saveStatusText, setSaveStatusText] = useState<string>('Saved');
  const [revisions, setRevisions] = useState<Revision[]>(loadStoredRevisions);
  const [previewRevisionId, setPreviewRevisionId] = useState<string | null>(null);
  const prePreviewSheetIdRef = useRef<string | null>(null);
  const [previewActiveSheetId, setPreviewActiveSheetId] = useState<string | null>(null);
  const [previewSelectionMap, setPreviewSelectionMap] = useState<
    Record<string, { activeCell: string | null; selectionAnchor: string | null; selectionRange: string[] }>
  >({});
  const [formatPainterStyle, setFormatPainterStyle] = useState<CellStyle | null>(null);
  const [showMobileEditor, setShowMobileEditor] = useState(false);
  const [mobileEditorInitialView, setMobileEditorInitialView] = useState<'edit' | 'functions'>('edit');
  const [mobileDrawerState, setMobileDrawerState] = useState<{ open: boolean; tab: MobileDrawerTab }>({
    open: false,
    tab: 'format'
  });
  const [formulaSession, setFormulaSession] = useState<FormulaPointSession | null>(null);
  const formulaSessionRef = useRef<FormulaPointSession | null>(null);
  const pointDragSpanRef = useRef<{ sessionKey: string; tokenStart: number; tokenEnd: number } | null>(null);

  const [gridLiveEdit, setGridLiveEdit] = useState<FormulaBarLiveEdit | null>(null);
  const [formulaBarLiveEdit, setFormulaBarLiveEdit] = useState<FormulaBarLiveEdit | null>(null);
  const [mobileLiveEdit, setMobileLiveEdit] = useState<MobileLiveEdit | null>(null);
  const [guardPulseCount, setGuardPulseCount] = useState(0);
  const lastGuardNotifyRef = useRef<number>(0);
  const [namedRanges, setNamedRanges] = useState<NamedRange[]>(loadStoredNamedRanges);
  const [functionMenuSignal, setFunctionMenuSignal] = useState(0);
  const [auditHighlight, setAuditHighlight] = useState<{
    originId: string;
    precedentCells: Set<string>;
    precedentRanges: Array<{ startCol: number; startRow: number; endCol: number; endRow: number }>;
    dependentCells: Set<string>;
  } | null>(null);
  const [watchEntries, setWatchEntries] = useState<WatchEntry[]>(loadStoredWatchEntries);
  const [scenarios, setScenarios] = useState<ScenarioSnapshot[]>(loadStoredScenarios);

  // Zundo Undo/Redo - Reactive
  const temporal = useStore((useSheetStore as any).temporal) as any;
  const { undo, redo, pastStates = [], futureStates = [] } = temporal || {};

  const canUndo = !previewRevisionId && (pastStates?.length || 0) > 0;
  const canRedo = !previewRevisionId && (futureStates?.length || 0) > 0;

  const handleUndo = useCallback(() => {
    if (previewRevisionId) {
      notify('Exit snapshot preview mode to undo changes.', 'warning');
      return;
    }
    if ((pastStates?.length || 0) > 0 && typeof undo === 'function') {
      undo();
    }
  }, [previewRevisionId, pastStates, undo, notify]);

  const handleRedo = useCallback(() => {
    if (previewRevisionId) {
      notify('Exit snapshot preview mode to redo changes.', 'warning');
      return;
    }
    if ((futureStates?.length || 0) > 0 && typeof redo === 'function') {
      redo();
    }
  }, [previewRevisionId, futureStates, redo, notify]);

  // Support Revision Preview without mutating live workbook sheets or activeSheetId
  const previewRevision = useMemo(
    () => (previewRevisionId ? revisions.find((r) => r.id === previewRevisionId) || null : null),
    [previewRevisionId, revisions]
  );

  const displayedSheets = useMemo(() => {
    if (!previewRevision) return sheets;
    return previewRevision.data.map((sheet) => {
      const override = previewSelectionMap[sheet.id];
      return override
        ? {
            ...sheet,
            activeCell: override.activeCell,
            selectionAnchor: override.selectionAnchor,
            selectionRange: override.selectionRange,
          }
        : sheet;
    });
  }, [previewRevision, sheets, previewSelectionMap]);

  const effectiveActiveSheetId = useMemo(() => {
    if (!previewRevision) return activeSheetId;
    const candidateId = previewActiveSheetId || activeSheetId;
    if (displayedSheets.some((s) => s.id === candidateId)) return candidateId;
    return displayedSheets[0]?.id || activeSheetId;
  }, [previewRevision, previewActiveSheetId, activeSheetId, displayedSheets]);

  const handlePreviewRevision = useCallback(
    (nextId: string | null) => {
      if (!nextId) {
        const restoreId = prePreviewSheetIdRef.current;
        prePreviewSheetIdRef.current = null;
        setPreviewRevisionId(null);
        setPreviewActiveSheetId(null);
        setPreviewSelectionMap({});
        if (restoreId && sheets.some((s) => s.id === restoreId)) {
          setActiveSheetId(restoreId);
        }
        return;
      }

      const targetRev = revisions.find((r) => r.id === nextId);
      if (!targetRev) return;

      if (!previewRevisionId) {
        prePreviewSheetIdRef.current = activeSheetId;
      }
      const baseSheetId = prePreviewSheetIdRef.current || activeSheetId;
      const matchingSheet =
        targetRev.data.find((s) => s.id === baseSheetId) ||
        targetRev.data.find((s) => s.id === previewActiveSheetId) ||
        targetRev.data[0];

      setPreviewRevisionId(nextId);
      setPreviewActiveSheetId(matchingSheet?.id || null);
      setPreviewSelectionMap({});
    },
    [sheets, setActiveSheetId, revisions, previewRevisionId, activeSheetId, previewActiveSheetId]
  );

  // 2. Active Sheet Data
  const {
    activeSheet,
    cells,
    styles,
    merges,
    validations,
    activeCell,
    selectionRange,
    columnWidths,
    rowHeights,
    hiddenRows,
    columnFilters,
    sparklines,
    charts,
    conditionalFormats,
    activeStyle,
    activeTable,
    isProtected
  } = useActiveSheet(displayedSheets, effectiveActiveSheetId);

  const effectiveSetActiveSheetId = useCallback(
    (nextSheetId: string) => {
      if (previewRevision) {
        setPreviewActiveSheetId(nextSheetId);
        return;
      }
      setActiveSheetId(nextSheetId);
    },
    [previewRevision, setActiveSheetId]
  );

  const activeSheetRef = useRef(activeSheet);
  activeSheetRef.current = activeSheet;

  // 3. UI/Dialog State
  const dialogs = useDialogState();

  // 4. Handlers
  const cellHandlers = useCellHandlers({
    sheets: displayedSheets,
    setSheets,
    activeSheetId: effectiveActiveSheetId,
    activeSheetName: activeSheet.name,
    validations,
    activeCell,
    selectionRange,
    cells,
    setActiveSheetId: effectiveSetActiveSheetId,
    gridSize,
    isWorkbookProtected,
    onNotify: notify,
    onConfirm: confirmAsync,
    onPrompt: promptAsync,
    onOpenCFDialog: (mode, ruleType) =>
      dialogs.setCfDialogState({ open: true, mode, initialRuleType: ruleType })
  });

  const handleEffectiveCellClick = useCallback(
    (id: string, isShift: boolean) => {
      if (!previewRevisionId) {
        cellHandlers.handleCellClick(id, isShift);
        return;
      }
      const sheet = activeSheetRef.current;
      if (!sheet) return;
      const sheetMerges = sheet.merges || [];
      const targetMaster = resolveMergeMasterId(id, sheetMerges);
      setPreviewSelectionMap((prev) => {
        const current = prev[sheet.id];
        const prevAnchor = current ? current.selectionAnchor : sheet.selectionAnchor;
        const prevActive = current ? current.activeCell : sheet.activeCell;
        const anchor = !isShift || !prevAnchor ? targetMaster : prevAnchor;
        const active = !isShift || !prevAnchor ? targetMaster : resolveMergeMasterId(prevActive || targetMaster, sheetMerges);
        const pAnchor = parseCellId(anchor);
        const pTarget = parseCellId(targetMaster);
        let nextRange = [targetMaster];
        if (pAnchor && pTarget) {
          const startBounds = isShift ? pAnchor : pTarget;
          const expanded = expandBoundsWithMerges(
            Math.min(startBounds.col, pTarget.col),
            Math.max(startBounds.col, pTarget.col),
            Math.min(startBounds.row, pTarget.row),
            Math.max(startBounds.row, pTarget.row),
            sheetMerges
          );
          nextRange = getRange(
            getCellId(expanded.minCol, expanded.minRow),
            getCellId(expanded.maxCol, expanded.maxRow)
          );
        }
        return {
          ...prev,
          [sheet.id]: {
            activeCell: active,
            selectionAnchor: anchor,
            selectionRange: nextRange,
          },
        };
      });
    },
    [cellHandlers, previewRevisionId]
  );

  const handleEffectiveSelectionDrag = useCallback(
    (startId: string, endId: string) => {
      if (!previewRevisionId) {
        cellHandlers.handleSelectionDrag(startId, endId);
        return;
      }
      const sheet = activeSheetRef.current;
      if (!sheet) return;
      const sheetMerges = sheet.merges || [];
      const startMaster = resolveMergeMasterId(startId, sheetMerges);
      const pStart = parseCellId(startMaster);
      const pEnd = parseCellId(endId);
      let nextRange: string[];
      if (!pStart || !pEnd) {
        nextRange = getRange(startId, endId);
      } else {
        const expanded = expandBoundsWithMerges(
          Math.min(pStart.col, pEnd.col),
          Math.max(pStart.col, pEnd.col),
          Math.min(pStart.row, pEnd.row),
          Math.max(pStart.row, pEnd.row),
          sheetMerges
        );
        nextRange = getRange(
          getCellId(expanded.minCol, expanded.minRow),
          getCellId(expanded.maxCol, expanded.maxRow)
        );
      }
      setPreviewSelectionMap((prev) => ({
        ...prev,
        [sheet.id]: {
          activeCell: startMaster,
          selectionAnchor: startMaster,
          selectionRange: nextRange,
        },
      }));
    },
    [cellHandlers, previewRevisionId]
  );

  const handleEffectiveCycleActiveCell = useCallback(
    (nextActiveId: string) => {
      if (!previewRevisionId) {
        cellHandlers.handleCycleActiveCell(nextActiveId);
        return;
      }
      const sheet = activeSheetRef.current;
      if (!sheet) return;
      const resolved = resolveMergeMasterId(nextActiveId, sheet.merges || []);
      setPreviewSelectionMap((prev) => {
        const current = prev[sheet.id];
        return {
          ...prev,
          [sheet.id]: {
            activeCell: resolved,
            selectionAnchor: current ? current.selectionAnchor : sheet.selectionAnchor ?? resolved,
            selectionRange: current ? current.selectionRange : sheet.selectionRange || [resolved],
          },
        };
      });
    },
    [cellHandlers, previewRevisionId]
  );

  const styleHandlers = useStyleHandlers({ setSheets, activeSheetId, onNotify: notify });

  const tableHandlers = useTableHandlers({
    setSheets,
    activeSheetId,
    setCreateTableState: dialogs.setCreateTableState,
    selectionRange,
    createTableState: dialogs.createTableState
  });

  const clipboardHandlers = useClipboardHandlers({
    setSheets,
    activeSheetId: effectiveActiveSheetId,
    activeSheetName: activeSheet.name,
    activeCell,
    selectionRange,
    cells,
    gridSize,
    onNotify: notify
  });

  const navigationHandlers = useNavigationHandlers({
    activeCell,
    selectionAnchor: activeSheet.selectionAnchor,
    selectionRange,
    cells,
    merges,
    gridSize,
    namedRanges,
    activeSheetId: effectiveActiveSheetId,
    sheets: displayedSheets,
    onSwitchSheet: effectiveSetActiveSheetId,
    handleCellClick: handleEffectiveCellClick,
    handleSelectionDrag: handleEffectiveSelectionDrag,
    handleCycleActiveCell: handleEffectiveCycleActiveCell,
    setGridSize,
    onNotify: notify
  });

  const resizeHandlers = useResizeHandlers({
    setSheets,
    activeSheetId,
    activeSheet,
    activeCell,
    showFormulas,
    onPrompt: promptAsync
  });

  const activeLiveEdit = useMemo<FormulaBarLiveEdit | null>(() => {
    if (gridLiveEdit) return gridLiveEdit;
    if (showMobileEditor && mobileLiveEdit && (mobileLiveEdit.isDirty || Boolean(formulaSession?.isPickingOnGrid))) {
      return mobileLiveEdit;
    }
    if (
      formulaBarLiveEdit &&
      (formulaBarLiveEdit.isDirty ||
        (formulaSession?.source === 'formulabar' &&
          isFormulaPointContext(formulaSession.draft, formulaSession.cursor).canPoint))
    ) {
      return formulaBarLiveEdit;
    }
    return null;
  }, [gridLiveEdit, showMobileEditor, mobileLiveEdit, formulaBarLiveEdit, formulaSession]);

  const isAnyDialogOpen = Boolean(
    showShortcuts ||
      showImportCSV ||
      dialogs.showAI ||
      dialogs.showHistory ||
      dialogs.showFormatCells ||
      dialogs.findReplaceState.open ||
      dialogs.showMergeStyles ||
      dialogs.createTableState.isOpen ||
      dialogs.dataValidationState.isOpen ||
      dialogs.commentDialogState.isOpen ||
      dialogs.showNameManager ||
      dialogs.showEvaluateFormula ||
      dialogs.showGoalSeek ||
      dialogs.showScenarios ||
      dialogs.cfDialogState.open ||
      dialogs.showPivotBuilder ||
      dialogs.showSubtotalDialog ||
      dialogs.showTextToColumns ||
      dialogs.showMobileResize ||
      Boolean(gridContextMenu?.open) ||
      mobileDrawerState.open
  );

  const activeLiveEditRef = useRef<FormulaBarLiveEdit | null>(null);
  const activeCellRef = useRef<string | null>(null);
  const previewRevisionIdRef = useRef<string | null>(null);
  useEffect(() => {
    activeLiveEditRef.current = activeLiveEdit;
    activeCellRef.current = activeCell;
    previewRevisionIdRef.current = previewRevisionId;
  }, [activeLiveEdit, activeCell, previewRevisionId]);

  const triggerLiveEditWarning = useCallback(
    (edit?: FormulaBarLiveEdit | null) => {
      const current = edit || activeLiveEditRef.current;
      setGuardPulseCount((c) => c + 1);
      const now = Date.now();
      if (now - lastGuardNotifyRef.current < 1200) return;
      lastGuardNotifyRef.current = now;
      const cellLabel = current?.cellId || activeCellRef.current || 'the active cell';
      if (current?.source === 'mobile') {
        notify(`Finish or cancel your edit in ${cellLabel} (tap Done or ✕) first.`, 'warning');
      } else {
        notify(`Finish editing ${cellLabel} (press Enter or Esc) before using other tools.`, 'warning');
      }
    },
    [notify]
  );

  const guardAction = useCallback(
    <T extends any[]>(fn: (...args: T) => void) =>
      (...args: T) => {
        const live = activeLiveEditRef.current;
        if (live || formulaSessionRef.current?.isPickingOnGrid) {
          triggerLiveEditWarning(live);
          return;
        }
        fn(...args);
      },
    [triggerLiveEditWarning]
  );

  const guardMutation = useCallback(
    <T extends any[]>(fn: (...args: T) => void, actionLabel = 'modify the workbook') =>
      (...args: T) => {
        const live = activeLiveEditRef.current;
        if (live || formulaSessionRef.current?.isPickingOnGrid) {
          triggerLiveEditWarning(live);
          return;
        }
        if (previewRevisionIdRef.current) {
          notify(`Exit snapshot preview mode to ${actionLabel}.`, 'warning');
          return;
        }
        fn(...args);
      },
    [triggerLiveEditWarning, notify]
  );

  const guardMobileEditorMutation = useCallback(
    <T extends any[]>(fn: (...args: T) => void, actionLabel = 'modify the workbook') =>
      (...args: T) => {
        const live = activeLiveEditRef.current;
        if (live && live.source !== 'mobile') {
          triggerLiveEditWarning(live);
          return;
        }
        if (previewRevisionIdRef.current) {
          notify(`Exit snapshot preview mode to ${actionLabel}.`, 'warning');
          return;
        }
        fn(...args);
      },
    [triggerLiveEditWarning, notify]
  );

  // 5. Derived Stats
  const selectionStats = useSelectionStats(selectionRange, cells);
  const activeSelectionRef = useMemo(
    () => formatSelectionReference(selectionRange, activeCell),
    [selectionRange, activeCell]
  );

  const selectionMergeMeta = useMemo(() => {
    if (!selectionRange || selectionRange.length === 0) {
      return { count: 0, hasMerged: false, isExactSingleMerge: false };
    }
    let minCol = Infinity;
    let maxCol = -Infinity;
    let minRow = Infinity;
    let maxRow = -Infinity;
    for (const id of selectionRange) {
      const p = parseCellId(id);
      if (p) {
        if (p.col < minCol) minCol = p.col;
        if (p.col > maxCol) maxCol = p.col;
        if (p.row < minRow) minRow = p.row;
        if (p.row > maxRow) maxRow = p.row;
      }
    }
    if (!Number.isFinite(minCol)) {
      return { count: selectionRange.length, hasMerged: false, isExactSingleMerge: false };
    }
    const rangeRef = `${getCellId(minCol, minRow)}:${getCellId(maxCol, maxRow)}`;
    const hasMerged = merges.some((m) => checkIntersect(m, rangeRef));
    const isExactSingleMerge = merges.some((m) => {
      const b = parseMergeRangeBounds(m);
      return Boolean(b && b.minCol === minCol && b.maxCol === maxCol && b.minRow === minRow && b.maxRow === maxRow);
    });
    return { count: selectionRange.length, hasMerged, isExactSingleMerge };
  }, [selectionRange, merges]);

  // 6. Keyboard Shortcuts
  useKeyboardShortcuts({
    selectionRange,
    activeCell,
    cells,
    onCellChange: guardMutation(cellHandlers.handleCellChange, 'edit cells'),
    onNavigate: navigationHandlers.handleNavigate,
    onEnterOrTabNavigate: navigationHandlers.handleEnterOrTabNavigate,
    onJumpToEdge: navigationHandlers.handleJumpToEdge,
    onJumpHome: navigationHandlers.handleJumpHome,
    onJumpCtrlHome: navigationHandlers.handleJumpCtrlHome,
    onJumpCtrlEnd: navigationHandlers.handleJumpCtrlEnd,
    onSmartSelectAll: () => navigationHandlers.handleSmartSelectAll(cellHandlers.handleSelectAll),
    onSelectColumns: navigationHandlers.handleSelectColumns,
    onSelectRows: navigationHandlers.handleSelectRows,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onCopy: clipboardHandlers.handleCopy,
    onCut: guardMutation(clipboardHandlers.handleCut, 'cut cells'),
    onPaste: guardMutation(clipboardHandlers.handlePaste, 'paste cells'),
    onOpenShortcuts: () => setShowShortcuts(true),
    onFindReplace: (mode) => dialogs.setFindReplaceState({ open: true, mode }),
    onOpenFormatDialog: () => dialogs.handleOpenFormatDialog(),
    onToggleStyle: guardMutation(styleHandlers.handleStyleChange, 'format cells'),
    onFillDirection: guardMutation(cellHandlers.handleDirectionalFill, 'fill cells'),
    onToggleShowFormulas: () => setShowFormulas((prev) => !prev),
    onToggleFilter: guardMutation(cellHandlers.handleToggleFilter, 'toggle filters'),
    onOpenNameManager: () => {
      dialogs.setNameManagerCreateMode(false);
      dialogs.setShowNameManager(true);
    },
    onRecalculateWorkbook: cellHandlers.handleRecalculateWorkbook,
    onFlashFill: guardMutation(cellHandlers.handleFlashFill, 'flash fill cells'),
    isLiveEditing: Boolean(activeLiveEdit),
    isModalOpen: isAnyDialogOpen,
    onBlockedWhileEditing: () => triggerLiveEditWarning()
  });

  // Persist Watch Window entries and prune references to deleted sheets
  useEffect(() => {
    const validSheetIds = new Set(sheets.map((s) => s.id));
    setWatchEntries((prev) => {
      const filtered = prev.filter((e) => validSheetIds.has(e.sheetId));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [sheets]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WATCH_WINDOW_STORAGE_KEY, JSON.stringify(watchEntries));
    } catch {
      // ignore storage errors
    }
  }, [watchEntries]);

  useEffect(() => {
    const validSheetIds = new Set(sheets.map((s) => s.id));
    setScenarios((prev) => {
      const filtered = prev.filter((s) => validSheetIds.has(s.sheetId));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [sheets]);

  useEffect(() => {
    saveStoredScenarios(scenarios);
  }, [scenarios]);

  const handleSaveScenario = useCallback((snapshot: ScenarioSnapshot) => {
    setScenarios((prev) => {
      const idx = prev.findIndex((s) => s.id === snapshot.id);
      if (idx >= 0) {
        const next = prev.slice();
        next[idx] = snapshot;
        return next;
      }
      return [...prev, snapshot];
    });
    notify(`Saved scenario "${snapshot.name}".`, 'success');
  }, [notify]);

  const handleDeleteScenario = useCallback((id: string) => {
    setScenarios((prev) => prev.filter((s) => s.id !== id));
    notify('Deleted scenario snapshot.', 'info');
  }, [notify]);

  const activeSheetScenariosCount = useMemo(
    () => scenarios.filter((s) => s.sheetId === activeSheet.id).length,
    [scenarios, activeSheet.id]
  );

  // Persist & synchronize Named Ranges / Named Lambdas with HyperFormula
  useEffect(() => {
    try {
      window.localStorage.setItem(NAMED_RANGES_STORAGE_KEY, JSON.stringify(namedRanges));
    } catch (err) {
      console.warn('Failed to store named ranges:', err);
    }
    syncNamedRangesToHF(namedRanges, displayedSheets);
  }, [namedRanges, displayedSheets]);

  // Clear formula audit highlights when switching active sheet
  useEffect(() => {
    setAuditHighlight(null);
  }, [effectiveActiveSheetId]);

  // Synchronize HyperFormula whenever live sheets change
  useEffect(() => {
    let lastSheetsString = JSON.stringify(sheets);

    const unsubscribe = useSheetStore.subscribe((state) => {
      if (!state || !state.sheets) return;
      const currentSheetsString = JSON.stringify(state.sheets);
      if (currentSheetsString === lastSheetsString) return;
      lastSheetsString = currentSheetsString;

      syncNamedRangesToHF(namedRanges, state.sheets);
      syncSheetsToHyperFormula(state.sheets);
    });

    return () => unsubscribe();
  }, [sheets, namedRanges]);

  // Persist workbook locally (debounced when AutoSave is enabled)
  useEffect(() => {
    if (!isAutoSave) return;
    setSaveStatusText('Saving...');
    const timer = setTimeout(() => {
      try {
        window.localStorage.setItem(WORKBOOK_STORAGE_KEY, JSON.stringify({ sheets, activeSheetId }));
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setSaveStatusText(`Saved ${timeStr}`);
      } catch (err) {
        console.warn('Auto-save failed:', err);
        setSaveStatusText('Local');
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [sheets, activeSheetId, isAutoSave]);

  // Persist revisions list
  useEffect(() => {
    try {
      window.localStorage.setItem(REVISIONS_STORAGE_KEY, JSON.stringify(revisions));
    } catch (err) {
      console.warn('Failed to store revisions:', err);
    }
  }, [revisions]);

  // Revision actions
  const createRevision = useCallback(
    (name: string, source: 'Manual' | 'Auto' = 'Manual') => {
      const snapshot: Revision = {
        id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim() || `Snapshot ${revisions.length + 1}`,
        timestamp: Date.now(),
        data: JSON.parse(JSON.stringify(sheets)),
        source
      };
      setRevisions((prev) => [snapshot, ...prev].slice(0, 25));
      notify(`Snapshot "${snapshot.name}" saved.`, 'success');
    },
    [sheets, revisions.length, notify]
  );

  const restoreRevision = useCallback(
    async (id: string) => {
      const rev = revisions.find((r) => r.id === id);
      if (!rev) return;
      const confirmed = await confirmAsync({
        title: `Restore "${rev.name}"?`,
        message: 'Your current workbook state will be replaced by this saved snapshot.',
        confirmLabel: 'Restore Version'
      });
      if (!confirmed) return;

      const cloned: Sheet[] = JSON.parse(JSON.stringify(rev.data));
      syncWorkbookToHyperFormula(cloned, { clearRemovedSheets: true, clearSheetContents: true });
      const recalculated = cloned.map((sheet) => {
        const nextCells: Record<string, CellData> = { ...(sheet.cells || {}) };
        Object.keys(nextCells).forEach((cid) => {
          const c = nextCells[cid];
          if (c?.raw?.startsWith('=')) {
            nextCells[cid] = { ...c, value: getCellValueFromHF(cid, sheet.name) };
          }
        });
        return { ...sheet, cells: nextCells };
      });
      setSheets(recalculated);
      if (recalculated.length > 0 && !recalculated.some((s) => s.id === activeSheetId)) {
        setActiveSheetId(recalculated[0].id);
      }
      prePreviewSheetIdRef.current = null;
      setPreviewRevisionId(null);
      setPreviewActiveSheetId(null);
      setPreviewSelectionMap({});
      notify(`Restored "${rev.name}".`, 'success');
    },
    [revisions, confirmAsync, setSheets, activeSheetId, setActiveSheetId, notify]
  );

  const deleteRevision = useCallback(
    (id: string) => {
      setRevisions((prev) => prev.filter((r) => r.id !== id));
      if (previewRevisionId === id) {
        handlePreviewRevision(null);
      }
      notify('Snapshot deleted.', 'info');
    },
    [previewRevisionId, handlePreviewRevision, notify]
  );

  // 7. Aux Handlers
  const handleExpandGrid = useCallback(
    (d: 'row' | 'col') =>
      setGridSize({
        ...gridSize,
        rows: d === 'row' ? Math.min(gridSize.rows + 300, MAX_ROWS) : gridSize.rows,
        cols: d === 'col' ? Math.min(gridSize.cols + 100, MAX_COLS) : gridSize.cols
      }),
    [setGridSize, gridSize]
  );

  const handleZoomWheel = useCallback((d: number) => setZoom((p) => clampZoom(p + d)), [setZoom]);

  const handleFormulaSessionChange = useCallback((next: FormulaPointSession | null) => {
    formulaSessionRef.current = next;
    pointDragSpanRef.current = null;
    setFormulaSession(next);
  }, []);

  const handleFormulaPointRange = useCallback(
    (startId: string, endId: string, isFinal: boolean, options?: { multi?: boolean }) => {
      const session = formulaSessionRef.current;
      if (!session || !session.draft.startsWith('=')) return;

      const sessionKey = `${session.source}:${session.cellId}`;
      const rangeRef = formatCellRangeRef(startId, endId);

      let replaceStart: number;
      let replaceEnd: number;
      let prefixText = '';

      if (pointDragSpanRef.current && pointDragSpanRef.current.sessionKey === sessionKey) {
        replaceStart = pointDragSpanRef.current.tokenStart;
        replaceEnd = pointDragSpanRef.current.tokenEnd;
      } else {
        const effectivePickMode = options?.multi ? 'multi' : session.pickMode ?? 'replace';
        const ctx = isFormulaPointContext(session.draft, session.cursor, effectivePickMode);
        if (!ctx.canPoint) return;
        replaceStart = ctx.replaceStart;
        replaceEnd = ctx.replaceEnd;
        prefixText = ctx.prefixText || '';
      }

      const applied = applyPointedRangeToFormula(session.draft, replaceStart, replaceEnd, rangeRef, prefixText);
      const nextSession: FormulaPointSession = {
        ...session,
        draft: applied.nextFormula,
        cursor: applied.nextCursor,
        pointStart: applied.tokenStart,
        pointEnd: applied.tokenEnd
      };

      formulaSessionRef.current = nextSession;
      if (isFinal) {
        pointDragSpanRef.current = null;
      } else {
        pointDragSpanRef.current = {
          sessionKey,
          tokenStart: applied.tokenStart,
          tokenEnd: applied.tokenEnd
        };
      }
      setFormulaSession(nextSession);
    },
    []
  );

  // Clear stale formula session when activeCell changes
  useEffect(() => {
    const activeSession = formulaSessionRef.current;
    if (activeSession && activeSession.cellId !== activeCell) {
      formulaSessionRef.current = null;
      pointDragSpanRef.current = null;
      setFormulaSession(null);
    }
  }, [activeCell]);

  // Clear formula session on sheet switch
  useEffect(() => {
    formulaSessionRef.current = null;
    pointDragSpanRef.current = null;
    setFormulaSession(null);
  }, [effectiveActiveSheetId]);

  const commitCellWithDiagnostics = useCallback(
    (id: string, val: string): boolean => {
      if (previewRevisionId) {
        notify('Exit preview mode to edit cells.', 'warning');
        return false;
      }
      const accepted = cellHandlers.handleCellChange(id, val);
      if (!accepted) {
        return false;
      }
      const trimmed = val.trim();
      if (!trimmed) return true;
      const calcVal = trimmed.startsWith('=') ? getCellValueFromHF(id, activeSheet.name) : val;
      const notice = getPostCommitFormulaNotice(val, calcVal, id);
      if (notice) {
        notify(notice.message, notice.variant);
      }
      return true;
    },
    [previewRevisionId, cellHandlers, activeSheet.name, notify]
  );

  const handleFormulaChange = useCallback(
    (v: string) => {
      if (activeCell) return commitCellWithDiagnostics(activeCell, v);
      return true;
    },
    [activeCell, commitCellWithDiagnostics]
  );

  const handleGridCellChange = useCallback(
    (id: string, val: string): boolean => {
      return commitCellWithDiagnostics(id, val);
    },
    [commitCellWithDiagnostics]
  );

  // Format Painter click integration
  const handleToggleFormatPainter = useCallback(() => {
    if (formatPainterStyle) {
      setFormatPainterStyle(null);
      notify('Format Painter turned off.', 'info');
      return;
    }
    setFormatPainterStyle({ ...activeStyle });
    notify('Format copied — select a target cell to apply.', 'info');
  }, [formatPainterStyle, activeStyle, notify]);

  const handleGridCellClick = useCallback(
    (id: string, isShift: boolean) => {
      const live = activeLiveEditRef.current;
      if (
        live &&
        (live.source === 'mobile' || live.source === 'formulabar') &&
        !formulaSessionRef.current?.isPickingOnGrid
      ) {
        triggerLiveEditWarning(live);
        return;
      }
      handleEffectiveCellClick(id, isShift);
      if (formatPainterStyle && !isShift && !previewRevisionIdRef.current) {
        // Defer style application one microtask so activeSheet selection updates to clicked cell
        setTimeout(() => {
          styleHandlers.handleApplyFullStyle(formatPainterStyle);
          setFormatPainterStyle(null);
        }, 0);
      }
    },
    [triggerLiveEditWarning, handleEffectiveCellClick, formatPainterStyle, styleHandlers]
  );

  const handleHandoffToFormulaBar = useCallback(() => {
    const live = gridLiveEdit;
    if (!live || live.source !== 'grid') return;

    setFormulaBarLiveEdit({
      cellId: live.cellId,
      source: 'formulabar',
      draft: live.draft,
      initialValue: live.initialValue,
      isDirty: live.isDirty,
    });
    setGridLiveEdit(null);

    const activeSess = formulaSessionRef.current;
    if (activeSess && activeSess.cellId === live.cellId && activeSess.source === 'grid') {
      handleFormulaSessionChange({
        ...activeSess,
        source: 'formulabar',
        draft: live.draft,
      });
    }

    requestAnimationFrame(() => {
      const inputs = Array.from(document.querySelectorAll('[data-formulabar-input="true"]')) as Array<
        HTMLInputElement | HTMLTextAreaElement
      >;
      const target = inputs.find((el) => el.offsetParent !== null) || inputs[0];
      if (target && document.activeElement !== target) {
        target.focus();
      }
    });
  }, [gridLiveEdit, handleFormulaSessionChange]);

  const handleCommitExternalGridEdit = useCallback((): boolean => {
    const live = gridLiveEdit;
    if (!live || live.source !== 'grid') return true;
    const finalVal = live.draft.startsWith('=') ? autoCloseFormulaParens(live.draft) : live.draft;
    const accepted = commitCellWithDiagnostics(live.cellId, finalVal);
    if (!accepted) {
      setGuardPulseCount((c) => c + 1);
      return false;
    }
    setGridLiveEdit(null);
    handleFormulaSessionChange(null);
    requestAnimationFrame(() => {
      const gridEl = document.querySelector('[role="grid"]') as HTMLElement | null;
      gridEl?.focus({ preventScroll: true });
    });
    return true;
  }, [gridLiveEdit, commitCellWithDiagnostics, handleFormulaSessionChange]);

  const handleCancelExternalGridEdit = useCallback(() => {
    if (!gridLiveEdit || gridLiveEdit.source !== 'grid') return;
    setGridLiveEdit(null);
    handleFormulaSessionChange(null);
    requestAnimationFrame(() => {
      const gridEl = document.querySelector('[role="grid"]') as HTMLElement | null;
      gridEl?.focus({ preventScroll: true });
    });
  }, [gridLiveEdit, handleFormulaSessionChange]);

  // Force Center State for Search/Goto & Mobile Split Docking
  const [forceCenter, setForceCenter] = useState(false);

  // Keep shell height locked cleanly to visualViewport height when mobile virtual keyboard opens
  const [visualViewportHeight, setVisualViewportHeight] = useState<number | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    let rafId = 0;
    const updateHeight = () => {
      const isNarrow = window.innerWidth < 1024;
      const heightDiff = window.innerHeight - vv.height;
      if (isNarrow && heightDiff > 80) {
        setVisualViewportHeight(Math.round(vv.height));
        if (window.scrollY !== 0) window.scrollTo(0, 0);
      } else {
        setVisualViewportHeight(null);
      }
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
      });
    };
    updateHeight();
    vv.addEventListener('resize', updateHeight);
    vv.addEventListener('scroll', updateHeight);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', updateHeight);
      vv.removeEventListener('scroll', updateHeight);
    };
  }, []);

  // Re-sync grid dimensions whenever panels, history sidebar, preview banner, or virtual keyboard resize the workspace
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rafId = requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    const timerId = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 240);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
    };
  }, [
    showMobileEditor,
    mobileDrawerState.open,
    dialogs.showMobileResize,
    dialogs.showHistory,
    previewRevisionId,
    effectiveActiveSheetId,
    visualViewportHeight,
  ]);

  const openMobileEditorPanel = useCallback(
    (view: 'edit' | 'functions' = 'edit') => {
      const live = activeLiveEditRef.current;
      if (live && live.source !== 'mobile') {
        if (activeCell && live.cellId === activeCell) {
          setFormulaBarLiveEdit(null);
          setGridLiveEdit(null);
          const handoffEdit: MobileLiveEdit = {
            cellId: activeCell,
            source: 'mobile',
            draft: live.draft,
            initialValue: live.initialValue,
            isDirty: live.isDirty,
          };
          setMobileLiveEdit(handoffEdit);
          const sess = formulaSessionRef.current;
          if (view === 'functions' || live.draft.startsWith('=') || (sess && sess.cellId === activeCell)) {
            const nextDraft =
              view === 'functions' && !live.draft.startsWith('=') ? `=${live.draft}` : live.draft;
            handleFormulaSessionChange({
              cellId: activeCell,
              draft: nextDraft,
              cursor: sess?.cellId === activeCell ? Math.min(sess.cursor, nextDraft.length) : nextDraft.length,
              source: 'mobile',
              pickMode: sess?.pickMode,
            });
          }
        } else {
          triggerLiveEditWarning(live);
          return;
        }
      } else if (view === 'functions' && activeCell) {
        const existing =
          mobileLiveEdit && mobileLiveEdit.cellId === activeCell
            ? mobileLiveEdit.draft
            : cells[activeCell]?.raw || '';
        const draft = existing.startsWith('=') ? existing : `=${existing}`;
        handleFormulaSessionChange({
          cellId: activeCell,
          draft,
          cursor: draft.length,
          source: 'mobile',
        });
      }
      dialogs.setShowMobileResize(false);
      setMobileDrawerState((prev) => (prev.open ? { ...prev, open: false } : prev));
      setMobileEditorInitialView(view);
      setShowMobileEditor(true);
      setForceCenter(true);
    },
    [triggerLiveEditWarning, activeCell, mobileLiveEdit, cells, handleFormulaSessionChange, dialogs]
  );

  const toggleMobileToolsPanel = useCallback(
    (tab: MobileDrawerTab, allowToggleOff = true) => {
      const live = activeLiveEditRef.current;
      if (live) {
        triggerLiveEditWarning(live);
        return;
      }
      dialogs.setShowMobileResize(false);
      setShowMobileEditor(false);
      setMobileDrawerState((prev) => {
        if (allowToggleOff && prev.open && prev.tab === tab) {
          return { ...prev, open: false };
        }
        return { open: true, tab };
      });
      setForceCenter(true);
    },
    [triggerLiveEditWarning, dialogs]
  );

  const handleGridCellDoubleClick = useCallback(
    (id: string) => {
      const live = activeLiveEditRef.current;
      if (live && live.cellId !== id) {
        triggerLiveEditWarning(live);
        return;
      }
      handleEffectiveCellClick(id, false);
      if (previewRevisionIdRef.current) {
        notify('Exit preview mode to edit cells.', 'info');
        return;
      }
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        openMobileEditorPanel('edit');
      }
    },
    [triggerLiveEditWarning, handleEffectiveCellClick, openMobileEditorPanel, notify]
  );

  // Search & Replace Handlers
  const handleSearchAll = useCallback(
    (query: string, matchCase: boolean, lookIn: 'values' | 'formulas' = 'values') => {
      if (!query) return [];
      const lowerQuery = query.toLowerCase();
      return (Object.values(cells) as CellData[])
        .filter((cell) => {
          const targetVal = lookIn === 'formulas' ? cell.raw : cell.value;
          if (targetVal === undefined || targetVal === null || targetVal === '') return false;
          const val = String(targetVal);
          return matchCase ? val.includes(query) : val.toLowerCase().includes(lowerQuery);
        })
        .sort((a, b) => {
          const pa = parseCellId(a.id);
          const pb = parseCellId(b.id);
          if (!pa || !pb) return 0;
          return pa.row !== pb.row ? pa.row - pb.row : pa.col - pb.col;
        })
        .slice(0, 50)
        .map((cell) => ({
          id: cell.id,
          content: String(lookIn === 'formulas' ? (cell.raw ?? '') : (cell.value ?? '')),
        }));
    },
    [cells]
  );

  const handleFind = useCallback(
    (
      query: string,
      matchCase: boolean,
      matchEntire: boolean,
      direction: 'next' | 'prev' = 'next',
      lookIn: 'values' | 'formulas' = 'values'
    ) => {
      if (!query) return -1;
      const lowerQuery = query.toLowerCase();

      const matches = (Object.values(cells) as CellData[]).filter((cell) => {
        const targetVal = lookIn === 'formulas' ? cell.raw : cell.value;
        if (targetVal === undefined || targetVal === null || targetVal === '') return false;
        const val = String(targetVal);
        if (matchEntire) {
          return matchCase ? val === query : val.toLowerCase() === lowerQuery;
        }
        return matchCase ? val.includes(query) : val.toLowerCase().includes(lowerQuery);
      });

      if (matches.length === 0) {
        notify(`No matches found for "${query}".`, 'info');
        return -1;
      }

      matches.sort((a, b) => {
        const pa = parseCellId(a.id);
        const pb = parseCellId(b.id);
        if (!pa || !pb) return 0;
        if (pa.row !== pb.row) return pa.row - pb.row;
        return pa.col - pb.col;
      });

      let nextIndex = direction === 'prev' ? matches.length - 1 : 0;
      if (activeCell) {
        const currentIndex = matches.findIndex((m) => m.id === activeCell);
        if (currentIndex !== -1) {
          nextIndex =
            direction === 'prev'
              ? (currentIndex - 1 + matches.length) % matches.length
              : (currentIndex + 1) % matches.length;
        }
      }

      const target = matches[nextIndex];
      setForceCenter(true);
      cellHandlers.handleCellClick(target.id, false);
      return nextIndex;
    },
    [cells, activeCell, cellHandlers, notify]
  );

  const handleReplace = useCallback(
    (
      query: string,
      replaceWith: string,
      matchCase: boolean,
      matchEntire: boolean,
      replaceAll: boolean,
      lookIn: 'values' | 'formulas' = 'values'
    ) => {
      if (!query) return;
      if (previewRevisionId) {
        notify('Exit preview mode to replace values.', 'warning');
        return;
      }

      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, matchCase ? 'g' : 'gi');
      const lowerQuery = query.toLowerCase();

      const matchingIds = (Object.values(cells) as CellData[])
        .filter((cell) => {
          const val = String(lookIn === 'formulas' ? (cell.raw ?? '') : (cell.value ?? cell.raw ?? ''));
          if (!val) return false;
          if (matchEntire) {
            return matchCase ? val === query : val.toLowerCase() === lowerQuery;
          }
          return matchCase ? val.includes(query) : val.toLowerCase().includes(lowerQuery);
        })
        .map((c) => c.id)
        .sort((idA, idB) => {
          const pa = parseCellId(idA);
          const pb = parseCellId(idB);
          if (!pa || !pb) return 0;
          return pa.row !== pb.row ? pa.row - pb.row : pa.col - pb.col;
        });

      if (matchingIds.length === 0) {
        notify(`No matches found for "${query}".`, 'info');
        return;
      }

      const targetIds = replaceAll
        ? matchingIds
        : [activeCell && matchingIds.includes(activeCell) ? activeCell : matchingIds[0]];

      let replacedCount = 0;
      let skippedLocked = 0;

      setSheets((prev) =>
        prev.map((sheet) => {
          if (sheet.id !== activeSheetId) return sheet;
          const nextCells = { ...sheet.cells };
          targetIds.forEach((id) => {
            const cell = nextCells[id];
            if (!cell) return;
            const cellStyle = cell.styleId ? sheet.styles[cell.styleId] : undefined;
            if (isCellLockedOnProtectedSheet(sheet.isProtected, cellStyle)) {
              skippedLocked++;
              return;
            }
            const sourceText = String(cell.raw ?? cell.value ?? '');
            const nextRaw = matchEntire ? replaceWith : sourceText.replace(regex, replaceWith);
            updateCellInHF(id, nextRaw, sheet.name);
            const nextVal = nextRaw.startsWith('=') ? getCellValueFromHF(id, sheet.name) : nextRaw;
            nextCells[id] = { ...cell, raw: nextRaw, value: nextVal };
            replacedCount++;
          });
          Object.keys(nextCells).forEach((cid) => {
            if (nextCells[cid].raw?.startsWith('=')) {
              nextCells[cid].value = getCellValueFromHF(cid, sheet.name);
            }
          });
          return { ...sheet, cells: nextCells };
        })
      );

      if (skippedLocked > 0 && replacedCount === 0) {
        notify('Target cell is locked on a protected sheet.', 'warning');
      } else {
        notify(
          `Replaced ${replacedCount} occurrence${replacedCount === 1 ? '' : 's'}${skippedLocked > 0 ? ` (${skippedLocked} locked skipped)` : ''}.`,
          'success'
        );
      }
    },
    [cells, activeCell, activeSheetId, previewRevisionId, setSheets, notify]
  );

  const handleGoTo = useCallback(
    (ref: string) => {
      setForceCenter(true);
      navigationHandlers.handleNameBoxSubmit(ref);
    },
    [navigationHandlers]
  );

  // Freeze Panes & Formula Auditing & Named Ranges Helpers
  const effectiveFreezePanes = useMemo(
    () => activeSheet.freezePanes || (freezeHeaderRow ? { rows: 1, cols: 0 } : undefined),
    [activeSheet.freezePanes, freezeHeaderRow]
  );

  const handleSetFreezePanesUnified = useCallback(
    (rows: number, cols: number) => {
      cellHandlers.handleSetFreezePanes(rows, cols);
      setFreezeHeaderRow(false);
    },
    [cellHandlers]
  );

  const handleFreezeAtActiveCell = useCallback(() => {
    const coords = activeCell ? parseCellId(activeCell) : null;
    if (!coords) {
      handleSetFreezePanesUnified(1, 0);
      return;
    }
    const rows = coords.row > 0 ? coords.row : 1;
    const cols = coords.col > 0 ? coords.col : 0;
    handleSetFreezePanesUnified(rows, cols);
  }, [activeCell, handleSetFreezePanesUnified]);

  const handleOpenNameManager = useCallback(() => {
    dialogs.setNameManagerCreateMode(false);
    dialogs.setShowNameManager(true);
  }, [dialogs]);

  const handleDefineName = useCallback(() => {
    dialogs.setNameManagerCreateMode(true);
    dialogs.setShowNameManager(true);
  }, [dialogs]);

  const handleSaveNamedRanges = useCallback(
    (next: NamedRange[]) => {
      setNamedRanges(next);
      syncNamedRangesToHF(next, sheets);
      cellHandlers.handleRecalculateWorkbook();
    },
    [sheets, cellHandlers]
  );

  const handleTracePrecedents = useCallback(() => {
    const cid = activeCell || 'A1';
    const cell = cells[cid];
    if (!cell?.raw?.startsWith('=')) {
      notify('Select a formula cell to trace precedents.', 'info');
      return;
    }
    const { cells: directCells, ranges } = traceFormulaPrecedents(cell.raw, cells);
    if (directCells.length === 0 && ranges.length === 0) {
      setAuditHighlight(null);
      notify(`No cell references found in ${cid}.`, 'info');
      return;
    }
    setAuditHighlight({
      originId: cid,
      precedentCells: new Set(directCells),
      precedentRanges: ranges,
      dependentCells: new Set(),
    });
  }, [activeCell, cells, notify]);

  const handleTraceDependents = useCallback(() => {
    const cid = activeCell || 'A1';
    const deps = traceFormulaDependents(cid, cells);
    if (deps.length === 0) {
      setAuditHighlight(null);
      notify(`No formulas on this sheet reference ${cid}.`, 'info');
      return;
    }
    setAuditHighlight({
      originId: cid,
      precedentCells: new Set(),
      precedentRanges: [],
      dependentCells: new Set(deps),
    });
  }, [activeCell, cells, notify]);

  const handleRemoveAuditArrows = useCallback(() => {
    setAuditHighlight(null);
  }, []);

  const handleErrorChecking = useCallback(() => {
    const errorCells = (Object.values(cells) as CellData[])
      .filter((c) => typeof c.value === 'string' && c.value.startsWith('#'))
      .sort((a, b) => {
        const pa = parseCellId(a.id);
        const pb = parseCellId(b.id);
        if (!pa || !pb) return 0;
        return pa.row !== pb.row ? pa.row - pb.row : pa.col - pb.col;
      });

    if (errorCells.length === 0) {
      notify('No formula errors found on this sheet.', 'success');
      return;
    }

    let nextIdx = 0;
    if (activeCell) {
      const currentIdx = errorCells.findIndex((c) => c.id === activeCell);
      if (currentIdx !== -1) {
        nextIdx = (currentIdx + 1) % errorCells.length;
      }
    }

    const errCell = errorCells[nextIdx];
    setForceCenter(true);
    cellHandlers.handleCellClick(errCell.id, false);
    const explanation = explainFormulaError(errCell.value);
    notify(
      explanation ? `${errCell.id} (${errCell.value}): ${explanation}` : `Formula error in ${errCell.id}: ${errCell.value}`,
      'warning'
    );
  }, [cells, activeCell, cellHandlers, notify]);

  const handleAddWatchSelection = useCallback(() => {
    const targetCells =
      selectionRange && selectionRange.length > 0
        ? selectionRange.slice(0, 25)
        : [activeCell || 'A1'];
    let addedCount = 0;
    setWatchEntries((prev) => {
      const next = [...prev];
      const existingKeys = new Set(prev.map((e) => `${e.sheetId}::${e.cellId}`));
      for (const cid of targetCells) {
        const key = `${effectiveActiveSheetId}::${cid}`;
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          next.push({
            id: `watch_${effectiveActiveSheetId}_${cid}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            sheetId: effectiveActiveSheetId,
            cellId: cid,
          });
          addedCount++;
        }
      }
      return addedCount > 0 ? next : prev;
    });
    if (addedCount > 0) {
      notify(
        `Added ${addedCount} cell${addedCount === 1 ? '' : 's'} to Watch Window.`,
        'success'
      );
    } else {
      notify('Selected cell(s) are already in the Watch Window.', 'info');
    }
  }, [selectionRange, activeCell, effectiveActiveSheetId, notify]);

  const handleRemoveWatchEntry = useCallback((id: string) => {
    setWatchEntries((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const handleClearWatches = useCallback(() => {
    setWatchEntries([]);
    notify('Cleared Watch Window.', 'info');
  }, [notify]);

  const handleJumpToWatch = useCallback(
    (sheetId: string, cellId: string) => {
      if (sheetId !== effectiveActiveSheetId) {
        effectiveSetActiveSheetId(sheetId);
        window.setTimeout(() => {
          setForceCenter(true);
          handleGoTo(cellId);
        }, 40);
      } else {
        setForceCenter(true);
        handleGoTo(cellId);
      }
    },
    [effectiveActiveSheetId, effectiveSetActiveSheetId, handleGoTo]
  );

  const handleFilterBySelectedValue = useCallback(() => {
    if (!activeCell) return;
    const coords = parseCellId(activeCell);
    if (!coords) return;
    const val = String(cells[activeCell]?.value ?? '');
    cellHandlers.handleApplyColumnFilter(coords.col, { selectedValues: [val] });
    notify(`Filtered column by "${val || '(Blanks)'}".`, 'info');
  }, [activeCell, cells, cellHandlers, notify]);

  // AI Apply
  const handleAIApply = useCallback(
    (payload: any) => {
      if (!payload) return;
      if (previewRevisionId) {
        notify('Exit snapshot preview mode before applying AI changes.', 'warning');
        return;
      }
      const serializeAiCell = (v: unknown) => {
        if (v === null || v === undefined) return '';
        if (typeof v === 'object') return JSON.stringify(v);
        return String(v);
      };
      if (payload.type === 'data' && Array.isArray(payload.data) && payload.data.length > 0) {
        let rows: string[][] = [];
        const first = payload.data[0];
        if (Array.isArray(first)) {
          rows = payload.data.map((row: any[]) => row.map(serializeAiCell));
        } else if (first && typeof first === 'object') {
          const headers = Object.keys(first).filter((k) => isSafeObjectKey(k));
          if (headers.length > 0) {
            rows.push(headers);
            payload.data.forEach((obj: Record<string, any>) => {
              rows.push(headers.map((h) => serializeAiCell(obj?.[h])));
            });
          }
        }
        if (rows.length > 0) {
          importCSV(rows, activeCell || 'A1', false);
          notify(`Inserted ${rows.length} rows starting at ${activeCell || 'A1'}.`, 'success');
        }
      } else if (payload.type === 'formula' && typeof payload.formula === 'string') {
        updateCell(activeCell || 'A1', payload.formula);
        notify(`Applied formula to ${activeCell || 'A1'}.`, 'success');
      }
      dialogs.setShowAI(false);
    },
    [activeCell, previewRevisionId, importCSV, updateCell, dialogs, notify]
  );

  // Data Validation
  const handleDataValidation = useCallback(() => {
    if (!activeCell) return;
    const currentRule = validations[activeCell];
    dialogs.setDataValidationState({ isOpen: true, rule: currentRule || null, cellId: activeCell });
  }, [activeCell, validations, dialogs]);

  // Comments
  const handleOpenCommentDialog = useCallback(() => {
    if (!activeCell) return;
    const currentComment = cells[activeCell]?.comment || '';
    dialogs.setCommentDialogState({ isOpen: true, cellId: activeCell, initialText: currentComment });
  }, [activeCell, cells, dialogs]);

  const handleSaveComment = useCallback(
    (text: string) => {
      if (dialogs.commentDialogState.cellId) {
        cellHandlers.handleSaveComment(dialogs.commentDialogState.cellId, text);
      }
    },
    [dialogs.commentDialogState.cellId, cellHandlers]
  );

  // Rename sheet via clean modal prompt
  const handleRenameSheetPrompt = useCallback(async () => {
    const newName = await promptAsync({
      title: 'Rename Sheet',
      label: 'Enter a unique name for this worksheet',
      defaultValue: activeSheet.name,
      placeholder: 'Sheet Name',
      confirmLabel: 'Rename'
    });
    if (newName && newName.trim()) {
      cellHandlers.handleRenameSheet(activeSheetId, newName.trim());
    }
  }, [promptAsync, activeSheet.name, activeSheetId, cellHandlers]);

  // New blank workbook confirmation
  const handleNewWorkbook = useCallback(async () => {
    const confirmed = await confirmAsync({
      title: 'Create New Blank Workbook?',
      message: 'This replaces the current workspace sheets with a fresh blank sheet. You can export or save a snapshot first if needed.',
      confirmLabel: 'Create Blank Workbook',
      destructive: true
    });
    if (!confirmed) return;
    resetWorkbook();
    try {
      window.localStorage.removeItem(WORKBOOK_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    notify('Started a new blank workbook.', 'success');
  }, [confirmAsync, resetWorkbook, notify]);

  // Export & Save
  const handleExport = useCallback(() => {
    const ok = exportToXlsx(sheets, 'lattice-workbook.xlsx');
    if (ok) {
      notify('Exported workbook (.xlsx).', 'success');
    } else {
      notify('Export failed. Please try again.', 'error');
    }
  }, [sheets, notify]);

  const handleExportCSV = useCallback(() => {
    const csv = generateCsv(cells);
    if (!csv) {
      notify('Active sheet has no data to export.', 'info');
      return;
    }
    const safeName = activeSheet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadCsv(csv, `${safeName || 'sheet'}.csv`);
    notify(`Exported "${activeSheet.name}" as CSV.`, 'success');
  }, [cells, activeSheet.name, notify]);

  const handleSave = useCallback(() => {
    try {
      window.localStorage.setItem(WORKBOOK_STORAGE_KEY, JSON.stringify({ sheets, activeSheetId }));
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setSaveStatusText(`Saved ${timeStr}`);
      createRevision(`Manual Save (${timeStr})`, 'Manual');
    } catch {
      notify('Unable to persist workbook in local storage.', 'error');
    }
  }, [sheets, activeSheetId, createRevision, notify]);

  const handleToggleAutoSave = useCallback(() => {
    setIsAutoSave((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      notify(next ? 'Local auto-save enabled.' : 'Local auto-save paused.', 'info');
      return next;
    });
  }, [notify]);

  const handleResetLayout = useCallback(() => {
    resizeHandlers.handleResetActiveResize();
    setZoom(1);
    setShowGridlines(true);
    notify('Reset zoom, gridlines, and active cell dimensions.', 'info');
  }, [resizeHandlers, setZoom, notify]);

  const activeCellLocked = isCellLockedOnProtectedSheet(isProtected, activeStyle);
  const activeFormulaHidden = isFormulaHiddenOnProtectedSheet(isProtected, activeStyle);

  const handleBlockedProtectedCell = useCallback(() => {
    notify('This cell is locked on a protected sheet. Unprotect the sheet or unlock the cell to edit.', 'warning');
  }, [notify]);

  const handleToggleSheetProtection = useCallback(() => {
    setSheets((prev) =>
      prev.map((sheet) => (sheet.id === activeSheetId ? { ...sheet, isProtected: !sheet.isProtected } : sheet))
    );
    notify(
      isProtected ? `Sheet "${activeSheet.name}" unprotected.` : `Sheet "${activeSheet.name}" protected. Locked cells are read-only.`,
      'info'
    );
  }, [setSheets, activeSheetId, isProtected, activeSheet.name, notify]);

  const handleToggleWorkbookProtection = useCallback(() => {
    setIsWorkbookProtected((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(WORKBOOK_PROTECTED_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      notify(
        next ? 'Workbook structure protected (sheets cannot be added, deleted, renamed, or moved).' : 'Workbook structure unprotected.',
        'info'
      );
      return next;
    });
  }, [notify]);

  const handleToggleLockCell = useCallback(() => {
    const currentlyLocked = activeStyle?.protection?.locked !== false;
    styleHandlers.handleStyleChange('protection', {
      ...activeStyle?.protection,
      locked: !currentlyLocked,
    });
    notify(currentlyLocked ? 'Selected cells unlocked.' : 'Selected cells marked as locked.', 'info');
  }, [activeStyle?.protection, styleHandlers, notify]);

  const handleFormatCellsApply = useCallback(
    (patch: Partial<CellStyle>, options?: ApplyStyleOptions) => {
      styleHandlers.handleApplyFullStyle(patch, options);
      if (options?.mergeAction === 'merge') {
        cellHandlers.handleMerge('cells', { confirmDiscard: false });
      } else if (options?.mergeAction === 'unmerge') {
        cellHandlers.handleMerge('unmerge', { confirmDiscard: false });
      }
    },
    [styleHandlers, cellHandlers]
  );

  return (
    <MotionConfig reducedMotion="user">
    <div
      className="flex flex-col h-[100dvh] w-screen bg-[var(--lt-bg-canvas)] overflow-hidden font-sans text-[var(--lt-text-primary)] relative transition-colors duration-150"
      style={visualViewportHeight ? { height: `${visualViewportHeight}px` } : undefined}
    >
      {/* Preview Mode Banner */}
      <AnimatePresence initial={false}>
        {previewRevision && (
          <motion.div
            key="preview-revision-banner"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="flex-shrink-0 overflow-hidden z-[70]"
          >
            <div className="bg-[var(--lt-accent-soft)] border-b border-[var(--lt-accent-border)] px-3 md:px-4 py-1.5 flex items-center justify-between gap-2 text-xs text-[var(--lt-text-primary)]">
              <div className="flex items-center gap-2 min-w-0">
                <Eye size={14} className="text-[var(--lt-accent-text)] shrink-0" />
                <span className="font-semibold truncate">Previewing snapshot: "{previewRevision.name}"</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!dialogs.showHistory && (
                  <button
                    type="button"
                    aria-label="Reopen version history"
                    onClick={() => dialogs.setShowHistory(true)}
                    className="px-2 py-1 rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-primary)] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Clock size={12} />
                    <span className="hidden sm:inline">History</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => restoreRevision(previewRevision.id)}
                  className="px-2.5 py-1 rounded-md bg-[var(--lt-accent)] hover:bg-[var(--lt-accent-hover)] text-white font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <RotateCcw size={12} />
                  Restore
                </button>
                <button
                  type="button"
                  aria-label="Exit preview mode"
                  onClick={() => handlePreviewRevision(null)}
                  className="px-2 py-1 rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-primary)] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <X size={12} />
                  Exit
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Workspace Header & Contextual Strip */}
      <div className="flex-shrink-0 z-[60]">
        <Suspense fallback={<ToolbarSkeleton />}>
          <Toolbar
            currentStyle={activeStyle}
            onToggleStyle={guardMutation(styleHandlers.handleStyleChange, 'format cells')}
            onApplyStyle={guardMutation(styleHandlers.handleApplyFullStyle, 'apply styles')}
            onExport={handleExport}
            onExportCSV={handleExportCSV}
            onClear={guardMutation(cellHandlers.handleClear, 'clear cells')}
            onResetLayout={guardMutation(handleResetLayout, 'reset layout')}
            onCopy={clipboardHandlers.handleCopy}
            onCut={guardMutation(clipboardHandlers.handleCut, 'cut cells')}
            onPaste={guardMutation(clipboardHandlers.handlePaste, 'paste cells')}
            onPasteSpecial={guardMutation(clipboardHandlers.handlePasteSpecial, 'paste cells')}
            onFormatPainter={guardMutation(handleToggleFormatPainter, 'use Format Painter')}
            isFormatPainterActive={!!formatPainterStyle}
            onAutoSum={guardMutation(cellHandlers.handleAutoSum, 'insert formulas')}
            onInsertRow={guardMutation(cellHandlers.handleInsertRow, 'insert rows')}
            onInsertColumn={guardMutation(cellHandlers.handleInsertColumn, 'insert columns')}
            onInsertSheet={guardMutation(cellHandlers.handleAddSheet, 'add sheets')}
            onInsertCells={guardMutation(cellHandlers.handleInsertCells, 'insert cells')}
            onDeleteRow={guardMutation(cellHandlers.handleDeleteRow, 'delete rows')}
            onDeleteColumn={guardMutation(cellHandlers.handleDeleteColumn, 'delete columns')}
            onDeleteSheet={guardMutation(() => cellHandlers.handleDeleteSheet(activeSheetId), 'delete sheets')}
            onDeleteCells={guardMutation(cellHandlers.handleDeleteCells, 'delete cells')}
            onFormatRowHeight={guardMutation(resizeHandlers.handleFormatRowHeight, 'resize rows')}
            onFormatColWidth={guardMutation(resizeHandlers.handleFormatColWidth, 'resize columns')}
            onAutoFitRowHeight={guardMutation(resizeHandlers.autoFitSelectionRows, 'autofit rows')}
            onAutoFitColWidth={guardMutation(resizeHandlers.autoFitSelectionCols, 'autofit columns')}
            onHideRow={guardMutation(resizeHandlers.handleHideRow, 'hide rows')}
            onHideCol={guardMutation(resizeHandlers.handleHideCol, 'hide columns')}
            onUnhideRow={guardMutation(resizeHandlers.handleUnhideRow, 'unhide rows')}
            onUnhideCol={guardMutation(resizeHandlers.handleUnhideCol, 'unhide columns')}
            onRenameSheet={guardMutation(handleRenameSheetPrompt, 'rename sheets')}
            onMoveCopySheet={guardMutation(() => cellHandlers.handleDuplicateSheet(activeSheetId), 'duplicate sheets')}
            onResetSize={guardMutation(resizeHandlers.handleResetActiveResize, 'reset sizes')}
            onOpenFormatDialog={dialogs.handleOpenFormatDialog}
            onSort={guardMutation(cellHandlers.handleSort, 'sort data')}
            onToggleFilter={guardMutation(cellHandlers.handleToggleFilter, 'toggle filters')}
            onMerge={guardMutation(cellHandlers.handleMerge, 'merge cells')}
            onDataValidation={handleDataValidation}
            onToggleAI={() => dialogs.setShowAI(true)}
            onToggleHistory={() => dialogs.setShowHistory((prev) => !prev)}
            onInsertTable={guardMutation(() =>
              tableHandlers.handleFormatAsTable({
                name: 'TableStyleMedium2',
                headerBg: '#2563eb',
                headerColor: '#ffffff',
                rowOddBg: '#eff6ff',
                rowEvenBg: '#ffffff',
                category: 'Medium'
              }),
              'create a table'
            )}
            onInsertCheckbox={guardMutation(cellHandlers.handleInsertCheckbox, 'insert checkboxes')}
            onInsertLink={guardMutation(cellHandlers.handleInsertLink, 'insert links')}
            onInsertComment={handleOpenCommentDialog}
            onDeleteComment={guardMutation(cellHandlers.handleDeleteComment, 'delete comments')}
            onFindReplace={(mode) => dialogs.setFindReplaceState({ open: true, mode })}
            onSelectSpecial={cellHandlers.handleSelectSpecial}
            onMergeStyles={() => dialogs.setShowMergeStyles(true)}
            onFormatAsTable={guardMutation(tableHandlers.handleFormatAsTable, 'create a table')}
            activeTable={activeTable}
            onTableOptionChange={guardMutation(tableHandlers.handleTableOptionChange, 'edit table options')}
            onConvertToRange={guardMutation(tableHandlers.handleConvertToRange, 'convert table to range')}
            onSave={handleSave}
            onToggleAutoSave={handleToggleAutoSave}
            isAutoSave={isAutoSave}
            onUndo={handleUndo}
            onRedo={handleRedo}
            canUndo={canUndo}
            canRedo={canRedo}
            activeSheetName={activeSheet.name}
            saveStatusText={saveStatusText}
            showGridlines={showGridlines}
            onToggleGridlines={() => setShowGridlines((prev) => !prev)}
            showFormulas={showFormulas}
            onToggleShowFormulas={() => setShowFormulas((prev) => !prev)}
            freezeHeaderRow={Boolean(effectiveFreezePanes && effectiveFreezePanes.rows > 0)}
            onToggleFreezeHeaderRow={() =>
              handleSetFreezePanesUnified(
                effectiveFreezePanes && effectiveFreezePanes.rows > 0 ? 0 : 1,
                effectiveFreezePanes && effectiveFreezePanes.rows > 0 ? 0 : 0
              )
            }
            freezePanes={effectiveFreezePanes}
            onSetFreezePanes={guardMutation(handleSetFreezePanesUnified, 'change freeze panes')}
            onFreezeAtActiveCell={guardMutation(handleFreezeAtActiveCell, 'freeze panes')}
            namedRanges={namedRanges}
            onOpenFunctionBrowser={() => setFunctionMenuSignal((n) => n + 1)}
            onOpenNameManager={guardAction(handleOpenNameManager)}
            onDefineName={guardAction(handleDefineName)}
            onEvaluateFormula={guardAction(() => dialogs.setShowEvaluateFormula(true))}
            onTracePrecedents={guardAction(handleTracePrecedents)}
            onTraceDependents={guardAction(handleTraceDependents)}
            onRemoveAuditArrows={handleRemoveAuditArrows}
            onErrorChecking={guardAction(handleErrorChecking)}
            onRecalculateWorkbook={guardMutation(cellHandlers.handleRecalculateWorkbook, 'recalculate workbook')}
            hasAuditHighlight={Boolean(auditHighlight)}
            onFlashFill={guardMutation(cellHandlers.handleFlashFill, 'flash fill cells')}
            onOpenGoalSeek={guardMutation(() => dialogs.setShowGoalSeek(true), 'run Goal Seek')}
            onOpenScenarios={guardAction(() => dialogs.setShowScenarios(true))}
            scenariosCount={activeSheetScenariosCount}
            onToggleWatchWindow={guardAction(() => dialogs.setShowWatchWindow((prev) => !prev))}
            isWatchWindowOpen={dialogs.showWatchWindow}
            watchCount={watchEntries.length}
            zoom={zoom}
            onZoomChange={setZoom}
            onNewWorkbook={guardMutation(handleNewWorkbook, 'start a new workbook')}
            onApplyBorder={guardMutation(styleHandlers.handleApplyBorder, 'apply borders')}
            onOpenShortcuts={() => setShowShortcuts(true)}
            onImportCSV={guardMutation(() => setShowImportCSV(true), 'import files')}
            onApplyCFRule={guardMutation(cellHandlers.handleApplyCFRule, 'apply conditional formatting')}
            onClearRules={guardMutation(cellHandlers.handleClearRules, 'clear conditional formatting')}
            onManageCFRules={guardMutation(() => dialogs.setCfDialogState({ open: true, mode: 'manage' }), 'manage conditional formatting rules')}
            onOpenPivotBuilder={guardMutation(() => dialogs.setShowPivotBuilder(true), 'create a Pivot Summary')}
            onOpenSubtotalDialog={guardMutation(() => dialogs.setShowSubtotalDialog(true), 'apply subtotals')}
            onFillDirection={guardMutation(cellHandlers.handleDirectionalFill, 'fill cells')}
            onRemoveDuplicates={guardMutation(cellHandlers.handleRemoveDuplicates, 'remove duplicates')}
            onTextToColumns={guardMutation(() => dialogs.setShowTextToColumns(true), 'split text to columns')}
            onInsertChart={guardMutation(cellHandlers.handleInsertChart, 'insert charts')}
            onInsertSparkline={guardMutation(cellHandlers.handleInsertSparkline, 'insert sparklines')}
            onProtectSheet={guardMutation(handleToggleSheetProtection, 'change sheet protection')}
            onProtectWorkbook={guardMutation(handleToggleWorkbookProtection, 'change workbook protection')}
            onLockCell={guardMutation(handleToggleLockCell, 'lock or unlock cells')}
            isSheetProtected={isProtected}
            isWorkbookProtected={isWorkbookProtected}
            chartsCount={charts.length}
            isLiveEditing={Boolean(activeLiveEdit)}
            onBlockedWhileEditing={() => triggerLiveEditWarning(activeLiveEdit)}
          />
        </Suspense>
      </div>

      {/* Mobile Top Navigation (< 768px) — positioned at top so bottom sheets open with full vertical space */}
      {!showMobileEditor && (
        <MobileTopNav
          activeSheetName={activeSheet.name}
          activeCell={activeCell}
          stats={selectionStats}
          hideStatsBar={!mobileDrawerState.open}
          hasActiveTable={!!activeTable}
          isLiveEditing={Boolean(activeLiveEdit)}
          liveEditSource={activeLiveEdit?.source ?? null}
          onBlockedWhileEditing={() => triggerLiveEditWarning(activeLiveEdit)}
          activePanel={
            mobileDrawerState.open
              ? mobileDrawerState.tab === 'sheets'
                ? 'sheets'
                : 'tools'
              : null
          }
          onOpenSheets={() => toggleMobileToolsPanel('sheets')}
          onOpenEditor={() => openMobileEditorPanel('edit')}
          onOpenTools={() => toggleMobileToolsPanel(activeTable ? 'table' : 'format')}
          onOpenFind={guardAction(() => dialogs.setFindReplaceState({ open: true, mode: 'find' }))}
        />
      )}

      {/* Formula Bar (hidden on mobile while MobileCellEditorSheet is open so grid & A,B,C,D headers stay clearly visible) */}
      <div className={cn('flex-shrink-0 z-50', showMobileEditor && 'hidden md:block')}>
        <Suspense fallback={<FormulaBarSkeleton />}>
          <FormulaBar
            value={activeCell && cells[activeCell] ? cells[activeCell].raw : ''}
            calculatedValue={activeCell && cells[activeCell] ? String(cells[activeCell].value ?? '') : ''}
            onChange={handleFormulaChange}
            onSubmit={(finalVal, options) => {
              if (finalVal !== undefined && activeCell) {
                const accepted = commitCellWithDiagnostics(activeCell, finalVal);
                if (!accepted) return false;
              }
              if (options?.navigateDown !== false) {
                navigationHandlers.handleEnterOrTabNavigate('down');
              }
              return true;
            }}
            selectedCell={activeCell}
            selectionRange={selectionRange}
            onNameBoxSubmit={guardAction(handleGoTo)}
            onOpenMobileEditor={() => openMobileEditorPanel('edit')}
            activeSheetName={activeSheet.name}
            formulaSession={formulaSession}
            onFormulaSessionChange={handleFormulaSessionChange}
            externalLiveEdit={activeLiveEdit}
            onLiveEditChange={setFormulaBarLiveEdit}
            onTakeOverFromGrid={handleHandoffToFormulaBar}
            onCommitExternalEdit={handleCommitExternalGridEdit}
            onCancelExternalEdit={handleCancelExternalGridEdit}
            guardPulseCount={guardPulseCount}
            onBlockedWhileEditing={() => triggerLiveEditWarning(activeLiveEdit)}
            isCellLocked={activeCellLocked}
            isFormulaHidden={activeFormulaHidden}
            onBlockedProtectedCell={handleBlockedProtectedCell}
            namedRanges={namedRanges}
            openFunctionMenuSignal={functionMenuSignal}
          />
        </Suspense>
      </div>

      {/* Main Grid Surface */}
      <main className="flex-1 min-h-0 overflow-hidden relative z-0">
        <Suspense fallback={<GridSkeleton />}>
          <Grid
            sheetId={activeSheet.id}
            previewRevisionId={previewRevisionId}
            size={gridSize}
            cells={cells}
            styles={styles}
            merges={merges}
            validations={validations}
            activeCell={activeCell}
            selectionRange={selectionRange}
            columnWidths={columnWidths}
            rowHeights={rowHeights}
            hiddenRows={hiddenRows}
            columnFilters={columnFilters}
            sparklines={sparklines}
            charts={charts}
            conditionalFormats={conditionalFormats}
            scale={zoom}
            centerActiveCell={forceCenter}
            showGridlines={showGridlines}
            showFormulas={showFormulas}
            freezeHeaderRow={Boolean(effectiveFreezePanes && effectiveFreezePanes.rows > 0)}
            freezePanes={effectiveFreezePanes}
            auditHighlight={auditHighlight}
            onCellClick={handleGridCellClick}
            onSelectAll={guardAction(cellHandlers.handleSelectAll)}
            onSelectionDrag={handleEffectiveSelectionDrag}
            onCellDoubleClick={handleGridCellDoubleClick}
            onCellChange={handleGridCellChange}
            onNavigate={navigationHandlers.handleNavigate}
            onEnterOrTabNavigate={navigationHandlers.handleEnterOrTabNavigate}
            onJumpToEdge={navigationHandlers.handleJumpToEdge}
            onColumnResize={guardMutation(resizeHandlers.handleColumnResize, 'resize columns')}
            onRowResize={guardMutation(resizeHandlers.handleRowResize, 'resize rows')}
            onExpandGrid={handleExpandGrid}
            onZoom={handleZoomWheel}
            onFill={guardMutation(cellHandlers.handleFill, 'fill cells')}
            onAutoFit={guardMutation(resizeHandlers.handleAutoFitColumn, 'autofit columns')}
            onAutoFitRow={guardMutation(resizeHandlers.handleAutoFitRow, 'autofit rows')}
            onScrollToActiveCell={() => setForceCenter(false)}
            onMoveCells={guardMutation(cellHandlers.handleMoveCells, 'move cells')}
            onCopy={guardAction(clipboardHandlers.handleCopy)}
            onCut={guardMutation(clipboardHandlers.handleCut, 'cut cells')}
            onPaste={guardMutation(clipboardHandlers.handlePaste, 'paste cells')}
            hasClipboard={clipboardHandlers.hasClipboard}
            onAutoSum={guardMutation(cellHandlers.handleAutoSum, 'insert formulas')}
            onClearSelection={guardMutation(cellHandlers.handleClear, 'clear cells')}
            suppressTouchSelectionBar={showMobileEditor || mobileDrawerState.open || isAnyDialogOpen}
            onContextMenu={(e, cellId) => {
              if (activeLiveEdit) {
                triggerLiveEditWarning(activeLiveEdit);
                return;
              }
              setGridContextMenu({ x: e.clientX, y: e.clientY, cellId, open: true });
            }}
            onApplyColumnFilter={guardMutation(cellHandlers.handleApplyColumnFilter, 'filter columns')}
            onSortColumn={guardMutation(cellHandlers.handleSortColumn, 'sort columns')}
            onUpdateChart={guardMutation(cellHandlers.handleUpdateChart, 'edit charts')}
            onDeleteChart={guardMutation(cellHandlers.handleDeleteChart, 'delete charts')}
            formulaSession={formulaSession}
            onFormulaSessionChange={handleFormulaSessionChange}
            onFormulaPointRange={handleFormulaPointRange}
            activeSheetName={activeSheet.name}
            isExternalEditBlocking={Boolean((activeLiveEdit && activeLiveEdit.source !== 'grid') || isAnyDialogOpen)}
            liveEdit={activeLiveEdit}
            onLiveEditChange={setGridLiveEdit}
            onHandoffToFormulaBar={handleHandoffToFormulaBar}
            onIncompleteFormulaBlur={(cid) => {
              setGuardPulseCount((c) => c + 1);
              notify(`Complete your formula in ${cid} or press Esc to cancel.`, 'warning');
            }}
            guardPulseCount={guardPulseCount}
            onMerge={guardMutation(cellHandlers.handleMerge, 'merge cells')}
            onToggleStyle={guardMutation(styleHandlers.handleStyleChange, 'format cells')}
            onApplyBorder={guardMutation(
              (placement: 'outside' | 'none') => styleHandlers.handleApplyBorder(placement, 'thin', '#94a3b8'),
              'apply borders'
            )}
            isSheetProtected={isProtected}
            onBlockedProtectedCell={handleBlockedProtectedCell}
          />
        </Suspense>
      </main>

      {/* Anchored Non-Overlay Mobile Split Panels (Sheet remains visible & interactive above) */}
      <MobileCellEditorSheet
        isOpen={showMobileEditor}
        initialView={mobileEditorInitialView}
        onViewChange={setMobileEditorInitialView}
        onClose={() => {
          setShowMobileEditor(false);
          setMobileLiveEdit(null);
        }}
        cellId={activeCell}
        rawValue={activeCell && cells[activeCell] ? cells[activeCell].raw : ''}
        calculatedValue={activeCell && cells[activeCell] ? cells[activeCell].value : undefined}
        activeSheetName={activeSheet.name}
        cells={cells}
        currentStyle={activeStyle}
        onToggleStyle={guardMobileEditorMutation(styleHandlers.handleStyleChange, 'format cells')}
        onClearFormats={guardMobileEditorMutation(() => cellHandlers.handleClear('formats'), 'clear formats')}
        formulaSession={formulaSession}
        onFormulaSessionChange={handleFormulaSessionChange}
        onLiveEditChange={setMobileLiveEdit}
        handedOffLiveEdit={mobileLiveEdit}
        guardPulseCount={guardPulseCount}
        onSave={(cid, newValue) => commitCellWithDiagnostics(cid, newValue)}
        onNavigate={(dir) => navigationHandlers.handleNavigate(dir, false)}
        isCellLocked={activeCellLocked}
        isFormulaHidden={activeFormulaHidden}
        onBlockedProtectedCell={handleBlockedProtectedCell}
      />

      <MobileToolsDrawer
        isOpen={mobileDrawerState.open}
        initialTab={mobileDrawerState.tab}
        onClose={() => setMobileDrawerState((prev) => ({ ...prev, open: false }))}
        activeCell={activeCell}
        activeSheetName={activeSheet.name}
        currentStyle={activeStyle}
        sheets={displayedSheets}
        activeSheetId={activeSheet.id}
        zoom={zoom}
        showGridlines={showGridlines}
        isAutoSave={isAutoSave}
        isFormatPainterActive={!!formatPainterStyle}
        activeTable={activeTable}
        onToggleStyle={guardMutation(styleHandlers.handleStyleChange, 'format cells')}
        onApplyStyle={guardMutation(styleHandlers.handleApplyFullStyle, 'apply styles')}
        onApplyBorder={guardMutation(styleHandlers.handleApplyBorder, 'apply borders')}
        onMerge={guardMutation(cellHandlers.handleMerge, 'merge cells')}
        onMergeStyles={() => dialogs.setShowMergeStyles(true)}
        onOpenFormatDialog={dialogs.handleOpenFormatDialog}
        onClear={guardMutation(cellHandlers.handleClear, 'clear cells')}
        onSort={guardMutation(cellHandlers.handleSort, 'sort data')}
        onToggleFilter={guardMutation(cellHandlers.handleToggleFilter, 'toggle filters')}
        onAutoSum={guardMutation(cellHandlers.handleAutoSum, 'insert formulas')}
        onDataValidation={handleDataValidation}
        onInsertComment={handleOpenCommentDialog}
        onDeleteComment={guardMutation(cellHandlers.handleDeleteComment, 'delete comments')}
        onInsertLink={guardMutation(cellHandlers.handleInsertLink, 'insert links')}
        onInsertCheckbox={guardMutation(cellHandlers.handleInsertCheckbox, 'insert checkboxes')}
        onInsertTable={guardMutation(() =>
          tableHandlers.handleFormatAsTable({
            name: 'TableStyleMedium2',
            headerBg: '#2563eb',
            headerColor: '#ffffff',
            rowOddBg: '#eff6ff',
            rowEvenBg: '#ffffff',
            category: 'Medium'
          }),
          'create a table'
        )}
        onFormatAsTable={guardMutation(tableHandlers.handleFormatAsTable, 'create a table')}
        onTableOptionChange={guardMutation(tableHandlers.handleTableOptionChange, 'edit table options')}
        onConvertToRange={guardMutation(tableHandlers.handleConvertToRange, 'convert table to range')}
        onToggleAI={() => dialogs.setShowAI(true)}
        onFindReplace={(mode) => dialogs.setFindReplaceState({ open: true, mode })}
        onSelectSpecial={cellHandlers.handleSelectSpecial}
        onInsertCells={guardMutation(cellHandlers.handleInsertCells, 'insert cells')}
        onDeleteCells={guardMutation(cellHandlers.handleDeleteCells, 'delete cells')}
        onInsertRow={guardMutation(cellHandlers.handleInsertRow, 'insert rows')}
        onInsertColumn={guardMutation(cellHandlers.handleInsertColumn, 'insert columns')}
        onDeleteRow={guardMutation(cellHandlers.handleDeleteRow, 'delete rows')}
        onDeleteColumn={guardMutation(cellHandlers.handleDeleteColumn, 'delete columns')}
        onFormatRowHeight={guardMutation(resizeHandlers.handleFormatRowHeight, 'resize rows')}
        onFormatColWidth={guardMutation(resizeHandlers.handleFormatColWidth, 'resize columns')}
        onHideRow={guardMutation(resizeHandlers.handleHideRow, 'hide rows')}
        onHideCol={guardMutation(resizeHandlers.handleHideCol, 'hide columns')}
        onUnhideRow={guardMutation(resizeHandlers.handleUnhideRow, 'unhide rows')}
        onUnhideCol={guardMutation(resizeHandlers.handleUnhideCol, 'unhide columns')}
        onAutoFitCol={guardMutation(resizeHandlers.autoFitSelectionCols, 'autofit columns')}
        onAutoFitRow={guardMutation(resizeHandlers.autoFitSelectionRows, 'autofit rows')}
        onResizeRow={guardMutation(resizeHandlers.resizeActiveRow, 'resize rows')}
        onResizeCol={guardMutation(resizeHandlers.resizeActiveCol, 'resize columns')}
        onResetSize={guardMutation(resizeHandlers.handleResetActiveResize, 'reset sizes')}
        onSwitchSheet={guardAction(effectiveSetActiveSheetId)}
        onAddSheet={guardMutation(cellHandlers.handleAddSheet, 'add sheets')}
        onRenameSheet={guardMutation(handleRenameSheetPrompt, 'rename sheets')}
        onDuplicateSheet={guardMutation(() => cellHandlers.handleDuplicateSheet(activeSheet.id), 'duplicate sheets')}
        onDeleteSheet={guardMutation(() => cellHandlers.handleDeleteSheet(activeSheet.id), 'delete sheets')}
        onMoveSheet={guardMutation(cellHandlers.handleMoveSheet, 'reorder sheets')}
        onSetSheetColor={guardMutation(cellHandlers.handleSetSheetColor, 'change sheet tab color')}
        onNewWorkbook={guardMutation(handleNewWorkbook, 'start a new workbook')}
        onImportCSV={guardMutation(() => setShowImportCSV(true), 'import files')}
        onExport={handleExport}
        onExportCSV={handleExportCSV}
        onSave={handleSave}
        onToggleAutoSave={handleToggleAutoSave}
        onToggleHistory={() => dialogs.setShowHistory(true)}
        onOpenShortcuts={() => setShowShortcuts(true)}
        onOpenFunctions={() => openMobileEditorPanel('functions')}
        onZoomChange={setZoom}
        onToggleGridlines={() => setShowGridlines((prev) => !prev)}
        onCopy={clipboardHandlers.handleCopy}
        onCut={guardMutation(clipboardHandlers.handleCut, 'cut cells')}
        onPaste={guardMutation(clipboardHandlers.handlePaste, 'paste cells')}
        onPasteSpecial={guardMutation(clipboardHandlers.handlePasteSpecial, 'paste cells')}
        onFormatPainter={guardMutation(handleToggleFormatPainter, 'use Format Painter')}
        onApplyCFRule={guardMutation(cellHandlers.handleApplyCFRule, 'apply conditional formatting')}
        onClearRules={guardMutation(cellHandlers.handleClearRules, 'clear conditional formatting')}
        onManageCFRules={guardMutation(() => dialogs.setCfDialogState({ open: true, mode: 'manage' }), 'manage conditional formatting rules')}
        onOpenPivotBuilder={guardMutation(() => dialogs.setShowPivotBuilder(true), 'create a Pivot Summary')}
        onOpenSubtotalDialog={guardMutation(() => dialogs.setShowSubtotalDialog(true), 'apply subtotals')}
        onFillDirection={guardMutation(cellHandlers.handleDirectionalFill, 'fill cells')}
        onInsertChart={guardMutation(cellHandlers.handleInsertChart, 'insert charts')}
        onInsertSparkline={guardMutation(cellHandlers.handleInsertSparkline, 'insert sparklines')}
        onRemoveDuplicates={guardMutation(cellHandlers.handleRemoveDuplicates, 'remove duplicates')}
        onTextToColumns={guardMutation(() => dialogs.setShowTextToColumns(true), 'split text to columns')}
        showFormulas={showFormulas}
        onToggleShowFormulas={() => setShowFormulas((prev) => !prev)}
        freezeHeaderRow={Boolean(effectiveFreezePanes && effectiveFreezePanes.rows > 0)}
        onToggleFreezeHeaderRow={() =>
          handleSetFreezePanesUnified(
            effectiveFreezePanes && effectiveFreezePanes.rows > 0 ? 0 : 1,
            effectiveFreezePanes && effectiveFreezePanes.rows > 0 ? 0 : 0
          )
        }
        freezePanes={effectiveFreezePanes}
        onSetFreezePanes={guardMutation(handleSetFreezePanesUnified, 'change freeze panes')}
        onFreezeAtActiveCell={guardMutation(handleFreezeAtActiveCell, 'freeze panes')}
        onOpenNameManager={guardAction(handleOpenNameManager)}
        onDefineName={guardAction(handleDefineName)}
        onEvaluateFormula={guardAction(() => dialogs.setShowEvaluateFormula(true))}
        onTracePrecedents={guardAction(handleTracePrecedents)}
        onTraceDependents={guardAction(handleTraceDependents)}
        onRemoveAuditArrows={handleRemoveAuditArrows}
        onErrorChecking={guardAction(handleErrorChecking)}
        onRecalculateWorkbook={guardMutation(cellHandlers.handleRecalculateWorkbook, 'recalculate workbook')}
        hasAuditHighlight={Boolean(auditHighlight)}
        onFlashFill={guardMutation(cellHandlers.handleFlashFill, 'flash fill cells')}
        onOpenGoalSeek={guardMutation(() => dialogs.setShowGoalSeek(true), 'run Goal Seek')}
        onOpenScenarios={guardAction(() => dialogs.setShowScenarios(true))}
        scenariosCount={activeSheetScenariosCount}
        onToggleWatchWindow={guardAction(() => dialogs.setShowWatchWindow((prev) => !prev))}
        isWatchWindowOpen={dialogs.showWatchWindow}
        watchCount={watchEntries.length}
      />

      {/* Desktop/Tablet/Mobile Sheet Tabs (hidden on mobile while bottom sheets are open so drawers get full space) */}
      <div className={cn('flex-shrink-0 z-40', (showMobileEditor || mobileDrawerState.open) && 'hidden md:block')}>
        <Suspense fallback={<SheetTabsSkeleton />}>
          <SheetTabs
            sheets={displayedSheets}
            activeSheetId={activeSheet.id}
            onSwitch={guardAction(effectiveSetActiveSheetId)}
            onAdd={guardMutation(cellHandlers.handleAddSheet, 'add sheets')}
            onRename={guardMutation(cellHandlers.handleRenameSheet, 'rename sheets')}
            onDelete={guardMutation(cellHandlers.handleDeleteSheet, 'delete sheets')}
            onDuplicate={guardMutation(cellHandlers.handleDuplicateSheet, 'duplicate sheets')}
            onMoveSheet={guardMutation(cellHandlers.handleMoveSheet, 'reorder sheets')}
            onSetSheetColor={guardMutation(cellHandlers.handleSetSheetColor, 'change sheet tab color')}
            isLiveEditing={Boolean(activeLiveEdit)}
            onBlockedWhileEditing={() => triggerLiveEditWarning(activeLiveEdit)}
          />
        </Suspense>
      </div>

      {/* Desktop/Tablet/Mobile Status Bar */}
      <div className={cn('flex-shrink-0 z-40', (showMobileEditor || mobileDrawerState.open) && 'hidden md:block')}>
        <Suspense fallback={<StatusBarSkeleton />}>
          <StatusBar
            selectionCount={selectionRange ? selectionRange.length : 0}
            activeSelectionRef={activeSelectionRef}
            stats={selectionStats}
            zoom={zoom}
            onZoomChange={setZoom}
            showGridlines={showGridlines}
            onToggleGridlines={guardAction(() => setShowGridlines((prev) => !prev))}
            onToggleMobileResize={guardAction(() => {
              const next = !dialogs.showMobileResize;
              if (next) {
                setShowMobileEditor(false);
                setMobileDrawerState((prev) => (prev.open ? { ...prev, open: false } : prev));
              }
              dialogs.setShowMobileResize(next);
            })}
            onUndo={guardAction(handleUndo)}
            onRedo={guardAction(handleRedo)}
            canUndo={canUndo}
            canRedo={canRedo}
            onOpenShortcuts={guardAction(() => setShowShortcuts(true))}
            onRecalculate={guardMutation(cellHandlers.handleRecalculateWorkbook, 'recalculate workbook')}
            isLiveEditing={Boolean(activeLiveEdit)}
            onBlockedWhileEditing={() => triggerLiveEditWarning(activeLiveEdit)}
          />
        </Suspense>
      </div>

      {/* History Sidebar */}
      <HistorySidebar
        isOpen={dialogs.showHistory}
        onClose={() => dialogs.setShowHistory(false)}
        revisions={revisions}
        onCreateRevision={(name) => createRevision(name, 'Manual')}
        onRestoreRevision={restoreRevision}
        onDeleteRevision={deleteRevision}
        onPreviewRevision={handlePreviewRevision}
        activePreviewId={previewRevisionId}
      />

      {/* Dialogs */}
      <Suspense fallback={null}>
        <MobileResizeTool
          isOpen={dialogs.showMobileResize}
          onClose={() => dialogs.setShowMobileResize(false)}
          activeCell={activeCell}
          onResizeRow={guardMutation(resizeHandlers.resizeActiveRow, 'resize rows')}
          onResizeCol={guardMutation(resizeHandlers.resizeActiveCol, 'resize columns')}
          onReset={guardMutation(resizeHandlers.handleResetActiveResize, 'reset sizes')}
          onEditComment={handleOpenCommentDialog}
        />
      </Suspense>
      <Suspense fallback={null}>
        <AIAssistant isOpen={dialogs.showAI} onClose={() => dialogs.setShowAI(false)} onApply={handleAIApply} />
      </Suspense>
      <Suspense fallback={null}>
        <FormatCellsDialog
          isOpen={dialogs.showFormatCells}
          onClose={() => dialogs.setShowFormatCells(false)}
          initialStyle={activeStyle}
          onApply={guardMutation(handleFormatCellsApply, 'apply formatting')}
          initialTab={dialogs.formatDialogTab}
          selectionRef={activeSelectionRef}
          selectionCount={selectionMergeMeta.count}
          isSelectionMerged={selectionMergeMeta.hasMerged}
          sampleRawValue={activeCell && cells[activeCell] ? cells[activeCell].raw : ''}
          sampleValue={activeCell && cells[activeCell] ? String(cells[activeCell].value ?? '') : ''}
          isSheetProtected={isProtected}
          onToggleSheetProtection={guardMutation(handleToggleSheetProtection, 'change sheet protection')}
          isWorkbookProtected={isWorkbookProtected}
          onToggleWorkbookProtection={guardMutation(handleToggleWorkbookProtection, 'change workbook protection')}
        />
      </Suspense>
      <Suspense fallback={null}>
        <FindReplaceDialog
          isOpen={dialogs.findReplaceState.open}
          initialMode={dialogs.findReplaceState.mode}
          onClose={() => dialogs.setFindReplaceState((p) => ({ ...p, open: false }))}
          onFind={handleFind}
          onReplace={handleReplace}
          onGoTo={handleGoTo}
          onSearchAll={handleSearchAll}
          onGetCellData={(id) => cells[id] || null}
          onHighlight={(id) => {
            setForceCenter(true);
            cellHandlers.handleCellClick(id, false);
          }}
        />
      </Suspense>
      <Suspense fallback={null}>
        <MergeStylesDialog isOpen={dialogs.showMergeStyles} onClose={() => dialogs.setShowMergeStyles(false)} />
      </Suspense>
      <Suspense fallback={null}>
        <CreateTableDialog
          isOpen={dialogs.createTableState.isOpen}
          initialRange={dialogs.createTableState.range}
          onClose={() => dialogs.setCreateTableState((p) => ({ ...p, isOpen: false }))}
          onConfirm={guardMutation(tableHandlers.handleCreateTableConfirm, 'create a table')}
        />
      </Suspense>
      <Suspense fallback={null}>
        <DataValidationDialog
          isOpen={dialogs.dataValidationState.isOpen}
          initialRule={dialogs.dataValidationState.rule}
          onClose={() => dialogs.setDataValidationState((p) => ({ ...p, isOpen: false }))}
          onSave={guardMutation(cellHandlers.handleDataValidationSave, 'edit validation rules')}
        />
      </Suspense>
      <Suspense fallback={null}>
        <CommentDialog
          isOpen={dialogs.commentDialogState.isOpen}
          initialComment={dialogs.commentDialogState.initialText}
          cellId={dialogs.commentDialogState.cellId}
          onClose={() => dialogs.setCommentDialogState((p) => ({ ...p, isOpen: false }))}
          onSave={guardMutation(handleSaveComment, 'save comments')}
          onDelete={guardMutation(() => {
            cellHandlers.handleDeleteComment();
            dialogs.setCommentDialogState((p) => ({ ...p, isOpen: false }));
          }, 'delete comments')}
        />
      </Suspense>

      {/* Grid Context Menu */}
      {gridContextMenu && (
        <Suspense fallback={null}>
          <GridContextMenu
            isOpen={gridContextMenu.open}
            x={gridContextMenu.x}
            y={gridContextMenu.y}
            cellId={gridContextMenu.cellId}
            selectionCount={selectionMergeMeta.count}
            selectionRef={activeSelectionRef}
            hasMergedInSelection={selectionMergeMeta.hasMerged}
            isExactSingleMerge={selectionMergeMeta.isExactSingleMerge}
            onClose={() => setGridContextMenu((prev) => (prev ? { ...prev, open: false } : null))}
            onFormatNumber={guardMutation((format) => styleHandlers.handleStyleChange('format', format), 'format cells')}
            onFormatAlignment={guardMutation((key, val) => styleHandlers.handleStyleChange(key, val), 'format cells')}
            onMerge={guardMutation(cellHandlers.handleMerge, 'merge cells')}
            onCut={guardMutation(clipboardHandlers.handleCut, 'cut cells')}
            onCopy={clipboardHandlers.handleCopy}
            onPaste={guardMutation(clipboardHandlers.handlePaste, 'paste cells')}
            onPasteSpecial={guardMutation(clipboardHandlers.handlePasteSpecial, 'paste cells')}
            onInsertRow={guardMutation(cellHandlers.handleInsertRow, 'insert rows')}
            onInsertColumn={guardMutation(cellHandlers.handleInsertColumn, 'insert columns')}
            onDeleteRow={guardMutation(cellHandlers.handleDeleteRow, 'delete rows')}
            onDeleteColumn={guardMutation(cellHandlers.handleDeleteColumn, 'delete columns')}
            onDefineName={guardAction(handleDefineName)}
            onFilterByValue={guardMutation(handleFilterBySelectedValue, 'filter column')}
            onClear={guardMutation(cellHandlers.handleClear, 'clear cells')}
            onOpenFormatCells={dialogs.handleOpenFormatDialog}
            onInsertComment={handleOpenCommentDialog}
          />
        </Suspense>
      )}

      {/* Name Manager Dialog */}
      <Suspense fallback={null}>
        <NameManagerDialog
          isOpen={dialogs.showNameManager}
          onClose={() => dialogs.setShowNameManager(false)}
          namedRanges={namedRanges}
          activeSheetId={activeSheet.id}
          sheets={displayedSheets}
          currentSelectionRef={activeSelectionRef || 'A1'}
          onSaveNamedRanges={guardMutation(handleSaveNamedRanges, 'save named ranges')}
          onJumpToRef={(ref, sheetId) => {
            if (sheetId && sheetId !== activeSheet.id) {
              effectiveSetActiveSheetId(sheetId);
              window.setTimeout(() => handleGoTo(ref), 30);
              return;
            }
            handleGoTo(ref);
          }}
          initialCreateMode={dialogs.nameManagerCreateMode}
          onNotify={notify}
        />
      </Suspense>

      {/* Evaluate Formula Dialog */}
      <Suspense fallback={null}>
        <EvaluateFormulaDialog
          isOpen={dialogs.showEvaluateFormula}
          onClose={() => dialogs.setShowEvaluateFormula(false)}
          cellId={activeCell}
          formula={activeCell && cells[activeCell] ? cells[activeCell].raw : ''}
          cells={cells}
          sheetName={activeSheet.name}
        />
      </Suspense>

      {/* Goal Seek (What-If Analysis) Dialog */}
      <Suspense fallback={null}>
        <GoalSeekDialog
          isOpen={dialogs.showGoalSeek}
          onClose={() => dialogs.setShowGoalSeek(false)}
          sheets={displayedSheets}
          activeSheetId={activeSheet.id}
          activeCell={activeCell}
          onApplySolution={guardMutation(cellHandlers.handleApplyGoalSeek, 'apply Goal Seek result')}
        />
      </Suspense>

      {/* Scenario Snapshots Dialog */}
      <Suspense fallback={null}>
        <ScenarioSnapshotsDialog
          isOpen={dialogs.showScenarios}
          onClose={() => dialogs.setShowScenarios(false)}
          sheet={activeSheet}
          activeCell={activeCell}
          selectionRange={selectionRange}
          scenarios={scenarios}
          onSaveScenario={handleSaveScenario}
          onDeleteScenario={handleDeleteScenario}
          onApplyScenario={guardMutation((scenario: ScenarioSnapshot) => {
            cellHandlers.handleApplyScenario({
              sheetId: scenario.sheetId,
              name: scenario.name,
              values: scenario.values,
            });
          }, 'apply scenario snapshot')}
        />
      </Suspense>

      {/* Persistent Multi-Sheet Watch Window Panel */}
      <WatchWindowPanel
        isOpen={dialogs.showWatchWindow}
        onClose={() => dialogs.setShowWatchWindow(false)}
        sheets={displayedSheets}
        activeSheet={activeSheet}
        namedRanges={namedRanges}
        entries={watchEntries}
        onAddCurrentSelection={handleAddWatchSelection}
        onRemoveEntry={handleRemoveWatchEntry}
        onClearAll={handleClearWatches}
        onJumpToCell={guardAction(handleJumpToWatch)}
        hideOnMobile={showMobileEditor || mobileDrawerState.open}
      />

      {/* Keyboard Shortcuts Dialog */}
      <Suspense fallback={null}>
        <KeyboardShortcutsDialog isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />
      </Suspense>

      {/* CSV / XLSX Import Dialog */}
      <Suspense fallback={null}>
        <CSVImportDialog
          isOpen={showImportCSV}
          onClose={() => setShowImportCSV(false)}
          activeCell={activeCell}
          onImport={guardMutation(importCSV, 'import data')}
          onImportWorkbook={guardMutation(importWorkbook, 'import a workbook')}
        />
      </Suspense>

      {/* Conditional Formatting Rule Manager Dialog */}
      <Suspense fallback={null}>
        <ConditionalFormatDialog
          isOpen={dialogs.cfDialogState.open}
          onClose={() => dialogs.setCfDialogState((p) => ({ ...p, open: false }))}
          rules={conditionalFormats}
          currentSelectionRef={activeSelectionRef || activeCell || 'A1'}
          initialMode={dialogs.cfDialogState.mode}
          initialRuleType={dialogs.cfDialogState.initialRuleType}
          onSaveRules={guardMutation(cellHandlers.handleSaveCFRules, 'save conditional formatting rules')}
          onClearScope={guardMutation(cellHandlers.handleClearRules, 'clear conditional formatting rules')}
          onNotify={notify}
        />
      </Suspense>

      {/* Cross-Tab Pivot Summary Builder Dialog */}
      <Suspense fallback={null}>
        <PivotBuilderDialog
          isOpen={dialogs.showPivotBuilder}
          onClose={() => dialogs.setShowPivotBuilder(false)}
          cells={cells}
          sheetName={activeSheet.name}
          selectionRange={selectionRange}
          activeCell={activeCell}
          onCreatePivot={guardMutation(cellHandlers.handleCreatePivotSummary, 'create a Pivot Summary')}
        />
      </Suspense>

      {/* Grouped Data Subtotals Dialog */}
      <Suspense fallback={null}>
        <SubtotalDialog
          isOpen={dialogs.showSubtotalDialog}
          onClose={() => dialogs.setShowSubtotalDialog(false)}
          cells={cells}
          selectionRange={selectionRange}
          activeCell={activeCell}
          onApplySubtotals={guardMutation(cellHandlers.handleApplySubtotals, 'apply subtotals')}
          onRemoveSubtotals={guardMutation(cellHandlers.handleRemoveSubtotals, 'remove subtotals')}
        />
      </Suspense>

      {/* Visual Text-to-Columns Split Dialog */}
      <Suspense fallback={null}>
        <TextToColumnsDialog
          isOpen={dialogs.showTextToColumns}
          onClose={() => dialogs.setShowTextToColumns(false)}
          cells={cells}
          targetCellIds={
            selectionRange && selectionRange.length > 0
              ? selectionRange
              : activeCell
              ? [activeCell]
              : []
          }
          onApplySplit={guardMutation(cellHandlers.handleApplyTextToColumns, 'split text to columns')}
        />
      </Suspense>
    </div>
    </MotionConfig>
  );
};

export default AppRoot;
