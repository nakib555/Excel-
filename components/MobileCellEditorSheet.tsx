import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Check,
  Trash2,
  ArrowDown,
  ArrowRight,
  Crosshair,
  ChevronDown,
  ChevronUp,
  FunctionSquare,
  SlidersHorizontal,
} from 'lucide-react';
import {
  cn,
  previewFormulaInHF,
  getActiveFunctionContext,
  autoCloseFormulaParens,
  isFormulaPointContext,
  FormulaPointSession,
} from '../utils';
import { FUNCTION_NAMES } from '../app/constants/functionDefinitions';
import FunctionBrowserPanel from './FunctionBrowserPanel';

interface MobileCellEditorSheetProps {
  isOpen: boolean;
  onClose: () => void;
  cellId: string | null;
  rawValue: string;
  calculatedValue?: string;
  activeSheetName?: string;
  onSave: (cellId: string, newValue: string) => void;
  onNavigate?: (direction: 'down' | 'right') => void;
  formulaSession?: FormulaPointSession | null;
  onFormulaSessionChange?: (session: FormulaPointSession | null) => void;
}

const OPERATOR_CHIPS = ['=', '+', '-', '*', '/', '(', ')', ':', ',', '$'];
const DOCK_OPERATORS = [',', '+', '-', '*', '/', '(', ')'];

export const MobileCellEditorSheet: React.FC<MobileCellEditorSheetProps> = ({
  isOpen,
  onClose,
  cellId,
  rawValue,
  calculatedValue,
  activeSheetName = 'Budget 2024',
  onSave,
  onNavigate,
  formulaSession,
  onFormulaSessionChange,
}) => {
  const [draft, setDraft] = useState(rawValue);
  const [cursorPos, setCursorPos] = useState(rawValue.length);
  const [showFunctionList, setShowFunctionList] = useState(true);
  const [isPickingOnGrid, setIsPickingOnGrid] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Sync draft when sheet opens or cell changes
  useEffect(() => {
    if (isOpen && cellId) {
      const initial =
        formulaSession && formulaSession.source === 'mobile' && formulaSession.cellId === cellId
          ? formulaSession.draft
          : rawValue;
      setDraft(initial);
      setCursorPos(initial.length);
      if (!isPickingOnGrid) {
        setTimeout(() => {
          if (inputRef.current) {
            inputRef.current.focus();
            const len = initial.length;
            inputRef.current.setSelectionRange(len, len);
          }
        }, 60);
      }
    } else if (!isOpen) {
      setIsPickingOnGrid(false);
    }
  }, [isOpen, cellId, rawValue]);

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
    if (formulaSession.draft !== draft || formulaSession.cursor !== cursorPos) {
      setDraft(formulaSession.draft);
      setCursorPos(formulaSession.cursor);
    }
  }, [isOpen, cellId, formulaSession]);

  // Escape dismissal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isPickingOnGrid) {
          setIsPickingOnGrid(false);
          if (cellId) {
            onFormulaSessionChange?.({
              cellId,
              draft,
              cursor: cursorPos,
              source: 'mobile',
              isPickingOnGrid: false,
            });
          }
        } else {
          onFormulaSessionChange?.(null);
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isPickingOnGrid, cellId, draft, cursorPos, onFormulaSessionChange, onClose]);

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

  const matchingAutocomplete = useMemo(() => {
    if (!draft.startsWith('=')) return [];
    const upToCursor = draft.slice(0, cursorPos);
    let start = upToCursor.length;
    while (start > 0 && !/[\s=+\-*/(),]/.test(upToCursor[start - 1])) {
      start--;
    }
    const token = upToCursor.slice(start);
    if (!token || !/^[a-zA-Z]+$/.test(token)) return [];
    return FUNCTION_NAMES.filter((fn) => fn.startsWith(token.toUpperCase())).slice(0, 6);
  }, [draft, cursorPos]);

  const pointContext = useMemo(() => isFormulaPointContext(draft, cursorPos), [draft, cursorPos]);

  if (!isOpen || !cellId) return null;

  const insertToken = (token: string) => {
    const el = inputRef.current;
    let next: string;
    let nextPos: number;

    if (token === '=' && !draft.startsWith('=')) {
      next = `=${draft}`;
      nextPos = 1;
    } else {
      const base = draft;
      const start = el ? (el.selectionStart ?? cursorPos) : cursorPos;
      const end = el ? (el.selectionEnd ?? cursorPos) : cursorPos;
      const safeStart = Math.max(0, Math.min(start, base.length));
      const safeEnd = Math.max(safeStart, Math.min(end, base.length));
      next = base.slice(0, safeStart) + token + base.slice(safeEnd);
      nextPos = safeStart + token.length;
    }

    setDraft(next);
    setCursorPos(nextPos);
    publishSession(next, nextPos, isPickingOnGrid);

    if (!isPickingOnGrid) {
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.setSelectionRange(nextPos, nextPos);
        }
      }, 0);
    }
  };

  const handleSelectFunction = (fnName: string) => {
    const el = inputRef.current;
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
      const start = el ? (el.selectionStart ?? cursorPos) : cursorPos;
      const end = el ? (el.selectionEnd ?? cursorPos) : cursorPos;
      const safeStart = Math.max(0, Math.min(start, draft.length));
      const safeEnd = Math.max(safeStart, Math.min(end, draft.length));
      const suffix = draft.slice(safeEnd);
      const needsClose = suffix.startsWith(')') ? '' : ')';
      next = draft.slice(0, safeStart) + call + needsClose + suffix;
      nextPos = safeStart + call.length;
    }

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

  const handleAutocompleteTap = (fnName: string) => {
    const upToCursor = draft.slice(0, cursorPos);
    let start = upToCursor.length;
    while (start > 0 && !/[\s=+\-*/(),]/.test(upToCursor[start - 1])) {
      start--;
    }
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

  const enterGridPickMode = () => {
    let nextDraft = draft;
    let nextCursor = cursorPos;
    if (!nextDraft.startsWith('=')) {
      nextDraft = `=${nextDraft}`;
      nextCursor = nextDraft.length;
      setDraft(nextDraft);
      setCursorPos(nextCursor);
    }
    setIsPickingOnGrid(true);
    publishSession(nextDraft, nextCursor, true);
  };

  const exitGridPickMode = () => {
    setIsPickingOnGrid(false);
    publishSession(draft, cursorPos, false);
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        const safePos = Math.max(0, Math.min(cursorPos, draft.length));
        inputRef.current.setSelectionRange(safePos, safePos);
      }
    }, 40);
  };

  const commit = (move?: 'down' | 'right') => {
    const finalVal = draft.startsWith('=') ? autoCloseFormulaParens(draft) : draft;
    onSave(cellId, finalVal);
    onFormulaSessionChange?.(null);
    setIsPickingOnGrid(false);
    if (move && onNavigate) {
      onNavigate(move);
    } else {
      onClose();
    }
  };

  const closeSheet = () => {
    onFormulaSessionChange?.(null);
    setIsPickingOnGrid(false);
    onClose();
  };

  // --- MODE 2: COMPACT FLOATING GRID PICK DOCK ---
  if (isPickingOnGrid) {
    return createPortal(
      <div
        data-mobile-grid-pick-dock="true"
        className="fixed bottom-3 left-2 right-2 md:left-1/2 md:-translate-x-1/2 md:w-[540px] z-[9500] pointer-events-auto"
      >
        <div className="bg-white/95 backdrop-blur-xl border border-slate-200 shadow-2xl rounded-2xl p-3 flex flex-col gap-2 ring-1 ring-slate-900/10">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white font-mono font-bold text-xs flex-shrink-0">
                {cellId}
              </span>
              <span className="text-xs font-medium text-slate-600 truncate">
                {pointContext.canPoint
                  ? 'Tap a cell or drag handles on grid'
                  : 'Add an operator (, + - *) to pick next range'}
              </span>
            </div>
            {livePreview && (
              <span
                className={cn(
                  'text-xs font-mono font-semibold tabular-nums flex-shrink-0',
                  livePreview.isError ? 'text-rose-600' : 'text-emerald-700'
                )}
              >
                = {livePreview.value || '0'}
              </span>
            )}
          </div>

          <div className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-sm text-slate-900 overflow-x-auto no-scrollbar whitespace-nowrap">
            {draft || '='}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {DOCK_OPERATORS.map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => insertToken(op)}
                  className="min-h-[38px] min-w-[36px] px-2.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 font-mono text-sm font-semibold active:bg-slate-200 cursor-pointer"
                >
                  {op}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={exitGridPickMode}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-xs inline-flex items-center gap-1.5 active:bg-slate-100 cursor-pointer"
              >
                <SlidersHorizontal size={14} />
                Editor
              </button>
              <button
                type="button"
                onClick={() => commit()}
                className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 text-white font-semibold text-xs inline-flex items-center gap-1 active:bg-blue-700 cursor-pointer shadow-xs"
              >
                <Check size={15} />
                Done
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // --- MODE 1: FULL EXPANDED CELL & FUNCTION EDITOR SHEET ---
  return createPortal(
    <div
      className="fixed inset-0 z-[9500] flex flex-col justify-end md:justify-center md:items-center bg-slate-900/40 backdrop-blur-[2px]"
      onClick={closeSheet}
    >
      <div
        role="dialog"
        aria-label={`Edit cell ${cellId}`}
        className="bg-white w-full md:max-w-2xl rounded-t-2xl md:rounded-2xl border-t md:border border-slate-200 shadow-2xl p-4 pb-safe flex flex-col gap-2.5 max-h-[92dvh] overflow-y-auto animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 font-mono font-bold text-xs flex-shrink-0">
              {cellId}
            </span>
            {(livePreview || (rawValue.startsWith('=') && calculatedValue !== undefined)) && (
              <span
                className={cn(
                  'text-xs font-mono tabular-nums truncate max-w-[160px]',
                  livePreview?.isError ? 'text-rose-600 font-semibold' : 'text-slate-600'
                )}
              >
                = {livePreview ? livePreview.value || '0' : calculatedValue}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={enterGridPickMode}
              className="min-h-[40px] px-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 font-semibold text-xs inline-flex items-center gap-1.5 active:bg-blue-100 cursor-pointer"
            >
              <Crosshair size={14} />
              Pick Cells
            </button>
            <button
              type="button"
              onClick={closeSheet}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="Close editor"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Formula & Operator Quick Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 flex-shrink-0">
          {OPERATOR_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertToken(chip)}
              className={cn(
                'min-h-[38px] min-w-[36px] px-2.5 rounded-lg font-mono text-xs font-semibold flex-shrink-0 border transition-colors cursor-pointer',
                chip === '='
                  ? 'bg-blue-50 border-blue-200 text-blue-700 active:bg-blue-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 active:bg-slate-200'
              )}
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Multiline Textarea for Thumb Comfort */}
        <div className="flex flex-col gap-1.5">
          <textarea
            ref={inputRef}
            rows={2}
            aria-label="Cell formula or value"
            value={draft}
            onClick={(e) => setCursorPos(e.currentTarget.selectionStart ?? draft.length)}
            onKeyUp={(e) => setCursorPos(e.currentTarget.selectionStart ?? draft.length)}
            onChange={(e) => {
              const next = e.target.value;
              const pos = e.target.selectionStart ?? next.length;
              setDraft(next);
              setCursorPos(pos);
              publishSession(next, pos, false);
            }}
            placeholder="Type text, number, or =formula..."
            className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-base font-mono text-slate-900 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 outline-none resize-none"
            style={{ fontSize: '16px' }}
            spellCheck={false}
            autoComplete="off"
          />

          {/* Inline Function Suggestions or Active Parameter Signature */}
          {matchingAutocomplete.length > 0 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {matchingAutocomplete.map((fn) => (
                <button
                  key={fn}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleAutocompleteTap(fn)}
                  className="min-h-[34px] px-2.5 rounded-lg bg-blue-600 text-white font-mono text-xs font-semibold flex-shrink-0 active:bg-blue-700 cursor-pointer"
                >
                  {fn}(
                </button>
              ))}
            </div>
          ) : (
            activeFnHelp && (
              <div className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-mono flex items-center gap-1 overflow-x-auto no-scrollbar">
                <span className="font-bold text-blue-300">{activeFnHelp.name}(</span>
                {activeFnHelp.definition.params.map((p, idx) => {
                  const isActive =
                    idx === Math.min(activeFnHelp.activeParamIndex, activeFnHelp.definition.params.length - 1);
                  return (
                    <span key={idx} className={isActive ? 'text-white font-bold underline' : 'text-slate-400'}>
                      {p}
                      {idx < activeFnHelp.definition.params.length - 1 ? ', ' : ''}
                    </span>
                  );
                })}
                <span className="font-bold text-blue-300">)</span>
              </div>
            )
          )}
        </div>

        {/* Function Library Toggle & List */}
        <div className="flex flex-col border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowFunctionList((prev) => !prev)}
            className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-100/70 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <FunctionSquare size={14} className="text-blue-600" />
              Function Library (tap to insert)
            </span>
            {showFunctionList ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {showFunctionList && (
            <FunctionBrowserPanel
              layout="stacked"
              maxHeightClass="max-h-[168px] max-sm:landscape:max-h-[96px]"
              searchPlaceholder="Search functions (SUM, AVERAGE, IF...)"
              onSelectFunction={handleSelectFunction}
              className="border-0 border-t border-slate-200 rounded-none"
            />
          )}
        </div>

        {/* Bottom Action Row */}
        <div className="flex items-center gap-2 pt-1 flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraft('');
              setCursorPos(0);
              publishSession('', 0, false);
              inputRef.current?.focus();
            }}
            className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-slate-600 font-medium text-xs flex items-center gap-1.5 active:bg-slate-100 cursor-pointer"
          >
            <Trash2 size={15} />
            Clear
          </button>
          <button
            type="button"
            onClick={() => commit('down')}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1 active:bg-slate-200 cursor-pointer"
          >
            <ArrowDown size={15} />
            Next Row
          </button>
          <button
            type="button"
            onClick={() => commit('right')}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1 active:bg-slate-200 cursor-pointer"
          >
            <ArrowRight size={15} />
            Next Col
          </button>
          <button
            type="button"
            onClick={() => commit()}
            className="min-h-[44px] px-5 rounded-xl bg-blue-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 active:bg-blue-700 cursor-pointer"
          >
            <Check size={16} />
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default MobileCellEditorSheet;
