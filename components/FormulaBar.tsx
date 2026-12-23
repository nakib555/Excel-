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
  AlertTriangle,
  Lock,
  Plus,
  Tag,
} from 'lucide-react';
import { NamedRange } from '../types';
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
  getReferenceTargetAtCursor,
  setRefAbsolutismModeAtCursor,
  setAllRefsAbsolutismMode,
  removeFormulaReferenceSpan,
  formatAbsolutismLabel,
  RefAbsolutismMode,
  FormulaPickMode,
  validateFormulaFormat,
  filterLiveFormulaDiagnostics,
  shouldSuppressLiveFormulaError,
  isIncompleteFormula,
  explainFormulaError,
  FormulaPointSession,
  useOverlayLayer,
  formatSelectionReference,
  resolveFormulaBarExternalCommand,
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
  calculatedValue?: string;
  onChange?: (val: string) => boolean | void;
  onSubmit: (finalValue?: string, options?: { navigateDown?: boolean }) => boolean | void;
  selectedCell: string | null;
  selectionRange?: string[] | null;
  onNameBoxSubmit: (cellId: string) => void;
  onOpenMobileEditor?: () => void;
  activeSheetName?: string;
  formulaSession?: FormulaPointSession | null;
  onFormulaSessionChange?: (session: FormulaPointSession | null) => void;
  externalLiveEdit?: FormulaBarLiveEdit | null;
  onLiveEditChange?: (edit: FormulaBarLiveEdit | null) => void;
  onTakeOverFromGrid?: () => void;
  onCommitExternalEdit?: () => boolean;
  onCancelExternalEdit?: () => void;
  guardPulseCount?: number;
  onBlockedWhileEditing?: () => void;
  isCellLocked?: boolean;
  isFormulaHidden?: boolean;
  onBlockedProtectedCell?: () => void;
  namedRanges?: NamedRange[];
  openFunctionMenuSignal?: number;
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
  calculatedValue,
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
  onTakeOverFromGrid,
  onCommitExternalEdit,
  onCancelExternalEdit,
  guardPulseCount = 0,
  onBlockedWhileEditing,
  isCellLocked = false,
  isFormulaHidden = false,
  onBlockedProtectedCell,
  namedRanges = [],
  openFunctionMenuSignal = 0,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nameBoxRef = useRef<HTMLInputElement>(null);
  const nameDropdownTriggerRef = useRef<HTMLButtonElement>(null);
  const nameDropdownRef = useRef<HTMLDivElement>(null);
  const functionButtonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const lockButtonRef = useRef<HTMLButtonElement>(null);
  const lockDropdownRef = useRef<HTMLDivElement>(null);
  const lastExternalCursorSyncRef = useRef<string>('');
  const prevCellRef = useRef<string | null>(selectedCell);
  const lastReportedLiveEditRef = useRef<FormulaBarLiveEdit | null>(null);
  const isTogglingExpandRef = useRef(false);
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearBlurTimeout = useCallback(() => {
    if (blurTimeoutRef.current !== null) {
      clearTimeout(blurTimeoutRef.current);
      blurTimeoutRef.current = null;
    }
  }, []);

  const [nameBoxValue, setNameBoxValue] = useState(selectedCell || '');
  const [initialCellValue, setInitialCellValue] = useState(value);
  const [localDraft, setLocalDraft] = useState(value);
  const [isEditingLocal, setIsEditingLocal] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showExpandedFunctions, setShowExpandedFunctions] = useState(true);
  const [showFunctionMenu, setShowFunctionMenu] = useState(false);
  const [showNameDropdown, setShowNameDropdown] = useState(false);
  const [showLockMenu, setShowLockMenu] = useState(false);
  const [pickMode, setPickMode] = useState<FormulaPickMode>('replace');
  const [isMobileFocused, setIsMobileFocused] = useState(false);
  const [showGuardHighlight, setShowGuardHighlight] = useState(false);

  // Autocomplete State
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [triggerToken, setTriggerToken] = useState<{ start: number; end: number; text: string } | null>(null);
  const [acPosition, setAcPosition] = useState<{ top: number; left: number } | null>(null);
  const [cursorPos, setCursorPos] = useState<number>(value.length);

  // Use smart positioning for the collapsed fx function popover & lock menu
  const menuPosition = useSmartPosition(showFunctionMenu, functionButtonRef, dropdownRef, {
    fixedWidth: 440,
    maxHeightCap: 400,
  });
  const lockMenuPosition = useSmartPosition(showLockMenu, lockButtonRef, lockDropdownRef, {
    fixedWidth: 228,
    maxHeightCap: 290,
  });
  const nameMenuPosition = useSmartPosition(showNameDropdown, nameDropdownTriggerRef, nameDropdownRef, {
    fixedWidth: 240,
    maxHeightCap: 280,
  });

  useEffect(() => {
    if (openFunctionMenuSignal > 0) {
      setShowFunctionMenu(true);
    }
  }, [openFunctionMenuSignal]);

  useEffect(() => {
    if (!showNameDropdown) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        nameDropdownRef.current &&
        !nameDropdownRef.current.contains(target) &&
        nameDropdownTriggerRef.current &&
        !nameDropdownTriggerRef.current.contains(target)
      ) {
        setShowNameDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showNameDropdown]);

  const isBlockedByOtherOwner = Boolean(
    externalLiveEdit &&
    externalLiveEdit.source === 'mobile' &&
    externalLiveEdit.cellId === selectedCell
  );

  const isExternalOwner = Boolean(
    externalLiveEdit &&
    externalLiveEdit.source !== 'formulabar' &&
    externalLiveEdit.cellId === selectedCell
  );

  const shouldHideFormulaText = Boolean(isFormulaHidden && value.startsWith('='));

  // Display draft from local FormulaBar draft when editing locally, otherwise mirrored external live edit / session, otherwise stored value
  const displayedValue = useMemo(() => {
    if (shouldHideFormulaText) {
      return '';
    }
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
  }, [shouldHideFormulaText, isExternalOwner, externalLiveEdit, isEditingLocal, localDraft, formulaSession, selectedCell, value]);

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
      clearBlurTimeout();
      setInitialCellValue(value);
      setLocalDraft(value);
      setIsEditingLocal(false);
      setIsMobileFocused(false);
      setShowLockMenu(false);
      setPickMode('replace');
      setCursorPos(value.length);
      setSuggestions([]);
      if (lastReportedLiveEditRef.current !== null) {
        lastReportedLiveEditRef.current = null;
        onLiveEditChange?.(null);
      }
    } else if (!isEditingLocal) {
      setInitialCellValue(value);
      setLocalDraft(value);
      setCursorPos(value.length);
    }
  }, [selectedCell, selectionRangeLabel, value, isEditingLocal, onLiveEditChange, clearBlurTimeout]);

  // Accept seamless handoff from Grid -> FormulaBar when parent transfers liveEdit ownership,
  // and yield stale FormulaBar local state whenever another editor (Mobile/Grid) owns the cell
  useEffect(() => {
    if (isExternalOwner && isEditingLocal) {
      clearBlurTimeout();
      setIsEditingLocal(false);
      setIsMobileFocused(false);
      setSuggestions([]);
      setShowGuardHighlight(false);
      lastReportedLiveEditRef.current = null;
      return;
    }
    if (
      externalLiveEdit &&
      externalLiveEdit.source === 'formulabar' &&
      externalLiveEdit.cellId === selectedCell &&
      !isEditingLocal
    ) {
      setInitialCellValue(externalLiveEdit.initialValue);
      setLocalDraft(externalLiveEdit.draft);
      setIsEditingLocal(true);
      setCursorPos(externalLiveEdit.draft.length);
    }
  }, [externalLiveEdit, selectedCell, isEditingLocal, isExternalOwner, clearBlurTimeout]);

  // Report local FormulaBar live edit state to workspace orchestrator without feedback loops
  useEffect(() => {
    const prev = lastReportedLiveEditRef.current;
    if (!selectedCell || !isEditingLocal || isExternalOwner) {
      if (prev !== null) {
        lastReportedLiveEditRef.current = null;
        onLiveEditChange?.(null);
      }
      return;
    }
    const nextEdit: FormulaBarLiveEdit = {
      cellId: selectedCell,
      source: 'formulabar',
      draft: localDraft,
      initialValue: initialCellValue,
      isDirty: localDraft !== initialCellValue,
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
    (
      nextDraft: string,
      nextCursor: number,
      overridePickMode?: FormulaPickMode,
      pointSpan?: { pointStart?: number; pointEnd?: number }
    ) => {
      if (!selectedCell || !onFormulaSessionChange) return;
      if (nextDraft.startsWith('=')) {
        const key = `${selectedCell}:${nextDraft}:${nextCursor}`;
        lastExternalCursorSyncRef.current = key;
        onFormulaSessionChange({
          cellId: selectedCell,
          draft: nextDraft,
          cursor: nextCursor,
          source: 'formulabar',
          pickMode: overridePickMode ?? pickMode,
          pointStart: pointSpan?.pointStart,
          pointEnd: pointSpan?.pointEnd,
        });
      } else if (formulaSession?.source === 'formulabar') {
        onFormulaSessionChange(null);
      }
    },
    [selectedCell, onFormulaSessionChange, formulaSession?.source, pickMode]
  );

  const activeFunctionHelp = useMemo(
    () => getActiveFunctionContext(displayedValue, cursorPos),
    [displayedValue, cursorPos]
  );

  const pointContext = useMemo(
    () => isFormulaPointContext(displayedValue, cursorPos, pickMode),
    [displayedValue, cursorPos, pickMode]
  );

  const formulaReferences = useMemo(
    () => extractFormulaReferences(displayedValue),
    [displayedValue]
  );

  const targetReference = useMemo(
    () => getReferenceTargetAtCursor(displayedValue, cursorPos, formulaSession ?? undefined),
    [displayedValue, cursorPos, formulaSession]
  );

  const isActivelyEditing = isEditingLocal || isExternalOwner || Boolean(formulaSession?.isPickingOnGrid);
  const isDraftIncomplete =
    isActivelyEditing && displayedValue.startsWith('=') && isIncompleteFormula(displayedValue);

  const livePreview = useMemo(() => {
    if (!displayedValue || !displayedValue.startsWith('=')) return null;
    const preview = previewFormulaInHF(displayedValue, activeSheetName);
    if (preview && shouldSuppressLiveFormulaError(displayedValue, isActivelyEditing, preview.isError)) {
      return null;
    }
    return preview;
  }, [displayedValue, activeSheetName, isActivelyEditing]);

  const formulaDiagnostics = useMemo(
    () =>
      isActivelyEditing
        ? filterLiveFormulaDiagnostics(displayedValue, {
            isEditing: true,
            isPicking: Boolean(formulaSession?.isPickingOnGrid),
          })
        : validateFormulaFormat(displayedValue),
    [displayedValue, isActivelyEditing, formulaSession?.isPickingOnGrid]
  );
  const primaryDiagnostic = formulaDiagnostics[0] ?? null;

  const errorExplanation = useMemo(() => {
    if (isDraftIncomplete) return null;
    if (livePreview?.isError) return explainFormulaError(livePreview.value);
    if (!isEditingLocal && !isExternalOwner && value.startsWith('=') && calculatedValue) {
      return explainFormulaError(calculatedValue);
    }
    return null;
  }, [isDraftIncomplete, livePreview, isEditingLocal, isExternalOwner, value, calculatedValue]);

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
    if (isBlockedByOtherOwner) return;
    if (isCellLocked) {
      onBlockedProtectedCell?.();
      return;
    }
    const caret = targetEl.selectionStart ?? nextVal.length;
    if (!isEditingLocal) {
      setInitialCellValue(externalLiveEdit?.initialValue ?? value);
      setIsEditingLocal(true);
    }
    setLocalDraft(nextVal);
    setCursorPos(caret);
    publishSession(nextVal, caret);
    refreshAutocomplete(nextVal, caret);
  };

  const handleCaretSync = (targetEl: HTMLInputElement | HTMLTextAreaElement) => {
    if (isBlockedByOtherOwner) return;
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

  useOverlayLayer({
    isOpen: showLockMenu,
    onClose: () => setShowLockMenu(false),
    containerRef: lockDropdownRef,
    trapFocus: false,
    restoreFocus: false,
  });

  useEffect(() => {
    if (!showLockMenu) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        lockButtonRef.current &&
        !lockButtonRef.current.contains(e.target as Node) &&
        lockDropdownRef.current &&
        !lockDropdownRef.current.contains(e.target as Node)
      ) {
        setShowLockMenu(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('touchstart', handleOutside);
    };
  }, [showLockMenu]);

  const commitFormulaEdit = (navigateDown = false) => {
    const route = resolveFormulaBarExternalCommand(externalLiveEdit?.source, 'commit');
    if (route === 'blocked') {
      onBlockedWhileEditing?.();
      return;
    }
    if (route === 'commit-grid') {
      if (onCommitExternalEdit) {
        onCommitExternalEdit();
      } else {
        onBlockedWhileEditing?.();
      }
      return;
    }
    clearBlurTimeout();
    const current = isEditingLocal ? localDraft : displayedValue;
    const normalized = current.startsWith('=')
      ? autoCloseFormulaParens(current)
      : current;

    const accepted = onSubmit(normalized, { navigateDown });
    if (accepted === false) {
      setShowGuardHighlight(true);
      setIsEditingLocal(true);
      requestAnimationFrame(() => getActiveField()?.focus());
      return;
    }

    setSuggestions([]);
    setShowLockMenu(false);
    setIsEditingLocal(false);
    setIsMobileFocused(false);
    setShowGuardHighlight(false);
    setLocalDraft(normalized);
    setInitialCellValue(normalized);
    lastReportedLiveEditRef.current = null;
    onLiveEditChange?.(null);
    onFormulaSessionChange?.(null);
    getActiveField()?.blur();
  };

  const handleCancelEdit = () => {
    const route = resolveFormulaBarExternalCommand(externalLiveEdit?.source, 'cancel');
    if (route === 'blocked') {
      onBlockedWhileEditing?.();
      return;
    }
    if (route === 'cancel-grid') {
      if (onCancelExternalEdit) {
        onCancelExternalEdit();
      } else {
        onBlockedWhileEditing?.();
      }
      return;
    }
    clearBlurTimeout();
    const revertTarget = initialCellValue;
    setLocalDraft(revertTarget);
    setIsEditingLocal(false);
    setIsMobileFocused(false);
    setShowLockMenu(false);
    setShowGuardHighlight(false);
    setSuggestions([]);
    lastReportedLiveEditRef.current = null;
    onLiveEditChange?.(null);
    onFormulaSessionChange?.(null);
    getActiveField()?.blur();
    if (value !== revertTarget && selectedCell) {
      onSubmit(revertTarget, { navigateDown: false });
    }
  };

  const applyUpdatedFormula = (nextFormula: string, nextCursor: number, pointSpan?: { pointStart?: number; pointEnd?: number }) => {
    if (externalLiveEdit?.source === 'grid' && externalLiveEdit.cellId === selectedCell) {
      onTakeOverFromGrid?.();
      setInitialCellValue(externalLiveEdit.initialValue);
      setIsEditingLocal(true);
    } else if (!isEditingLocal) {
      setInitialCellValue(externalLiveEdit?.initialValue ?? value);
      setIsEditingLocal(true);
    }
    setLocalDraft(nextFormula);
    setCursorPos(nextCursor);
    publishSession(nextFormula, nextCursor, pickMode, pointSpan);
    requestAnimationFrame(() => {
      const target = getActiveField();
      if (target) {
        target.focus();
        try {
          target.setSelectionRange(nextCursor, nextCursor);
        } catch {
          // ignore
        }
      }
    });
  };

  const handleApplyRefLockMode = (mode: RefAbsolutismMode | 'cycle' | 'all-absolute' | 'all-relative') => {
    if (isBlockedByOtherOwner) return;
    const field = getActiveField();
    const current = displayedValue || '';
    if (!current.startsWith('=')) return;

    if (mode === 'all-absolute' || mode === 'all-relative') {
      const res = setAllRefsAbsolutismMode(current, mode === 'all-absolute' ? 'absolute' : 'relative');
      if (res.changed) {
        applyUpdatedFormula(res.nextFormula, res.nextCursor);
      }
      setShowLockMenu(false);
      return;
    }

    let caret = field?.selectionStart ?? cursorPos;
    // If caret isn't near a reference (e.g. clicking $ button from idle), target the first ref cleanly
    if (!getReferenceTargetAtCursor(current, caret) && formulaReferences.length > 0) {
      caret = formulaReferences[0].end;
    }
    const res = setRefAbsolutismModeAtCursor(current, caret, mode);
    if (!res.changed) {
      setShowLockMenu(false);
      return;
    }
    applyUpdatedFormula(res.nextFormula, res.nextCursor);
    setShowLockMenu(false);
  };

  const handleToggleRefAbsolutism = () => handleApplyRefLockMode('cycle');

  const handleSelectRefChip = (spanIdx: number) => {
    if (isBlockedByOtherOwner) return;
    const span = formulaReferences[spanIdx];
    if (!span) return;
    if (!isEditingLocal) {
      setInitialCellValue(externalLiveEdit?.initialValue ?? value);
      setIsEditingLocal(true);
    }
    setCursorPos(span.end);
    publishSession(displayedValue, span.end, 'replace', { pointStart: span.start, pointEnd: span.end });
    setPickMode('replace');
    requestAnimationFrame(() => {
      const target = getActiveField();
      if (target) {
        target.focus();
        try {
          target.setSelectionRange(span.start, span.end);
        } catch {
          // ignore
        }
      }
    });
  };

  const handleRemoveRefChip = (spanIdx: number) => {
    if (isBlockedByOtherOwner) return;
    const res = removeFormulaReferenceSpan(displayedValue, spanIdx);
    if (!res.removed) return;
    applyUpdatedFormula(res.nextFormula, res.nextCursor);
  };

  const togglePickMode = () => {
    const nextMode: FormulaPickMode = pickMode === 'multi' ? 'replace' : 'multi';
    setPickMode(nextMode);
    if (displayedValue.startsWith('=')) {
      publishSession(displayedValue, cursorPos, nextMode);
    }
  };

  const applyQuickFix = (nextValue: string) => {
    if (isBlockedByOtherOwner || !selectedCell) return;
    if (!isEditingLocal && !isExternalOwner) {
      setInitialCellValue(nextValue);
      setLocalDraft(nextValue);
      setSuggestions([]);
      onSubmit(nextValue, { navigateDown: false });
      return;
    }
    if (!isEditingLocal && externalLiveEdit?.source === 'grid') {
      onTakeOverFromGrid?.();
      setInitialCellValue(externalLiveEdit.initialValue);
    }
    setIsEditingLocal(true);
    setLocalDraft(nextValue);
    setCursorPos(nextValue.length);
    setSuggestions([]);
    publishSession(nextValue, nextValue.length);
    setTimeout(() => {
      const target = getActiveField();
      if (target) {
        target.focus();
        try {
          target.setSelectionRange(nextValue.length, nextValue.length);
        } catch {
          // ignore
        }
      }
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'F4' && displayedValue.startsWith('=')) {
      e.preventDefault();
      handleToggleRefAbsolutism();
      return;
    }

    if (e.key === 'Enter' && e.altKey && isExpanded) {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart ?? displayedValue.length;
      const end = el.selectionEnd ?? start;
      const nextVal = `${displayedValue.slice(0, start)}\n${displayedValue.slice(end)}`;
      const nextCaret = start + 1;
      if (!isEditingLocal) {
        setInitialCellValue(externalLiveEdit?.initialValue ?? value);
        setIsEditingLocal(true);
      }
      setLocalDraft(nextVal);
      setCursorPos(nextCaret);
      publishSession(nextVal, nextCaret);
      requestAnimationFrame(() => {
        try {
          el.setSelectionRange(nextCaret, nextCaret);
        } catch {
          // ignore
        }
      });
      return;
    }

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
      onNameBoxSubmit(nameBoxValue.trim());
      nameBoxRef.current?.blur();
      const gridEl = document.querySelector('[role="grid"]') as HTMLElement | null;
      gridEl?.focus({ preventScroll: true });
    }
  };

  const insertFunctionTemplate = (fnName: string) => {
    if (isBlockedByOtherOwner) return;
    if (externalLiveEdit?.source === 'grid' && externalLiveEdit.cellId === selectedCell) {
      onTakeOverFromGrid?.();
      setInitialCellValue(externalLiveEdit.initialValue);
    } else if (!isEditingLocal) {
      setInitialCellValue(value);
    }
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
    if (isBlockedByOtherOwner) return;
    if (externalLiveEdit?.source === 'grid' && externalLiveEdit.cellId === selectedCell) {
      onTakeOverFromGrid?.();
      setInitialCellValue(externalLiveEdit.initialValue);
    } else if (!isEditingLocal) {
      setInitialCellValue(value);
    }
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
    if (isBlockedByOtherOwner) {
      onBlockedWhileEditing?.();
      return;
    }
    if (externalLiveEdit?.source === 'grid' && externalLiveEdit.cellId === selectedCell) {
      onTakeOverFromGrid?.();
    }
    setShowFunctionMenu((prev) => !prev);
  };

  const hasCollapsedDiagnostic = !isExpanded && !isExternalOwner && Boolean(primaryDiagnostic || errorExplanation);
  const showMobileOperatorShelf = !isExpanded && !isExternalOwner && (isMobileFocused || formulaSession?.source === 'formulabar');
  const helpAnchorEl = getActiveField();
  const helpRect = helpAnchorEl?.getBoundingClientRect();
  const helpVw = typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1024;
  const helpVh = typeof window !== 'undefined' ? (window.visualViewport?.height ?? window.innerHeight) : 768;
  const helpBelowOffset = (hasCollapsedDiagnostic ? 36 : 4) + (showMobileOperatorShelf ? 42 : 0);
  const helpTop = helpRect
    ? helpRect.bottom + helpBelowOffset + 40 > helpVh - 8
      ? Math.max(8, helpRect.top - 40)
      : helpRect.bottom + helpBelowOffset
    : 48;
  const helpLeft = helpRect
    ? Math.max(8, Math.min(helpVw - Math.min(320, helpVw - 16) - 8, helpRect.left + 8))
    : 8;

  return (
    <section aria-label="Formula bar" className="relative border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-[var(--lt-text-primary)] z-30 transition-all">
      {/* Compact Primary Formula Bar Row */}
      <div className="flex items-center px-2 md:px-4 h-9 md:h-10 gap-1.5 md:gap-3">
        {/* Name Box */}
        <Tooltip content="Name Box — type a cell, range, or Named Range (e.g. D25 or TaxRate) and press Enter">
          <div className="relative group flex items-center flex-shrink-0">
            <input
              ref={nameBoxRef}
              type="text"
              aria-label="Cell reference or named range"
              className={cn(
                'h-7 bg-[var(--lt-bg-subtle)] border border-[var(--lt-border)] rounded-md text-[12px] font-semibold text-[var(--lt-text-primary)] font-mono tabular-nums hover:border-[var(--lt-border-strong)] focus:bg-[var(--lt-bg-surface)] focus:border-[var(--lt-accent)] focus:ring-1 focus:ring-[var(--lt-accent)] outline-none transition-all pl-2 text-center placeholder:text-[var(--lt-text-muted)]',
                namedRanges.length > 0 ? 'pr-11' : 'pr-7',
                nameBoxValue.length > 7
                  ? 'w-[124px] md:w-40'
                  : nameBoxValue.length > 4
                  ? 'w-[104px] md:w-34'
                  : 'w-[88px] md:w-28'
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
            {namedRanges.length > 0 && (
              <button
                ref={nameDropdownTriggerRef}
                type="button"
                aria-label="Show defined names"
                aria-expanded={showNameDropdown}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowNameDropdown((p) => !p)}
                className="absolute right-7 top-0.5 bottom-0.5 w-4 flex items-center justify-center text-[var(--lt-text-muted)] hover:text-[var(--lt-accent-text)] rounded transition-colors z-10 cursor-pointer"
                title="Select Named Range"
              >
                <ChevronDown size={11} />
              </button>
            )}
            <TooltipBtn
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              onClick={submitNameBox}
              aria-label="Jump to cell"
              className="absolute right-0.5 top-0.5 bottom-0.5 w-6 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors z-10 cursor-pointer"
              title="Jump to cell"
            >
              <ChevronRight size={13} strokeWidth={2.5} />
            </TooltipBtn>

            {typeof document !== 'undefined' &&
              createPortal(
                <AnimatePresence>
                  {showNameDropdown && nameMenuPosition && (
                    <motion.div
                      ref={nameDropdownRef}
                      data-dropdown-portal="true"
                      initial={{ opacity: 0, y: nameMenuPosition.placement === 'bottom' ? -4 : 4, scale: 0.96 }}
                      animate={nameMenuPosition.ready ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0 }}
                      exit={{ opacity: 0, y: nameMenuPosition.placement === 'bottom' ? -4 : 4, scale: 0.96 }}
                      transition={{ duration: 0.14 }}
                      className="fixed bg-[var(--lt-bg-elevated)] border border-[var(--lt-border)] shadow-2xl rounded-xl z-[2000] py-1.5 overflow-y-auto ring-1 ring-black/5"
                      style={{
                        top: nameMenuPosition.top,
                        bottom: nameMenuPosition.bottom,
                        left: nameMenuPosition.left,
                        width: nameMenuPosition.width,
                        maxHeight: Math.min(280, nameMenuPosition.maxHeight),
                        transformOrigin: nameMenuPosition.transformOrigin,
                        pointerEvents: nameMenuPosition.ready ? 'auto' : 'none',
                      }}
                    >
                      <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)]">
                        Defined Names ({namedRanges.length})
                      </div>
                      {namedRanges.map((nr, idx) => (
                        <button
                          key={`${nr.sheetId || 'global'}-${nr.name}-${idx}`}
                          type="button"
                          onClick={() => {
                            setShowNameDropdown(false);
                            onNameBoxSubmit(nr.name);
                          }}
                          className="w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 text-xs text-[var(--lt-text-primary)] hover:bg-[var(--lt-accent-soft)] hover:text-[var(--lt-accent-text)] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5 font-mono font-semibold truncate">
                            <Tag size={11} className="shrink-0 opacity-75" />
                            <span className="truncate">{nr.name}</span>
                          </span>
                          <span className="font-mono text-[10px] text-[var(--lt-text-muted)] truncate max-w-[90px]">
                            {nr.ref}
                          </span>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>,
                document.body
              )}
          </div>
        </Tooltip>
        <div className="hidden md:block w-[1px] h-5 bg-[var(--lt-border)] flex-shrink-0" />

        {/* Function & Edit Controls */}
        <div className="flex items-center gap-0.5 text-slate-400 flex-shrink-0">
          <div className="flex items-center gap-0.5">
            <TooltipBtn
              data-formulabar-cancel="true"
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              onPointerDown={(e: React.PointerEvent) => e.preventDefault()}
              onClick={handleCancelEdit}
              aria-label="Revert edit"
              className={cn(
                'p-1.5 rounded transition-colors cursor-pointer',
                showGuardHighlight
                  ? 'bg-amber-100 text-rose-600 ring-2 ring-amber-400'
                  : isDirtyLocal || externalLiveEdit?.source === 'grid'
                  ? 'text-rose-500 hover:bg-rose-50'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-red-600'
              )}
              title="Revert edit (Esc)"
            >
              <X size={14} />
            </TooltipBtn>
            <TooltipBtn
              data-formulabar-commit="true"
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              onPointerDown={(e: React.PointerEvent) => e.preventDefault()}
              aria-label="Commit formula"
              className={cn(
                'p-1.5 rounded transition-colors cursor-pointer',
                showGuardHighlight
                  ? 'bg-blue-600 text-white ring-2 ring-amber-400'
                  : isDirtyLocal || externalLiveEdit?.source === 'grid'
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
              data-formulabar-fx="true"
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              onPointerDown={(e: React.PointerEvent) => e.preventDefault()}
              onClick={toggleMenu}
              aria-label="fx — Insert formula function"
              className={cn(
                'px-2 py-1 hover:bg-blue-50 hover:text-blue-700 rounded transition-colors flex items-center gap-0.5 min-h-[32px] md:min-h-[28px] cursor-pointer',
                showFunctionMenu ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200' : 'text-slate-600'
              )}
              title="Insert Formula Function"
            >
              <span className="font-serif italic font-bold text-sm px-0.5">fx</span>
              <ChevronDown size={10} className="opacity-60 hidden md:block" />
            </TooltipBtn>

            {typeof document !== 'undefined' &&
              createPortal(
                <AnimatePresence>
                  {showFunctionMenu && menuPosition && (
                    <motion.div
                      ref={dropdownRef}
                      data-dropdown-portal="true"
                      initial={{ opacity: 0, y: menuPosition.placement === 'bottom' ? -5 : 5, scale: 0.96 }}
                      animate={menuPosition.ready ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0 }}
                      exit={{ opacity: 0, y: menuPosition.placement === 'bottom' ? -5 : 5, scale: 0.96 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="fixed bg-[var(--lt-bg-elevated)] border border-[var(--lt-border)] shadow-2xl rounded-xl z-[2000] flex flex-col overflow-hidden max-w-[calc(100vw-16px)]"
                      style={{
                        top: menuPosition.top,
                        bottom: menuPosition.bottom,
                        left: menuPosition.left,
                        maxHeight: Math.min(400, menuPosition.maxHeight),
                        boxShadow: 'var(--lt-shadow-overlay)',
                        transformOrigin: menuPosition.transformOrigin,
                        width: menuPosition.width,
                        pointerEvents: menuPosition.ready ? 'auto' : 'none',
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
                  )}
                </AnimatePresence>,
                document.body
              )}
          </div>

          {/* Excel Reference Lock ($A$1 / F4) Split Control */}
          {displayedValue.startsWith('=') && formulaReferences.length > 0 && (
            <div className="hidden md:inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-white ml-1 flex-shrink-0">
              <button
                type="button"
                data-ref-lock-cycle="true"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleToggleRefAbsolutism}
                title="Cycle reference lock (F4): A1 → $A$1 → A$1 → $A1"
                className={cn(
                  'h-6 px-1.5 inline-flex items-center gap-1 font-mono text-[11px] font-bold transition-colors cursor-pointer',
                  targetReference && targetReference.lockMode !== 'relative'
                    ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-indigo-700'
                )}
              >
                <Lock size={11} />
                <span>{targetReference ? formatAbsolutismLabel(targetReference.lockMode) : '$A$1'}</span>
              </button>
              <button
                ref={lockButtonRef}
                type="button"
                data-ref-lock-menu-trigger="true"
                aria-label="Choose reference lock mode"
                aria-expanded={showLockMenu}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowLockMenu((p) => !p)}
                className="h-6 w-4 border-l border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <ChevronDown size={10} />
              </button>
            </div>
          )}

          {/* Multi-Cell Pick Toggle for Desktop & Tablet touchscreens */}
          {pointContext.canPoint && (isEditingLocal || formulaSession?.source === 'formulabar') && (
            <button
              type="button"
              data-formulabar-multipick="true"
              onMouseDown={(e) => e.preventDefault()}
              onClick={togglePickMode}
              aria-pressed={pickMode === 'multi'}
              title="Toggle Multi-Pick mode (+): click multiple cells to build =SUM(B2,D4,F2) without holding Ctrl"
              className={cn(
                'hidden md:inline-flex items-center gap-0.5 h-6 px-1.5 ml-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer flex-shrink-0',
                pickMode === 'multi'
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-blue-700'
              )}
            >
              <Plus size={11} />
              <span>Multi</span>
            </button>
          )}
        </div>

        {/* Excel Reference Lock 4-Mode Popover */}
        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {showLockMenu && lockMenuPosition && (
                <motion.div
                  ref={lockDropdownRef}
                  data-dropdown-portal="true"
                  data-ref-lock-menu="true"
                  onMouseDown={(e) => e.preventDefault()}
                  initial={{ opacity: 0, y: lockMenuPosition.placement === 'top' ? 5 : -5, scale: 0.96 }}
                  animate={lockMenuPosition.ready ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0 }}
                  exit={{ opacity: 0, y: lockMenuPosition.placement === 'top' ? 5 : -5, scale: 0.96 }}
                  transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                  className="fixed bg-[var(--lt-bg-elevated)] border border-[var(--lt-border)] shadow-2xl rounded-xl z-[2100] py-1.5 text-xs text-[var(--lt-text-primary)]"
                  style={{
                    top: lockMenuPosition.top,
                    bottom: lockMenuPosition.bottom,
                    left: lockMenuPosition.left,
                    width: lockMenuPosition.width,
                    boxShadow: 'var(--lt-shadow-overlay)',
                    transformOrigin: lockMenuPosition.transformOrigin,
                    pointerEvents: lockMenuPosition.ready ? 'auto' : 'none',
                  }}
                >
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Reference Lock (F4)
                  </div>
                  {(
                    [
                      { mode: 'absolute', badge: '$A$1', label: 'Absolute (Col & Row)' },
                      { mode: 'rowAbsolute', badge: 'A$1', label: 'Lock Row Only' },
                      { mode: 'colAbsolute', badge: '$A1', label: 'Lock Column Only' },
                      { mode: 'relative', badge: 'A1', label: 'Relative (Unlocked)' },
                    ] as const
                  ).map((item) => {
                    const isActive = targetReference?.lockMode === item.mode;
                    return (
                      <button
                        key={item.mode}
                        type="button"
                        onClick={() => handleApplyRefLockMode(item.mode)}
                        className={cn(
                          'w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-blue-50 text-left cursor-pointer',
                          isActive && 'bg-indigo-50/70 text-indigo-700 font-semibold'
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-10 font-mono font-bold text-indigo-700">{item.badge}</span>
                          <span>{item.label}</span>
                        </span>
                        {isActive && <Check size={12} className="text-indigo-600" />}
                      </button>
                    );
                  })}
                  {formulaReferences.length > 1 && (
                    <>
                      <div className="my-1 border-t border-slate-100" />
                      <button
                        type="button"
                        onClick={() => handleApplyRefLockMode('all-absolute')}
                        className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-blue-50 text-left text-slate-700 cursor-pointer"
                      >
                        <span>Lock all references ($A$1)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyRefLockMode('all-relative')}
                        className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-blue-50 text-left text-slate-600 cursor-pointer"
                      >
                        <span>Unlock all references (A1)</span>
                      </button>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )}

        {/* Single-line Input (shown when collapsed or on mobile) */}
        <div className={cn('flex-1 relative group h-8', isExpanded && 'md:hidden')}>
          <input
            ref={inputRef}
            data-formulabar-input="true"
            type="text"
            aria-label="Formula or cell value"
            readOnly={isBlockedByOtherOwner || isCellLocked || shouldHideFormulaText}
            className={cn(
              'w-full h-full px-2 md:px-2.5 text-base md:text-[13px] bg-[var(--lt-bg-surface)] border-none outline-none focus:ring-0 font-mono tabular-nums placeholder:text-[var(--lt-text-muted)]',
              isCellLocked ? 'text-[var(--lt-text-muted)] cursor-not-allowed' : 'text-[var(--lt-text-primary)]'
            )}
            style={{ fontSize: 'max(16px, 0.8125rem)' }}
            value={displayedValue}
            onMouseDown={(e) => {
              if (isBlockedByOtherOwner) {
                e.preventDefault();
                onBlockedWhileEditing?.();
                return;
              }
              if (isCellLocked) {
                e.preventDefault();
                onBlockedProtectedCell?.();
              }
            }}
            onFocus={() => {
              clearBlurTimeout();
              if (isBlockedByOtherOwner || isCellLocked) return;
              setIsMobileFocused(true);
              if (externalLiveEdit?.source === 'grid' && externalLiveEdit.cellId === selectedCell) {
                setInitialCellValue(externalLiveEdit.initialValue);
                setLocalDraft(externalLiveEdit.draft);
                setIsEditingLocal(true);
                onTakeOverFromGrid?.();
                const caret = inputRef.current?.selectionStart ?? externalLiveEdit.draft.length;
                setCursorPos(caret);
                publishSession(externalLiveEdit.draft, caret);
                return;
              }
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
            onBlur={(e) => {
              if (isTogglingExpandRef.current) return;
              const nextTarget = e.relatedTarget as HTMLElement | null;
              if (
                nextTarget?.closest(
                  '[data-formula-quickfix="true"], [data-formulabar-expand="true"], [data-mobile-expand-btn="true"], [data-autocomplete-list="true"], [data-ref-lock-menu="true"]'
                )
              ) {
                return;
              }
              clearBlurTimeout();
              blurTimeoutRef.current = setTimeout(() => {
                blurTimeoutRef.current = null;
                if (isTogglingExpandRef.current) return;
                setSuggestions([]);
                setIsMobileFocused(false);
                const caret = inputRef.current?.selectionStart ?? localDraft.length;
                if (
                  isEditingLocal &&
                  localDraft === initialCellValue &&
                  !isFormulaPointContext(localDraft, caret).canPoint
                ) {
                  setIsEditingLocal(false);
                  if (formulaSession?.source === 'formulabar') {
                    onFormulaSessionChange?.(null);
                  }
                }
              }, 180);
            }}
            placeholder={
              shouldHideFormulaText
                ? 'Formula hidden on protected sheet'
                : isCellLocked
                ? 'Cell is locked on protected sheet'
                : selectedCell
                ? 'Enter value or =formula (e.g. =SUM(B2:B4))...'
                : ''
            }
            disabled={!selectedCell}
            spellCheck={false}
            autoComplete="off"
          />
          <div className={cn('absolute bottom-0 left-0 right-0 h-[1.5px] transition-colors', isDirtyLocal ? 'bg-[var(--lt-accent)]' : 'bg-transparent group-focus-within:bg-[var(--lt-accent)]')} />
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
            data-mobile-expand-btn="true"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (isBlockedByOtherOwner) {
                onBlockedWhileEditing?.();
                return;
              }
              clearBlurTimeout();
              setIsEditingLocal(false);
              setIsMobileFocused(false);
              setSuggestions([]);
              setShowLockMenu(false);
              setShowGuardHighlight(false);
              lastReportedLiveEditRef.current = null;
              onOpenMobileEditor();
            }}
            className="md:hidden px-2.5 h-7 rounded-md bg-[var(--lt-mobile-accent-soft)] border border-[var(--lt-mobile-accent)] text-[var(--lt-mobile-accent-text)] font-semibold text-xs flex-shrink-0 active:opacity-90 cursor-pointer"
          >
            Expand
          </button>
        )}

        {/* Desktop & Tablet Expand Toggle */}
        <Tooltip content={isExpanded ? 'Collapse Formula Bar' : 'Expand Formula & Function Editor'}>
          <button
            type="button"
            data-formulabar-expand="true"
            aria-label={isExpanded ? 'Collapse formula bar' : 'Expand formula bar'}
            aria-expanded={isExpanded}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (isBlockedByOtherOwner) {
                onBlockedWhileEditing?.();
                return;
              }
              clearBlurTimeout();
              isTogglingExpandRef.current = true;
              setTimeout(() => {
                isTogglingExpandRef.current = false;
              }, 240);

              const next = !isExpanded;
              if (next) {
                const isGridEditing = externalLiveEdit?.source === 'grid' && externalLiveEdit.cellId === selectedCell;
                if (isGridEditing && externalLiveEdit) {
                  const gridEditorEl = document.querySelector('[data-grid-inline-editor="true"]') as HTMLTextAreaElement | null;
                  const draftText = externalLiveEdit.draft;
                  const caret = gridEditorEl ? (gridEditorEl.selectionStart ?? draftText.length) : draftText.length;
                  setInitialCellValue(externalLiveEdit.initialValue);
                  setLocalDraft(draftText);
                  setIsEditingLocal(true);
                  setCursorPos(caret);
                  setIsExpanded(true);
                  onTakeOverFromGrid?.();
                  publishSession(draftText, caret);
                  setTimeout(() => {
                    textareaRef.current?.focus();
                    try {
                      textareaRef.current?.setSelectionRange(caret, caret);
                    } catch {
                      // ignore
                    }
                  }, 20);
                  return;
                }

                const caret =
                  isEditingLocal && inputRef.current
                    ? (inputRef.current.selectionStart ?? displayedValue.length)
                    : displayedValue.length;
                if (!isEditingLocal) {
                  setInitialCellValue(externalLiveEdit?.initialValue ?? value);
                  setLocalDraft(displayedValue);
                  setIsEditingLocal(true);
                }
                setCursorPos(caret);
                setIsExpanded(true);
                publishSession(displayedValue, caret);
                setTimeout(() => {
                  textareaRef.current?.focus();
                  try {
                    textareaRef.current?.setSelectionRange(caret, caret);
                  } catch {
                    // ignore
                  }
                }, 20);
              } else {
                const caret = textareaRef.current?.selectionStart ?? cursorPos;
                setCursorPos(caret);
                setIsExpanded(false);
                if (isEditingLocal) {
                  publishSession(displayedValue, caret);
                  setTimeout(() => {
                    inputRef.current?.focus();
                    try {
                      inputRef.current?.setSelectionRange(caret, caret);
                    } catch {
                      // ignore
                    }
                  }, 20);
                }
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

      {/* In-Flow Mobile Operator Shelf (never overlaps grid column headers) */}
      <AnimatePresence initial={false}>
        {showMobileOperatorShelf && (
          <motion.div
            data-mobile-operator-shelf="true"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="md:hidden overflow-hidden border-t border-[var(--lt-border)] bg-[var(--lt-bg-subtle)]"
          >
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {displayedValue.startsWith('=') && (
                  <>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={handleToggleRefAbsolutism}
                      title="Cycle $A$1 lock (F4)"
                      className="h-7 px-2 rounded-md border border-[var(--lt-accent)]/40 bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] font-mono text-xs font-bold flex-shrink-0 cursor-pointer active:opacity-80"
                    >
                      {targetReference ? formatAbsolutismLabel(targetReference.lockMode) : '$↔'}
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={togglePickMode}
                      aria-pressed={pickMode === 'multi'}
                      className={cn(
                        'h-7 px-2 rounded-md border text-[11px] font-semibold flex-shrink-0 cursor-pointer',
                        pickMode === 'multi'
                          ? 'bg-[var(--lt-accent)] border-[var(--lt-accent)] text-white'
                          : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border)] text-[var(--lt-text-primary)]'
                      )}
                    >
                      +Multi
                    </button>
                  </>
                )}
                {OPERATOR_KEYS.map((op) => (
                  <button
                    key={op}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => insertOperatorToken(op)}
                    className={cn(
                      'h-7 min-w-[28px] px-2 rounded-md border font-mono text-xs font-semibold flex-shrink-0 cursor-pointer',
                      op === '='
                        ? 'bg-[var(--lt-accent-soft)] border-[var(--lt-accent)]/40 text-[var(--lt-accent-text)] active:opacity-80'
                        : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border)] text-[var(--lt-text-primary)] active:bg-[var(--lt-bg-hover)]'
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
                    livePreview.isError ? 'text-rose-500' : 'text-emerald-500'
                  )}
                >
                  = {livePreview.value || '0'}
                </span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Non-Shifting Overlay Shelf for Collapsed Formula Diagnostics */}
      <AnimatePresence initial={false}>
        {hasCollapsedDiagnostic && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute top-full left-0 right-0 z-[55] bg-[var(--lt-bg-surface)] border-b border-[var(--lt-border)] shadow-md"
          >
            <div
              data-formula-diagnostic="true"
              className={cn(
                'flex items-center justify-between gap-2 px-3 md:px-4 py-1 border-t text-[11px]',
                primaryDiagnostic?.severity === 'error' || errorExplanation
                  ? 'bg-rose-50/95 border-rose-200 text-rose-800'
                  : 'bg-amber-50/95 border-amber-200 text-amber-900'
              )}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle
                  size={13}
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
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => applyQuickFix(primaryDiagnostic.quickFixValue!)}
                  className={cn(
                    'px-2 py-0.5 rounded bg-white border font-semibold text-[11px] flex-shrink-0 transition-colors cursor-pointer',
                    primaryDiagnostic.severity === 'error'
                      ? 'border-rose-300 text-rose-900 hover:bg-rose-100'
                      : 'border-amber-300 text-amber-900 hover:bg-amber-100'
                  )}
                >
                  {primaryDiagnostic.quickFixLabel}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expanded Desktop & Tablet Workbench (Multiline Editor + Integrated Function List) */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            data-expanded-formula-panel="true"
            className="hidden md:flex flex-col lg:flex-row gap-3 px-4 py-3 border-t border-slate-100 bg-slate-50/70 max-h-[42vh] overflow-hidden"
          >
          {/* Left: Expanded Multiline Editing Box */}
          <div className="flex-1 flex flex-col gap-2 min-w-0">
            {/* Quick Operators & Editable Picked Reference Chips */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {displayedValue.startsWith('=') && (
                  <>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleToggleRefAbsolutism}
                      className="h-7 px-2 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-mono text-xs font-bold transition-colors cursor-pointer"
                      title="Cycle $A$1 lock at cursor (F4)"
                    >
                      {targetReference ? `${formatAbsolutismLabel(targetReference.lockMode)} · F4` : '$↔ F4'}
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={togglePickMode}
                      aria-pressed={pickMode === 'multi'}
                      title="Multi-Pick mode: click multiple individual cells without holding Ctrl"
                      className={cn(
                        'h-7 px-2 rounded-md border text-xs font-semibold transition-colors cursor-pointer',
                        pickMode === 'multi'
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                      )}
                    >
                      + Multi
                    </button>
                  </>
                )}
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
                <div className="flex items-center gap-1 text-[11px] font-mono overflow-x-auto no-scrollbar">
                  <span className="text-slate-400 font-sans mr-0.5">Refs:</span>
                  {formulaReferences.map((span, idx) => {
                    const isTargeted = targetReference?.index === idx;
                    return (
                      <span
                        key={`${span.rawRef}-${span.start}-${idx}`}
                        className={cn(
                          'inline-flex items-center rounded-md border bg-white text-[11px] overflow-hidden shrink-0',
                          isTargeted ? 'ring-2 ring-blue-500 border-blue-500' : 'border-slate-200'
                        )}
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleSelectRefChip(idx)}
                          title={`Select ${span.rawRef} to edit or lock`}
                          className="px-1.5 py-0.5 font-semibold hover:bg-slate-50 cursor-pointer"
                          style={{ color: span.color }}
                        >
                          {span.rawRef}
                        </button>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleRemoveRefChip(idx)}
                          aria-label={`Remove reference ${span.rawRef}`}
                          className="px-1 py-0.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {(primaryDiagnostic || errorExplanation) && (
              <div
                data-formula-diagnostic="true"
                className={cn(
                  'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs',
                  primaryDiagnostic?.severity === 'error' || errorExplanation
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                )}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <AlertTriangle
                    size={13}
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
                      'px-2 py-0.5 rounded bg-white border font-semibold text-[11px] flex-shrink-0 transition-colors cursor-pointer',
                      primaryDiagnostic.severity === 'error'
                        ? 'border-rose-300 text-rose-900 hover:bg-rose-100'
                        : 'border-amber-300 text-amber-900 hover:bg-amber-100'
                    )}
                  >
                    {primaryDiagnostic.quickFixLabel}
                  </button>
                )}
              </div>
            )}

            {/* Multiline Editing Textarea */}
            <div className="relative flex-1 min-h-[84px]">
              <textarea
                ref={textareaRef}
                data-formulabar-input="true"
                rows={3}
                aria-label="Expanded formula editor"
                readOnly={isBlockedByOtherOwner || isCellLocked || shouldHideFormulaText}
                value={displayedValue}
                disabled={!selectedCell}
                spellCheck={false}
                autoComplete="off"
                placeholder={
                  shouldHideFormulaText
                    ? 'Formula hidden on protected sheet'
                    : isCellLocked
                    ? 'Cell is locked on protected sheet'
                    : selectedCell
                    ? 'Type value, =SUM(B2:B4), or pick a function on the right...'
                    : ''
                }
                onMouseDown={(e) => {
                  if (isCellLocked) {
                    e.preventDefault();
                    onBlockedProtectedCell?.();
                  }
                }}
                onFocus={() => {
                  clearBlurTimeout();
                  if (isBlockedByOtherOwner || isCellLocked) return;
                  if (externalLiveEdit?.source === 'grid' && externalLiveEdit.cellId === selectedCell) {
                    setInitialCellValue(externalLiveEdit.initialValue);
                    setLocalDraft(externalLiveEdit.draft);
                    setIsEditingLocal(true);
                    onTakeOverFromGrid?.();
                    const caret = textareaRef.current?.selectionStart ?? externalLiveEdit.draft.length;
                    setCursorPos(caret);
                    publishSession(externalLiveEdit.draft, caret);
                    return;
                  }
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
                onBlur={(e) => {
                  if (isTogglingExpandRef.current) return;
                  const nextTarget = e.relatedTarget as HTMLElement | null;
                  if (
                    nextTarget?.closest(
                      '[data-formula-quickfix="true"], [data-formulabar-expand="true"], [data-autocomplete-list="true"], [data-ref-lock-menu="true"]'
                    )
                  ) {
                    return;
                  }
                  clearBlurTimeout();
                  blurTimeoutRef.current = setTimeout(() => {
                    blurTimeoutRef.current = null;
                    if (isTogglingExpandRef.current) return;
                    setSuggestions([]);
                    const caret = textareaRef.current?.selectionStart ?? localDraft.length;
                    if (
                      isEditingLocal &&
                      localDraft === initialCellValue &&
                      !isFormulaPointContext(localDraft, caret).canPoint
                    ) {
                      setIsEditingLocal(false);
                      if (formulaSession?.source === 'formulabar') {
                        onFormulaSessionChange?.(null);
                      }
                    }
                  }, 180);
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
          </motion.div>
        )}
      </AnimatePresence>

      {/* Autocomplete Dropdown (shared across single-line & expanded textarea) */}
      <AutocompleteList
        suggestions={suggestions}
        selectedIndex={selectedIndex}
        onSelect={applySuggestion}
        position={acPosition}
      />

      {/* Inline Signature Tooltip when collapsed and actively focused */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {!isExpanded &&
              isEditingLocal &&
              !isBlockedByOtherOwner &&
              !isExternalOwner &&
              (isMobileFocused || document.activeElement === inputRef.current) &&
              activeFunctionHelp &&
              suggestions.length === 0 && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.96 }}
                  transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className="fixed z-[9998] bg-white/95 backdrop-blur-md text-slate-800 border border-slate-200 shadow-xl rounded-xl px-3 py-1.5 text-xs font-mono flex items-center flex-wrap gap-1 pointer-events-none max-w-[calc(100vw-16px)] ring-1 ring-slate-900/5"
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
                </motion.div>
              )}
          </AnimatePresence>,
          document.body
        )}
    </section>
  );
};

export default memo(FormulaBar);
