import React, { useRef, useState, useEffect, memo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, ChevronLeft, ChevronRight, List, Check } from 'lucide-react';
import { Sheet } from '../types';
import SheetTabItem from './SheetTabItem';
import { cn, useSmartPosition, useOverlayLayer } from '../utils';
import { Tooltip } from './shared';

interface SheetTabsProps {
  sheets: Sheet[];
  activeSheetId: string;
  onSwitch: (id: string) => void;
  onAdd: () => void;
  onRename?: (id: string, newName: string) => void;
  onDelete?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onMoveSheet?: (id: string, direction: 'left' | 'right') => void;
  onSetSheetColor?: (id: string, color?: string) => void;
  isLiveEditing?: boolean;
  onBlockedWhileEditing?: () => void;
}

const SheetTabs: React.FC<SheetTabsProps> = ({ 
  sheets, 
  activeSheetId, 
  onSwitch, 
  onAdd,
  onRename,
  onDelete,
  onDuplicate,
  onMoveSheet,
  onSetSheetColor,
  isLiveEditing = false,
  onBlockedWhileEditing
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const allSheetsBtnRef = useRef<HTMLButtonElement>(null);
  const allSheetsMenuRef = useRef<HTMLDivElement>(null);
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(false);
  const [openMenuSheetId, setOpenMenuSheetId] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ x: number, y: number } | null>(null);
  const [showAllSheets, setShowAllSheets] = useState(false);

  const allSheetsPos = useSmartPosition(showAllSheets, allSheetsBtnRef, allSheetsMenuRef, {
    fixedWidth: 224,
    maxHeightCap: 280,
    gap: 6,
  });

  useOverlayLayer({
    isOpen: showAllSheets,
    onClose: () => setShowAllSheets(false),
    containerRef: allSheetsMenuRef,
    trapFocus: false,
    restoreFocus: false,
  });

  useEffect(() => {
    if (!showAllSheets) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        allSheetsMenuRef.current &&
        !allSheetsMenuRef.current.contains(target) &&
        (!allSheetsBtnRef.current || !allSheetsBtnRef.current.contains(target))
      ) {
        setShowAllSheets(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('touchstart', handleOutside);
    };
  }, [showAllSheets]);

  const handleOpenMenu = useCallback((id: string, pos: { x: number, y: number }) => {
    setShowAllSheets(false);
    setOpenMenuSheetId(id);
    setMenuPos(pos);
  }, []);

  const handleCloseMenu = useCallback(() => {
    setOpenMenuSheetId(null);
    setMenuPos(null);
  }, []);

  // Global listener to close active menu on secondary contextmenu click outside
  useEffect(() => {
    if (!openMenuSheetId) return;
    const handleDismiss = () => {
      setOpenMenuSheetId(null);
      setMenuPos(null);
    };
    window.addEventListener('contextmenu', handleDismiss);
    return () => {
      window.removeEventListener('contextmenu', handleDismiss);
    };
  }, [openMenuSheetId]);

  // --- Scroll Logic ---
  const checkScroll = useCallback(() => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setShowLeftArrow(scrollLeft > 0);
      // Small buffer for float inaccuracies
      setShowRightArrow(Math.ceil(scrollLeft + clientWidth) < scrollWidth - 1); 
    }
  }, []);

  const scrollTabs = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 150;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    // Convert Vertical Wheel to Horizontal
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY === 0) return;
      if (el.scrollWidth > el.clientWidth) {
          e.preventDefault();
          el.scrollLeft += e.deltaY;
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('scroll', checkScroll);
    window.addEventListener('resize', checkScroll);
    
    // Initial check
    checkScroll();

    // Auto-scroll to active sheet on mount or change
    const activeEl = document.getElementById(`sheet-tab-${activeSheetId}`);
    if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
    };
  }, [checkScroll, sheets.length]); // Re-run when sheets added

  useEffect(() => {
      // Keep active sheet in view when switched
      const activeEl = document.getElementById(`sheet-tab-${activeSheetId}`);
      if (activeEl && scrollRef.current) {
          // Simple check if out of bounds
          const container = scrollRef.current;
          const elRect = activeEl.getBoundingClientRect();
          const cRect = container.getBoundingClientRect();
          if (elRect.left < cRect.left || elRect.right > cRect.right) {
              activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
          }
      }
  }, [activeSheetId]);

  return (
    <nav
      aria-label="Worksheet tabs"
      data-live-edit-guard="true"
      onMouseDownCapture={(e) => {
        if (isLiveEditing) {
          e.preventDefault();
        }
      }}
      onClickCapture={(e) => {
        if (isLiveEditing) {
          e.stopPropagation();
          e.preventDefault();
          onBlockedWhileEditing?.();
        }
      }}
      className="flex items-center h-9 bg-[var(--lt-bg-subtle)] border-t border-[var(--lt-border)] select-none px-1.5 z-40 relative"
    >
      {/* All Sheets Switcher + Desktop/Tablet Scroll Arrows */}
      <div className="flex items-center gap-0.5 mr-1 flex-shrink-0">
           <Tooltip content="All Sheets">
               <button
                    ref={allSheetsBtnRef}
                    type="button"
                    aria-label="All sheets"
                    aria-expanded={showAllSheets}
                    onClick={() => {
                        if (isLiveEditing) {
                            onBlockedWhileEditing?.();
                            return;
                        }
                        handleCloseMenu();
                        setShowAllSheets((prev) => !prev);
                    }}
                    className={cn(
                        'p-1.5 md:p-1 rounded transition-colors cursor-pointer',
                        showAllSheets
                            ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)]'
                            : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)]'
                    )}
               >
                    <List size={14} />
               </button>
           </Tooltip>
           <div className="hidden sm:flex items-center gap-0.5">
               <Tooltip content="Scroll Left">
                   <button 
                        type="button"
                        aria-label="Scroll tabs left"
                        onClick={() => scrollTabs('left')}
                        className="p-1 text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] rounded disabled:opacity-30 transition-colors cursor-pointer"
                        disabled={!showLeftArrow}
                   >
                       <ChevronLeft size={14} />
                   </button>
               </Tooltip>
               <Tooltip content="Scroll Right">
                   <button 
                        type="button"
                        aria-label="Scroll tabs right"
                        onClick={() => scrollTabs('right')}
                        className="p-1 text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] rounded disabled:opacity-30 transition-colors cursor-pointer"
                        disabled={!showRightArrow}
                   >
                       <ChevronRight size={14} />
                   </button>
               </Tooltip>
           </div>
      </div>

      {/* Tabs Container */}
      <div className="relative flex-1 overflow-hidden h-full flex items-end">
          
          {/* Left Gradient Overlay (Subtle) */}
          <div 
             className={cn(
                 "absolute left-0 top-0 bottom-0 z-20 w-5 bg-gradient-to-r from-[var(--lt-bg-subtle)] to-transparent pointer-events-none transition-opacity duration-200",
                 showLeftArrow ? "opacity-100" : "opacity-0"
             )}
          />

          <div 
            ref={scrollRef}
            className={`
                flex-1 flex overflow-x-auto overflow-y-hidden gap-1 items-end h-full pt-1 px-0.5
                no-scrollbar cursor-default scroll-smooth
            `}
          >
            {sheets.map((sheet, idx) => {
              const isActive = sheet.id === activeSheetId;
              return (
                <motion.div
                  key={sheet.id}
                  id={`sheet-tab-${sheet.id}`}
                  layout="position"
                  transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                >
                    <SheetTabItem 
                        id={sheet.id}
                        name={sheet.name}
                        tabColor={sheet.tabColor}
                        isActive={isActive}
                        canDelete={sheets.length > 1}
                        canMoveLeft={idx > 0}
                        canMoveRight={idx < sheets.length - 1}
                        isMenuOpen={openMenuSheetId === sheet.id}
                        menuPos={openMenuSheetId === sheet.id ? menuPos : null}
                        onOpenMenu={(pos) => handleOpenMenu(sheet.id, pos)}
                        onCloseMenu={handleCloseMenu}
                        onClick={onSwitch}
                        onRename={onRename}
                        onDelete={onDelete}
                        onDuplicate={onDuplicate}
                        onMoveLeft={onMoveSheet ? (sid) => onMoveSheet(sid, 'left') : undefined}
                        onMoveRight={onMoveSheet ? (sid) => onMoveSheet(sid, 'right') : undefined}
                        onSetColor={onSetSheetColor}
                    />
                </motion.div>
              );
            })}
            {/* Spacer */}
            <div className="w-6 flex-shrink-0" />
          </div>

          {/* Right Gradient Overlay */}
          <div 
             className={cn(
                 "absolute right-0 top-0 bottom-0 z-20 w-6 bg-gradient-to-l from-[var(--lt-bg-subtle)] to-transparent pointer-events-none transition-opacity duration-200",
                 showRightArrow ? "opacity-100" : "opacity-0"
             )}
          />
      </div>

      {/* Add Button */}
      <div className="flex items-center pl-1 flex-shrink-0 border-l border-[var(--lt-border)] ml-1 h-3/5 bg-[var(--lt-bg-subtle)] z-30">
        <Tooltip content="New Sheet">
            <button 
              type="button"
              aria-label="Add new sheet"
              onClick={onAdd}
              className="p-1.5 ml-0.5 bg-transparent hover:bg-[var(--lt-accent-soft)] text-[var(--lt-text-secondary)] hover:text-[var(--lt-accent-text)] rounded-md transition-all cursor-pointer"
            >
              <Plus size={16} />
            </button>
        </Tooltip>
      </div>

      {/* All Sheets Switcher Portal */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {showAllSheets && allSheetsPos && (
            <motion.div
              ref={allSheetsMenuRef}
              data-all-sheets-menu="true"
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={allSheetsPos.ready ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
              className="fixed z-[9999] bg-[var(--lt-bg-elevated)] backdrop-blur-xl rounded-xl border border-[var(--lt-border)] py-1.5 text-xs text-[var(--lt-text-primary)] p-1 overflow-y-auto scrollbar-thin"
              style={{
                top: allSheetsPos.top,
                left: allSheetsPos.left,
                width: allSheetsPos.width,
                maxHeight: allSheetsPos.maxHeight,
                boxShadow: 'var(--lt-shadow-overlay)',
                transformOrigin: allSheetsPos.transformOrigin,
                pointerEvents: allSheetsPos.ready ? 'auto' : 'none',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--lt-text-muted)] border-b border-[var(--lt-border)] mb-1 flex items-center justify-between">
                <span>Worksheets ({sheets.length})</span>
              </div>
              {sheets.map((s) => {
                const active = s.id === activeSheetId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (isLiveEditing) {
                        setShowAllSheets(false);
                        onBlockedWhileEditing?.();
                        return;
                      }
                      onSwitch(s.id);
                      setShowAllSheets(false);
                    }}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer',
                      active
                        ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] font-semibold'
                        : 'hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-secondary)] hover:text-[var(--lt-text-primary)]'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        data-preserve-fill="true"
                        className="w-2 h-2 rounded-full shrink-0 border border-black/15"
                        style={{ backgroundColor: s.tabColor || (active ? 'var(--lt-accent)' : 'var(--lt-border-strong)') }}
                      />
                      <span className="truncate">{s.name}</span>
                    </span>
                    {active && <Check size={13} className="text-[var(--lt-accent-text)] shrink-0" />}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </nav>
  );
};

export default memo(SheetTabs);
