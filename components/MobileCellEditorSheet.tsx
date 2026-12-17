import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import {
  X,
  Check,
  Trash2,
  ArrowDown,
  ArrowRight,
  Crosshair,
  ArrowLeft,
  FunctionSquare,
  Maximize2,
  Minimize2,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  WrapText,
  DollarSign,
  Percent,
  Eraser,
  Sparkles,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  AlertTriangle,
  Lock,
  Plus,
  FileSpreadsheet,
  Type,
  Eye,
  PaintBucket,
} from 'lucide-react';
import {
  cn,
  previewFormulaInHF,
  getActiveFunctionContext,
  getFunctionAutocompleteToken,
  extractFormulaReferences,
  autoCloseFormulaParens,
  isFormulaPointContext,
  getReferenceTargetAtCursor,
  setRefAbsolutismModeAtCursor,
  setRefAbsolutismModeAtSpan,
  setAllRefsAbsolutismMode,
  removeFormulaReferenceSpan,
  toggleRefAbsolutismAtCursor,
  formatAbsolutismLabel,
  filterLiveFormulaDiagnostics,
  shouldSuppressLiveFormulaError,
  isIncompleteFormula,
  explainFormulaError,
  parseCellId,
  getCellId,
  FormulaPointSession,
  FormulaPickMode,
  FormulaReferenceSpan,
  RefAbsolutismMode,
  useOverlayLayer,
} from '../utils';
import { CellStyle } from '../types';
import FunctionBrowserPanel from './FunctionBrowserPanel';
import ColorControlButton from './color/ColorControlButton';

export interface MobileLiveEdit {
  cellId: string;
  source: 'mobile';
  draft: string;
  initialValue: string;
  isDirty: boolean;
}

interface MobileCellEditorSheetProps {
  isOpen: boolean;
  initialView?: 'edit' | 'functions';
  onViewChange?: (view: 'edit' | 'functions') => void;
  onClose: () => void;
  cellId: string | null;
  rawValue: string;
  calculatedValue?: string;
  activeSheetName?: string;
  cells?: Record<string, { raw?: string; value?: string }>;
  currentStyle?: CellStyle;
  onToggleStyle?: (key: keyof CellStyle, val?: any) => void;
  onClearFormats?: () => void;
  onSave: (cellId: string, newValue: string) => boolean | void;
  onNavigate?: (direction: 'down' | 'right') => void;
  formulaSession?: FormulaPointSession | null;
  onFormulaSessionChange?: (session: FormulaPointSession | null) => void;
  onLiveEditChange?: (edit: MobileLiveEdit | null) => void;
  handedOffLiveEdit?: MobileLiveEdit | null;
  guardPulseCount?: number;
  isCellLocked?: boolean;
  isFormulaHidden?: boolean;
  onBlockedProtectedCell?: () => void;
}

const OPERATOR_CHIPS = ['=', '+', '-', '*', '/', '(', ')', ':', ',', '$'];

export const MobileCellEditorSheet: React.FC<MobileCellEditorSheetProps> = (props) => {
  return (
    <AnimatePresence>
      {props.isOpen && props.cellId && (
        <motion.div
          key="mobile-editor-sheet-shell"
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="w-full md:max-w-3xl md:mx-auto flex-shrink-0 z-40"
        >
          <MobileCellEditorSheetInner key={props.cellId} {...props} cellId={props.cellId} />
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface MobileCellEditorSheetInnerProps extends MobileCellEditorSheetProps {
  cellId: string;
}

const MobileCellEditorSheetInner: React.FC<MobileCellEditorSheetInnerProps> = ({
  initialView = 'edit',
  onViewChange,
  onClose,
  cellId,
  rawValue,
  calculatedValue,
  activeSheetName = 'Budget 2024',
  cells,
  currentStyle,
  onToggleStyle,
  onClearFormats,
  onSave,
  onNavigate,
  formulaSession,
  onFormulaSessionChange,
  onLiveEditChange,
  handedOffLiveEdit = null,
  guardPulseCount = 0,
  isCellLocked = false,
  isFormulaHidden = false,
  onBlockedProtectedCell,
}) => {
  const shouldHideFormula = Boolean(isFormulaHidden && rawValue.startsWith('='));
  const safeInitialRaw = shouldHideFormula ? '' : rawValue;
  const initialHandoff =
    !shouldHideFormula && handedOffLiveEdit && handedOffLiveEdit.cellId === cellId ? handedOffLiveEdit : null;
  const initialDraftValue = initialHandoff
    ? initialHandoff.draft
    : !shouldHideFormula && formulaSession && formulaSession.source === 'mobile' && formulaSession.cellId === cellId
    ? formulaSession.draft
    : safeInitialRaw;
  const initialBaselineValue = initialHandoff ? initialHandoff.initialValue : safeInitialRaw;

  const [draft, setDraft] = useState(initialDraftValue);
  const [baselineValue, setBaselineValue] = useState(initialBaselineValue);
  const [cursorPos, setCursorPos] = useState(initialDraftValue.length);
  const [activeView, setActiveView] = useState<'edit' | 'functions'>(initialView);
  const [prevInitialView, setPrevInitialView] = useState<'edit' | 'functions'>(initialView);
  const [isTall, setIsTall] = useState(false);
  const [isPeeking, setIsPeeking] = useState(false);
  const [isPickingOnGrid, setIsPickingOnGrid] = useState(false);
  const [pickMode, setPickMode] = useState<FormulaPickMode>(formulaSession?.pickMode ?? 'replace');
  const [showLockModes, setShowLockModes] = useState(false);
  const [showGuardHighlight, setShowGuardHighlight] = useState(false);
  const [prevGuardPulse, setPrevGuardPulse] = useState(guardPulseCount);
  const [trackedSession, setTrackedSession] = useState(formulaSession);
  const [isCompactKeyboardViewport, setIsCompactKeyboardViewport] = useState(false);
  const [showFormatStripOverride, setShowFormatStripOverride] = useState<boolean | null>(null);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const draftRef = useRef(draft);
  const cursorPosRef = useRef(cursorPos);
  const pickModeRef = useRef(pickMode);
  const lastReportedLiveEditRef = useRef<MobileLiveEdit | null>(null);
  const onLiveEditChangeRef = useRef(onLiveEditChange);

  if (initialView !== prevInitialView) {
    setPrevInitialView(initialView);
    setActiveView(initialView);
  }

  if (guardPulseCount !== prevGuardPulse) {
    setPrevGuardPulse(guardPulseCount);
    if (guardPulseCount > 0) {
      setShowGuardHighlight(true);
      if (isPeeking) setIsPeeking(false);
    }
  }

  if (formulaSession !== trackedSession) {
    setTrackedSession(formulaSession);
    if (formulaSession && formulaSession.source === 'mobile' && formulaSession.cellId === cellId) {
      if (formulaSession.draft !== draft || formulaSession.cursor !== cursorPos) {
        setDraft(formulaSession.draft);
        setCursorPos(formulaSession.cursor);
      }
      if (formulaSession.pickMode && formulaSession.pickMode !== pickMode) {
        setPickMode(formulaSession.pickMode);
      }
    }
  }

  useEffect(() => {
    draftRef.current = draft;
    cursorPosRef.current = cursorPos;
    pickModeRef.current = pickMode;
  }, [draft, cursorPos, pickMode]);

  useEffect(() => {
    onLiveEditChangeRef.current = onLiveEditChange;
  }, [onLiveEditChange]);

  // Clear live edit registration on unmount / close
  useEffect(() => {
    return () => {
      onLiveEditChangeRef.current?.(null);
    };
  }, []);

  // Focus text input when opening in edit view
  useEffect(() => {
    if (initialView !== 'edit') return;
    const timer = setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        const len = inputRef.current.value.length;
        inputRef.current.setSelectionRange(len, len);
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [initialView]);

  // Track mobile virtual keyboard height via visualViewport and prevent window scroll from hiding A/B/C headers
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncViewport = () => {
      const vv = window.visualViewport;
      const height = vv ? vv.height : window.innerHeight;
      setIsCompactKeyboardViewport(height < 520);
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
    };

    const rafId = window.requestAnimationFrame(syncViewport);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    window.addEventListener('scroll', syncViewport);

    return () => {
      window.cancelAnimationFrame(rafId);
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('scroll', syncViewport);
    };
  }, []);

  const showFormattingToolbar =
    showFormatStripOverride !== null ? showFormatStripOverride : !isCompactKeyboardViewport;

  // Report live edit status to parent orchestrator without redundant emissions
  useEffect(() => {
    const prev = lastReportedLiveEditRef.current;
    const nextEdit: MobileLiveEdit = {
      cellId,
      source: 'mobile',
      draft,
      initialValue: baselineValue,
      isDirty: draft !== baselineValue,
    };
    if (
      prev &&
      prev.cellId === nextEdit.cellId &&
      prev.source === nextEdit.source &&
      prev.draft === nextEdit.draft &&
      prev.initialValue === nextEdit.initialValue &&
      prev.isDirty === nextEdit.isDirty
    ) {
      return;
    }
    lastReportedLiveEditRef.current = nextEdit;
    onLiveEditChange?.(nextEdit);
  }, [cellId, draft, baselineValue, onLiveEditChange]);

  // Visual highlight timer + focus recovery when user tries to navigate away during an unfinished live edit
  useEffect(() => {
    if (!showGuardHighlight) return;
    if (!isPickingOnGrid && activeView === 'edit' && inputRef.current) {
      inputRef.current.focus();
    }
    const timer = setTimeout(() => setShowGuardHighlight(false), 1600);
    return () => clearTimeout(timer);
  }, [showGuardHighlight, isPickingOnGrid, activeView]);

  // Escape dismissal via LIFO overlay stack: Lock popover -> Pick mode -> Functions browser -> Close editor
  const handleEscape = useCallback(() => {
    if (showLockModes) {
      setShowLockModes(false);
      return;
    }
    if (isPickingOnGrid) {
      setIsPickingOnGrid(false);
      if (cellId) {
        onFormulaSessionChange?.({
          cellId,
          draft: draftRef.current,
          cursor: cursorPosRef.current,
          source: 'mobile',
          isPickingOnGrid: false,
          pickMode: pickModeRef.current,
        });
      }
      return;
    }
    if (activeView === 'functions') {
      setActiveView('edit');
      onViewChange?.('edit');
      return;
    }
    onLiveEditChange?.(null);
    onFormulaSessionChange?.(null);
    onClose();
  }, [showLockModes, isPickingOnGrid, activeView, cellId, onFormulaSessionChange, onViewChange, onLiveEditChange, onClose]);

  useOverlayLayer({
    isOpen: true,
    onClose: handleEscape,
    trapFocus: false,
    restoreFocus: false,
  });

  const publishSession = useCallback(
    (
      nextDraft: string,
      nextCursor: number,
      picking: boolean,
      overridePickMode?: FormulaPickMode,
      pointSpan?: { start: number; end: number } | null
    ) => {
      if (!cellId || !onFormulaSessionChange) return;
      onFormulaSessionChange({
        cellId,
        draft: nextDraft,
        cursor: nextCursor,
        source: 'mobile',
        isPickingOnGrid: picking,
        pickMode: overridePickMode ?? pickModeRef.current,
        pointStart: pointSpan === undefined ? undefined : pointSpan?.start,
        pointEnd: pointSpan === undefined ? undefined : pointSpan?.end,
      });
    },
    [cellId, onFormulaSessionChange]
  );

  const isDirty = draft !== baselineValue;

  const isDraftIncomplete = useMemo(
    () => draft.startsWith('=') && isIncompleteFormula(draft),
    [draft]
  );

  const livePreview = useMemo(() => {
    if (!draft.startsWith('=')) return null;
    const preview = previewFormulaInHF(draft, activeSheetName);
    if (preview && shouldSuppressLiveFormulaError(draft, true, preview.isError)) {
      return null;
    }
    return preview;
  }, [draft, activeSheetName]);

  const formulaDiagnostics = useMemo(
    () => filterLiveFormulaDiagnostics(draft, { isEditing: true, isPicking: isPickingOnGrid }),
    [draft, isPickingOnGrid]
  );
  const primaryDiagnostic = formulaDiagnostics[0] ?? null;

  const errorExplanation = useMemo(() => {
    if (isDraftIncomplete) return null;
    if (livePreview?.isError) return explainFormulaError(livePreview.value);
    if (draft.startsWith('=') && !isDirty && calculatedValue) {
      return explainFormulaError(calculatedValue);
    }
    return null;
  }, [isDraftIncomplete, livePreview, draft, isDirty, calculatedValue]);

  const activeFnHelp = useMemo(() => getActiveFunctionContext(draft, cursorPos), [draft, cursorPos]);

  const autocompleteResult = useMemo(
    () => getFunctionAutocompleteToken(draft, cursorPos, 6),
    [draft, cursorPos]
  );
  const matchingAutocomplete = autocompleteResult?.matches || [];

  const formulaReferences = useMemo(() => extractFormulaReferences(draft), [draft]);

  const pointContext = useMemo(
    () => isFormulaPointContext(draft, cursorPos, pickMode),
    [draft, cursorPos, pickMode]
  );

  const targetReference = useMemo(
    () => getReferenceTargetAtCursor(draft, cursorPos, formulaSession),
    [draft, cursorPos, formulaSession]
  );

  // Detect contiguous numeric cells directly above or left of active cell for 1-tap formula range
  const suggestedRange = useMemo(() => {
    if (!cellId || !cells) return null;
    const coords = parseCellId(cellId);
    if (!coords) return null;

    const hasNumeric = (id: string) => {
      const val = cells[id]?.value;
      if (val === undefined || val === null || val === '') return false;
      return !Number.isNaN(Number(String(val).replace(/[$,%]/g, '')));
    };

    let topRow = coords.row - 1;
    while (topRow >= 0 && hasNumeric(getCellId(coords.col, topRow))) {
      topRow--;
    }
    const aboveEnd = coords.row - 1;
    const aboveStart = topRow + 1;
    if (aboveEnd - aboveStart >= 1) {
      return `${getCellId(coords.col, aboveStart)}:${getCellId(coords.col, aboveEnd)}`;
    }

    let leftCol = coords.col - 1;
    while (leftCol >= 0 && hasNumeric(getCellId(leftCol, coords.row))) {
      leftCol--;
    }
    const leftEnd = coords.col - 1;
    const leftStart = leftCol + 1;
    if (leftEnd - leftStart >= 1) {
      return `${getCellId(leftStart, coords.row)}:${getCellId(leftEnd, coords.row)}`;
    }

    return null;
  }, [cellId, cells]);

  const insertToken = (token: string) => {
    const el = inputRef.current;
    const isInputFocused = Boolean(el && document.activeElement === el);
    let next: string;
    let nextPos: number;

    if (token === '=' && !draft.startsWith('=')) {
      next = `=${draft}`;
      nextPos = 1;
    } else {
      const base = draft;
      const start = isInputFocused ? (el!.selectionStart ?? cursorPos) : cursorPos;
      const end = isInputFocused ? (el!.selectionEnd ?? cursorPos) : cursorPos;
      const safeStart = Math.max(0, Math.min(start, base.length));
      const safeEnd = Math.max(safeStart, Math.min(end, base.length));
      next = base.slice(0, safeStart) + token + base.slice(safeEnd);
      nextPos = safeStart + token.length;
    }

    setDraft(next);
    setCursorPos(nextPos);
    publishSession(next, nextPos, isPickingOnGrid);

    setTimeout(() => {
      if (inputRef.current) {
        if (!isPickingOnGrid) {
          inputRef.current.focus();
        }
        try {
          inputRef.current.setSelectionRange(nextPos, nextPos);
        } catch {
          // ignore selection range update when unfocused
        }
      }
    }, 0);
  };

  const handleSelectFunction = (fnName: string) => {
    const el = inputRef.current;
    const isInputFocused = Boolean(el && document.activeElement === el);
    const call = `${fnName}(`;
    let next: string;
    let nextPos: number;

    if (!draft.trim()) {
      next = `=${call})`;
      nextPos = next.length - 1;
    } else if (!draft.startsWith('=')) {
      next = `=${call}${draft})`;
      nextPos = `=${call}`.length;
    } else {
      const start = isInputFocused ? (el!.selectionStart ?? cursorPos) : cursorPos;
      const end = isInputFocused ? (el!.selectionEnd ?? cursorPos) : cursorPos;
      const safeStart = Math.max(0, Math.min(start, draft.length));
      const safeEnd = Math.max(safeStart, Math.min(end, draft.length));
      const suffix = draft.slice(safeEnd);
      const needsClose = suffix.startsWith(')') ? '' : ')';
      next = draft.slice(0, safeStart) + call + needsClose + suffix;
      nextPos = safeStart + call.length;
    }

    setDraft(next);
    setCursorPos(nextPos);
    setActiveView('edit');
    onViewChange?.('edit');
    publishSession(next, nextPos, isPickingOnGrid);

    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(nextPos, nextPos);
      }
    }, 0);
  };

  const handleAutocompleteTap = (fnName: string) => {
    const start = autocompleteResult ? autocompleteResult.start : cursorPos;
    const call = `${fnName}(`;
    const suffix = draft.slice(cursorPos);
    const needsClose = suffix.startsWith(')') ? '' : ')';
    const next = draft.slice(0, start) + call + needsClose + suffix;
    const nextPos = start + call.length;

    setDraft(next);
    setCursorPos(nextPos);
    publishSession(next, nextPos, isPickingOnGrid);

    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(nextPos, nextPos);
      }
    }, 0);
  };

  const toggleGridPickMode = () => {
    if (isPickingOnGrid) {
      setIsPickingOnGrid(false);
      publishSession(draft, cursorPos, false, pickMode);
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          const safePos = Math.max(0, Math.min(cursorPos, draft.length));
          inputRef.current.setSelectionRange(safePos, safePos);
        }
      }, 30);
      return;
    }

    let nextDraft = draft;
    let nextCursor = inputRef.current?.selectionStart ?? cursorPos;
    if (!nextDraft.startsWith('=')) {
      nextDraft = `=${nextDraft}`;
      nextCursor = nextDraft.length;
      setDraft(nextDraft);
      setCursorPos(nextCursor);
    } else if (!isFormulaPointContext(nextDraft, nextCursor, pickMode).canPoint) {
      const lastCloseIdx = nextDraft.lastIndexOf(')');
      if (lastCloseIdx > 0 && nextCursor >= lastCloseIdx && /^\s*$/.test(nextDraft.slice(lastCloseIdx + 1))) {
        nextCursor = lastCloseIdx;
        setCursorPos(nextCursor);
      }
    }
    // Dismiss mobile virtual keyboard during Pick mode so the sheet viewport has full room to scroll & tap
    inputRef.current?.blur();
    setActiveView('edit');
    onViewChange?.('edit');
    setIsPickingOnGrid(true);
    publishSession(nextDraft, nextCursor, true, pickMode);
  };

  const handlePickModeChange = (nextMode: FormulaPickMode) => {
    setPickMode(nextMode);
    publishSession(draft, cursorPos, isPickingOnGrid, nextMode);
  };

  const handleSelectRefChip = (span: FormulaReferenceSpan) => {
    const nextCursor = span.end;
    setDraft(draft);
    setCursorPos(nextCursor);
    setPickMode('replace');
    setActiveView('edit');
    onViewChange?.('edit');
    if (!isPickingOnGrid) {
      inputRef.current?.blur();
      setIsPickingOnGrid(true);
    }
    publishSession(draft, nextCursor, true, 'replace', { start: span.start, end: span.end });
  };

  const handleRemoveRefChip = (spanIdx: number) => {
    const removed = removeFormulaReferenceSpan(draft, spanIdx);
    setDraft(removed.nextFormula);
    setCursorPos(removed.nextCursor);
    publishSession(removed.nextFormula, removed.nextCursor, isPickingOnGrid, pickMode, null);
  };

  const revertDraft = () => {
    setDraft(baselineValue);
    setCursorPos(baselineValue.length);
    setPickMode('replace');
    setShowLockModes(false);
    publishSession(baselineValue, baselineValue.length, false, 'replace', null);
    setIsPickingOnGrid(false);
    inputRef.current?.focus();
  };

  const commit = (move?: 'down' | 'right') => {
    if (isCellLocked) {
      onBlockedProtectedCell?.();
      return;
    }
    const finalVal = draft.startsWith('=') ? autoCloseFormulaParens(draft) : draft;
    const accepted = onSave(cellId, finalVal);
    if (accepted === false) {
      setShowGuardHighlight(true);
      focusDraftCaret(draft.length);
      return;
    }
    setBaselineValue(finalVal);
    setShowGuardHighlight(false);
    setShowLockModes(false);
    onLiveEditChange?.(null);
    onFormulaSessionChange?.(null);
    setIsPickingOnGrid(false);
    if (move && onNavigate) {
      onNavigate(move);
    } else {
      onClose();
    }
  };

  const closeSheet = () => {
    setShowGuardHighlight(false);
    setShowLockModes(false);
    onLiveEditChange?.(null);
    onFormulaSessionChange?.(null);
    setIsPickingOnGrid(false);
    onClose();
  };

  const focusDraftCaret = (pos: number) => {
    setTimeout(() => {
      if (inputRef.current) {
        if (!isPickingOnGrid) inputRef.current.focus();
        try {
          inputRef.current.setSelectionRange(pos, pos);
        } catch {
          // ignore
        }
      }
    }, 0);
  };

  const handleToggleRefAbsolutism = () => {
    if (!draft.startsWith('=')) return;
    const caret = inputRef.current?.selectionStart ?? cursorPos;
    const target = targetReference;
    if (target) {
      const cycleOrder: RefAbsolutismMode[] = ['relative', 'absolute', 'rowAbsolute', 'colAbsolute'];
      const nextMode = cycleOrder[(cycleOrder.indexOf(target.lockMode) + 1) % cycleOrder.length];
      const res = setRefAbsolutismModeAtSpan(draft, target.index, nextMode);
      if (!res.changed) return;
      setDraft(res.nextFormula);
      setCursorPos(res.nextCursor);
      publishSession(res.nextFormula, res.nextCursor, isPickingOnGrid, pickMode, {
        start: res.pointStart,
        end: res.pointEnd,
      });
      focusDraftCaret(res.nextCursor);
      return;
    }
    const cycled = toggleRefAbsolutismAtCursor(draft, caret);
    if (!cycled.changed) return;
    setDraft(cycled.nextFormula);
    setCursorPos(cycled.nextCursor);
    publishSession(cycled.nextFormula, cycled.nextCursor, isPickingOnGrid, pickMode);
    focusDraftCaret(cycled.nextCursor);
  };

  const handleSetRefLockMode = (mode: RefAbsolutismMode) => {
    if (!draft.startsWith('=')) return;
    const caret = inputRef.current?.selectionStart ?? cursorPos;
    if (targetReference) {
      const res = setRefAbsolutismModeAtSpan(draft, targetReference.index, mode);
      if (!res.changed) return;
      setDraft(res.nextFormula);
      setCursorPos(res.nextCursor);
      publishSession(res.nextFormula, res.nextCursor, isPickingOnGrid, pickMode, {
        start: res.pointStart,
        end: res.pointEnd,
      });
      focusDraftCaret(res.nextCursor);
      return;
    }
    const res = setRefAbsolutismModeAtCursor(draft, caret, mode);
    if (!res.changed) return;
    setDraft(res.nextFormula);
    setCursorPos(res.nextCursor);
    publishSession(res.nextFormula, res.nextCursor, isPickingOnGrid, pickMode);
    focusDraftCaret(res.nextCursor);
  };

  const handleSetAllRefsLockMode = (mode: RefAbsolutismMode) => {
    if (!draft.startsWith('=')) return;
    const res = setAllRefsAbsolutismMode(draft, mode);
    if (!res.changed) return;
    setDraft(res.nextFormula);
    setCursorPos(res.nextCursor);
    publishSession(res.nextFormula, res.nextCursor, isPickingOnGrid, pickMode, null);
    focusDraftCaret(res.nextCursor);
  };

  const applyQuickFix = (nextValue: string) => {
    setDraft(nextValue);
    setCursorPos(nextValue.length);
    publishSession(nextValue, nextValue.length, isPickingOnGrid);
    focusDraftCaret(nextValue.length);
  };

  const heightClass = isPeeking
    ? 'h-auto'
    : isTall
    ? 'h-[50dvh] min-h-[240px] max-h-[430px]'
    : activeView === 'functions'
    ? 'h-[40dvh] min-h-[220px] max-h-[340px]'
    : isPickingOnGrid
    ? 'h-auto max-h-[210px]'
    : isCompactKeyboardViewport
    ? 'h-auto max-h-[220px]'
    : 'h-auto min-h-[172px] max-h-[290px]';

  const dragControls = useDragControls();

  return (
    <motion.section
      aria-label={`Edit cell ${cellId}`}
      data-mobile-editor-sheet="true"
      drag="y"
      dragControls={dragControls}
      dragListener={false}
      dragConstraints={{ top: -48, bottom: 180 }}
      dragElastic={0.18}
      dragSnapToOrigin
      onDragEnd={(_, info) => {
        if (info.offset.y < -36 || info.velocity.y < -420) {
          if (isPeeking) {
            setIsPeeking(false);
          } else {
            setIsTall(true);
          }
        } else if (info.offset.y > 40 || info.velocity.y > 420) {
          if (isTall) {
            setIsTall(false);
          } else if (!isPeeking) {
            setIsPeeking(true);
          } else {
            closeSheet();
          }
        }
      }}
      className={cn(
        'w-full rounded-t-2xl md:border-x bg-white border-t border-slate-200 shadow-[0_-10px_30px_rgba(15,23,42,0.14)] flex flex-col overflow-hidden pb-safe transition-[height,max-height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
        heightClass
      )}
    >
      {/* Grab Handle & Excel Name Box Header (stays visible in Peek mode) */}
      <div className="bg-white border-b border-slate-200/80 flex-shrink-0">
        <div
          onPointerDown={(e) => dragControls.start(e)}
          className="pt-2 pb-1 flex justify-center md:hidden touch-none cursor-grab active:cursor-grabbing"
          title="Drag up to expand or down to peek"
        >
          <div className="w-10 h-1 rounded-full bg-slate-300" aria-hidden="true" />
        </div>
        <div className="h-10 px-2.5 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-6 h-6 rounded-md bg-[#107c41] text-white flex items-center justify-center shadow-2xs flex-shrink-0">
              <FileSpreadsheet size={13} />
            </div>
            <span className="font-mono font-bold text-xs text-[#0f5e32] bg-[#edf7f1] border border-[#107c41]/30 px-2 py-0.5 rounded tabular-nums flex-shrink-0">
              {cellId}
            </span>
            {isPeeking ? (
              <span className="text-xs font-mono text-slate-600 truncate">
                {draft || <span className="text-slate-400 italic">empty</span>}
              </span>
            ) : isDraftIncomplete ? (
              <span className="text-[11px] font-medium text-slate-500 truncate">
                fx building…
              </span>
            ) : (
              (livePreview || (!isDirty && rawValue.startsWith('=') && calculatedValue !== undefined)) && (
                <span
                  className={cn(
                    'text-xs font-mono tabular-nums truncate',
                    livePreview?.isError ? 'text-rose-600 font-semibold' : 'text-[#107c41] font-semibold'
                  )}
                >
                  = {livePreview ? livePreview.value || '0' : calculatedValue}
                </span>
              )
            )}
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            {isPeeking ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsPeeking(false)}
                  aria-label="Show full editor"
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronUp size={13} />
                  <span>Editor</span>
                </button>
                <button
                  type="button"
                  onClick={() => commit()}
                  aria-label="Done editing"
                  className="h-8 px-2.5 rounded-lg bg-[#107c41] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check size={13} />
                  <span>Done</span>
                </button>
              </>
            ) : (
              <>
                {isDirty && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={revertDraft}
                    aria-label="Revert draft"
                    title="Revert unsaved text"
                    className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw size={12} />
                    <span>Revert</span>
                  </button>
                )}

                {/* Live Sheet Range Pick Toggle */}
                <button
                  type="button"
                  onClick={toggleGridPickMode}
                  aria-pressed={isPickingOnGrid}
                  className={cn(
                    'h-8 px-2 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#107c41]',
                    isPickingOnGrid
                      ? 'bg-[#107c41] text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  )}
                >
                  <Crosshair size={13} />
                  <span>{isPickingOnGrid ? 'Picking' : 'Pick'}</span>
                </button>

                {onToggleStyle && activeView === 'edit' && !isPickingOnGrid && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowFormatStripOverride(!showFormattingToolbar)}
                    aria-label="Toggle formatting controls"
                    aria-pressed={showFormattingToolbar}
                    title="Formatting controls"
                    className={cn(
                      'h-8 px-2 rounded-lg text-xs font-semibold border inline-flex items-center gap-1 transition-colors cursor-pointer',
                      showFormattingToolbar
                        ? 'bg-[#edf7f1] border-[#107c41]/45 text-[#0f5e32]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    <Type size={13} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsPeeking(true)}
                  aria-label="Peek sheet and headers"
                  title="Minimize editor to peek sheet & column headers"
                  className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Eye size={13} />
                  <span>Peek</span>
                </button>

                {!isPickingOnGrid && (
                  <button
                    type="button"
                    onClick={() => setIsTall((prev) => !prev)}
                    aria-label={isTall ? 'Compact editor height' : 'Expand editor height'}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    {isTall ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={closeSheet}
              aria-label="Cancel and close editor"
              className={cn(
                'h-8 w-8 flex items-center justify-center rounded-lg transition-colors cursor-pointer',
                showGuardHighlight
                  ? 'bg-amber-100 text-rose-600 ring-2 ring-amber-400'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
              )}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {!isPeeking && (
          <motion.div
            key="editor-sheet-body"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            {/* Top Text & Formatting Controls Strip (hidden during Pick mode to maximize sheet view) */}
            <AnimatePresence initial={false}>
              {onToggleStyle && activeView === 'edit' && showFormattingToolbar && !isPickingOnGrid && (
                <motion.div
                  key="mobile-editor-format-strip"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden flex-shrink-0"
                >
                  <div
                    aria-label="Text and cell formatting"
                    className="px-2.5 py-1.5 border-b border-slate-200/70 bg-[#f6f8f7] flex items-center gap-1.5 overflow-x-auto no-scrollbar"
                  >
              {/* Font Style: Bold / Italic / Underline */}
              <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white divide-x divide-slate-200 flex-shrink-0">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('bold', !currentStyle?.bold)}
                  aria-label="Toggle bold"
                  aria-pressed={!!currentStyle?.bold}
                  className={cn(
                    'h-8 w-8 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.bold ? 'bg-[#107c41] text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <Bold size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('italic', !currentStyle?.italic)}
                  aria-label="Toggle italic"
                  aria-pressed={!!currentStyle?.italic}
                  className={cn(
                    'h-8 w-8 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.italic ? 'bg-[#107c41] text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <Italic size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('underline', !currentStyle?.underline)}
                  aria-label="Toggle underline"
                  aria-pressed={!!currentStyle?.underline}
                  className={cn(
                    'h-8 w-8 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.underline ? 'bg-[#107c41] text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <Underline size={14} />
                </button>
              </div>

              {/* Alignment: Left / Center / Right */}
              <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white divide-x divide-slate-200 flex-shrink-0">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('align', 'left')}
                  aria-label="Align left"
                  aria-pressed={currentStyle?.align === 'left'}
                  className={cn(
                    'h-8 w-8 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.align === 'left' ? 'bg-[#107c41] text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <AlignLeft size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('align', 'center')}
                  aria-label="Align center"
                  aria-pressed={currentStyle?.align === 'center'}
                  className={cn(
                    'h-8 w-8 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.align === 'center' ? 'bg-[#107c41] text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <AlignCenter size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('align', 'right')}
                  aria-label="Align right"
                  aria-pressed={currentStyle?.align === 'right'}
                  className={cn(
                    'h-8 w-8 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.align === 'right' ? 'bg-[#107c41] text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <AlignRight size={14} />
                </button>
              </div>

              {/* Wrap Text & Quick Number Format */}
              <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white divide-x divide-slate-200 flex-shrink-0">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('wrapText', !currentStyle?.wrapText)}
                  aria-label="Toggle wrap text"
                  aria-pressed={!!currentStyle?.wrapText}
                  className={cn(
                    'h-8 w-8 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.wrapText ? 'bg-[#107c41] text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <WrapText size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('format', currentStyle?.format === 'currency' ? 'general' : 'currency')}
                  aria-label="Toggle currency format"
                  aria-pressed={currentStyle?.format === 'currency'}
                  className={cn(
                    'h-8 w-8 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.format === 'currency' ? 'bg-[#107c41] text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <DollarSign size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('format', currentStyle?.format === 'percent' ? 'general' : 'percent')}
                  aria-label="Toggle percent format"
                  aria-pressed={currentStyle?.format === 'percent'}
                  className={cn(
                    'h-8 w-8 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.format === 'percent' ? 'bg-[#107c41] text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <Percent size={14} />
                </button>
              </div>

              {/* Quick Text Color, Fill Color, Clear Format */}
              <div className="inline-flex items-center border border-[var(--lt-border)] rounded-lg overflow-hidden bg-[var(--lt-bg-surface)] divide-x divide-[var(--lt-border)] flex-shrink-0">
                <ColorControlButton
                  title="Font Color"
                  role="font"
                  currentColor={currentStyle?.color || undefined}
                  referenceColor={currentStyle?.bg && currentStyle.bg !== 'transparent' ? currentStyle.bg : '#FFFFFF'}
                  allowAutomatic
                  automaticLabel="Automatic"
                  onSelectColor={(c) => onToggleStyle('color', c)}
                  onResetAutomatic={() => onToggleStyle('color', '')}
                >
                  {({ triggerRef, isPopoverOpen, togglePopover }) => (
                    <button
                      ref={triggerRef}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={togglePopover}
                      aria-label="Font Color"
                      aria-expanded={isPopoverOpen}
                      className={cn(
                        'h-8 px-2.5 flex flex-col items-center justify-center text-xs font-extrabold transition-colors cursor-pointer',
                        isPopoverOpen
                          ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)]'
                          : 'text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)]'
                      )}
                    >
                      <span className="leading-none" style={{ color: currentStyle?.color || 'currentColor' }}>A</span>
                      <span
                        data-preserve-fill="true"
                        data-swatch="true"
                        className="w-3.5 h-1 rounded-xs mt-0.5"
                        style={{ backgroundColor: currentStyle?.color || '#DC2626' }}
                      />
                    </button>
                  )}
                </ColorControlButton>
                <ColorControlButton
                  title="Fill Color"
                  role="fill"
                  currentColor={currentStyle?.bg && currentStyle.bg !== 'transparent' ? currentStyle.bg : undefined}
                  referenceColor={currentStyle?.color || '#0F172A'}
                  allowAutomatic
                  automaticLabel="No Fill Color"
                  onSelectColor={(c) => onToggleStyle('bg', c || 'transparent')}
                  onResetAutomatic={() => onToggleStyle('bg', 'transparent')}
                >
                  {({ triggerRef, isPopoverOpen, togglePopover }) => (
                    <button
                      ref={triggerRef}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={togglePopover}
                      aria-label="Fill Color"
                      aria-expanded={isPopoverOpen}
                      className={cn(
                        'h-8 px-2.5 flex flex-col items-center justify-center transition-colors cursor-pointer',
                        isPopoverOpen
                          ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)]'
                          : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
                      )}
                    >
                      <PaintBucket size={12} />
                      <span
                        data-preserve-fill="true"
                        data-swatch="true"
                        className="w-3.5 h-1 rounded-xs mt-0.5 border border-[var(--lt-border-strong)]"
                        style={{ backgroundColor: currentStyle?.bg && currentStyle.bg !== 'transparent' ? currentStyle.bg : 'transparent' }}
                      />
                    </button>
                  )}
                </ColorControlButton>
                {onClearFormats && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={onClearFormats}
                    aria-label="Clear cell formatting"
                    className="h-8 w-8 flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-slate-100 cursor-pointer"
                  >
                    <Eraser size={14} />
                  </button>
                )}
              </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence initial={false}>
              {showGuardHighlight && (
                <motion.div
                  key="mobile-editor-guard-banner"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden flex-shrink-0"
                >
                  <div className="px-3 py-1 bg-amber-50 border-b border-amber-200 text-[11px] font-medium text-amber-900 flex items-center justify-between">
                    <span>Unsaved live edit in {cellId} — tap Done (✓) or Cancel (✕) first.</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Body */}
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              {activeView === 'edit' ? (
                <div className="flex-1 min-h-0 flex flex-col px-2.5 py-2 gap-1.5 overflow-y-auto overflow-x-hidden">
              {/* Contextual Row: Picking Banner (with Edit Ref vs + Multi toggle) / Autocomplete / Syntax Help */}
              {isPickingOnGrid ? (
                <div
                  data-mobile-pick-banner="true"
                  className="flex items-center justify-between gap-2 text-xs text-[#0f5e32] bg-[#edf7f1] border border-[#107c41]/30 px-2 py-1 rounded-lg flex-shrink-0"
                >
                  <div className="flex items-center gap-1 bg-white border border-[#107c41]/30 rounded-md p-0.5 flex-shrink-0">
                    <button
                      type="button"
                      data-mobile-pick-mode="replace"
                      aria-pressed={pickMode === 'replace'}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handlePickModeChange('replace')}
                      className={cn(
                        'h-6 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
                        pickMode === 'replace'
                          ? 'bg-[#107c41] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      )}
                    >
                      Edit Ref
                    </button>
                    <button
                      type="button"
                      data-mobile-pick-mode="multi"
                      aria-pressed={pickMode === 'multi'}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handlePickModeChange('multi')}
                      className={cn(
                        'h-6 px-2 rounded text-[11px] font-semibold inline-flex items-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap',
                        pickMode === 'multi'
                          ? 'bg-[#107c41] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      )}
                    >
                      <Plus size={11} />
                      <span>Multi</span>
                    </button>
                  </div>

                  <span className="truncate text-[11px] font-medium min-w-0">
                    {!pointContext.canPoint
                      ? 'Tap an operator (+ , =) to pick more'
                      : pickMode === 'multi'
                      ? 'Scroll sheet, tap cells to add (,Cell)'
                      : targetReference
                      ? `Tap sheet to replace ${targetReference.rawRef}`
                      : 'Scroll sheet & tap cell or drag corners'}
                  </span>

                  <button
                    type="button"
                    onClick={toggleGridPickMode}
                    className="font-semibold text-[#107c41] hover:underline whitespace-nowrap shrink-0 text-[11px] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              ) : matchingAutocomplete.length > 0 ? (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-shrink-0">
                  {matchingAutocomplete.map((fn) => (
                    <button
                      key={fn}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleAutocompleteTap(fn)}
                      className="h-7 px-2.5 rounded-md bg-[#107c41] text-white font-mono text-xs font-semibold flex-shrink-0 active:bg-[#0e6b38] cursor-pointer"
                    >
                      {fn}(
                    </button>
                  ))}
                </div>
              ) : activeFnHelp ? (
                <div className="flex items-center gap-1 text-[11px] font-mono text-slate-600 overflow-x-auto no-scrollbar flex-shrink-0">
                  <span className="font-bold text-[#107c41]">{activeFnHelp.name}(</span>
                  {activeFnHelp.definition.params.map((p, idx) => {
                    const isActive =
                      idx === Math.min(activeFnHelp.activeParamIndex, activeFnHelp.definition.params.length - 1);
                    return (
                      <span key={idx} className={isActive ? 'text-slate-900 font-bold underline' : 'text-slate-400'}>
                        {p}
                        {idx < activeFnHelp.definition.params.length - 1 ? ', ' : ''}
                      </span>
                    );
                  })}
                  <span className="font-bold text-[#107c41]">)</span>
                  <span className="font-sans text-slate-400 ml-1 truncate">— {activeFnHelp.definition.description}</span>
                </div>
              ) : null}

              {/* Interactive Picked References Strip (tap any chip to edit/replace on grid, or remove with ×) */}
              {formulaReferences.length > 0 && (
                <div
                  data-mobile-refs-strip="true"
                  className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-shrink-0 py-0.5"
                >
                  <span className="text-[11px] font-semibold text-slate-500 flex-shrink-0">
                    Refs:
                  </span>
                  {formulaReferences.map((span, idx) => {
                    const isTargeted = targetReference?.index === idx;
                    return (
                      <div
                        key={`${span.rawRef}-${span.start}-${idx}`}
                        className={cn(
                          'inline-flex items-center rounded-md border text-[11px] font-mono flex-shrink-0 transition-all',
                          isTargeted
                            ? 'bg-[#edf7f1] border-[#107c41] ring-1 ring-[#107c41] shadow-2xs'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        )}
                      >
                        <button
                          type="button"
                          data-mobile-ref-chip={span.rawRef}
                          aria-pressed={isTargeted}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleSelectRefChip(span)}
                          title={`Edit ${span.rawRef} on sheet`}
                          className="h-6 pl-2 pr-1.5 font-semibold inline-flex items-center gap-1 cursor-pointer"
                          style={{ color: span.color }}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                            style={{ backgroundColor: span.color }}
                          />
                          <span>{span.rawRef}</span>
                        </button>
                        <button
                          type="button"
                          data-mobile-ref-remove={span.rawRef}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleRemoveRefChip(idx)}
                          aria-label={`Remove ${span.rawRef}`}
                          className="h-6 w-5 flex items-center justify-center text-slate-400 hover:text-rose-600 border-l border-slate-200/80 cursor-pointer"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Original Excel 4-Mode $A$1 Reference Lock Strip */}
              <AnimatePresence initial={false}>
                {draft.startsWith('=') && showLockModes && (
                  <motion.div
                    key="mobile-editor-lock-panel"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden flex-shrink-0"
                  >
                    <div
                      data-mobile-lock-panel="true"
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50/80 border border-indigo-200 overflow-x-auto no-scrollbar"
                    >
                      <span className="text-[11px] font-semibold text-indigo-700 mr-0.5 flex-shrink-0">
                        Lock:
                      </span>
                      {(
                        [
                          { mode: 'absolute', sample: '$A$1', label: 'Both' },
                          { mode: 'rowAbsolute', sample: 'A$1', label: 'Row' },
                          { mode: 'colAbsolute', sample: '$A1', label: 'Col' },
                          { mode: 'relative', sample: 'A1', label: 'None' },
                        ] as const
                      ).map((opt) => {
                        const isActive = targetReference?.lockMode === opt.mode;
                        return (
                          <button
                            key={opt.mode}
                            type="button"
                            data-mobile-lock-mode={opt.mode}
                            aria-pressed={isActive}
                            disabled={!targetReference && formulaReferences.length === 0}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSetRefLockMode(opt.mode)}
                            className={cn(
                              'h-6 px-2 rounded border text-[11px] font-mono font-semibold inline-flex items-center gap-1 flex-shrink-0 transition-colors cursor-pointer disabled:opacity-40',
                              isActive
                                ? 'bg-indigo-600 border-indigo-600 text-white'
                                : 'bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100/70'
                            )}
                          >
                            <span>{opt.sample}</span>
                            <span className="font-sans text-[10px] opacity-80">{opt.label}</span>
                          </button>
                        );
                      })}
                      {formulaReferences.length > 1 && (
                        <>
                          <button
                            type="button"
                            data-mobile-lock-all="absolute"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSetAllRefsLockMode('absolute')}
                            className="h-6 px-2 rounded border border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-100/70 text-[10px] font-semibold flex-shrink-0 cursor-pointer whitespace-nowrap"
                          >
                            Lock All
                          </button>
                          <button
                            type="button"
                            data-mobile-lock-all="relative"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSetAllRefsLockMode('relative')}
                            className="h-6 px-2 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-[10px] font-semibold flex-shrink-0 cursor-pointer whitespace-nowrap"
                          >
                            Unlock All
                          </button>
                        </>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Formula Format Warning / Quick-Fix Strip */}
              {(primaryDiagnostic || errorExplanation) && (
                <div
                  data-formula-diagnostic="true"
                  className={cn(
                    'flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg border text-[11px] flex-shrink-0',
                    primaryDiagnostic?.severity === 'error' || errorExplanation
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  )}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AlertTriangle
                      size={12}
                      className={cn(
                        'flex-shrink-0',
                        primaryDiagnostic?.severity === 'error' || errorExplanation ? 'text-rose-600' : 'text-amber-600'
                      )}
                    />
                    <span className="truncate font-medium">
                      {primaryDiagnostic ? primaryDiagnostic.message : errorExplanation}
                    </span>
                  </div>
                  {primaryDiagnostic?.quickFixLabel && primaryDiagnostic.quickFixValue && (
                    <button
                      type="button"
                      data-formula-quickfix="true"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyQuickFix(primaryDiagnostic.quickFixValue!)}
                      className={cn(
                        'px-2 py-0.5 rounded bg-white border font-semibold text-[11px] flex-shrink-0 cursor-pointer',
                        primaryDiagnostic.severity === 'error'
                          ? 'border-rose-300 text-rose-900 active:bg-rose-100'
                          : 'border-amber-300 text-amber-900 active:bg-amber-100'
                      )}
                    >
                      {primaryDiagnostic.quickFixLabel}
                    </button>
                  )}
                </div>
              )}

              {/* Excel Formula Bar Input Row with fx Launcher */}
              <div className="flex items-stretch gap-1.5 flex-1 flex-shrink-0">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setActiveView('functions');
                    onViewChange?.('functions');
                  }}
                  aria-label="Insert function"
                  title="Insert Excel function (fx)"
                  className="w-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-[#edf7f1] hover:border-[#107c41]/40 text-[#107c41] flex flex-col items-center justify-center gap-0.5 flex-shrink-0 cursor-pointer"
                >
                  <FunctionSquare size={16} />
                </button>
                <textarea
                  ref={inputRef}
                  aria-label="Cell formula or value"
                  readOnly={isCellLocked || shouldHideFormula}
                  placeholder={
                    shouldHideFormula
                      ? 'Formula hidden on protected sheet'
                      : isCellLocked
                      ? 'Cell is locked on protected sheet'
                      : 'Enter value or =formula...'
                  }
                  value={draft}
                  onClick={(e) => {
                    if (isCellLocked) {
                      onBlockedProtectedCell?.();
                      return;
                    }
                    setCursorPos(e.currentTarget.selectionStart ?? draft.length);
                  }}
                  onKeyUp={(e) => setCursorPos(e.currentTarget.selectionStart ?? draft.length)}
                  onKeyDown={(e) => {
                    if (e.key === 'F4' && draft.startsWith('=')) {
                      e.preventDefault();
                      handleToggleRefAbsolutism();
                      return;
                    }
                    if (e.key === 'Enter' && e.altKey) {
                      e.preventDefault();
                      if (isCellLocked) {
                        onBlockedProtectedCell?.();
                        return;
                      }
                      const el = e.currentTarget;
                      const start = el.selectionStart ?? draft.length;
                      const end = el.selectionEnd ?? start;
                      const next = `${draft.slice(0, start)}\n${draft.slice(end)}`;
                      const nextPos = start + 1;
                      setDraft(next);
                      setCursorPos(nextPos);
                      publishSession(next, nextPos, isPickingOnGrid);
                      requestAnimationFrame(() => {
                        try {
                          el.setSelectionRange(nextPos, nextPos);
                        } catch {
                          // ignore
                        }
                      });
                      return;
                    }
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      commit('down');
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      handleEscape();
                    }
                  }}
                  onChange={(e) => {
                    if (isCellLocked) {
                      onBlockedProtectedCell?.();
                      return;
                    }
                    const next = e.target.value;
                    const pos = e.target.selectionStart ?? next.length;
                    setDraft(next);
                    setCursorPos(pos);
                    publishSession(next, pos, isPickingOnGrid);
                  }}
                  className={cn(
                    'w-full flex-1 p-2.5 bg-slate-50/70 border border-slate-200 rounded-xl font-mono text-slate-900 focus:bg-white focus:border-[#107c41] focus:ring-2 focus:ring-[#107c41]/15 outline-none resize-none leading-relaxed',
                    isCompactKeyboardViewport ? 'min-h-[48px]' : 'min-h-[56px]'
                  )}
                  style={{ fontSize: '16px' }}
                  spellCheck={false}
                  autoComplete="off"
                />
              </div>

              {/* Operator Chips + Reference Lock + Smart Range */}
              <div className="flex items-center justify-between gap-2 flex-shrink-0">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                  {draft.startsWith('=') && (
                    <div className="inline-flex items-center rounded-lg border border-indigo-200 overflow-hidden bg-indigo-50 divide-x divide-indigo-200 flex-shrink-0">
                      <button
                        type="button"
                        data-mobile-lock-cycle="true"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={handleToggleRefAbsolutism}
                        disabled={!targetReference && formulaReferences.length === 0}
                        title="Cycle Excel $A$1 lock (F4)"
                        className="h-8 px-2 text-indigo-700 font-mono text-xs font-bold inline-flex items-center gap-1 active:bg-indigo-100 cursor-pointer disabled:opacity-45"
                      >
                        <Lock size={11} />
                        <span>{targetReference ? formatAbsolutismLabel(targetReference.lockMode) : '$A$1'}</span>
                      </button>
                      <button
                        type="button"
                        data-mobile-lock-toggle="true"
                        aria-label="Choose $A$1 reference lock mode"
                        aria-expanded={showLockModes}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setShowLockModes((prev) => !prev)}
                        className={cn(
                          'h-8 px-1.5 flex items-center justify-center transition-colors cursor-pointer',
                          showLockModes ? 'bg-indigo-600 text-white' : 'text-indigo-700 hover:bg-indigo-100'
                        )}
                      >
                        <ChevronDown size={12} />
                      </button>
                    </div>
                  )}
                  {suggestedRange && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (!draft.startsWith('=')) {
                          const next = `=SUM(${suggestedRange})`;
                          setDraft(next);
                          setCursorPos(next.length);
                          publishSession(next, next.length, isPickingOnGrid);
                        } else {
                          insertToken(suggestedRange);
                        }
                      }}
                      className="h-8 px-2.5 rounded-lg bg-[#edf7f1] border border-[#107c41]/35 text-[#0f5e32] font-mono text-xs font-semibold flex-shrink-0 inline-flex items-center gap-1 active:bg-[#d8efe2] cursor-pointer"
                    >
                      <Sparkles size={11} className="text-[#107c41]" />
                      {draft.startsWith('=') ? suggestedRange : `SUM(${suggestedRange})`}
                    </button>
                  )}
                  {OPERATOR_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertToken(chip)}
                      className={cn(
                        'h-8 min-w-[32px] px-2 rounded-lg font-mono text-xs font-semibold flex-shrink-0 border transition-colors cursor-pointer',
                        chip === '='
                          ? 'bg-[#edf7f1] border-[#107c41]/35 text-[#0f5e32] active:bg-[#d8efe2]'
                          : 'bg-white border-slate-200 text-slate-700 active:bg-slate-100'
                      )}
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setActiveView('functions');
                    onViewChange?.('functions');
                  }}
                  className="h-8 px-2.5 rounded-lg bg-[#edf7f1] border border-[#107c41]/35 text-[#0f5e32] text-xs font-semibold inline-flex items-center gap-1.5 flex-shrink-0 hover:bg-[#d8efe2] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FunctionSquare size={13} className="text-[#107c41]" />
                  <span>Functions</span>
                </button>
              </div>
            </div>
          ) : (
            /* Dedicated Calm Function Browser View */
            <div className="flex-1 min-h-0 flex flex-col px-3 py-2 gap-1.5 overflow-hidden">
              <div className="flex items-center justify-between gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveView('edit');
                    onViewChange?.('edit');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#107c41] hover:text-[#0f5e32] cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Back to Editor</span>
                </button>
                <span className="text-[11px] text-slate-400 font-medium">Tap a function to insert</span>
              </div>

              <FunctionBrowserPanel
                layout="stacked"
                maxHeightClass="flex-1 min-h-0"
                searchPlaceholder="Search functions (SUM, AVERAGE, IF, XLOOKUP...)"
                onSelectFunction={handleSelectFunction}
                className="flex-1 min-h-0"
              />
            </div>
          )}
          </motion.div>

          {/* Clean Action Footer */}
          <div className="px-2.5 py-2 border-t border-slate-200/70 bg-[#f6f8f7] flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                setDraft('');
                setCursorPos(0);
                publishSession('', 0, isPickingOnGrid);
                setActiveView('edit');
                onViewChange?.('edit');
                inputRef.current?.focus();
              }}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-slate-600 font-medium text-xs inline-flex items-center gap-1 active:bg-slate-100 cursor-pointer"
            >
              <Trash2 size={14} />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={() => commit('down')}
              className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-1 active:bg-slate-100 cursor-pointer"
            >
              <ArrowDown size={14} />
              <span>Row</span>
            </button>
            <button
              type="button"
              onClick={() => commit('right')}
              className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-1 active:bg-slate-100 cursor-pointer"
            >
              <ArrowRight size={14} />
              <span>Col</span>
            </button>
            <button
              type="button"
              onClick={() => commit()}
              className={cn(
                'min-h-[40px] px-4 rounded-xl bg-[#107c41] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 active:bg-[#0e6b38] cursor-pointer shadow-xs',
                showGuardHighlight && 'ring-2 ring-amber-400 ring-offset-1'
              )}
            >
              <Check size={15} />
              <span>Done</span>
            </button>
          </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
};

export default MobileCellEditorSheet;
