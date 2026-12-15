import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Merge,
  ChevronDown,
  ArrowRight,
  Grid as GridIcon,
  LayoutGrid,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  WrapText,
  Square,
  Check,
  X,
  Copy,
  Scissors,
  Clipboard,
  Trash2,
  Info,
  Sigma
} from 'lucide-react';
import { CellStyle, MergeExecutionOptions, MergeType } from '../types';
import { cn, useSmartPosition, useOverlayLayer } from '../utils';

export interface SelectionQuickActionsProps {
  visible: boolean;
  selectionKey: string;
  rangeRef: string;
  rows: number;
  cols: number;
  cellCount: number;
  nonEmptyCount: number;
  hasMergedInSelection: boolean;
  isExactSingleMerge: boolean;
  masterStyle?: CellStyle;
  hasClipboard?: boolean;
  canAutoFit?: boolean;
  onDismiss: () => void;
  onMerge?: (type: MergeType, options?: MergeExecutionOptions) => void;
  onToggleStyle?: (key: keyof CellStyle, value?: any) => void;
  onApplyBorder?: (type: 'outside' | 'none') => void;
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: () => void;
  onFillDown?: () => void;
  onAutoFit?: () => void;
  onAutoSum?: () => void;
  onClearContents?: () => void;
}

const SelectionQuickActions: React.FC<SelectionQuickActionsProps> = ({
  visible,
  selectionKey,
  rangeRef,
  rows,
  cols,
  cellCount,
  nonEmptyCount,
  hasMergedInSelection,
  isExactSingleMerge,
  masterStyle,
  hasClipboard = false,
  canAutoFit = false,
  onDismiss,
  onMerge,
  onToggleStyle,
  onApplyBorder,
  onCopy,
  onCut,
  onPaste,
  onFillDown,
  onAutoFit,
  onAutoSum,
  onClearContents
}) => {
  const [openForKey, setOpenForKey] = useState<string | null>(null);
  const mergePopoverOpen = visible && openForKey === selectionKey;

  const [selectedMergeMode, setSelectedMergeMode] = useState<'center' | 'across' | 'cells'>('center');
  const [alignChoice, setAlignChoice] = useState<'left' | 'center' | 'right' | null>(null);
  const [vAlignChoice, setVAlignChoice] = useState<'top' | 'middle' | 'bottom'>('middle');
  const [wrapChoice, setWrapChoice] = useState<boolean>(false);
  const [keepAllValues, setKeepAllValues] = useState<boolean>(false);
  const [addBorder, setAddBorder] = useState<boolean>(false);

  const mergeTriggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedMergeMode('center');
    const rawAlign = masterStyle?.align;
    setAlignChoice(
      rawAlign === 'left' || rawAlign === 'center' || rawAlign === 'right' ? rawAlign : null
    );
    const rawVAlign = masterStyle?.verticalAlign;
    setVAlignChoice(
      rawVAlign === 'top' || rawVAlign === 'middle' || rawVAlign === 'bottom' ? rawVAlign : 'middle'
    );
    setWrapChoice(Boolean(masterStyle?.wrapText));
    setKeepAllValues(false);
    setAddBorder(
      Boolean(
        masterStyle?.borders?.top &&
          masterStyle?.borders?.bottom &&
          masterStyle?.borders?.left &&
          masterStyle?.borders?.right
      )
    );
  }, [
    selectionKey,
    masterStyle?.align,
    masterStyle?.verticalAlign,
    masterStyle?.wrapText,
    masterStyle?.borders?.top,
    masterStyle?.borders?.bottom,
    masterStyle?.borders?.left,
    masterStyle?.borders?.right
  ]);

  const popoverPos = useSmartPosition(mergePopoverOpen, mergeTriggerRef, popoverRef, {
    axis: 'vertical',
    gap: 8,
    fixedWidth: 320,
    maxHeightCap: 760
  });

  useOverlayLayer({
    isOpen: mergePopoverOpen,
    onClose: () => setOpenForKey(null),
    containerRef: popoverRef,
    trapFocus: false,
    restoreFocus: false
  });

  useEffect(() => {
    if (!mergePopoverOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target) || mergeTriggerRef.current?.contains(target)) {
        return;
      }
      setOpenForKey(null);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('touchstart', handleOutside);
    };
  }, [mergePopoverOpen]);

  const effectiveAlign = isExactSingleMerge
    ? masterStyle?.align || 'left'
    : alignChoice || (selectedMergeMode === 'center' ? 'center' : 'left');
  const effectiveVAlign = isExactSingleMerge
    ? masterStyle?.verticalAlign || 'middle'
    : vAlignChoice;
  const effectiveWrap = isExactSingleMerge
    ? Boolean(masterStyle?.wrapText)
    : wrapChoice;
  const effectiveBorder = isExactSingleMerge
    ? Boolean(
        masterStyle?.borders?.top &&
          masterStyle?.borders?.bottom &&
          masterStyle?.borders?.left &&
          masterStyle?.borders?.right
      )
    : addBorder;

  const buildOptions = (mode: MergeType): MergeExecutionOptions => ({
    align: alignChoice ?? (mode === 'center' ? 'center' : undefined),
    verticalAlign: vAlignChoice,
    wrapText: wrapChoice,
    keepAllValues,
    addBorder
  });

  const executeMerge = (mode: MergeType) => {
    if (!onMerge) return;
    if (mode === 'unmerge') {
      onMerge('unmerge');
    } else {
      onMerge(mode, { ...buildOptions(mode), confirmDiscard: true });
    }
    setOpenForKey(null);
  };

  const handleSelectMergeMode = (mode: 'center' | 'across' | 'cells') => {
    setSelectedMergeMode(mode);
    if (mode === 'center' && alignChoice === null) {
      setAlignChoice('center');
    }
  };

  const handleAlignSelect = (val: 'left' | 'center' | 'right') => {
    setAlignChoice(val);
    if (isExactSingleMerge && onToggleStyle) {
      onToggleStyle('align', val);
    }
  };

  const handleVAlignSelect = (val: 'top' | 'middle' | 'bottom') => {
    setVAlignChoice(val);
    if (isExactSingleMerge && onToggleStyle) {
      onToggleStyle('verticalAlign', val);
    }
  };

  const handleWrapToggle = () => {
    const next = !effectiveWrap;
    setWrapChoice(next);
    if (isExactSingleMerge && onToggleStyle) {
      onToggleStyle('wrapText', next);
    }
  };

  const handleBorderToggle = () => {
    const next = !effectiveBorder;
    setAddBorder(next);
    if (isExactSingleMerge && onApplyBorder) {
      onApplyBorder(next ? 'outside' : 'none');
    }
  };

  return (
    <div
      data-touch-selection-bar="true"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="absolute bottom-3 left-1/2 -translate-x-1/2 z-[120] max-w-[calc(100vw-20px)] pointer-events-none"
    >
      <AnimatePresence>
        {visible && (
          <motion.div
            key="selection-quick-actions-bar"
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto bg-white/95 backdrop-blur-md border border-slate-200/95 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18)] ring-1 ring-black/[0.04] rounded-xl px-1.5 py-1 flex items-center gap-0.5 overflow-x-auto no-scrollbar text-slate-700"
          >
            {/* Quiet Tabular Range Context */}
            <div className="hidden sm:flex items-center px-2 text-[11px] font-mono tabular-nums font-medium text-slate-500 whitespace-nowrap select-none shrink-0">
              <span>{rangeRef}</span>
              <span className="mx-1 text-slate-300">·</span>
              <span>
                {rows}×{cols}
              </span>
            </div>

            {onMerge && (
              <>
                <div className="hidden sm:block h-4 w-px bg-slate-200 shrink-0 mr-0.5" />

                {/* Split Merge Quick Action */}
                <div className="inline-flex items-center shrink-0 rounded-lg overflow-hidden border border-blue-200/80 bg-blue-50/50">
                  {isExactSingleMerge ? (
                    <button
                      type="button"
                      onClick={() => executeMerge('unmerge')}
                      title="Unmerge selected cells"
                      className="h-7 px-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold bg-amber-50 text-amber-800 hover:bg-amber-100 active:bg-amber-200/70 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <LayoutGrid size={13} className="text-amber-600 shrink-0" />
                      <span>Unmerge</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => executeMerge('center')}
                      title="Merge & Center selected cells"
                      className="h-7 px-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Merge size={13} className="shrink-0" />
                      <span className="hidden xs:inline sm:inline">Merge & Center</span>
                      <span className="xs:hidden sm:hidden">Merge</span>
                    </button>
                  )}

                  <button
                    ref={mergeTriggerRef}
                    type="button"
                    aria-label="Merge options and adjustments"
                    aria-expanded={mergePopoverOpen}
                    aria-haspopup="dialog"
                    onClick={() => setOpenForKey((prev) => (prev === selectionKey ? null : selectionKey))}
                    title="Merge Options & Adjustments"
                    className={cn(
                      'h-7 px-1.5 inline-flex items-center justify-center border-l transition-colors cursor-pointer shrink-0',
                      isExactSingleMerge
                        ? 'border-amber-200 bg-amber-50/90 text-amber-800 hover:bg-amber-100'
                        : 'border-blue-500/40 bg-blue-600 text-white hover:bg-blue-700',
                      mergePopoverOpen && (isExactSingleMerge ? 'bg-amber-200/80' : 'bg-blue-800')
                    )}
                  >
                    <ChevronDown
                      size={12}
                      className={cn('transition-transform duration-150', mergePopoverOpen && 'rotate-180')}
                    />
                  </button>
                </div>

                <div className="h-4 w-px bg-slate-200 shrink-0 mx-0.5" />
              </>
            )}

            {/* Quick Clipboard & Data Actions */}
            {onCopy && (
              <button
                type="button"
                onClick={onCopy}
                title="Copy (Ctrl+C)"
                className="h-7 px-2 rounded-lg text-[11px] font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200/70 inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer shrink-0"
              >
                <Copy size={12} className="text-slate-500 shrink-0" />
                <span className="hidden md:inline">Copy</span>
              </button>
            )}
            {onCut && (
              <button
                type="button"
                onClick={onCut}
                title="Cut (Ctrl+X)"
                className="h-7 px-2 rounded-lg text-[11px] font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200/70 inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer shrink-0"
              >
                <Scissors size={12} className="text-slate-500 shrink-0" />
                <span className="hidden md:inline">Cut</span>
              </button>
            )}
            {hasClipboard && onPaste && (
              <button
                type="button"
                onClick={onPaste}
                title="Paste (Ctrl+V)"
                className="h-7 px-2 rounded-lg text-[11px] font-semibold text-blue-700 hover:bg-blue-50 active:bg-blue-100 inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer shrink-0"
              >
                <Clipboard size={12} className="text-blue-600 shrink-0" />
                <span>Paste</span>
              </button>
            )}
            {onFillDown && (
              <button
                type="button"
                onClick={onFillDown}
                title="AutoFill down adjacent column extent"
                className="h-7 px-2 rounded-lg text-[11px] font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200/70 whitespace-nowrap transition-colors cursor-pointer shrink-0"
              >
                Fill ↓
              </button>
            )}
            {canAutoFit && onAutoFit && (
              <button
                type="button"
                onClick={onAutoFit}
                title="AutoFit column width"
                className="h-7 px-2 rounded-lg text-[11px] font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200/70 whitespace-nowrap transition-colors cursor-pointer shrink-0"
              >
                AutoFit
              </button>
            )}
            {onAutoSum && (
              <button
                type="button"
                onClick={onAutoSum}
                title="Insert SUM formula"
                className="h-7 px-2 rounded-lg text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 active:bg-emerald-100 inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer shrink-0"
              >
                <Sigma size={12} className="text-emerald-600 shrink-0" />
                <span>Sum</span>
              </button>
            )}
            {onClearContents && (
              <button
                type="button"
                onClick={onClearContents}
                title="Clear contents (Del)"
                className="h-7 px-2 rounded-lg text-[11px] font-medium text-rose-600 hover:bg-rose-50 active:bg-rose-100 inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer shrink-0"
              >
                <Trash2 size={12} className="shrink-0" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}

            <div className="h-4 w-px bg-slate-200 shrink-0 mx-0.5" />
            <button
              type="button"
              onClick={() => {
                setOpenForKey(null);
                onDismiss();
              }}
              aria-label="Hide quick actions for current selection"
              title="Dismiss"
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <X size={13} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Merge Options & Adjustments Popover Portal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {mergePopoverOpen && popoverPos && (
              <motion.div
                key="merge-options-popover"
                ref={popoverRef}
                role="dialog"
                aria-label="Merge options and adjustments"
                data-merge-options-popover="true"
                data-touch-selection-bar="true"
                data-dropdown-portal="true"
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                initial={{
                  opacity: 0,
                  scale: 0.96,
                  y: popoverPos.placement === 'top' ? 6 : -6
                }}
                animate={
                  popoverPos.ready
                    ? { opacity: 1, scale: 1, y: 0 }
                    : { opacity: 0, scale: 0.96, y: popoverPos.placement === 'top' ? 6 : -6 }
                }
                exit={{
                  opacity: 0,
                  scale: 0.96,
                  y: popoverPos.placement === 'top' ? 6 : -6,
                  transition: { duration: 0.12, ease: [0.22, 1, 0.36, 1] }
                }}
                transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                className="fixed z-[10002] bg-white/98 backdrop-blur-xl border border-slate-200/95 shadow-[0_20px_45px_-12px_rgba(15,23,42,0.22)] ring-1 ring-black/[0.05] rounded-xl flex flex-col overflow-hidden text-slate-700 select-none"
                style={{
                  top: popoverPos.placement === 'top' ? undefined : popoverPos.top,
                  bottom: popoverPos.placement === 'top' ? popoverPos.bottom : undefined,
                  left: popoverPos.left,
                  width: popoverPos.width ?? 320,
                  maxHeight: popoverPos.maxHeight,
                  maxWidth: 'calc(100vw - 16px)',
                  transformOrigin: popoverPos.transformOrigin,
                  pointerEvents: popoverPos.ready ? 'auto' : 'none'
                }}
              >
                {/* Header */}
                <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/75 flex-shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <Merge size={14} className="text-blue-600 shrink-0" />
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      Merge Options & Adjustments
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {rangeRef} · {cellCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenForKey(null)}
                      aria-label="Close merge options"
                      className="w-5 h-5 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>

                {/* Multi-value safety notice */}
                {nonEmptyCount > 1 && !isExactSingleMerge && (
                  <div className="px-3.5 py-2 bg-amber-50/90 border-b border-amber-100 flex items-start gap-2 text-[11px] text-amber-800 leading-snug flex-shrink-0">
                    <Info size={13} className="text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong className="font-semibold tabular-nums">{nonEmptyCount} cells</strong> have values.{' '}
                      {keepAllValues
                        ? 'All values will be joined into the merged cell.'
                        : 'Enable Join all values below to preserve non-primary cells.'}
                    </span>
                  </div>
                )}

                <div className="p-3 space-y-2.5 overflow-y-auto scrollbar-thin flex-1 min-h-0">
                  {/* Merge Modes */}
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Merge Mode
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        aria-pressed={!isExactSingleMerge && selectedMergeMode === 'center'}
                        onClick={() => handleSelectMergeMode('center')}
                        onDoubleClick={() => executeMerge('center')}
                        className={cn(
                          'flex items-start gap-2 p-2 rounded-lg border text-left transition-colors cursor-pointer group',
                          !isExactSingleMerge && selectedMergeMode === 'center'
                            ? 'border-blue-400 bg-blue-50/75 ring-1 ring-blue-500/20'
                            : 'border-slate-200 hover:bg-slate-50'
                        )}
                      >
                        <Merge
                          size={14}
                          className={cn(
                            'shrink-0 mt-0.5',
                            !isExactSingleMerge && selectedMergeMode === 'center' ? 'text-blue-600' : 'text-slate-500'
                          )}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-900 leading-tight">
                            Merge & Center
                          </div>
                          <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                            Combine & center
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-pressed={!isExactSingleMerge && selectedMergeMode === 'across'}
                        onClick={() => handleSelectMergeMode('across')}
                        onDoubleClick={() => executeMerge('across')}
                        className={cn(
                          'flex items-start gap-2 p-2 rounded-lg border text-left transition-colors cursor-pointer',
                          !isExactSingleMerge && selectedMergeMode === 'across'
                            ? 'border-blue-400 bg-blue-50/75 ring-1 ring-blue-500/20'
                            : 'border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                        )}
                      >
                        <ArrowRight
                          size={14}
                          className={cn(
                            'shrink-0 mt-0.5',
                            !isExactSingleMerge && selectedMergeMode === 'across' ? 'text-blue-600' : 'text-slate-600'
                          )}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-900 leading-tight">
                            Merge Across
                          </div>
                          <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                            Merge each row
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-pressed={!isExactSingleMerge && selectedMergeMode === 'cells'}
                        onClick={() => handleSelectMergeMode('cells')}
                        onDoubleClick={() => executeMerge('cells')}
                        className={cn(
                          'flex items-start gap-2 p-2 rounded-lg border text-left transition-colors cursor-pointer',
                          !isExactSingleMerge && selectedMergeMode === 'cells'
                            ? 'border-blue-400 bg-blue-50/75 ring-1 ring-blue-500/20'
                            : 'border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                        )}
                      >
                        <GridIcon
                          size={14}
                          className={cn(
                            'shrink-0 mt-0.5',
                            !isExactSingleMerge && selectedMergeMode === 'cells' ? 'text-blue-600' : 'text-slate-600'
                          )}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-900 leading-tight">
                            Merge Cells
                          </div>
                          <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                            Single block
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        disabled={!hasMergedInSelection}
                        onClick={() => executeMerge('unmerge')}
                        className={cn(
                          'flex items-start gap-2 p-2 rounded-lg border text-left transition-colors',
                          hasMergedInSelection
                            ? 'border-amber-200 bg-amber-50/60 hover:bg-amber-100/70 cursor-pointer'
                            : 'border-slate-100 bg-slate-50/60 opacity-45 cursor-not-allowed'
                        )}
                      >
                        <LayoutGrid
                          size={14}
                          className={cn('shrink-0 mt-0.5', hasMergedInSelection ? 'text-amber-600' : 'text-slate-400')}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-900 leading-tight">
                            Unmerge Cells
                          </div>
                          <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                            Restore grid cells
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-slate-100" />

                  {/* Alignment Adjustments */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Alignment Adjustments
                      </span>
                      {isExactSingleMerge && (
                        <span className="text-[10px] font-medium text-blue-600">Live</span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {/* Horizontal Alignment */}
                      <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50/70 p-0.5">
                        {(
                          [
                            { id: 'left', label: 'Left', icon: AlignLeft },
                            { id: 'center', label: 'Center', icon: AlignCenter },
                            { id: 'right', label: 'Right', icon: AlignRight }
                          ] as const
                        ).map((item) => {
                          const Icon = item.icon;
                          const active = effectiveAlign === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              title={`Align ${item.label}`}
                              aria-label={`Align ${item.label}`}
                              onClick={() => handleAlignSelect(item.id)}
                              className={cn(
                                'flex-1 h-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer',
                                active
                                  ? 'bg-white text-blue-600 shadow-2xs ring-1 ring-slate-200/80'
                                  : 'text-slate-500 hover:text-slate-800'
                              )}
                            >
                              <Icon size={13} />
                            </button>
                          );
                        })}
                      </div>

                      {/* Vertical Alignment */}
                      <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50/70 p-0.5">
                        {(
                          [
                            { id: 'top', label: 'Top', icon: AlignVerticalJustifyStart, rotate: true },
                            { id: 'middle', label: 'Middle', icon: AlignVerticalJustifyCenter, rotate: false },
                            { id: 'bottom', label: 'Bottom', icon: AlignVerticalJustifyEnd, rotate: true }
                          ] as const
                        ).map((item) => {
                          const Icon = item.icon;
                          const active = effectiveVAlign === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              title={`Vertical ${item.label}`}
                              aria-label={`Vertical ${item.label}`}
                              onClick={() => handleVAlignSelect(item.id)}
                              className={cn(
                                'flex-1 h-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer',
                                active
                                  ? 'bg-white text-blue-600 shadow-2xs ring-1 ring-slate-200/80'
                                  : 'text-slate-500 hover:text-slate-800'
                              )}
                            >
                              <Icon size={13} className={item.rotate ? 'rotate-180' : undefined} />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Extra Formatting & Value Adjustments */}
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={handleWrapToggle}
                      className={cn(
                        'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer',
                        effectiveWrap
                          ? 'border-blue-200 bg-blue-50/60 text-blue-900'
                          : 'border-slate-200/80 hover:bg-slate-50 text-slate-700'
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <WrapText size={13} className={effectiveWrap ? 'text-blue-600' : 'text-slate-500'} />
                        <span className="text-[11px] font-medium">Wrap text inside merged cell</span>
                      </div>
                      <span
                        className={cn(
                          'w-4 h-4 rounded-sm border inline-flex items-center justify-center shrink-0 transition-colors',
                          effectiveWrap
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-300 bg-white'
                        )}
                      >
                        {effectiveWrap && <Check size={11} strokeWidth={2.5} />}
                      </span>
                    </button>

                    {!isExactSingleMerge && (
                      <button
                        type="button"
                        onClick={() => setKeepAllValues((prev) => !prev)}
                        className={cn(
                          'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer',
                          keepAllValues
                            ? 'border-blue-200 bg-blue-50/60 text-blue-900'
                            : 'border-slate-200/80 hover:bg-slate-50 text-slate-700'
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Check
                            size={13}
                            className={keepAllValues ? 'text-blue-600' : 'text-slate-400'}
                          />
                          <span className="text-[11px] font-medium truncate">
                            Join all cell values
                            {nonEmptyCount > 1 && (
                              <span className="text-slate-400 font-mono tabular-nums ml-1">
                                ({nonEmptyCount})
                              </span>
                            )}
                          </span>
                        </div>
                        <span
                          className={cn(
                            'w-4 h-4 rounded-sm border inline-flex items-center justify-center shrink-0 transition-colors',
                            keepAllValues
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'border-slate-300 bg-white'
                          )}
                        >
                          {keepAllValues && <Check size={11} strokeWidth={2.5} />}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleBorderToggle}
                      className={cn(
                        'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer',
                        effectiveBorder
                          ? 'border-blue-200 bg-blue-50/60 text-blue-900'
                          : 'border-slate-200/80 hover:bg-slate-50 text-slate-700'
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Square size={13} className={effectiveBorder ? 'text-blue-600' : 'text-slate-500'} />
                        <span className="text-[11px] font-medium">Outline border around merge</span>
                      </div>
                      <span
                        className={cn(
                          'w-4 h-4 rounded-sm border inline-flex items-center justify-center shrink-0 transition-colors',
                          effectiveBorder
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-300 bg-white'
                        )}
                      >
                        {effectiveBorder && <Check size={11} strokeWidth={2.5} />}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Action Footer (pinned cleanly when space-constrained) */}
                <div className="px-3 py-2 border-t border-slate-100 bg-white flex items-center justify-end gap-1.5 flex-shrink-0">
                  {isExactSingleMerge ? (
                    <button
                      type="button"
                      onClick={() => executeMerge('unmerge')}
                      className="w-full h-8 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                    >
                      <LayoutGrid size={13} />
                      <span>Unmerge Cells</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => executeMerge(selectedMergeMode)}
                      className="w-full h-8 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                    >
                      <Merge size={13} />
                      <span>
                        {selectedMergeMode === 'across'
                          ? 'Apply Merge Across & Adjustments'
                          : selectedMergeMode === 'cells'
                          ? 'Apply Merge Cells & Adjustments'
                          : 'Apply Merge & Adjustments'}
                      </span>
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default SelectionQuickActions;
