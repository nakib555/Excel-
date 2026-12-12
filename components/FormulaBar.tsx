import React, { useRef, memo, useState, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  Check,
  ChevronDown,
  ChevronRight,
  FunctionSquare,
  Crosshair,
  Eye,
  EyeOff,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import {
  useSmartPosition,
  cn,
  previewFormulaInHF,
  getActiveFunctionContext,
  isFormulaPointContext,
  autoCloseFormulaParens,
  extractFormulaReferences,
  getFunctionAutocompleteToken,
  FormulaPointSession,
  useOverlayLayer,
  formatSelectionReference,
} from '../utils';
import { Tooltip } from './shared';
import AutocompleteList from './AutocompleteList';
import FunctionBrowserPanel from './FunctionBrowserPanel';

export interface FormulaBarLiveEdit {
  cellId: string;
  source: 'grid' | 'formulabar' | 'mobile';
  draft: string;
  initialValue: string;
  isDirty: boolean;
}

interface FormulaBarProps {
  value: string;
  onChange?: (val: string) => void;
  onSubmit: (finalValue?: string, options?: { navigateDown?: boolean }) => void;
  selectedCell: string | null;
  selectionRange?: string[] | null;
  onNameBoxSubmit: (cellId: string) => void;
  onOpenMobileEditor?: () => void;
  activeSheetName?: string;
  formulaSession?: FormulaPointSession | null;
  onFormulaSessionChange?: (session: FormulaPointSession | null) => void;
  externalLiveEdit?: FormulaBarLiveEdit | null;
  onLiveEditChange?: (edit: FormulaBarLiveEdit | null) => void;
  guardPulseCount?: number;
  onBlockedWhileEditing?: () => void;
}

const OPERATOR_KEYS = ['=', '+', '-', '*', '/', '(', ')', ':', ',', '$'];

const TooltipBtn = ({ onClick, children, title, className, type = 'button', ...props }: any) => (
  <Tooltip content={title} delayDuration={500}>
    <button type={type} onClick={onClick} className={className} {...props}>
      {children}
    </button>
  </Tooltip>
);

const FormulaBar: React.FC<FormulaBarProps> = ({
  value,
  onSubmit,
  selectedCell,
  selectionRange,
  onNameBoxSubmit,
  onOpenMobileEditor,
  activeSheetName = 'Budget 2024',
  formulaSession,
  onFormulaSessionChange,
  externalLiveEdit,
  onLiveEditChange,
  guardPulseCount = 0,
  onBlockedWhileEditing,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nameBoxRef = useRef<HTMLInputElement>(null);
  const functionButtonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const lastExternalCursorSyncRef = useRef<string>('');
  const prevCellRef = useRef<string | null>(selectedCell);

  const [nameBoxValue, setNameBoxValue] = useState(selectedCell || '');
  const [initialCellValue, setInitialCellValue] = useState(value);
  const [localDraft, setLocalDraft] = useState(value);
  const [isEditingLocal, setIsEditingLocal] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showExpandedFunctions, setShowExpandedFunctions] = useState(true);
  const [showFunctionMenu, setShowFunctionMenu] = useState(false);
  const [isMobileFocused, setIsMobileFocused] = useState(false);
  const [showGuardHighlight, setShowGuardHighlight] = useState(false);

  // Autocomplete State
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [triggerToken, setTriggerToken] = useState<{ start: number; end: number; text: string } | null>(null);
  const [acPosition, setAcPosition] = useState<{ top: number; left: number } | null>(null);
  const [cursorPos, setCursorPos] = useState<number>(value.length);

  // Use smart positioning for the collapsed fx function popover
  const menuPosition = useSmartPosition(showFunctionMenu, functionButtonRef, dropdownRef, {
    fixedWidth: 440,
    maxHeightCap: 400,
  });

  const isExternalOwner = Boolean(
    externalLiveEdit &&
    externalLiveEdit.source !== 'formulabar' &&
    externalLiveEdit.cellId === selectedCell
  );

  // Display draft from local FormulaBar draft when editing locally, otherwise mirrored external live edit / session, otherwise stored value
  const displayedValue = useMemo(() => {
    if (isExternalOwner && externalLiveEdit) {
      return externalLiveEdit.draft;
    }
    if (isEditingLocal) {
      return localDraft;
    }
    if (formulaSession && formulaSession.cellId === selectedCell) {
      return formulaSession.draft;
    }
    return value;
  }, [isExternalOwner, externalLiveEdit, isEditingLocal, localDraft, formulaSession, selectedCell, value]);

  const isDirtyLocal = isEditingLocal && localDraft !== initialCellValue;

  const getActiveField = useCallback((): HTMLInputElement | HTMLTextAreaElement | null => {
    return isExpanded ? textareaRef.current : inputRef.current;
  }, [isExpanded]);

  const selectionRangeLabel = useMemo(
    () => formatSelectionReference(selectionRange, selectedCell),
    [selectionRange, selectedCell]
  );

  // Sync name box & baseline value when selected cell/range changes or external stored value updates while idle
  useEffect(() => {
    const cellChanged = prevCellRef.current !== selectedCell;
    prevCellRef.current = selectedCell;

    if (document.activeElement !== nameBoxRef.current) {
      setNameBoxValue(selectionRangeLabel);
    }

    if (cellChanged) {
      setInitialCellValue(value);
      setLocalDraft(value);
      setIsEditingLocal(false);
      setCursorPos(value.length);
      setSuggestions([]);
      onLiveEditChange?.(null);
    } else if (!isEditingLocal) {
      setInitialCellValue(value);
      setLocalDraft(value);
      setCursorPos(value.length);
    }
  }, [selectedCell, selectionRangeLabel, value, isEditingLocal, onLiveEditChange]);

  // Report local FormulaBar live edit state to workspace orchestrator
  useEffect(() => {
    if (!selectedCell) {
      onLiveEditChange?.(null);
      return;
    }
    if (isEditingLocal && !isExternalOwner) {
      onLiveEditChange?.({
        cellId: selectedCell,
        source: 'formulabar',
        draft: localDraft,
        initialValue: initialCellValue,
        isDirty: localDraft !== initialCellValue,
      });
    } else {
      onLiveEditChange?.(null);
    }
  }, [selectedCell, isEditingLocal, isExternalOwner, localDraft, initialCellValue, onLiveEditChange]);

  // Pulse commit/cancel controls when user tries to leave an unfinished FormulaBar live edit
  useEffect(() => {
    if (guardPulseCount > 0 && isEditingLocal && !isExternalOwner) {
      setShowGuardHighlight(true);
      const field = getActiveField();
      if (field && document.activeElement !== field) {
        field.focus();
      }
      const timer = setTimeout(() => setShowGuardHighlight(false), 1500);
      return () => clearTimeout(timer);
    }
  }, [guardPulseCount, isEditingLocal, isExternalOwner, getActiveField]);

  // Keep cursor & draft synchronized when FormulaPointSession updates externally (e.g. clicking/dragging cells on Grid)
  useEffect(() => {
    if (!formulaSession || formulaSession.source !== 'formulabar' || formulaSession.cellId !== selectedCell) {
      return;
    }
    if (formulaSession.draft !== localDraft) {
      setLocalDraft(formulaSession.draft);
      setIsEditingLocal(true);
    }
    const syncKey = `${formulaSession.cellId}:${formulaSession.draft}:${formulaSession.cursor}`;
    if (lastExternalCursorSyncRef.current === syncKey) return;
    lastExternalCursorSyncRef.current = syncKey;

    const field = getActiveField();
    if (field && document.activeElement !== field) {
      field.focus();
    }
    if (field) {
      const targetPos = Math.max(0, Math.min(formulaSession.cursor, formulaSession.draft.length));
      requestAnimationFrame(() => {
        try {
          field.setSelectionRange(targetPos, targetPos);
          setCursorPos(targetPos);
        } catch {
          // ignore selection error on detached input
        }
      });
    }
  }, [formulaSession, selectedCell, localDraft, getActiveField]);

  const publishSession = useCallback(
    (nextDraft: string, nextCursor: number) => {
      if (!selectedCell || !onFormulaSessionChange) return;
      if (nextDraft.startsWith('=')) {
        const key = `${selectedCell}:${nextDraft}:${nextCursor}`;
        lastExternalCursorSyncRef.current = key;
        onFormulaSessionChange({
          cellId: selectedCell,
          draft: nextDraft,
          cursor: nextCursor,
          source: 'formulabar',
        });
      } else if (formulaSession?.source === 'formulabar') {
        onFormulaSessionChange(null);
      }
    },
    [selectedCell, onFormulaSessionChange, formulaSession?.source]
  );

  const activeFunctionHelp = useMemo(
    () => getActiveFunctionContext(displayedValue, cursorPos),
    [displayedValue, cursorPos]
  );

  const pointContext = useMemo(
    () => isFormulaPointContext(displayedValue, cursorPos),
    [displayedValue, cursorPos]
  );

  const formulaReferences = useMemo(
    () => extractFormulaReferences(displayedValue),
    [displayedValue]
  );

  const livePreview = useMemo(() => {
    if (!displayedValue || !displayedValue.startsWith('=')) return null;
    return previewFormulaInHF(displayedValue, activeSheetName);
  }, [displayedValue, activeSheetName]);

  // Autocomplete Detection
  const refreshAutocomplete = useCallback(
    (nextValue: string, caret: number) => {
      const field = getActiveField();
      if (!field || !nextValue || document.activeElement !== field || !nextValue.startsWith('=')) {
        setSuggestions([]);
        return;
      }

      const found = getFunctionAutocompleteToken(nextValue, caret, 30);
      if (found) {
        setSuggestions(found.matches);
        setTriggerToken({ start: found.start, end: found.end, text: found.token });
        setSelectedIndex(0);

        const rect = field.getBoundingClientRect();
        const leftOffset = Math.min(rect.width - 40, Math.max(0, found.start * 8));
        setAcPosition({
          top: rect.bottom + 4,
          left: rect.left + leftOffset + 8,
        });
      } else {
        setSuggestions([]);
        setTriggerToken(null);
      }
    },
    [getActiveField]
  );

  const handleFieldValueChange = (nextVal: string, targetEl: HTMLInputElement | HTMLTextAreaElement) => {
    if (isExternalOwner) return;
    const caret = targetEl.selectionStart ?? nextVal.length;
    if (!isEditingLocal) {
      setInitialCellValue(value);
      setIsEditingLocal(true);
    }
    setLocalDraft(nextVal);
    setCursorPos(caret);
    publishSession(nextVal, caret);
    refreshAutocomplete(nextVal, caret);
  };

  const handleCaretSync = (targetEl: HTMLInputElement | HTMLTextAreaElement) => {
    if (isExternalOwner) return;
    const caret = targetEl.selectionStart ?? displayedValue.length;
    setCursorPos(caret);
    if (displayedValue.startsWith('=') && document.activeElement === targetEl) {
      publishSession(displayedValue, caret);
    }
  };

  const applySuggestion = (suggestion: string) => {
    if (!triggerToken || isExternalOwner) return;
    const inserted = `${suggestion}(`;
    const before = displayedValue.slice(0, triggerToken.start);
    const after = displayedValue.slice(triggerToken.end);
    const newValue = before + inserted + after;
    const newCursorPos = triggerToken.start + inserted.length;

    setIsEditingLocal(true);
    setLocalDraft(newValue);
    setSuggestions([]);
    setCursorPos(newCursorPos);
    publishSession(newValue, newCursorPos);

    setTimeout(() => {
      const field = getActiveField();
      if (field) {
        field.focus();
        field.setSelectionRange(newCursorPos, newCursorPos);
      }
    }, 0);
  };

  const closeFunctionMenu = useCallback(() => {
    setShowFunctionMenu(false);
    getActiveField()?.focus();
  }, [getActiveField]);

  useOverlayLayer({
    isOpen: showFunctionMenu,
    onClose: closeFunctionMenu,
    containerRef: dropdownRef,
    trapFocus: false,
    restoreFocus: false,
  });

  // Close fx popover when clicking outside
  useEffect(() => {
    if (!showFunctionMenu) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        functionButtonRef.current &&
        !functionButtonRef.current.contains(e.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setShowFunctionMenu(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('touchstart', handleClickOutside);
    };
  }, [showFunctionMenu]);

  const commitFormulaEdit = (navigateDown = false) => {
    if (isExternalOwner) {
      onBlockedWhileEditing?.();
      return;
    }
    const current = isEditingLocal ? localDraft : displayedValue;
    const normalized = current.startsWith('=')
      ? autoCloseFormulaParens(current)
      : current;

    setSuggestions([]);
    setIsEditingLocal(false);
    setShowGuardHighlight(false);
    setLocalDraft(normalized);
    setInitialCellValue(normalized);
    onLiveEditChange?.(null);
    onFormulaSessionChange?.(null);
    getActiveField()?.blur();
    onSubmit(normalized, { navigateDown });
  };

  const handleCancelEdit = () => {
    if (isExternalOwner) {
      onBlockedWhileEditing?.();
      return;
    }
    setLocalDraft(initialCellValue);
    setIsEditingLocal(false);
    setShowGuardHighlight(false);
    setSuggestions([]);
    onLiveEditChange?.(null);
    onFormulaSessionChange?.(null);
    getActiveField()?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        applySuggestion(suggestions[selectedIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSuggestions([]);
        return;
      }
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      handleCancelEdit();
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      commitFormulaEdit(true);
    }
  };

  const handleNameBoxKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitNameBox();
    }
  };

  const submitNameBox = () => {
    if (nameBoxValue.trim()) {
      onNameBoxSubmit(nameBoxValue.toUpperCase());
      nameBoxRef.current?.blur();
      const gridEl = document.querySelector('[role="grid"]') as HTMLElement | null;
      gridEl?.focus({ preventScroll: true });
    }
  };

  const insertFunctionTemplate = (fnName: string) => {
    if (isExternalOwner) return;
    const field = getActiveField();
    const current = displayedValue || '';
    const fnCall = `${fnName}(`;

    let nextValue: string;
    let nextCaret: number;

    if (!current || current.trim() === '') {
      nextValue = `=${fnCall})`;
      nextCaret = nextValue.length - 1;
    } else if (!current.startsWith('=')) {
      nextValue = `=${fnCall}${current})`;
      nextCaret = `=${fnCall}`.length;
    } else {
      const start = field?.selectionStart ?? current.length;
      const end = field?.selectionEnd ?? current.length;
      const prefix = current.slice(0, start);
      const suffix = current.slice(end);
      const needsClosing = suffix.startsWith(')') ? '' : ')';
      nextValue = `${prefix}${fnCall}${needsClosing}${suffix}`;
      nextCaret = start + fnCall.length;
    }

    if (!isEditingLocal) {
      setInitialCellValue(value);
    }
    setIsEditingLocal(true);
    setLocalDraft(nextValue);
    setCursorPos(nextCaret);
    setShowFunctionMenu(false);
    setSuggestions([]);
    publishSession(nextValue, nextCaret);

    setTimeout(() => {
      const target = getActiveField();
      if (target) {
        target.focus();
        target.setSelectionRange(nextCaret, nextCaret);
      }
    }, 0);
  };

  const insertOperatorToken = (token: string) => {
    if (isExternalOwner) return;
    const field = getActiveField();
    const current = displayedValue || '';
    let nextValue: string;
    let nextCaret: number;

    if (token === '=' && !current.startsWith('=')) {
      nextValue = `=${current}`;
      nextCaret = 1;
    } else {
      const start = field?.selectionStart ?? current.length;
      const end = field?.selectionEnd ?? current.length;
      const base = current || (token === '=' ? '' : '=');
      const safeStart = Math.min(start, base.length);
      const safeEnd = Math.min(end, base.length);
      nextValue = base.slice(0, safeStart) + token + base.slice(safeEnd);
      nextCaret = safeStart + token.length;
    }

    if (!isEditingLocal) {
      setInitialCellValue(value);
    }
    setIsEditingLocal(true);
    setLocalDraft(nextValue);
    setCursorPos(nextCaret);
    publishSession(nextValue, nextCaret);

    setTimeout(() => {
      const target = getActiveField();
      if (target) {
        target.focus();
        target.setSelectionRange(nextCaret, nextCaret);
      }
    }, 0);
  };

  const toggleMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isExternalOwner) {
      onBlockedWhileEditing?.();
      return;
    }
    setShowFunctionMenu((prev) => !prev);
  };

  const helpAnchorEl = getActiveField();
  const helpRect = helpAnchorEl?.getBoundingClientRect();
  const helpVw = typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1024;
  const helpVh = typeof window !== 'undefined' ? (window.visualViewport?.height ?? window.innerHeight) : 768;
  const helpTop = helpRect
    ? helpRect.bottom + 44 > helpVh - 8
      ? Math.max(8, helpRect.top - 40)
      : helpRect.bottom + 4
    : 48;
  const helpLeft = helpRect
    ? Math.max(8, Math.min(helpVw - Math.min(320, helpVw - 16) - 8, helpRect.left + 8))
    : 8;

  return (
    <div className="border-b border-slate-200 bg-white z-30 transition-all">
      {/* Compact Primary Formula Bar Row */}
      <div className="flex items-center px-2 md:px-4 h-9 md:h-10 gap-1.5 md:gap-3">
        {/* Name Box */}
        <Tooltip content="Name Box — type a cell or range (e.g. D25 or B2:D10) and press Enter">
          <div className="relative group flex items-center flex-shrink-0">
            <input
              ref={nameBoxRef}
              type="text"
              aria-label="Cell reference"
              className={cn(
                'h-7 bg-slate-50 border border-slate-200 rounded-md text-[12px] font-semibold text-slate-800 font-mono tabular-nums hover:border-slate-300 focus:bg-white focus:border-blue-600 focus:ring-1 focus:ring-blue-600 outline-none transition-all pl-2 pr-5 text-center uppercase placeholder:text-slate-400',
                nameBoxValue.length > 7
                  ? 'w-[116px] md:w-36'
                  : nameBoxValue.length > 4
                  ? 'w-[96px] md:w-32'
                  : 'w-[82px] md:w-28'
              )}
              value={nameBoxValue}
              onMouseDown={(e) => {
                if (externalLiveEdit || isDirtyLocal) {
                  e.preventDefault();
                  onBlockedWhileEditing?.();
                }
              }}
              onChange={(e) => setNameBoxValue(e.target.value)}
              onKeyDown={handleNameBoxKeyDown}
              onFocus={(e) => {
                if (externalLiveEdit || isDirtyLocal) {
                  e.target.blur();
                  onBlockedWhileEditing?.();
                  return;
                }
                e.target.select();
              }}
              placeholder={selectedCell || 'A1'}
            />
            <TooltipBtn
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              onClick={submitNameBox}
              aria-label="Jump to cell"
              className="absolute right-0.5 top-0.5 bottom-0.5 w-5 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors z-10 cursor-pointer"
              title="Jump to cell"
            >
              <ChevronRight size={13} strokeWidth={2.5} />
            </TooltipBtn>
          </div>
        </Tooltip>
        <div className="hidden md:block w-[1px] h-5 bg-slate-200 flex-shrink-0" />

        {/* Function & Edit Controls */}
        <div className="flex items-center gap-0.5 text-slate-400 flex-shrink-0">
          <div className="flex items-center gap-0.5">
            <TooltipBtn
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              onClick={handleCancelEdit}
              aria-label="Revert edit"
              className={cn(
                'p-1.5 rounded transition-colors cursor-pointer',
                showGuardHighlight
                  ? 'bg-amber-100 text-rose-600 ring-2 ring-amber-400'
                  : isDirtyLocal
                  ? 'text-rose-500 hover:bg-rose-50'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-red-600'
              )}
              title="Revert edit (Esc)"
            >
              <X size={14} />
            </TooltipBtn>
            <TooltipBtn
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              aria-label="Commit formula"
              className={cn(
                'p-1.5 rounded transition-colors cursor-pointer',
                showGuardHighlight
                  ? 'bg-blue-600 text-white ring-2 ring-amber-400'
                  : isDirtyLocal
                  ? 'text-blue-600 bg-blue-50 hover:bg-blue-100'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-blue-600'
              )}
              title="Commit formula (Enter)"
              onClick={() => commitFormulaEdit(false)}
            >
              <Check size={14} />
            </TooltipBtn>
          </div>

          {/* Function Picker Popover Trigger */}
          <div className="relative">
            <TooltipBtn
              ref={functionButtonRef}
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              onClick={toggleMenu}
              aria-label="Insert formula function"
              className={cn(
                'px-2 py-1 hover:bg-blue-50 hover:text-blue-700 rounded transition-colors flex items-center gap-0.5 min-h-[32px] md:min-h-[28px] cursor-pointer',
                showFunctionMenu ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200' : 'text-slate-600'
              )}
              title="Insert Formula Function"
            >
              <span className="font-serif italic font-bold text-sm px-0.5">fx</span>
              <ChevronDown size={10} className="opacity-60 hidden md:block" />
            </TooltipBtn>

            {showFunctionMenu &&
              menuPosition &&
              createPortal(
                <AnimatePresence>
                  <motion.div
                    ref={dropdownRef}
                    data-dropdown-portal="true"
                    initial={{ opacity: 0, y: menuPosition.placement === 'bottom' ? -5 : 5, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: menuPosition.placement === 'bottom' ? -5 : 5, scale: 0.96 }}
                    transition={{ duration: 0.12 }}
                    className="fixed bg-white border border-slate-200 shadow-2xl rounded-xl z-[2000] flex flex-col overflow-hidden ring-1 ring-black/5 max-w-[calc(100vw-16px)]"
                    style={{
                      top: menuPosition.top,
                      bottom: menuPosition.bottom,
                      left: menuPosition.left,
                      maxHeight: Math.min(400, menuPosition.maxHeight),
                      transformOrigin: menuPosition.transformOrigin,
                      width: menuPosition.width,
                      opacity: menuPosition.ready ? 1 : 0,
                    }}
                  >
                    <FunctionBrowserPanel
                      layout="split"
                      maxHeightClass="h-[320px]"
                      autoFocusSearch
                      className="border-none rounded-none"
                      onSelectFunction={insertFunctionTemplate}
                    />
                  </motion.div>
                </AnimatePresence>,
                document.body
              )}
          </div>
        </div>

        {/* Single-line Input (shown when collapsed or on mobile) */}
        <div className={cn('flex-1 relative group h-8', isExpanded && 'md:hidden')}>
          <input
            ref={inputRef}
            type="text"
            aria-label="Formula or cell value"
            readOnly={isExternalOwner}
            className="w-full h-full px-2 md:px-2.5 text-base md:text-[13px] text-slate-800 bg-white border-none outline-none focus:ring-0 font-mono tabular-nums placeholder:text-slate-400"
            style={{ fontSize: 'max(16px, 0.8125rem)' }}
            value={displayedValue}
            onMouseDown={(e) => {
              if (isExternalOwner) {
                e.preventDefault();
                onBlockedWhileEditing?.();
              }
            }}
            onFocus={() => {
              if (isExternalOwner) return;
              setIsMobileFocused(true);
              if (!isEditingLocal) {
                setInitialCellValue(value);
                setLocalDraft(displayedValue);
                setIsEditingLocal(true);
              }
              const caret = inputRef.current?.selectionStart ?? displayedValue.length;
              setCursorPos(caret);
              publishSession(displayedValue, caret);
            }}
            onClick={(e) => handleCaretSync(e.currentTarget)}
            onKeyUp={(e) => handleCaretSync(e.currentTarget)}
            onChange={(e) => handleFieldValueChange(e.target.value, e.currentTarget)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              setTimeout(() => {
                setSuggestions([]);
                setIsMobileFocused(false);
                if (isEditingLocal && localDraft === initialCellValue && !localDraft.startsWith('=')) {
                  setIsEditingLocal(false);
                }
              }, 180);
            }}
            placeholder={selectedCell ? 'Enter value or =formula (e.g. =SUM(B2:B4))...' : ''}
            disabled={!selectedCell}
            spellCheck={false}
            autoComplete="off"
          />
          <div className={cn('absolute bottom-0 left-0 right-0 h-[1.5px] transition-colors', isDirtyLocal ? 'bg-blue-600' : 'bg-transparent group-focus-within:bg-blue-600')} />
        </div>

        {/* Expanded Summary Status Strip in header row when expanded on md+ */}
        {isExpanded && (
          <div className="hidden md:flex flex-1 items-center justify-between gap-3 px-2 min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
              <span className="font-semibold text-slate-900 font-mono">
                {selectedCell || 'A1'}
              </span>
              <span className="text-slate-300">·</span>
              {pointContext.canPoint ? (
                <span className="inline-flex items-center gap-1 text-blue-700 font-medium truncate">
                  <Crosshair size={13} className="text-blue-600 flex-shrink-0" />
                  Click or drag cells on sheet to insert range
                </span>
              ) : (
                <span className="text-slate-500 truncate">
                  Expanded Formula Workbench
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              {livePreview && (
                <span
                  className={cn(
                    'text-xs font-mono tabular-nums',
                    livePreview.isError ? 'text-rose-600 font-semibold' : 'text-emerald-700 font-semibold'
                  )}
                >
                  Result: {livePreview.value || '0'}
                </span>
              )}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowExpandedFunctions((prev) => !prev)}
                className={cn(
                  'h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer',
                  showExpandedFunctions
                    ? 'bg-blue-50 border-blue-200 text-blue-700'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                )}
              >
                {showExpandedFunctions ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>Functions</span>
              </button>
            </div>
          </div>
        )}

        {/* Mobile Quick Open Full Expanded Editor */}
        {onOpenMobileEditor && (
          <button
            type="button"
            onClick={() => {
              if (isExternalOwner) {
                onBlockedWhileEditing?.();
                return;
              }
              onOpenMobileEditor();
            }}
            className="md:hidden px-2.5 h-7 rounded-md bg-blue-50 text-blue-700 font-semibold text-xs flex-shrink-0 active:bg-blue-100 cursor-pointer"
          >
            Expand
          </button>
        )}

        {/* Desktop & Tablet Expand Toggle */}
        <Tooltip content={isExpanded ? 'Collapse Formula Bar' : 'Expand Formula & Function Editor'}>
          <button
            type="button"
            aria-label={isExpanded ? 'Collapse formula bar' : 'Expand formula bar'}
            aria-expanded={isExpanded}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const next = !isExpanded;
              setIsExpanded(next);
              if (next && !isExternalOwner) {
                const len = displayedValue.length;
                if (!isEditingLocal) {
                  setInitialCellValue(value);
                  setLocalDraft(displayedValue);
                  setIsEditingLocal(true);
                }
                publishSession(displayedValue, len);
                setTimeout(() => {
                  textareaRef.current?.focus();
                  textareaRef.current?.setSelectionRange(len, len);
                }, 20);
              }
            }}
            className={cn(
              'p-1.5 hover:bg-slate-100 rounded-md text-slate-500 hover:text-slate-800 md:inline-flex hidden items-center gap-1 transition-colors cursor-pointer flex-shrink-0',
              isExpanded && 'bg-blue-50 text-blue-700'
            )}
          >
            <ChevronDown size={14} className={cn('transition-transform', isExpanded && 'rotate-180')} />
          </button>
        </Tooltip>
      </div>

      {/* Mobile Inline Operator & Live Preview Strip when focused */}
      {(isMobileFocused || formulaSession?.source === 'formulabar') && (
        <div className="md:hidden flex items-center justify-between gap-2 px-2 py-1.5 border-t border-slate-100 bg-slate-50/90">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {OPERATOR_KEYS.map((op) => (
              <button
                key={op}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertOperatorToken(op)}
                className={cn(
                  'h-7 min-w-[28px] px-2 rounded-md border font-mono text-xs font-semibold flex-shrink-0 cursor-pointer',
                  op === '='
                    ? 'bg-blue-50 border-blue-200 text-blue-700 active:bg-blue-100'
                    : 'bg-white border-slate-200 text-slate-700 active:bg-slate-200'
                )}
              >
                {op}
              </button>
            ))}
          </div>
          {livePreview && (
            <span
              className={cn(
                'text-[11px] font-mono font-semibold tabular-nums flex-shrink-0',
                livePreview.isError ? 'text-rose-600' : 'text-emerald-700'
              )}
            >
              = {livePreview.value || '0'}
            </span>
          )}
        </div>
      )}

      {/* Expanded Desktop & Tablet Workbench (Multiline Editor + Integrated Function List) */}
      {isExpanded && (
        <div
          data-expanded-formula-panel="true"
          className="hidden md:flex flex-col lg:flex-row gap-3 px-4 py-3 border-t border-slate-100 bg-slate-50/70 max-h-[42vh] overflow-hidden"
        >
          {/* Left: Expanded Multiline Editing Box */}
          <div className="flex-1 flex flex-col gap-2 min-w-0">
            {/* Quick Operators & Reference Summary */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {OPERATOR_KEYS.map((op) => (
                  <button
                    key={op}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertOperatorToken(op)}
                    className={cn(
                      'h-7 min-w-[28px] px-2 rounded-md border font-mono text-xs font-semibold transition-colors cursor-pointer',
                      op === '='
                        ? 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    )}
                    title={`Insert "${op}"`}
                  >
                    {op}
                  </button>
                ))}
              </div>

              {formulaReferences.length > 0 && (
                <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 overflow-x-auto no-scrollbar">
                  <span className="text-slate-400 font-sans">Refs:</span>
                  {formulaReferences.slice(0, 4).map((span, idx) => (
                    <span key={`${span.ref}-${idx}`} className="inline-flex items-center gap-1 font-semibold" style={{ color: span.color }}>
                      {span.ref}
                    </span>
                  ))}
                  {formulaReferences.length > 4 && (
                    <span className="text-slate-400">+{formulaReferences.length - 4}</span>
                  )}
                </div>
              )}
            </div>

            {/* Multiline Editing Textarea */}
            <div className="relative flex-1 min-h-[84px]">
              <textarea
                ref={textareaRef}
                rows={3}
                aria-label="Expanded formula editor"
                readOnly={isExternalOwner}
                value={displayedValue}
                disabled={!selectedCell}
                spellCheck={false}
                autoComplete="off"
                placeholder={selectedCell ? 'Type value, =SUM(B2:B4), or pick a function on the right...' : ''}
                onFocus={() => {
                  if (isExternalOwner) return;
                  if (!isEditingLocal) {
                    setInitialCellValue(value);
                    setLocalDraft(displayedValue);
                    setIsEditingLocal(true);
                  }
                  const caret = textareaRef.current?.selectionStart ?? displayedValue.length;
                  setCursorPos(caret);
                  publishSession(displayedValue, caret);
                }}
                onClick={(e) => handleCaretSync(e.currentTarget)}
                onKeyUp={(e) => handleCaretSync(e.currentTarget)}
                onChange={(e) => handleFieldValueChange(e.target.value, e.currentTarget)}
                onKeyDown={handleKeyDown}
                onBlur={() => {
                  setTimeout(() => setSuggestions([]), 180);
                }}
                className="w-full h-full min-h-[84px] max-h-[150px] p-2.5 bg-white border border-slate-200 rounded-xl font-mono text-[13px] leading-relaxed text-slate-900 tabular-nums focus:border-blue-600 focus:ring-2 focus:ring-blue-500/15 outline-none resize-none shadow-2xs"
              />
            </div>

            {/* Footer Actions + Active Parameter Syntax */}
            <div className="flex items-center justify-between gap-3">
              <div className="text-[11px] text-slate-500 truncate flex items-center gap-2 min-w-0">
                {activeFunctionHelp ? (
                  <span className="font-mono text-slate-700 truncate">
                    <strong className="text-blue-700">{activeFunctionHelp.name}(</strong>
                    {activeFunctionHelp.definition.params.map((param, idx) => {
                      const isActive =
                        idx === Math.min(activeFunctionHelp.activeParamIndex, activeFunctionHelp.definition.params.length - 1);
                      return (
                        <span key={idx} className={isActive ? 'text-blue-700 font-bold underline' : 'text-slate-500'}>
                          {param}
                          {idx < activeFunctionHelp.definition.params.length - 1 ? ', ' : ''}
                        </span>
                      );
                    })}
                    <strong className="text-blue-700">)</strong>
                    <span className="font-sans text-slate-500 ml-2">— {activeFunctionHelp.definition.description}</span>
                  </span>
                ) : (
                  <span>Enter to apply · Shift+Enter for new line · Esc to revert</span>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleCancelEdit}
                  className={cn(
                    'h-7 px-3 rounded-lg border bg-white hover:bg-slate-100 text-slate-600 text-xs font-medium transition-colors cursor-pointer',
                    showGuardHighlight ? 'border-amber-400 ring-2 ring-amber-300' : 'border-slate-200'
                  )}
                >
                  Revert
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => commitFormulaEdit(false)}
                  className={cn(
                    'h-7 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs',
                    showGuardHighlight && 'ring-2 ring-amber-400'
                  )}
                >
                  <Check size={13} />
                  Apply
                </button>
              </div>
            </div>
          </div>

          {/* Right: Integrated Function List Panel */}
          {showExpandedFunctions && (
            <div className="w-full lg:w-[430px] xl:w-[480px] flex-shrink-0 flex flex-col min-h-0">
              <FunctionBrowserPanel
                layout="split"
                maxHeightClass="h-[195px]"
                searchPlaceholder="Filter functions (SUM, IF, VLOOKUP...)"
                onSelectFunction={insertFunctionTemplate}
              />
            </div>
          )}
        </div>
      )}

      {/* Autocomplete Dropdown (shared across single-line & expanded textarea) */}
      <AutocompleteList
        suggestions={suggestions}
        selectedIndex={selectedIndex}
        onSelect={applySuggestion}
        position={acPosition}
      />

      {/* Inline Signature Tooltip when collapsed */}
      {!isExpanded &&
        activeFunctionHelp &&
        suggestions.length === 0 &&
        createPortal(
          <div
            className="fixed z-[9998] bg-white/95 backdrop-blur-md text-slate-800 border border-slate-200 shadow-xl rounded-xl px-3 py-1.5 text-xs font-mono flex items-center flex-wrap gap-1 pointer-events-none animate-in fade-in zoom-in-95 duration-100 max-w-[calc(100vw-16px)] ring-1 ring-slate-900/5"
            style={{
              top: helpTop,
              left: helpLeft,
            }}
          >
            <span className="w-4 h-4 rounded bg-blue-50 text-blue-700 font-serif italic text-[10px] flex items-center justify-center font-bold">
              fx
            </span>
            <span className="font-bold text-slate-900">{activeFunctionHelp.name}(</span>
            {activeFunctionHelp.definition.params.length > 0 ? (
              activeFunctionHelp.definition.params.map((param, idx) => {
                const isActive =
                  idx === Math.min(activeFunctionHelp.activeParamIndex, activeFunctionHelp.definition.params.length - 1);
                return (
                  <span
                    key={idx}
                    className={
                      isActive ? 'text-blue-700 font-bold underline px-0.5' : 'text-slate-400 font-normal px-0.5'
                    }
                  >
                    {param}
                    {idx < activeFunctionHelp.definition.params.length - 1 ? ', ' : ''}
                  </span>
                );
              })
            ) : (
              <span className="text-slate-400 font-normal">no arguments</span>
            )}
            <span className="font-bold text-slate-900">)</span>
          </div>,
          document.body
        )}
    </div>
  );
};

export default memo(FormulaBar);
