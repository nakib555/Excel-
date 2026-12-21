import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Scissors,
  Copy,
  Clipboard,
  Trash2,
  MessageSquarePlus,
  ChevronRight,
  ChevronDown,
  DollarSign,
  Percent,
  Calendar,
  Hash,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  WrapText,
  FileSpreadsheet,
  Merge,
  ArrowRight,
  Grid as GridIcon,
  LayoutGrid,
  Square,
  Check,
  Plus,
  Filter,
  Tag,
  ClipboardList,
  FunctionSquare,
  Palette,
  FlipHorizontal2,
} from 'lucide-react';
import { MergeExecutionOptions, MergeType } from '../../types';
import { PasteSpecialMode } from '../../app/handlers/clipboard.handlers';
import { cn, usePointPosition, useSmartPosition, useOverlayLayer } from '../../utils';

interface GridContextMenuProps {
  isOpen?: boolean;
  x: number;
  y: number;
  cellId: string;
  selectionCount?: number;
  selectionRef?: string;
  hasMergedInSelection?: boolean;
  isExactSingleMerge?: boolean;
  onClose: () => void;
  onFormatNumber: (format: string) => void;
  onFormatAlignment: (key: 'align' | 'verticalAlign' | 'wrapText', value: any) => void;
  onMerge?: (type: MergeType, options?: MergeExecutionOptions) => void;
  onCut?: () => void;
  onCopy?: () => void;
  onPaste?: () => void;
  onPasteSpecial?: (mode: PasteSpecialMode) => void;
  onInsertRow?: () => void;
  onInsertColumn?: () => void;
  onDeleteRow?: () => void;
  onDeleteColumn?: () => void;
  onDefineName?: () => void;
  onFilterByValue?: () => void;
  onClear?: (type?: 'all' | 'formats' | 'contents') => void;
  onOpenFormatCells?: (tab?: string) => void;
  onInsertComment?: () => void;
}

const ContextSubmenuPortal: React.FC<{
  isOpen: boolean;
  anchorRef: React.RefObject<HTMLButtonElement | null>;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  children: React.ReactNode;
}> = ({ isOpen, anchorRef, onMouseEnter, onMouseLeave, children }) => {
  const submenuRef = useRef<HTMLDivElement>(null);
  const pos = useSmartPosition(isOpen, anchorRef, submenuRef, {
    axis: 'horizontal',
    gap: 4,
    fixedWidth: 192,
  });

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && pos && (
        <motion.div
          ref={submenuRef}
          role="menu"
          data-submenu-portal="true"
          initial={{ opacity: 0, x: pos.placement === 'left' ? 6 : -6, scale: 0.96 }}
          animate={pos.ready ? { opacity: 1, x: 0, scale: 1 } : { opacity: 0 }}
          exit={{ opacity: 0, x: pos.placement === 'left' ? 6 : -6, scale: 0.96 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="fixed z-[10001] bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-2xl rounded-xl ring-1 ring-black/5 p-1 text-xs space-y-0.5 overflow-y-auto scrollbar-thin"
          style={{
            top: pos.top,
            left: pos.left,
            width: pos.width ?? 192,
            maxHeight: pos.maxHeight,
            maxWidth: 'calc(100vw - 16px)',
            transformOrigin: pos.transformOrigin,
            pointerEvents: pos.ready ? 'auto' : 'none',
          }}
          onMouseEnter={onMouseEnter}
          onMouseLeave={onMouseLeave}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

const GridContextMenu: React.FC<GridContextMenuProps> = ({
  isOpen = true,
  x,
  y,
  cellId,
  selectionCount = 1,
  selectionRef,
  hasMergedInSelection = false,
  isExactSingleMerge = false,
  onClose,
  onFormatNumber,
  onFormatAlignment,
  onMerge,
  onCut,
  onCopy,
  onPaste,
  onPasteSpecial,
  onInsertRow,
  onInsertColumn,
  onDeleteRow,
  onDeleteColumn,
  onDefineName,
  onFilterByValue,
  onClear,
  onOpenFormatCells,
  onInsertComment
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const pasteSpecialBtnRef = useRef<HTMLButtonElement>(null);
  const numberBtnRef = useRef<HTMLButtonElement>(null);
  const alignBtnRef = useRef<HTMLButtonElement>(null);
  const mergeBtnRef = useRef<HTMLButtonElement>(null);

  const [activeSubMenu, setActiveSubMenu] = useState<'pasteSpecial' | 'number' | 'align' | 'merge' | null>(null);
  const [isTouchOrCompact, setIsTouchOrCompact] = useState(false);
  const subMenuTimerRef = useRef<number | null>(null);

  const showMergeControls = Boolean(onMerge && (selectionCount > 1 || hasMergedInSelection));

  const clearSubMenuTimer = () => {
    if (subMenuTimerRef.current !== null) {
      window.clearTimeout(subMenuTimerRef.current);
      subMenuTimerRef.current = null;
    }
  };

  const openDesktopSubMenu = (sub: 'pasteSpecial' | 'number' | 'align' | 'merge') => {
    clearSubMenuTimer();
    setActiveSubMenu(sub);
  };

  const scheduleCloseSubMenu = () => {
    clearSubMenuTimer();
    subMenuTimerRef.current = window.setTimeout(() => {
      setActiveSubMenu(null);
    }, 150);
  };

  const menuPosition = usePointPosition(isOpen, { x, y }, menuRef, {
    width: 236,
    height: showMergeControls ? 540 : 470
  });

  useEffect(() => {
    if (!isOpen) {
      clearSubMenuTimer();
      setActiveSubMenu(null);
    }
  }, [isOpen]);

  useEffect(() => {
    const updateMode = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches;
      setIsTouchOrCompact(coarse || window.innerWidth < 768);
    };
    updateMode();
    window.addEventListener('resize', updateMode);
    return () => {
      clearSubMenuTimer();
      window.removeEventListener('resize', updateMode);
    };
  }, []);

  useOverlayLayer({
    isOpen,
    onClose,
    containerRef: menuRef,
    trapFocus: false,
    restoreFocus: false,
  });

  useOverlayLayer({
    isOpen: Boolean(isOpen && activeSubMenu && !isTouchOrCompact),
    onClose: () => {
      clearSubMenuTimer();
      setActiveSubMenu(null);
    },
    trapFocus: false,
    restoreFocus: false,
  });

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !target.closest('[data-submenu-portal="true"]')
      ) {
        onClose();
      }
    };
    const handleWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        ((menuRef.current && menuRef.current.contains(target)) ||
          target.closest('[data-submenu-portal="true"]'))
      ) {
        return;
      }
      onClose();
    };

    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('touchstart', handleOutside, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('wheel', handleWheel);
    };
  }, [isOpen, onClose]);

  const pasteSpecialItems = (
    <>
      <div className="px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
        Paste Special
      </div>
      {(
        [
          { mode: 'values' as const, label: 'Values Only', icon: <Hash size={13} className="text-blue-600" /> },
          { mode: 'formulas' as const, label: 'Formulas Only', icon: <FunctionSquare size={13} className="text-emerald-600" /> },
          { mode: 'formats' as const, label: 'Formatting Only', icon: <Palette size={13} className="text-indigo-600" /> },
          { mode: 'transpose' as const, label: 'Transpose (Flip)', icon: <FlipHorizontal2 size={13} className="text-amber-600" /> },
        ] as const
      ).map((item) => (
        <button
          key={item.mode}
          type="button"
          onClick={() => {
            onPasteSpecial?.(item.mode);
            onClose();
          }}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </>
  );

  const numberItems = (
    <>
      <div className="px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
        Apply Format
      </div>
      <button
        type="button"
        onClick={() => { onFormatNumber('general'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <span className="font-mono text-[11px] w-4 text-center font-bold text-slate-400">123</span>
        <span>General</span>
      </button>
      <button
        type="button"
        onClick={() => { onFormatNumber('currency'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <DollarSign size={13} className="text-blue-600" />
        <span>Currency ($)</span>
      </button>
      <button
        type="button"
        onClick={() => { onFormatNumber('percent'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <Percent size={13} className="text-blue-600" />
        <span>Percentage (%)</span>
      </button>
      <button
        type="button"
        onClick={() => { onFormatNumber('date'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <Calendar size={13} className="text-amber-600" />
        <span>Short Date</span>
      </button>
      <button
        type="button"
        onClick={() => { onFormatNumber('number'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <Hash size={13} className="text-indigo-600" />
        <span>Number (1,234.00)</span>
      </button>
    </>
  );

  const alignItems = (
    <>
      <div className="px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
        Horizontal
      </div>
      <button
        type="button"
        onClick={() => { onFormatAlignment('align', 'left'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <AlignLeft size={13} />
        <span>Align Left</span>
      </button>
      <button
        type="button"
        onClick={() => { onFormatAlignment('align', 'center'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <AlignCenter size={13} />
        <span>Center</span>
      </button>
      <button
        type="button"
        onClick={() => { onFormatAlignment('align', 'right'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <AlignRight size={13} />
        <span>Align Right</span>
      </button>
      <div className="border-t border-slate-100 my-1" />
      <div className="px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
        Vertical & Text
      </div>
      <button
        type="button"
        onClick={() => { onFormatAlignment('verticalAlign', 'middle'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <AlignJustify size={13} />
        <span>Middle Align</span>
      </button>
      <button
        type="button"
        onClick={() => { onFormatAlignment('wrapText', true); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <WrapText size={13} />
        <span>Wrap Text</span>
      </button>
    </>
  );

  const mergeItems = (
    <>
      <div className="px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
        Merge Mode
      </div>
      <button
        type="button"
        onClick={() => { onMerge?.('center'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-blue-50 text-slate-700 cursor-pointer text-left"
      >
        <Merge size={13} className="text-blue-600 shrink-0" />
        <span>Merge & Center</span>
      </button>
      <button
        type="button"
        onClick={() => { onMerge?.('across'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <ArrowRight size={13} className="text-slate-500 shrink-0" />
        <span>Merge Across</span>
      </button>
      <button
        type="button"
        onClick={() => { onMerge?.('cells'); onClose(); }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <GridIcon size={13} className="text-slate-500 shrink-0" />
        <span>Merge Cells</span>
      </button>
      <button
        type="button"
        disabled={!hasMergedInSelection}
        onClick={() => { onMerge?.('unmerge'); onClose(); }}
        className={cn(
          'w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left',
          hasMergedInSelection
            ? 'hover:bg-amber-50 text-amber-800 cursor-pointer'
            : 'text-slate-400 opacity-50 cursor-not-allowed'
        )}
      >
        <LayoutGrid size={13} className={hasMergedInSelection ? 'text-amber-600 shrink-0' : 'text-slate-400 shrink-0'} />
        <span>Unmerge Cells</span>
      </button>

      <div className="border-t border-slate-100 my-1" />
      <div className="px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
        With Adjustments
      </div>
      <button
        type="button"
        onClick={() => {
          onMerge?.('center', { align: 'center', verticalAlign: 'middle', wrapText: true });
          onClose();
        }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-blue-50 text-slate-700 cursor-pointer text-left"
      >
        <WrapText size={13} className="text-blue-600 shrink-0" />
        <span>Center, Middle & Wrap</span>
      </button>
      <button
        type="button"
        onClick={() => {
          onMerge?.('center', { keepAllValues: true, wrapText: true });
          onClose();
        }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-blue-50 text-slate-700 cursor-pointer text-left"
      >
        <Check size={13} className="text-emerald-600 shrink-0" />
        <span>Merge & Join All Values</span>
      </button>
      <button
        type="button"
        onClick={() => {
          onMerge?.('center', { addBorder: true });
          onClose();
        }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <Square size={13} className="text-slate-600 shrink-0" />
        <span>Merge with Outline Border</span>
      </button>
      <button
        type="button"
        onClick={() => {
          onMerge?.('cells', { align: 'left', verticalAlign: 'middle', wrapText: true });
          onClose();
        }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 cursor-pointer text-left"
      >
        <AlignLeft size={13} className="text-slate-600 shrink-0" />
        <span>Merge Left, Middle & Wrap</span>
      </button>
    </>
  );

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && menuPosition && (
        <motion.div
          ref={menuRef}
          role="menu"
          aria-label={`Cell ${cellId} context menu`}
          initial={{ opacity: 0, scale: 0.96, y: -4 }}
          animate={menuPosition.ready ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -4 }}
          transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="fixed z-[9999] bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-2xl rounded-xl ring-1 ring-black/5 p-1 w-[232px] max-w-[calc(100vw-16px)] overflow-y-auto scrollbar-thin text-xs text-slate-700 select-none"
          style={{
            top: menuPosition.top ?? 8,
            left: menuPosition.left ?? 8,
            maxHeight: menuPosition.maxHeight ?? 440,
            transformOrigin: menuPosition.transformOrigin ?? 'top left',
            pointerEvents: menuPosition.ready ? 'auto' : 'none',
          }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
      <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 flex items-center justify-between gap-2">
        {selectionCount > 1 ? (
          <span className="font-mono tabular-nums text-slate-600 truncate">
            {selectionRef || cellId} · {selectionCount}
          </span>
        ) : (
          <span>Cell {cellId}</span>
        )}
        <span className="text-[9px] text-blue-600 font-medium shrink-0">Quick Actions</span>
      </div>

      <div className="py-1">
        <button
          type="button"
          onClick={() => { onCut?.(); onClose(); }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Scissors size={13} className="text-slate-500" />
            <span>Cut</span>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">Ctrl+X</span>
        </button>
        <button
          type="button"
          onClick={() => { onCopy?.(); onClose(); }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Copy size={13} className="text-slate-500" />
            <span>Copy</span>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">Ctrl+C</span>
        </button>
        <button
          type="button"
          onClick={() => { onPaste?.(); onClose(); }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Clipboard size={13} className="text-slate-500" />
            <span>Paste</span>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">Ctrl+V</span>
        </button>

        {onPasteSpecial && (
          <div
            className="relative"
            onMouseEnter={() => { if (!isTouchOrCompact) openDesktopSubMenu('pasteSpecial'); }}
            onMouseLeave={() => { if (!isTouchOrCompact) scheduleCloseSubMenu(); }}
          >
            <button
              ref={pasteSpecialBtnRef}
              type="button"
              onClick={() => {
                clearSubMenuTimer();
                setActiveSubMenu((prev) => (prev === 'pasteSpecial' ? null : 'pasteSpecial'));
              }}
              className={cn(
                'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors text-left cursor-pointer',
                activeSubMenu === 'pasteSpecial' ? 'bg-blue-50 text-blue-900 font-semibold' : 'hover:bg-slate-100 text-slate-700'
              )}
            >
              <div className="flex items-center gap-2.5">
                <ClipboardList size={13} className="text-blue-600" />
                <span>Paste Special</span>
              </div>
              {isTouchOrCompact ? (
                <ChevronDown size={12} className={cn('text-slate-400 transition-transform', activeSubMenu === 'pasteSpecial' && 'rotate-180')} />
              ) : (
                <ChevronRight size={12} className="text-slate-400" />
              )}
            </button>

            <AnimatePresence initial={false}>
              {isTouchOrCompact && activeSubMenu === 'pasteSpecial' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="pl-3 pr-1 py-1 bg-slate-50 rounded-lg my-1 space-y-0.5 overflow-hidden"
                >
                  {pasteSpecialItems}
                </motion.div>
              )}
            </AnimatePresence>
            {!isTouchOrCompact && (
              <ContextSubmenuPortal
                isOpen={isOpen && activeSubMenu === 'pasteSpecial'}
                anchorRef={pasteSpecialBtnRef}
                onMouseEnter={clearSubMenuTimer}
                onMouseLeave={scheduleCloseSubMenu}
              >
                {pasteSpecialItems}
              </ContextSubmenuPortal>
            )}
          </div>
        )}
      </div>

      {(onInsertRow || onInsertColumn || onDeleteRow || onDeleteColumn) && (
        <>
          <div className="border-t border-slate-100 my-1" />
          <div className="py-0.5 grid grid-cols-2 gap-0.5 px-0.5">
            {onInsertRow && (
              <button
                type="button"
                onClick={() => { onInsertRow(); onClose(); }}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 text-[11px] text-left cursor-pointer"
              >
                <Plus size={12} className="text-blue-600 shrink-0" />
                <span>Insert Row</span>
              </button>
            )}
            {onInsertColumn && (
              <button
                type="button"
                onClick={() => { onInsertColumn(); onClose(); }}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 text-[11px] text-left cursor-pointer"
              >
                <Plus size={12} className="text-blue-600 shrink-0" />
                <span>Insert Col</span>
              </button>
            )}
            {onDeleteRow && (
              <button
                type="button"
                onClick={() => { onDeleteRow(); onClose(); }}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-md hover:bg-rose-50 text-rose-700 text-[11px] text-left cursor-pointer"
              >
                <Trash2 size={12} className="text-rose-500 shrink-0" />
                <span>Delete Row</span>
              </button>
            )}
            {onDeleteColumn && (
              <button
                type="button"
                onClick={() => { onDeleteColumn(); onClose(); }}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-md hover:bg-rose-50 text-rose-700 text-[11px] text-left cursor-pointer"
              >
                <Trash2 size={12} className="text-rose-500 shrink-0" />
                <span>Delete Col</span>
              </button>
            )}
          </div>
        </>
      )}

      {showMergeControls && (
        <>
          <div className="border-t border-slate-100 my-1" />
          <div className="py-0.5 space-y-0.5">
            {isExactSingleMerge ? (
              <button
                type="button"
                onClick={() => { onMerge?.('unmerge'); onClose(); }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-amber-50/70 hover:bg-amber-100/80 text-amber-900 font-medium transition-colors text-left cursor-pointer"
              >
                <LayoutGrid size={13} className="text-amber-600 shrink-0" />
                <span>Unmerge Cells</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => { onMerge?.('center'); onClose(); }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-blue-50/60 hover:bg-blue-100/70 text-blue-900 font-medium transition-colors text-left cursor-pointer"
              >
                <Merge size={13} className="text-blue-600 shrink-0" />
                <span>Merge & Center</span>
              </button>
            )}

            <div
              className="relative"
              onMouseEnter={() => { if (!isTouchOrCompact) openDesktopSubMenu('merge'); }}
              onMouseLeave={() => { if (!isTouchOrCompact) scheduleCloseSubMenu(); }}
            >
              <button
                ref={mergeBtnRef}
                type="button"
                onClick={() => {
                  clearSubMenuTimer();
                  setActiveSubMenu((prev) => (prev === 'merge' ? null : 'merge'));
                }}
                className={cn(
                  'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors text-left cursor-pointer',
                  activeSubMenu === 'merge' ? 'bg-blue-50 text-blue-900 font-semibold' : 'hover:bg-slate-100 text-slate-700'
                )}
              >
                <div className="flex items-center gap-2.5">
                  <Merge size={13} className="text-blue-600 shrink-0" />
                  <span>Merge Options</span>
                </div>
                {isTouchOrCompact ? (
                  <ChevronDown size={12} className={cn('text-slate-400 transition-transform', activeSubMenu === 'merge' && 'rotate-180')} />
                ) : (
                  <ChevronRight size={12} className="text-slate-400" />
                )}
              </button>

              <AnimatePresence initial={false}>
                {isTouchOrCompact && activeSubMenu === 'merge' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="pl-3 pr-1 py-1 bg-slate-50 rounded-lg my-1 space-y-0.5 overflow-hidden"
                  >
                    {mergeItems}
                  </motion.div>
                )}
              </AnimatePresence>
              {!isTouchOrCompact && (
                <ContextSubmenuPortal
                  isOpen={isOpen && activeSubMenu === 'merge'}
                  anchorRef={mergeBtnRef}
                  onMouseEnter={clearSubMenuTimer}
                  onMouseLeave={scheduleCloseSubMenu}
                >
                  {mergeItems}
                </ContextSubmenuPortal>
              )}
            </div>
          </div>
        </>
      )}

      <div className="border-t border-slate-100 my-1" />

      {/* Number Format Submenu */}
      <div
        className="relative"
        onMouseEnter={() => { if (!isTouchOrCompact) openDesktopSubMenu('number'); }}
        onMouseLeave={() => { if (!isTouchOrCompact) scheduleCloseSubMenu(); }}
      >
        <button
          ref={numberBtnRef}
          type="button"
          onClick={() => {
            clearSubMenuTimer();
            setActiveSubMenu((prev) => (prev === 'number' ? null : 'number'));
          }}
          className={cn(
            'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors text-left cursor-pointer',
            activeSubMenu === 'number' ? 'bg-blue-50 text-blue-900 font-semibold' : 'hover:bg-slate-100 text-slate-700'
          )}
        >
          <div className="flex items-center gap-2.5">
            <DollarSign size={13} className="text-blue-600" />
            <span>Number Format</span>
          </div>
          {isTouchOrCompact ? (
            <ChevronDown size={12} className={cn('text-slate-400 transition-transform', activeSubMenu === 'number' && 'rotate-180')} />
          ) : (
            <ChevronRight size={12} className="text-slate-400" />
          )}
        </button>

        <AnimatePresence initial={false}>
          {isTouchOrCompact && activeSubMenu === 'number' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="pl-3 pr-1 py-1 bg-slate-50 rounded-lg my-1 space-y-0.5 overflow-hidden"
            >
              {numberItems}
            </motion.div>
          )}
        </AnimatePresence>
        {!isTouchOrCompact && (
          <ContextSubmenuPortal
            isOpen={isOpen && activeSubMenu === 'number'}
            anchorRef={numberBtnRef}
            onMouseEnter={clearSubMenuTimer}
            onMouseLeave={scheduleCloseSubMenu}
          >
            {numberItems}
          </ContextSubmenuPortal>
        )}
      </div>

      {/* Alignment Submenu */}
      <div
        className="relative"
        onMouseEnter={() => { if (!isTouchOrCompact) openDesktopSubMenu('align'); }}
        onMouseLeave={() => { if (!isTouchOrCompact) scheduleCloseSubMenu(); }}
      >
        <button
          ref={alignBtnRef}
          type="button"
          onClick={() => {
            clearSubMenuTimer();
            setActiveSubMenu((prev) => (prev === 'align' ? null : 'align'));
          }}
          className={cn(
            'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors text-left cursor-pointer',
            activeSubMenu === 'align' ? 'bg-blue-50 text-blue-900 font-semibold' : 'hover:bg-slate-100 text-slate-700'
          )}
        >
          <div className="flex items-center gap-2.5">
            <AlignCenter size={13} className="text-blue-600" />
            <span>Alignment</span>
          </div>
          {isTouchOrCompact ? (
            <ChevronDown size={12} className={cn('text-slate-400 transition-transform', activeSubMenu === 'align' && 'rotate-180')} />
          ) : (
            <ChevronRight size={12} className="text-slate-400" />
          )}
        </button>

        <AnimatePresence initial={false}>
          {isTouchOrCompact && activeSubMenu === 'align' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="pl-3 pr-1 py-1 bg-slate-50 rounded-lg my-1 space-y-0.5 overflow-hidden"
            >
              {alignItems}
            </motion.div>
          )}
        </AnimatePresence>
        {!isTouchOrCompact && (
          <ContextSubmenuPortal
            isOpen={isOpen && activeSubMenu === 'align'}
            anchorRef={alignBtnRef}
            onMouseEnter={clearSubMenuTimer}
            onMouseLeave={scheduleCloseSubMenu}
          >
            {alignItems}
          </ContextSubmenuPortal>
        )}
      </div>

      <div className="border-t border-slate-100 my-1" />

      <button
        type="button"
        onClick={() => { onInsertComment?.(); onClose(); }}
        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 transition-colors text-left cursor-pointer"
      >
        <MessageSquarePlus size={13} className="text-amber-500" />
        <span>Insert Note / Comment</span>
      </button>

      {onDefineName && (
        <button
          type="button"
          onClick={() => { onDefineName(); onClose(); }}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 transition-colors text-left cursor-pointer"
        >
          <Tag size={13} className="text-blue-600" />
          <span>Define Name...</span>
        </button>
      )}

      {onFilterByValue && (
        <button
          type="button"
          onClick={() => { onFilterByValue(); onClose(); }}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 transition-colors text-left cursor-pointer"
        >
          <Filter size={13} className="text-emerald-600" />
          <span>Filter by Cell Value</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => { onClear?.('contents'); onClose(); }}
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 transition-colors text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <Trash2 size={13} className="text-rose-500" />
          <span>Clear Contents</span>
        </div>
        <span className="text-[10px] text-slate-400 font-mono">Del</span>
      </button>

      <div className="border-t border-slate-100 my-1" />

      <button
        type="button"
        onClick={() => { onOpenFormatCells?.('Number'); onClose(); }}
        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 font-semibold transition-colors text-left cursor-pointer mt-0.5"
      >
        <div className="flex items-center gap-2">
          <FileSpreadsheet size={14} className="text-blue-600" />
          <span>Format Cells...</span>
        </div>
        <span className="text-[10px] text-blue-700 font-mono">Ctrl+1</span>
      </button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default GridContextMenu;
