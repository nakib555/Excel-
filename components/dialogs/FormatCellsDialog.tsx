import React, { useState, useEffect, useRef, useMemo, Suspense, useCallback } from 'react';
import {
  X,
  SlidersHorizontal,
  Hash,
  AlignLeft,
  Type,
  Grid3X3,
  PaintBucket,
  Shield,
  RotateCcw,
} from 'lucide-react';
import { ApplyStyleOptions, BorderRangeConfig, CellStyle } from '../../types';
import { cn, useOverlayLayer, useBackdropDismiss } from '../../utils';
import { motion, AnimatePresence } from 'framer-motion';
import { DropdownGridSkeleton } from '../Skeletons';

import NumberTab from './formatCells/NumberTab';
import AlignmentTab from './formatCells/AlignmentTab';
import FontTab from './formatCells/FontTab';
import BorderTab from './formatCells/BorderTab';
import FillTab from './formatCells/FillTab';
import ProtectionTab from './formatCells/ProtectionTab';

export interface FormatCellsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  initialStyle: CellStyle;
  onApply: (patch: Partial<CellStyle>, options?: ApplyStyleOptions) => void;
  initialTab?: string;
  selectionRef?: string;
  selectionCount?: number;
  isSelectionMerged?: boolean;
  sampleRawValue?: string;
  sampleValue?: string;
  isSheetProtected?: boolean;
  onToggleSheetProtection?: () => void;
  isWorkbookProtected?: boolean;
  onToggleWorkbookProtection?: () => void;
}

const TABS = [
  { id: 'Number', label: 'Number', icon: Hash },
  { id: 'Alignment', label: 'Alignment', icon: AlignLeft },
  { id: 'Font', label: 'Font', icon: Type },
  { id: 'Border', label: 'Border', icon: Grid3X3 },
  { id: 'Fill', label: 'Fill', icon: PaintBucket },
  { id: 'Protection', label: 'Protection', icon: Shield },
] as const;

const FormatCellsDialog: React.FC<FormatCellsDialogProps> = ({
  isOpen,
  onClose,
  initialStyle,
  onApply,
  initialTab = 'Number',
  selectionRef = 'A1',
  selectionCount = 1,
  isSelectionMerged = false,
  sampleRawValue = '',
  sampleValue = '',
  isSheetProtected = false,
  onToggleSheetProtection,
  isWorkbookProtected = false,
  onToggleWorkbookProtection,
}) => {
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [draftStyle, setDraftStyle] = useState<CellStyle>(initialStyle);
  const [dirtyKeys, setDirtyKeys] = useState<Set<keyof CellStyle>>(new Set());
  const [borderConfig, setBorderConfig] = useState<BorderRangeConfig | null>(null);
  const [mergeToggled, setMergeToggled] = useState<boolean | null>(null);
  const [resetRequested, setResetRequested] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const dragRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const wasOpenRef = useRef(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Reinitialize draft & dirty tracking only when dialog opens
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const cloned: CellStyle = JSON.parse(JSON.stringify(initialStyle || {}));
      if (isSelectionMerged && cloned.mergeCells === undefined) {
        cloned.mergeCells = true;
      }
      setDraftStyle(cloned);
      setDirtyKeys(new Set());
      setBorderConfig(null);
      setMergeToggled(null);
      setResetRequested(false);
      const tabExists = TABS.find((t) => t.id === initialTab);
      setActiveTab(tabExists ? initialTab : 'Number');
      setPosition({ x: 0, y: 0 });
    }
    if (!isOpen) {
      setIsDragging(false);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialStyle, initialTab, isSelectionMerged]);

  useOverlayLayer({
    isOpen,
    onClose,
    trapFocus: true,
    restoreFocus: true,
    containerRef: dialogRef,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || isMobile) return;
      const maxX = Math.max(80, Math.floor(window.innerWidth / 2 - 140));
      const maxY = Math.max(80, Math.floor(window.innerHeight / 2 - 110));
      setPosition((prev) => ({
        x: Math.max(-maxX, Math.min(maxX, prev.x + e.movementX)),
        y: Math.max(-maxY, Math.min(maxY, prev.y + e.movementY)),
      }));
    };
    const handleMouseUp = () => setIsDragging(false);
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('blur', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
    };
  }, [isDragging, isMobile]);

  const updateStyle = useCallback((key: keyof CellStyle, value: any) => {
    setResetRequested(false);
    setDraftStyle((prev) => ({ ...prev, [key]: value }));
    setDirtyKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const handleBorderConfigChange = useCallback(
    (cfg: BorderRangeConfig, previewBorders: CellStyle['borders']) => {
      setResetRequested(false);
      setBorderConfig(cfg);
      setDraftStyle((prev) => ({ ...prev, borders: previewBorders }));
      setDirtyKeys((prev) => {
        const next = new Set(prev);
        next.add('borders');
        return next;
      });
    },
    []
  );

  const handleMergeToggle = useCallback((merged: boolean) => {
    setResetRequested(false);
    setMergeToggled(merged);
    setDraftStyle((prev) => ({ ...prev, mergeCells: merged }));
    setDirtyKeys((prev) => {
      const next = new Set(prev);
      next.add('mergeCells');
      return next;
    });
  }, []);

  const handleResetFormat = useCallback(() => {
    setDraftStyle({});
    setDirtyKeys(new Set());
    setBorderConfig({ clearAll: true });
    setMergeToggled(isSelectionMerged ? false : null);
    setResetRequested(true);
  }, [isSelectionMerged]);

  const hasPendingChanges = useMemo(
    () => resetRequested || dirtyKeys.size > 0 || borderConfig !== null || mergeToggled !== null,
    [resetRequested, dirtyKeys, borderConfig, mergeToggled]
  );

  const handleCommit = useCallback(
    (closeAfter: boolean) => {
      if (!hasPendingChanges) {
        if (closeAfter) onClose();
        return;
      }

      const patch: Partial<CellStyle> = {};
      dirtyKeys.forEach((key) => {
        // When borderConfig carries perimeter/inside edges, let style.handlers resolve borders cleanly per cell
        if (key === 'borders' && borderConfig) return;
        (patch as any)[key] = draftStyle[key];
      });

      const options: ApplyStyleOptions = {
        borderRangeConfig: borderConfig ?? undefined,
        mergeAction: mergeToggled === true ? 'merge' : mergeToggled === false ? 'unmerge' : undefined,
        resetAll: resetRequested && dirtyKeys.size === 0,
      };

      onApply(patch, options);

      if (closeAfter) {
        onClose();
      } else {
        setDirtyKeys(new Set());
        setBorderConfig(null);
        setMergeToggled(null);
        setResetRequested(false);
      }
    },
    [hasPendingChanges, dirtyKeys, borderConfig, draftStyle, mergeToggled, resetRequested, onApply, onClose]
  );

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TABS.length - 1;
    else return;

    e.preventDefault();
    setActiveTab(TABS[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  const floatingClass = isMobile
    ? 'relative w-full h-[88dvh] max-h-[88dvh] z-[2001] bg-[var(--lt-bg-surface)] text-[var(--lt-text-primary)] flex flex-col overflow-hidden rounded-t-2xl shadow-2xl border-t border-[var(--lt-border)]'
    : 'relative w-[780px] max-w-[95vw] h-[610px] max-h-[90vh] rounded-xl shadow-2xl z-[2001] bg-[var(--lt-bg-surface)] text-[var(--lt-text-primary)] border border-[var(--lt-border)] overflow-hidden flex flex-col';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onMouseDown={backdropHandlers.onMouseDown}
          onClick={backdropHandlers.onClick}
          className={cn(
            'fixed inset-0 z-[2000] flex justify-center bg-slate-900/50 backdrop-blur-[2px]',
            isMobile ? 'items-end p-0' : 'items-center p-4'
          )}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Format Cells ${selectionRef}`}
            initial={isMobile ? { y: '100%', opacity: 0 } : { scale: 0.97, opacity: 0 }}
            animate={isMobile ? { y: 0, opacity: 1 } : { scale: 1, opacity: 1, x: position.x, y: position.y }}
            exit={isMobile ? { y: '100%', opacity: 0 } : { scale: 0.97, opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onScroll={(e) => {
              if (e.currentTarget.scrollTop !== 0) {
                e.currentTarget.scrollTop = 0;
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className={cn(floatingClass)}
          >
            {/* Header */}
            <div
              ref={dragRef}
              className={cn(
                'relative flex-none shrink-0 flex items-center justify-between px-4 sm:px-5 border-b border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] select-none',
                isMobile ? 'pt-4 pb-2.5 min-h-[58px]' : 'py-3 min-h-[54px] cursor-move'
              )}
              onMouseDown={(e) => {
                if (!isMobile && !(e.target as HTMLElement).closest('button')) {
                  setIsDragging(true);
                }
              }}
            >
              {isMobile && (
                <div
                  aria-hidden="true"
                  className="absolute top-1.5 left-1/2 -translate-x-1/2 w-10 h-1 bg-[var(--lt-border-strong)] rounded-full"
                />
              )}

              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[var(--lt-accent)] flex items-center justify-center text-white flex-shrink-0">
                  <SlidersHorizontal size={15} />
                </div>
                <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                  <h2 className="text-[14px] font-semibold text-[var(--lt-text-primary)] tracking-tight">
                    Format Cells
                  </h2>
                  <span className="text-[11px] font-mono font-medium text-[var(--lt-text-secondary)] bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] px-2 py-0.5 rounded tabular-nums truncate">
                    {selectionRef}
                    {selectionCount > 1 ? ` · ${selectionCount} cells` : ''}
                  </span>
                  {hasPendingChanges && (
                    <span className="text-[11px] font-medium text-[var(--lt-accent-text)]">
                      Modified
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className="w-8 h-8 flex items-center justify-center text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] rounded-lg transition-colors duration-150 flex-shrink-0 cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            {/* Horizontal Underline Tab Navigation */}
            <div className="px-3 sm:px-5 border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)] flex-none shrink-0">
              <div
                role="tablist"
                aria-label="Format categories"
                className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar"
              >
                {TABS.map((tab, idx) => {
                  const active = activeTab === tab.id;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      ref={(el) => {
                        tabRefs.current[idx] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      tabIndex={active ? 0 : -1}
                      onClick={() => setActiveTab(tab.id)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx)}
                      className={cn(
                        'relative px-3 sm:px-3.5 py-2.5 text-[12.5px] font-medium whitespace-nowrap flex items-center gap-1.5 sm:gap-2 transition-colors duration-150 border-b-2 -mb-px focus:outline-none focus-visible:bg-[var(--lt-bg-hover)] cursor-pointer',
                        active
                          ? 'border-[var(--lt-accent)] text-[var(--lt-accent-text)] font-semibold'
                          : 'border-transparent text-[var(--lt-text-secondary)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)]'
                      )}
                    >
                      <Icon size={14} className={active ? 'text-[var(--lt-accent)]' : 'text-[var(--lt-text-muted)]'} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 min-h-0 bg-[var(--lt-bg-subtle)] px-4 sm:px-5 py-3.5 sm:py-4 overflow-y-auto overscroll-contain scrollbar-thin">
              <Suspense fallback={<DropdownGridSkeleton />}>
                {activeTab === 'Number' && (
                  <NumberTab
                    style={draftStyle}
                    onChange={updateStyle}
                    isMobile={isMobile}
                    sampleRawValue={sampleRawValue}
                    sampleValue={sampleValue}
                  />
                )}
                {activeTab === 'Alignment' && (
                  <AlignmentTab
                    style={draftStyle}
                    onChange={updateStyle}
                    isMobile={isMobile}
                    selectionCount={selectionCount}
                    isSelectionMerged={isSelectionMerged}
                    mergeToggled={mergeToggled}
                    onMergeToggle={handleMergeToggle}
                  />
                )}
                {activeTab === 'Font' && (
                  <FontTab
                    style={draftStyle}
                    onChange={updateStyle}
                    isMobile={isMobile}
                    sampleValue={sampleValue}
                  />
                )}
                {activeTab === 'Border' && (
                  <BorderTab
                    style={draftStyle}
                    onChange={updateStyle}
                    isMobile={isMobile}
                    selectionCount={selectionCount}
                    borderConfig={borderConfig}
                    onBorderConfigChange={handleBorderConfigChange}
                  />
                )}
                {activeTab === 'Fill' && (
                  <FillTab style={draftStyle} onChange={updateStyle} isMobile={isMobile} />
                )}
                {activeTab === 'Protection' && (
                  <ProtectionTab
                    style={draftStyle}
                    onChange={updateStyle}
                    isMobile={isMobile}
                    selectionRef={selectionRef}
                    isSheetProtected={isSheetProtected}
                    onToggleSheetProtection={onToggleSheetProtection}
                    isWorkbookProtected={isWorkbookProtected}
                    onToggleWorkbookProtection={onToggleWorkbookProtection}
                  />
                )}
              </Suspense>
            </div>

            {/* Footer */}
            <div className="flex-none shrink-0 min-h-[56px] border-t border-[var(--lt-border)] bg-[var(--lt-bg-surface)] flex items-center justify-between px-3.5 sm:px-5 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] gap-2">
              <button
                type="button"
                onClick={handleResetFormat}
                className="px-2.5 sm:px-3 py-1.5 rounded-lg text-[12px] font-medium text-[var(--lt-text-secondary)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] border border-[var(--lt-border)] transition-colors duration-150 flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset Format</span>
              </button>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 sm:px-4 py-1.5 rounded-lg text-[12.5px] font-medium text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] border border-[var(--lt-border)] transition-colors duration-150 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!hasPendingChanges}
                  onClick={() => handleCommit(false)}
                  className={cn(
                    'px-3 sm:px-4 py-1.5 rounded-lg text-[12.5px] font-medium border transition-colors duration-150',
                    hasPendingChanges
                      ? 'text-[var(--lt-accent-text)] bg-[var(--lt-accent-soft)] border-[var(--lt-accent)] hover:opacity-90 cursor-pointer'
                      : 'text-[var(--lt-text-muted)] bg-[var(--lt-bg-subtle)] border-[var(--lt-border)] opacity-60 cursor-not-allowed'
                  )}
                >
                  Apply
                </button>
                <button
                  type="button"
                  onClick={() => handleCommit(true)}
                  className="px-4 sm:px-5 py-1.5 bg-[var(--lt-accent)] rounded-lg text-[12.5px] font-semibold text-white hover:opacity-90 transition-opacity duration-150 cursor-pointer"
                >
                  OK
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default FormatCellsDialog;
