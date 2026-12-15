import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  FileSpreadsheet
} from 'lucide-react';
import { cn, usePointPosition, useSmartPosition, useOverlayLayer } from '../../utils';

interface GridContextMenuProps {
  x: number;
  y: number;
  cellId: string;
  onClose: () => void;
  onFormatNumber: (format: string) => void;
  onFormatAlignment: (key: 'align' | 'verticalAlign' | 'wrapText', value: any) => void;
  onCut?: () => void;
  onCopy?: () => void;
  onPaste?: () => void;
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

  if (!isOpen || !pos) return null;

  return createPortal(
    <div
      ref={submenuRef}
      role="menu"
      data-submenu-portal="true"
      className="fixed z-[10001] bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-2xl rounded-xl ring-1 ring-black/5 p-1 text-xs space-y-0.5 overflow-y-auto scrollbar-thin transition-[opacity,transform] duration-150 ease-out"
      style={{
        top: pos.top,
        left: pos.left,
        width: pos.width ?? 192,
        maxHeight: pos.maxHeight,
        maxWidth: 'calc(100vw - 16px)',
        transformOrigin: pos.transformOrigin,
        opacity: pos.ready ? 1 : 0,
        transform: pos.ready ? 'scale(1)' : 'scale(0.96)',
        pointerEvents: pos.ready ? 'auto' : 'none',
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>,
    document.body
  );
};

const GridContextMenu: React.FC<GridContextMenuProps> = ({
  x,
  y,
  cellId,
  onClose,
  onFormatNumber,
  onFormatAlignment,
  onCut,
  onCopy,
  onPaste,
  onClear,
  onOpenFormatCells,
  onInsertComment
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const numberBtnRef = useRef<HTMLButtonElement>(null);
  const alignBtnRef = useRef<HTMLButtonElement>(null);

  const [activeSubMenu, setActiveSubMenu] = useState<'number' | 'align' | null>(null);
  const [isTouchOrCompact, setIsTouchOrCompact] = useState(false);
  const subMenuTimerRef = useRef<number | null>(null);

  const clearSubMenuTimer = () => {
    if (subMenuTimerRef.current !== null) {
      window.clearTimeout(subMenuTimerRef.current);
      subMenuTimerRef.current = null;
    }
  };

  const openDesktopSubMenu = (sub: 'number' | 'align') => {
    clearSubMenuTimer();
    setActiveSubMenu(sub);
  };

  const scheduleCloseSubMenu = () => {
    clearSubMenuTimer();
    subMenuTimerRef.current = window.setTimeout(() => {
      setActiveSubMenu(null);
    }, 150);
  };

  const menuPosition = usePointPosition(true, { x, y }, menuRef, { width: 224, height: 340 });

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
    isOpen: true,
    onClose,
    containerRef: menuRef,
    trapFocus: false,
    restoreFocus: false,
  });

  useOverlayLayer({
    isOpen: Boolean(activeSubMenu && !isTouchOrCompact),
    onClose: () => {
      clearSubMenuTimer();
      setActiveSubMenu(null);
    },
    trapFocus: false,
    restoreFocus: false,
  });

  useEffect(() => {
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
  }, [onClose]);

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

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Cell ${cellId} context menu`}
      className="fixed z-[9999] bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-2xl rounded-xl ring-1 ring-black/5 p-1 w-[224px] max-w-[calc(100vw-16px)] overflow-y-auto scrollbar-thin text-xs text-slate-700 select-none transition-[opacity,transform] duration-150 ease-out"
      style={{
        top: menuPosition?.top ?? 8,
        left: menuPosition?.left ?? 8,
        maxHeight: menuPosition?.maxHeight ?? 400,
        transformOrigin: menuPosition?.transformOrigin ?? 'top left',
        opacity: menuPosition?.ready ? 1 : 0,
        transform: menuPosition?.ready ? 'scale(1)' : 'scale(0.96)',
      }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 flex items-center justify-between">
        <span>Cell {cellId}</span>
        <span className="text-[9px] text-blue-600 font-medium">Quick Actions</span>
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
      </div>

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

        {isTouchOrCompact && activeSubMenu === 'number' && (
          <div className="pl-3 pr-1 py-1 bg-slate-50 rounded-lg my-1 space-y-0.5">
            {numberItems}
          </div>
        )}
        {!isTouchOrCompact && (
          <ContextSubmenuPortal
            isOpen={activeSubMenu === 'number'}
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

        {isTouchOrCompact && activeSubMenu === 'align' && (
          <div className="pl-3 pr-1 py-1 bg-slate-50 rounded-lg my-1 space-y-0.5">
            {alignItems}
          </div>
        )}
        {!isTouchOrCompact && (
          <ContextSubmenuPortal
            isOpen={activeSubMenu === 'align'}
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
    </div>,
    document.body
  );
};

export default GridContextMenu;
