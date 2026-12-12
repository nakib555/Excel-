import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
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
} from 'lucide-react';
import {
  cn,
  previewFormulaInHF,
  getActiveFunctionContext,
  getFunctionAutocompleteToken,
  extractFormulaReferences,
  autoCloseFormulaParens,
  isFormulaPointContext,
  parseCellId,
  getCellId,
  FormulaPointSession,
  useOverlayLayer,
} from '../utils';
import { CellStyle } from '../types';
import FunctionBrowserPanel from './FunctionBrowserPanel';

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
  onSave: (cellId: string, newValue: string) => void;
  onNavigate?: (direction: 'down' | 'right') => void;
  formulaSession?: FormulaPointSession | null;
  onFormulaSessionChange?: (session: FormulaPointSession | null) => void;
  onLiveEditChange?: (edit: MobileLiveEdit | null) => void;
  guardPulseCount?: number;
}

const OPERATOR_CHIPS = ['=', '+', '-', '*', '/', '(', ')', ':', ',', '$'];
const TEXT_COLOR_SWATCHES = ['#0f172a', '#2563eb', '#dc2626', '#059669'];
const FILL_COLOR_SWATCHES = ['#ffffff', '#fef9c3', '#dbeafe', '#dcfce7'];

export const MobileCellEditorSheet: React.FC<MobileCellEditorSheetProps> = ({
  isOpen,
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
  guardPulseCount = 0,
}) => {
  const [draft, setDraft] = useState(rawValue);
  const [baselineValue, setBaselineValue] = useState(rawValue);
  const [cursorPos, setCursorPos] = useState(rawValue.length);
  const [activeView, setActiveView] = useState<'edit' | 'functions'>(initialView);
  const [isTall, setIsTall] = useState(false);
  const [isPeeking, setIsPeeking] = useState(false);
  const [isPickingOnGrid, setIsPickingOnGrid] = useState(false);
  const [showGuardHighlight, setShowGuardHighlight] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const prevOpenCellRef = useRef<{ open: boolean; cellId: string | null }>({ open: false, cellId: null });
  const draftRef = useRef(draft);
  const cursorPosRef = useRef(cursorPos);

  draftRef.current = draft;
  cursorPosRef.current = cursorPos;

  // Sync active view when caller requests editor vs fx mode
  useEffect(() => {
    if (isOpen) {
      setActiveView(initialView);
    }
  }, [isOpen, initialView]);

  // Sync draft only when opening the sheet or switching to a new cell (never clobber unsaved edits on style re-renders)
  useEffect(() => {
    const prev = prevOpenCellRef.current;
    const newlyOpened = isOpen && !prev.open;
    const switchedCell = isOpen && cellId !== prev.cellId;
    prevOpenCellRef.current = { open: isOpen, cellId };

    if (isOpen && cellId && (newlyOpened || switchedCell)) {
      const initial =
        formulaSession && formulaSession.source === 'mobile' && formulaSession.cellId === cellId
          ? formulaSession.draft
          : rawValue;
      setBaselineValue(rawValue);
      setDraft(initial);
      setCursorPos(initial.length);
      setIsPeeking(false);
      if (!isPickingOnGrid && initialView === 'edit') {
        setTimeout(() => {
          if (inputRef.current) {
            inputRef.current.focus();
            const len = initial.length;
            inputRef.current.setSelectionRange(len, len);
          }
        }, 50);
      }
    } else if (!isOpen && prev.open) {
      setIsPickingOnGrid(false);
      setShowGuardHighlight(false);
      setIsPeeking(false);
      onLiveEditChange?.(null);
    }
  }, [isOpen, cellId, rawValue, formulaSession, initialView, isPickingOnGrid, onLiveEditChange]);

  // Report live edit status to parent orchestrator
  useEffect(() => {
    if (!isOpen || !cellId) {
      onLiveEditChange?.(null);
      return;
    }
    onLiveEditChange?.({
      cellId,
      source: 'mobile',
      draft,
      initialValue: baselineValue,
      isDirty: draft !== baselineValue,
    });
  }, [isOpen, cellId, draft, baselineValue, onLiveEditChange]);

  // Visual highlight when user tries to navigate away during an unfinished live edit
  useEffect(() => {
    if (guardPulseCount > 0 && isOpen && cellId) {
      setShowGuardHighlight(true);
      if (isPeeking) setIsPeeking(false);
      if (!isPickingOnGrid && activeView === 'edit' && inputRef.current) {
        inputRef.current.focus();
      }
      const timer = setTimeout(() => setShowGuardHighlight(false), 1600);
      return () => clearTimeout(timer);
    }
  }, [guardPulseCount, isOpen, cellId, isPickingOnGrid, activeView, isPeeking]);

  // Receive live pointed range insertions from Grid when isPickingOnGrid is active
  useEffect(() => {
    if (
      !isOpen ||
      !cellId ||
      !formulaSession ||
      formulaSession.source !== 'mobile' ||
      formulaSession.cellId !== cellId
    ) {
      return;
    }
    if (formulaSession.draft !== draftRef.current || formulaSession.cursor !== cursorPosRef.current) {
      setDraft(formulaSession.draft);
      setCursorPos(formulaSession.cursor);
    }
  }, [isOpen, cellId, formulaSession]);

  // Escape dismissal via LIFO overlay stack: Pick mode -> Functions browser -> Close editor
  const handleEscape = useCallback(() => {
    if (isPickingOnGrid) {
      setIsPickingOnGrid(false);
      if (cellId) {
        onFormulaSessionChange?.({
          cellId,
          draft: draftRef.current,
          cursor: cursorPosRef.current,
          source: 'mobile',
          isPickingOnGrid: false,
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
  }, [isPickingOnGrid, activeView, cellId, onFormulaSessionChange, onViewChange, onLiveEditChange, onClose]);

  useOverlayLayer({
    isOpen,
    onClose: handleEscape,
    trapFocus: false,
    restoreFocus: false,
  });

  const publishSession = useCallback(
    (nextDraft: string, nextCursor: number, picking: boolean) => {
      if (!cellId || !onFormulaSessionChange) return;
      onFormulaSessionChange({
        cellId,
        draft: nextDraft,
        cursor: nextCursor,
        source: 'mobile',
        isPickingOnGrid: picking,
      });
    },
    [cellId, onFormulaSessionChange]
  );

  const livePreview = useMemo(() => {
    if (!draft.startsWith('=')) return null;
    return previewFormulaInHF(draft, activeSheetName);
  }, [draft, activeSheetName]);

  const activeFnHelp = useMemo(() => getActiveFunctionContext(draft, cursorPos), [draft, cursorPos]);

  const autocompleteResult = useMemo(
    () => getFunctionAutocompleteToken(draft, cursorPos, 6),
    [draft, cursorPos]
  );
  const matchingAutocomplete = autocompleteResult?.matches || [];

  const formulaReferences = useMemo(() => extractFormulaReferences(draft), [draft]);

  const pointContext = useMemo(() => isFormulaPointContext(draft, cursorPos), [draft, cursorPos]);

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

  if (!isOpen || !cellId) return null;

  const isDirty = draft !== baselineValue;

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
      publishSession(draft, cursorPos, false);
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
    let nextCursor = cursorPos;
    if (!nextDraft.startsWith('=')) {
      nextDraft = `=${nextDraft}`;
      nextCursor = nextDraft.length;
      setDraft(nextDraft);
      setCursorPos(nextCursor);
    }
    setActiveView('edit');
    onViewChange?.('edit');
    setIsPickingOnGrid(true);
    publishSession(nextDraft, nextCursor, true);
  };

  const revertDraft = () => {
    setDraft(baselineValue);
    setCursorPos(baselineValue.length);
    publishSession(baselineValue, baselineValue.length, false);
    setIsPickingOnGrid(false);
    inputRef.current?.focus();
  };

  const commit = (move?: 'down' | 'right') => {
    const finalVal = draft.startsWith('=') ? autoCloseFormulaParens(draft) : draft;
    setBaselineValue(finalVal);
    setShowGuardHighlight(false);
    onSave(cellId, finalVal);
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
    onLiveEditChange?.(null);
    onFormulaSessionChange?.(null);
    setIsPickingOnGrid(false);
    onClose();
  };

  const cycleSwatch = (key: 'color' | 'bg', swatches: string[]) => {
    if (!onToggleStyle) return;
    const current = (currentStyle?.[key] || swatches[0]).toLowerCase();
    const idx = swatches.findIndex((c) => c.toLowerCase() === current);
    const next = swatches[(idx + 1) % swatches.length];
    onToggleStyle(key, next);
  };

  const heightClass = isPeeking
    ? 'h-auto'
    : isTall
    ? 'h-[50dvh] min-h-[260px] max-h-[430px]'
    : activeView === 'functions'
    ? 'h-[40dvh] min-h-[240px] max-h-[340px]'
    : 'h-auto min-h-[184px] max-h-[300px]';

  return (
    <section
      aria-label={`Edit cell ${cellId}`}
      data-mobile-editor-sheet="true"
      className={cn(
        'w-full md:max-w-3xl md:mx-auto md:rounded-t-2xl md:border-x flex-shrink-0 bg-white border-t border-slate-200 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] flex flex-col overflow-hidden z-40 pb-safe',
        heightClass
      )}
    >
      {/* Calm Header Row (stays visible in Peek mode so user can inspect sheet + A/B/C/D/E headers) */}
      <div className="h-10 px-2.5 border-b border-slate-100 flex items-center justify-between gap-1.5 flex-shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono font-bold text-xs text-blue-700 bg-blue-50/90 px-2 py-0.5 rounded flex-shrink-0">
            {cellId}
          </span>
          {isPeeking ? (
            <span className="text-xs font-mono text-slate-600 truncate">
              {draft || <span className="text-slate-400 italic">empty</span>}
            </span>
          ) : (
            (livePreview || (rawValue.startsWith('=') && calculatedValue !== undefined)) && (
              <span
                className={cn(
                  'text-xs font-mono tabular-nums truncate',
                  livePreview?.isError ? 'text-rose-600 font-semibold' : 'text-emerald-700 font-medium'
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
                className="h-7 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronUp size={13} />
                <span>Editor</span>
              </button>
              <button
                type="button"
                onClick={() => commit()}
                aria-label="Done editing"
                className="h-7 px-2.5 rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                  className="h-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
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
                  'h-7 px-2 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                  isPickingOnGrid
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                )}
              >
                <Crosshair size={13} />
                <span>{isPickingOnGrid ? 'Picking' : 'Pick'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsPeeking(true)}
                aria-label="Peek sheet and headers"
                title="Minimize editor to peek sheet & column headers"
                className="h-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 text-[11px] font-medium inline-flex items-center gap-0.5 transition-colors cursor-pointer"
              >
                <ChevronDown size={13} />
                <span>Peek</span>
              </button>

              <button
                type="button"
                onClick={() => setIsTall((prev) => !prev)}
                aria-label={isTall ? 'Compact editor height' : 'Expand editor height'}
                className="h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {isTall ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={closeSheet}
            aria-label="Cancel and close editor"
            className={cn(
              'h-7 w-7 flex items-center justify-center rounded-lg transition-colors cursor-pointer',
              showGuardHighlight
                ? 'bg-amber-100 text-rose-600 ring-2 ring-amber-400'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            )}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {!isPeeking && (
        <>
          {/* Top Text & Formatting Controls Strip (mirrored from Desktop Top Bars) */}
          {onToggleStyle && activeView === 'edit' && (
            <div
              aria-label="Text and cell formatting"
              className="px-2.5 py-1.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-shrink-0"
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
                    'h-7 w-7 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.bold ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <Bold size={13} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('italic', !currentStyle?.italic)}
                  aria-label="Toggle italic"
                  aria-pressed={!!currentStyle?.italic}
                  className={cn(
                    'h-7 w-7 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.italic ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <Italic size={13} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('underline', !currentStyle?.underline)}
                  aria-label="Toggle underline"
                  aria-pressed={!!currentStyle?.underline}
                  className={cn(
                    'h-7 w-7 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.underline ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <Underline size={13} />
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
                    'h-7 w-7 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.align === 'left' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <AlignLeft size={13} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('align', 'center')}
                  aria-label="Align center"
                  aria-pressed={currentStyle?.align === 'center'}
                  className={cn(
                    'h-7 w-7 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.align === 'center' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <AlignCenter size={13} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('align', 'right')}
                  aria-label="Align right"
                  aria-pressed={currentStyle?.align === 'right'}
                  className={cn(
                    'h-7 w-7 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.align === 'right' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <AlignRight size={13} />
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
                    'h-7 w-7 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.wrapText ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <WrapText size={13} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('format', currentStyle?.format === 'currency' ? 'general' : 'currency')}
                  aria-label="Toggle currency format"
                  aria-pressed={currentStyle?.format === 'currency'}
                  className={cn(
                    'h-7 w-7 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.format === 'currency' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <DollarSign size={13} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onToggleStyle('format', currentStyle?.format === 'percent' ? 'general' : 'percent')}
                  aria-label="Toggle percent format"
                  aria-pressed={currentStyle?.format === 'percent'}
                  className={cn(
                    'h-7 w-7 flex items-center justify-center transition-colors cursor-pointer',
                    currentStyle?.format === 'percent' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  <Percent size={13} />
                </button>
              </div>

              {/* Quick Text Color, Fill Color, Clear Format */}
              <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white divide-x divide-slate-200 flex-shrink-0">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => cycleSwatch('color', TEXT_COLOR_SWATCHES)}
                  aria-label="Cycle text color"
                  className="h-7 px-2 flex items-center justify-center gap-1 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <span
                    className="underline decoration-2 underline-offset-2"
                    style={{
                      color: currentStyle?.color || '#0f172a',
                      textDecorationColor: currentStyle?.color || '#2563eb',
                    }}
                  >
                    A
                  </span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => cycleSwatch('bg', FILL_COLOR_SWATCHES)}
                  aria-label="Cycle fill color"
                  className="h-7 px-2 flex items-center justify-center gap-1 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-slate-300"
                    style={{ backgroundColor: currentStyle?.bg || '#ffffff' }}
                  />
                </button>
                {onClearFormats && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={onClearFormats}
                    aria-label="Clear cell formatting"
                    className="h-7 w-7 flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-slate-100 cursor-pointer"
                  >
                    <Eraser size={13} />
                  </button>
                )}
              </div>
            </div>
          )}

          {showGuardHighlight && (
            <div className="px-3 py-1 bg-amber-50 border-b border-amber-200 text-[11px] font-medium text-amber-900 flex items-center justify-between flex-shrink-0">
              <span>Unsaved live edit in {cellId} — tap Done (✓) or Cancel (✕) first.</span>
            </div>
          )}

          {/* Body */}
          {activeView === 'edit' ? (
            <div className="flex-1 min-h-0 flex flex-col px-2.5 py-1.5 gap-1.5 overflow-hidden">
              {/* Contextual Row: Picking hint / Autocomplete / Syntax Help / Formula Refs */}
              {isPickingOnGrid ? (
                <div className="flex items-center justify-between gap-2 text-xs text-blue-700 bg-blue-50/70 px-2.5 py-1 rounded-lg flex-shrink-0">
                  <span className="truncate font-medium">
                    {pointContext.canPoint
                      ? 'Tap any cell or drag on the sheet above to insert range'
                      : 'Tap an operator below (, + - *) to pick another range'}
                  </span>
                  <button
                    type="button"
                    onClick={toggleGridPickMode}
                    className="font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                  >
                    Done picking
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
                      className="h-7 px-2.5 rounded-md bg-blue-600 text-white font-mono text-xs font-semibold flex-shrink-0 active:bg-blue-700 cursor-pointer"
                    >
                      {fn}(
                    </button>
                  ))}
                </div>
              ) : activeFnHelp ? (
                <div className="flex items-center gap-1 text-[11px] font-mono text-slate-600 overflow-x-auto no-scrollbar flex-shrink-0">
                  <span className="font-bold text-blue-700">{activeFnHelp.name}(</span>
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
                  <span className="font-bold text-blue-700">)</span>
                  <span className="font-sans text-slate-400 ml-1 truncate">— {activeFnHelp.definition.description}</span>
                </div>
              ) : formulaReferences.length > 0 ? (
                <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 overflow-x-auto no-scrollbar flex-shrink-0">
                  <span className="text-slate-400 font-sans">Refs:</span>
                  {formulaReferences.slice(0, 5).map((span, idx) => (
                    <span key={`${span.ref}-${idx}`} className="font-semibold" style={{ color: span.color }}>
                      {span.ref}
                    </span>
                  ))}
                  {formulaReferences.length > 5 && <span className="text-slate-400">+{formulaReferences.length - 5}</span>}
                </div>
              ) : null}

              {/* Calm Input Box */}
              <textarea
                ref={inputRef}
                aria-label="Cell formula or value"
                value={draft}
                onClick={(e) => setCursorPos(e.currentTarget.selectionStart ?? draft.length)}
                onKeyUp={(e) => setCursorPos(e.currentTarget.selectionStart ?? draft.length)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    commit('down');
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    handleEscape();
                  }
                }}
                onChange={(e) => {
                  const next = e.target.value;
                  const pos = e.target.selectionStart ?? next.length;
                  setDraft(next);
                  setCursorPos(pos);
                  publishSession(next, pos, isPickingOnGrid);
                }}
                placeholder="Enter value or =formula..."
                className="flex-1 min-h-[48px] w-full p-2 bg-slate-50/70 border border-slate-200 rounded-xl font-mono text-slate-900 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/15 outline-none resize-none leading-relaxed"
                style={{ fontSize: '16px' }}
                spellCheck={false}
                autoComplete="off"
              />

              {/* Single Quiet Helper Bar: Operators + Smart Range + fx Functions */}
              <div className="flex items-center justify-between gap-2 flex-shrink-0">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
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
                      className="h-8 px-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono text-xs font-semibold flex-shrink-0 inline-flex items-center gap-1 active:bg-emerald-100 cursor-pointer"
                    >
                      <Sparkles size={11} />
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
                        'h-8 min-w-[30px] px-2 rounded-lg font-mono text-xs font-semibold flex-shrink-0 border transition-colors cursor-pointer',
                        chip === '='
                          ? 'bg-blue-50 border-blue-200 text-blue-700 active:bg-blue-100'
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
                  className="h-8 px-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold inline-flex items-center gap-1.5 flex-shrink-0 hover:bg-blue-100/70 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FunctionSquare size={13} />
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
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

          {/* Clean Action Footer */}
          <div className="px-2.5 py-1.5 border-t border-slate-100 bg-slate-50/70 flex items-center gap-2 flex-shrink-0">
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
              className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white text-slate-600 font-medium text-xs inline-flex items-center gap-1 active:bg-slate-100 cursor-pointer"
            >
              <Trash2 size={14} />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={() => commit('down')}
              className="min-h-[36px] flex-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-1 active:bg-slate-100 cursor-pointer"
            >
              <ArrowDown size={14} />
              <span>Row</span>
            </button>
            <button
              type="button"
              onClick={() => commit('right')}
              className="min-h-[36px] flex-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-1 active:bg-slate-100 cursor-pointer"
            >
              <ArrowRight size={14} />
              <span>Col</span>
            </button>
            <button
              type="button"
              onClick={() => commit()}
              className={cn(
                'min-h-[36px] px-4 rounded-lg bg-blue-600 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 active:bg-blue-700 cursor-pointer shadow-xs',
                showGuardHighlight && 'ring-2 ring-amber-400 ring-offset-1'
              )}
            >
              <Check size={15} />
              <span>Done</span>
            </button>
          </div>
        </>
      )}
    </section>
  );
};

export default MobileCellEditorSheet;
