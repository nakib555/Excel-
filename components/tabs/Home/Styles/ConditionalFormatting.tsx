import React, { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutList,
  ChevronRight,
  ChevronDown,
  Highlighter,
  Percent,
  BarChart,
  Palette,
  Shapes,
  Trash2,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { RibbonButton, SmartDropdown, Tooltip } from '../../shared';
import { createPortal } from 'react-dom';
import { cn, useSmartPosition, useOverlayLayer } from '../../../../utils';
import { DropdownListSkeleton } from '../../../Skeletons';

const HighlightCellsMenu = lazy(() => import('./CFMenus').then((m) => ({ default: m.HighlightCellsMenu })));
const TopBottomRulesMenu = lazy(() => import('./CFMenus').then((m) => ({ default: m.TopBottomRulesMenu })));
const DataBarsMenu = lazy(() => import('./CFMenus').then((m) => ({ default: m.DataBarsMenu })));
const ColorScalesMenu = lazy(() => import('./CFMenus').then((m) => ({ default: m.ColorScalesMenu })));
const IconSetsMenu = lazy(() => import('./CFMenus').then((m) => ({ default: m.IconSetsMenu })));

interface ConditionalFormattingProps {
  onApplyCFRule?: (ruleType: string, customVal?: any) => void;
  onClearRules?: (scope: 'selection' | 'sheet') => void;
  onManageCFRules?: () => void;
  compact?: boolean;
}

const ConditionalFormatting: React.FC<ConditionalFormattingProps> = ({
  onApplyCFRule,
  onClearRules,
  onManageCFRules,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [activeSubMenu, setActiveSubMenu] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState(false);

  const closeTimerRef = useRef<number | null>(null);

  const clearSubMenuTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    const checkMobile = () => {
      const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
      setIsMobile(window.innerWidth < 768 || Boolean(coarse));
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    if (!open) {
      clearSubMenuTimer();
      setActiveSubMenu(null);
    }
    return clearSubMenuTimer;
  }, [open]);

  // Register open submenu above SmartDropdown so Escape closes only the submenu first
  useOverlayLayer({
    isOpen: Boolean(open && activeSubMenu && !isMobile),
    onClose: () => {
      clearSubMenuTimer();
      setActiveSubMenu(null);
    },
    trapFocus: false,
    restoreFocus: false,
  });

  const openDesktopSubMenu = (id: string) => {
    clearSubMenuTimer();
    setActiveSubMenu(id);
  };

  const scheduleCloseSubMenu = () => {
    clearSubMenuTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setActiveSubMenu(null);
    }, 150);
  };

  const toggleSubMenu = (id: string) => {
    clearSubMenuTimer();
    setActiveSubMenu((prev) => (prev === id ? null : id));
  };

  const closeAll = () => {
    clearSubMenuTimer();
    setActiveSubMenu(null);
    setOpen(false);
  };

  return (
    <SmartDropdown
      open={open}
      onToggle={() => setOpen(!open)}
      contentWidth="w-64"
      triggerClassName={compact ? 'h-auto' : 'h-full'}
      trigger={
        compact ? (
          <Tooltip content="Conditional Formatting">
            <button
              type="button"
              aria-label="Conditional Formatting"
              className={cn(
                'h-7 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                open
                  ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                  : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
              )}
            >
              <LayoutList size={14} className="text-blue-600" />
              <span>Cond. Format</span>
              <ChevronDown size={11} className="opacity-60" />
            </button>
          </Tooltip>
        ) : (
          <RibbonButton
            variant="large"
            icon={<LayoutList size={20} className="text-blue-600" />}
            label="Conditional"
            subLabel="Formatting"
            hasDropdown
            onClick={() => {}}
            active={open}
            title="Conditional Formatting"
          />
        )
      }
    >
      <div className="flex flex-col py-1.5 bg-white rounded-lg" ref={menuRef}>
        <div className="px-3 py-1.5 mb-1 border-b border-slate-100">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Formatting Rules</span>
        </div>

        <div className="px-1 flex flex-col gap-0.5">
          <CFMenuItem
            label="Highlight Cells Rules"
            icon={<Highlighter size={15} className="text-rose-500" />}
            hasSubMenu
            isMobile={isMobile}
            isActive={activeSubMenu === 'highlight'}
            onMouseEnter={() => !isMobile && openDesktopSubMenu('highlight')}
            onMouseLeave={() => !isMobile && scheduleCloseSubMenu()}
            onSubmenuMouseEnter={() => !isMobile && clearSubMenuTimer()}
            onClick={() => toggleSubMenu('highlight')}
          >
            <Suspense fallback={<DropdownListSkeleton />}>
              <HighlightCellsMenu onApplyRule={onApplyCFRule} onClose={closeAll} />
            </Suspense>
          </CFMenuItem>

          <CFMenuItem
            label="Top / Bottom Rules"
            icon={<Percent size={15} className="text-indigo-500" />}
            hasSubMenu
            isMobile={isMobile}
            isActive={activeSubMenu === 'topbottom'}
            onMouseEnter={() => !isMobile && openDesktopSubMenu('topbottom')}
            onMouseLeave={() => !isMobile && scheduleCloseSubMenu()}
            onSubmenuMouseEnter={() => !isMobile && clearSubMenuTimer()}
            onClick={() => toggleSubMenu('topbottom')}
          >
            <Suspense fallback={<DropdownListSkeleton />}>
              <TopBottomRulesMenu onApplyRule={onApplyCFRule} onClose={closeAll} />
            </Suspense>
          </CFMenuItem>

          <CFMenuItem
            label="Data Bars"
            icon={<BarChart size={15} className="text-blue-600" />}
            hasSubMenu
            isMobile={isMobile}
            isActive={activeSubMenu === 'databars'}
            onMouseEnter={() => !isMobile && openDesktopSubMenu('databars')}
            onMouseLeave={() => !isMobile && scheduleCloseSubMenu()}
            onSubmenuMouseEnter={() => !isMobile && clearSubMenuTimer()}
            onClick={() => toggleSubMenu('databars')}
          >
            <Suspense fallback={<DropdownListSkeleton />}>
              <DataBarsMenu onApplyRule={onApplyCFRule} onClose={closeAll} />
            </Suspense>
          </CFMenuItem>

          <CFMenuItem
            label="Color Scales"
            icon={<Palette size={15} className="text-emerald-600" />}
            hasSubMenu
            isMobile={isMobile}
            isActive={activeSubMenu === 'colorscales'}
            onMouseEnter={() => !isMobile && openDesktopSubMenu('colorscales')}
            onMouseLeave={() => !isMobile && scheduleCloseSubMenu()}
            onSubmenuMouseEnter={() => !isMobile && clearSubMenuTimer()}
            onClick={() => toggleSubMenu('colorscales')}
          >
            <Suspense fallback={<DropdownListSkeleton />}>
              <ColorScalesMenu onApplyRule={onApplyCFRule} onClose={closeAll} />
            </Suspense>
          </CFMenuItem>

          <CFMenuItem
            label="Icon Sets"
            icon={<Shapes size={15} className="text-amber-500" />}
            hasSubMenu
            isMobile={isMobile}
            isActive={activeSubMenu === 'iconsets'}
            onMouseEnter={() => !isMobile && openDesktopSubMenu('iconsets')}
            onMouseLeave={() => !isMobile && scheduleCloseSubMenu()}
            onSubmenuMouseEnter={() => !isMobile && clearSubMenuTimer()}
            onClick={() => toggleSubMenu('iconsets')}
          >
            <Suspense fallback={<DropdownListSkeleton />}>
              <IconSetsMenu onApplyRule={onApplyCFRule} onClose={closeAll} />
            </Suspense>
          </CFMenuItem>
        </div>

        <div className="h-[1px] bg-slate-100 my-1.5 mx-3" />

        <div className="px-1 flex flex-col gap-0.5">
          <CFMenuItem
            label="Clear Rules"
            icon={<Trash2 size={15} className="text-slate-400" />}
            hasSubMenu
            isMobile={isMobile}
            isActive={activeSubMenu === 'clear'}
            onMouseEnter={() => !isMobile && openDesktopSubMenu('clear')}
            onMouseLeave={() => !isMobile && scheduleCloseSubMenu()}
            onSubmenuMouseEnter={() => !isMobile && clearSubMenuTimer()}
            onClick={() => toggleSubMenu('clear')}
          >
            <div className="flex flex-col py-1 min-w-[200px]">
              <button
                type="button"
                onClick={() => {
                  onClearRules?.('selection');
                  closeAll();
                }}
                className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-rose-50 hover:text-rose-700 transition-colors text-left w-full rounded"
              >
                Clear Rules from Selected Cells
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearRules?.('sheet');
                  closeAll();
                }}
                className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-rose-50 hover:text-rose-700 transition-colors text-left w-full rounded"
              >
                Clear Rules from Entire Sheet
              </button>
            </div>
          </CFMenuItem>

          {onManageCFRules && (
            <>
              <button
                type="button"
                onClick={() => {
                  onApplyCFRule?.('greaterThan');
                  closeAll();
                }}
                className="flex items-center gap-2.5 px-3 py-2 text-[13px] text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-all w-full rounded-md text-left cursor-pointer"
              >
                <div className="w-5 h-5 rounded-md flex justify-center items-center shrink-0">
                  <Plus size={15} className="text-blue-600" />
                </div>
                <span>New Rule...</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onManageCFRules();
                  closeAll();
                }}
                className="flex items-center gap-2.5 px-3 py-2 text-[13px] text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-all w-full rounded-md text-left cursor-pointer"
              >
                <div className="w-5 h-5 rounded-md flex justify-center items-center shrink-0">
                  <SlidersHorizontal size={15} className="text-slate-600" />
                </div>
                <span>Manage Rules...</span>
              </button>
            </>
          )}
        </div>
      </div>
    </SmartDropdown>
  );
};

interface CFMenuItemProps {
  label: string;
  icon?: React.ReactNode;
  hasSubMenu?: boolean;
  isMobile?: boolean;
  isActive?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onSubmenuMouseEnter?: () => void;
  onClick?: () => void;
  children?: React.ReactNode;
}

const CFMenuItem: React.FC<CFMenuItemProps> = ({
  label,
  icon,
  hasSubMenu,
  isMobile,
  isActive,
  onMouseEnter,
  onMouseLeave,
  onSubmenuMouseEnter,
  onClick,
  children,
}) => {
  const itemRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const position = useSmartPosition(Boolean(isActive && hasSubMenu && !isMobile), itemRef, contentRef, {
    axis: 'horizontal',
    gap: -4,
  });

  const handleInteraction = (e: React.MouseEvent) => {
    if (onClick) {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    }
  };

  return (
    <div className="relative" onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
      <button
        type="button"
        ref={itemRef}
        className={cn(
          'flex items-center justify-between px-3 py-2 text-[13px] text-slate-700 transition-all w-full border border-transparent outline-none relative rounded-md',
          isActive ? 'bg-blue-50 text-blue-700 font-medium' : 'hover:bg-slate-50 hover:text-slate-900'
        )}
        onClick={handleInteraction}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-5 h-5 rounded-md flex justify-center items-center shrink-0">{icon}</div>
          <span className="truncate text-left">{label}</span>
        </div>
        {hasSubMenu &&
          (isMobile ? (
            <ChevronDown size={14} className={cn('transition-transform shrink-0', isActive && 'rotate-180 text-blue-600')} />
          ) : (
            <ChevronRight size={14} className={cn('transition-colors shrink-0', isActive ? 'text-blue-600' : 'text-slate-300')} />
          ))}
      </button>

      {/* Mobile/Touch Inline Accordion */}
      <AnimatePresence initial={false}>
        {isActive && hasSubMenu && isMobile && (
          <motion.div
            key="cf-mobile-accordion"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="pl-3 pr-1 py-1 bg-slate-50/70 rounded-lg border border-slate-100 my-1">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop Portal Submenu */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isActive && hasSubMenu && !isMobile && position && (
            <motion.div
              key="cf-desktop-submenu"
              ref={contentRef}
              data-submenu-portal="true"
              initial={{ opacity: 0, scale: 0.96, x: position.placement === 'left' ? 6 : -6 }}
              animate={
                position.ready
                  ? { opacity: 1, scale: 1, x: 0 }
                  : { opacity: 0, scale: 0.96, x: position.placement === 'left' ? 6 : -6 }
              }
              exit={{
                opacity: 0,
                scale: 0.96,
                x: position.placement === 'left' ? 6 : -6,
                transition: { duration: 0.11, ease: [0.22, 1, 0.36, 1] },
              }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="fixed z-[2020] bg-white shadow-xl border border-slate-200 py-1.5 rounded-lg ring-1 ring-black/5 flex flex-col overflow-y-auto scrollbar-thin w-max"
              style={{
                top: position.top,
                bottom: position.bottom,
                left: position.left,
                maxHeight: position.maxHeight,
                transformOrigin: position.transformOrigin,
                maxWidth: 'calc(100vw - 16px)',
                width: position.width,
                pointerEvents: position.ready ? 'auto' : 'none',
              }}
              onMouseEnter={onSubmenuMouseEnter}
              onMouseLeave={onMouseLeave}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {children}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

export default ConditionalFormatting;