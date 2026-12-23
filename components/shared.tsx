
import React, { useRef, useState, useEffect, useLayoutEffect, memo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, SquareArrowOutDownRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { CellStyle, NamedRange, Table, MergeType, MergeExecutionOptions } from '../types';
import { cn, useSmartPosition, useOverlayLayer } from '../utils';
import { Tooltip } from './Tooltip';

export { Tooltip };

export interface TabProps {
  currentStyle: CellStyle;
  onToggleStyle: (key: keyof CellStyle, value?: any) => void;
  onApplyStyle?: (style: CellStyle) => void; 
  onExport: () => void;
  onClear: (type?: 'all' | 'formats' | 'contents') => void;
  onResetLayout: () => void;
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: () => void;
  onAutoSum?: (func?: string) => void;
  
  // Enhanced Cells Group Props
  onInsertCells?: () => void;
  onInsertRow?: () => void;
  onInsertColumn?: () => void;
  onInsertSheet?: () => void;
  
  onDeleteCells?: () => void;
  onDeleteRow?: () => void;
  onDeleteColumn?: () => void;
  onDeleteSheet?: () => void;

  onSort?: (direction: 'asc' | 'desc') => void;
  onMerge?: (type: MergeType, options?: MergeExecutionOptions) => void;
  onDataValidation?: () => void;
  onOpenFormatDialog?: (tab?: string) => void;
  onToggleAI?: () => void;
  onToggleHistory?: () => void;
  
  // Save Props
  onSave?: () => void;
  onToggleAutoSave?: () => void;
  isAutoSave?: boolean;
  
  // Format Menu Props
  onFormatRowHeight?: () => void;
  onFormatColWidth?: () => void;
  onAutoFitRowHeight?: () => void;
  onAutoFitColWidth?: () => void;
  onHideRow?: () => void;
  onHideCol?: () => void;
  onUnhideRow?: () => void;
  onUnhideCol?: () => void;
  onRenameSheet?: () => void;
  onMoveCopySheet?: () => void;
  onProtectSheet?: () => void;
  onProtectWorkbook?: () => void;
  onLockCell?: () => void;
  isSheetProtected?: boolean;
  isWorkbookProtected?: boolean;
  onResetSize?: () => void;

  // Insert Tab Features
  onInsertTable?: () => void;
  onInsertCheckbox?: () => void;
  onInsertLink?: () => void;
  onInsertComment?: () => void;
  onDeleteComment?: () => void;
  // Find & Select
  onFindReplace?: (mode: 'find' | 'replace' | 'goto') => void;
  onSelectSpecial?: (type: 'formulas' | 'comments' | 'constants' | 'validation' | 'conditional' | 'blanks' | 'errors') => void;
  
  // Styles
  onMergeStyles?: () => void;
  onFormatAsTable?: (stylePreset: any) => void;

  // Table Design
  activeTable?: Table | null;
  onTableOptionChange?: (tableId: string, key: keyof Table, value: any) => void;

  // Undo/Redo
  onUndo?: () => void;
  onRedo?: () => void;

  // Home Tab Additions
  onFillDirection?: (dir: 'down' | 'right' | 'up' | 'left') => void;
  onToggleFilter?: () => void;
  onClearRules?: (scope: 'selection' | 'sheet') => void;
  onApplyCFRule?: (ruleType: string, customVal?: any) => void;
  onManageCFRules?: () => void;
  onOpenPivotBuilder?: () => void;
  onOpenSubtotalDialog?: () => void;
  onFormatPainter?: () => void;
  isFormatPainterActive?: boolean;
  onPasteSpecial?: (mode: 'all' | 'formulas' | 'values' | 'formats' | 'transpose') => void;
  onApplyBorder?: (placement: any, lineStyle: any, lineColor: string) => void;
  onOpenShortcuts?: () => void;
  onImportCSV?: () => void;

  // Lattice Workspace Extensions
  canUndo?: boolean;
  canRedo?: boolean;
  activeSheetName?: string;
  saveStatusText?: string;
  showGridlines?: boolean;
  onToggleGridlines?: () => void;
  showFormulas?: boolean;
  onToggleShowFormulas?: () => void;
  freezeHeaderRow?: boolean;
  onToggleFreezeHeaderRow?: () => void;
  freezePanes?: { rows: number; cols: number };
  onSetFreezePanes?: (rows: number, cols: number) => void;
  onFreezeAtActiveCell?: () => void;
  zoom?: number;
  onZoomChange?: (zoom: number) => void;
  onNewWorkbook?: () => void;
  onExportCSV?: () => void;
  onConvertToRange?: (tableId: string) => void;
  onInsertChart?: (chartType: 'column' | 'bar' | 'line' | 'area' | 'pie' | 'scatter') => void;
  onInsertSparkline?: (sparkType: 'line' | 'column' | 'winloss') => void;
  onRemoveDuplicates?: () => void;
  onTextToColumns?: () => void;
  chartsCount?: number;
  isLiveEditing?: boolean;
  onBlockedWhileEditing?: () => void;

  // Formulas Tab & Auditing Extensions
  namedRanges?: NamedRange[];
  onOpenFunctionBrowser?: () => void;
  onOpenNameManager?: () => void;
  onDefineName?: () => void;
  onEvaluateFormula?: () => void;
  onTracePrecedents?: () => void;
  onTraceDependents?: () => void;
  onRemoveAuditArrows?: () => void;
  onErrorChecking?: () => void;
  onRecalculateWorkbook?: () => void;
  hasAuditHighlight?: boolean;
  onFlashFill?: () => void;
  onOpenGoalSeek?: () => void;
  onOpenScenarios?: () => void;
  scenariosCount?: number;
  onToggleWatchWindow?: () => void;
  isWatchWindowOpen?: boolean;
  watchCount?: number;
}

export const DraggableScrollContainer = memo(({ children, className = "" }: { children?: React.ReactNode, className?: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isDown, setIsDown] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(false);

  // Check scroll visibility
  const checkScroll = useCallback(() => {
    if (ref.current) {
      const { scrollLeft, scrollWidth, clientWidth } = ref.current;
      setShowLeftArrow(scrollLeft > 0);
      setShowRightArrow(Math.ceil(scrollLeft + clientWidth) < scrollWidth);
    }
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      // Horizontal scroll if no vertical
      if (e.deltaY === 0) return;
      
      // Hijack vertical scroll for horizontal movement if content overflows
      if (el.scrollWidth > el.clientWidth) {
          e.preventDefault();
          el.scrollLeft += e.deltaY;
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('scroll', checkScroll);
    window.addEventListener('resize', checkScroll);
    
    // Initial check after mount/paint
    requestAnimationFrame(checkScroll);

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
    };
  }, [checkScroll, children]); // Check when children update

  const onMouseDown = (e: React.MouseEvent) => {
    if (!ref.current) return;
    setIsDown(true);
    setIsDragging(false);
    setStartX(e.pageX - ref.current.offsetLeft);
    setScrollLeft(ref.current.scrollLeft);
  };

  const onMouseLeave = () => {
    setIsDown(false);
    setIsDragging(false);
  };

  const onMouseUp = () => {
    setIsDown(false);
    setTimeout(() => setIsDragging(false), 50);
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (!isDown || !ref.current) return;
    e.preventDefault();
    const x = e.pageX - ref.current.offsetLeft;
    const walk = (x - startX) * 1.5; 
    if (Math.abs(walk) > 5 && !isDragging) {
        setIsDragging(true);
    }
    ref.current.scrollLeft = scrollLeft - walk;
  };

  const scrollManual = (dir: 'left' | 'right') => {
      if (ref.current) {
          const amount = 200;
          ref.current.scrollBy({ left: dir === 'left' ? -amount : amount, behavior: 'smooth' });
      }
  };

  const onClickCapture = (e: React.MouseEvent) => {
      if (isDragging) {
          e.preventDefault();
          e.stopPropagation();
      }
  };

  return (
    <div className="relative group w-full h-full flex overflow-hidden">
        {/* Left Fade Button */}
        <div className={cn(
            "absolute left-0 top-0 bottom-0 z-20 flex items-center pr-4 bg-gradient-to-r from-[var(--lt-bg-subtle)] to-transparent transition-opacity duration-300 pointer-events-none",
            showLeftArrow ? 'opacity-100' : 'opacity-0'
        )}>
            <button 
                type="button"
                aria-label="Scroll ribbon left"
                onClick={() => scrollManual('left')}
                className="pointer-events-auto p-0.5 rounded-full bg-[var(--lt-bg-elevated)] hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-secondary)] shadow-sm border border-[var(--lt-border)] backdrop-blur-sm ml-1"
            >
                <ChevronLeft size={12} />
            </button>
        </div>

        <div
            ref={ref}
            className={cn("overflow-x-auto overflow-y-hidden no-scrollbar cursor-grab active:cursor-grabbing w-full", className)}
            onMouseDown={onMouseDown}
            onMouseLeave={onMouseLeave}
            onMouseUp={onMouseUp}
            onMouseMove={onMouseMove}
            onClickCapture={onClickCapture}
        >
            {children}
            {/* End spacer for right arrow clearance */}
            <div className="w-4 inline-block h-full" />
        </div>

        {/* Right Fade Button */}
        <div className={cn(
            "absolute right-0 top-0 bottom-0 z-20 flex items-center pl-4 bg-gradient-to-l from-[var(--lt-bg-subtle)] to-transparent transition-opacity duration-300 pointer-events-none",
            showRightArrow ? 'opacity-100' : 'opacity-0'
        )}>
            <button 
                type="button"
                aria-label="Scroll ribbon right"
                onClick={() => scrollManual('right')}
                className="pointer-events-auto p-0.5 rounded-full bg-[var(--lt-bg-elevated)] hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-secondary)] shadow-sm border border-[var(--lt-border)] backdrop-blur-sm mr-1"
            >
                <ChevronRight size={12} />
            </button>
        </div>
    </div>
  );
});

export const RibbonGroup: React.FC<{ 
    label: string; 
    children: React.ReactNode; 
    className?: string; 
    showLauncher?: boolean; 
    onLaunch?: () => void;
}> = memo(({ label, children, className = "", showLauncher, onLaunch }) => (
  <div className={`flex flex-col h-full px-1.5 border-r border-[var(--lt-border)] last:border-r-0 flex-shrink-0 relative group/ribbon ${className}`}>
    <div className="flex-1 flex gap-1 items-center justify-center min-h-0 pt-2 pb-0.5">
       {children}
    </div>
    <div className="h-[18px] flex items-center justify-center text-[10px] text-[var(--lt-text-muted)] font-medium whitespace-nowrap pb-1 cursor-default">{label}</div>
    {showLauncher && (
        <button 
            type="button"
            onClick={onLaunch}
            className="absolute bottom-0.5 right-0.5 p-[0.3rem] text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] rounded-sm transition-colors"
            title="See more options"
            aria-label={`More ${label} options`}
        >
            <SquareArrowOutDownRight size={10} />
        </button>
    )}
  </div>
));

interface RibbonButtonProps {
  icon: React.ReactNode;
  label?: string;
  subLabel?: string;
  onClick: () => void;
  onDoubleClick?: () => void;
  active?: boolean;
  variant?: 'large' | 'small' | 'icon-only';
  hasDropdown?: boolean;
  className?: string;
  title?: string;
  disabled?: boolean;
}

export const RibbonButton: React.FC<RibbonButtonProps> = memo(({ 
  icon, label, subLabel, onClick, onDoubleClick, active, variant = 'small', hasDropdown, className = "", title, disabled 
}) => {
  const baseClass = `flex items-center justify-center rounded-md transition-all duration-150 select-none ${
    active 
      ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] shadow-2xs ring-1 ring-[var(--lt-accent-ring)]' 
      : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)] active:bg-[var(--lt-bg-subtle)]'
  } ${disabled ? 'opacity-40 cursor-default pointer-events-none' : 'cursor-pointer'}`;

  const getIconConfig = () => {
    switch(variant) {
      case 'large': return { size: 24, strokeWidth: 1.5 };
      case 'small': return { size: 14, strokeWidth: 2 };
      case 'icon-only': return { size: 16, strokeWidth: 2 };
      default: return { size: 16, strokeWidth: 2 };
    }
  }
  const iconConfig = getIconConfig();

  const styledIcon = React.isValidElement(icon) 
    ? React.cloneElement(icon as React.ReactElement<any>, iconConfig) 
    : icon;

  if (variant === 'large') {
    return (
      <button 
        type="button"
        onClick={onClick} 
        onDoubleClick={onDoubleClick}
        title={title} 
        disabled={disabled} 
        className={cn(`${baseClass} flex-col px-1 py-1 h-full min-w-[52px] md:min-w-[60px] gap-0.5 justify-center`, className)}
      >
        <div className="p-1">{styledIcon}</div>
        <div className="text-[11px] font-medium leading-[1.1] text-center flex flex-col items-center text-[var(--lt-text-primary)]">
            {label}
            {subLabel && <span>{subLabel}</span>}
            {hasDropdown && <ChevronDown size={10} className="mt-0.5 opacity-50 stroke-[3]" />}
        </div>
      </button>
    );
  }

  if (variant === 'small') {
    return (
      <button 
        type="button"
        onClick={onClick} 
        onDoubleClick={onDoubleClick}
        title={title} 
        disabled={disabled} 
        className={cn(`${baseClass} flex-row px-1.5 py-0.5 w-full justify-start gap-2 text-left h-6`, className)}
      >
        <div className="transform flex-shrink-0 text-[var(--lt-text-secondary)] flex items-center">{styledIcon}</div>
        {label && <span className="text-[12px] text-[var(--lt-text-primary)] font-medium whitespace-nowrap leading-none pt-0.5">{label}</span>}
        {hasDropdown && <ChevronDown size={10} className="ml-auto opacity-50 stroke-[3]" />}
      </button>
    );
  }

  return (
    <button 
        type="button"
        onClick={onClick} 
        onDoubleClick={onDoubleClick}
        title={title} 
        disabled={disabled} 
        className={cn(`${baseClass} p-1 w-7 h-7 relative`, className)}
    >
      {styledIcon}
      {hasDropdown && (
        <svg 
            xmlns="http://www.w3.org/2000/svg" 
            width="8" 
            height="8" 
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="2" 
            strokeLinecap="round" 
            strokeLinejoin="round" 
            className="lucide lucide-chevron-down absolute bottom-0.5 right-0.5 opacity-60 stroke-[3]"
        >
            <path d="m6 9 6 6 6-6"/>
        </svg>
      )}
    </button>
  );
});

export const SmartDropdown = ({ 
    trigger, 
    children, 
    contentWidth = 'w-48', 
    className = "",
    triggerClassName = "h-full",
    open,
    onToggle
}: {
    trigger: React.ReactNode;
    children?: React.ReactNode;
    contentWidth?: string; 
    className?: string;
    triggerClassName?: string;
    open: boolean;
    onToggle: () => void;
}) => {
    const triggerRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    
    const position = useSmartPosition(open, triggerRef, contentRef, { widthClass: contentWidth });

    const closeIfOpen = useCallback(() => {
        if (open) onToggle();
    }, [open, onToggle]);

    useOverlayLayer({
        isOpen: open,
        onClose: closeIfOpen,
        containerRef: contentRef,
        trapFocus: false,
        restoreFocus: false,
    });

    useEffect(() => {
        if (!open) return;
        const handleClickOutside = (e: MouseEvent | TouchEvent) => {
             const target = e.target as HTMLElement;
             if (
                triggerRef.current && 
                !triggerRef.current.contains(target) &&
                contentRef.current &&
                !contentRef.current.contains(target) &&
                !target.closest('[data-submenu-portal="true"]')
            ) {
                onToggle();
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('touchstart', handleClickOutside, { passive: true });
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('touchstart', handleClickOutside);
        };
    }, [open, onToggle]);

    const enterX = position?.placement === 'left' ? 5 : position?.placement === 'right' ? -5 : 0;
    const enterY = position?.placement === 'top' ? 5 : position?.placement === 'bottom' || !position?.placement ? -5 : 0;

    return (
        <>
            <div ref={triggerRef} onClick={onToggle} className={`inline-block select-none ${triggerClassName}`}>
                {trigger}
            </div>
            {typeof document !== 'undefined' && createPortal(
                <AnimatePresence>
                    {open && position && (
                        <motion.div
                            key="smart-dropdown-portal"
                            ref={contentRef}
                            data-dropdown-portal="true"
                            initial={{ opacity: 0, scale: 0.96, x: enterX, y: enterY }}
                            animate={
                                position.ready
                                    ? { opacity: 1, scale: 1, x: 0, y: 0 }
                                    : { opacity: 0, scale: 0.96, x: enterX, y: enterY }
                            }
                            exit={{ opacity: 0, scale: 0.96, x: enterX, y: enterY, transition: { duration: 0.12, ease: [0.22, 1, 0.36, 1] } }}
                            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                            className={cn(
                                "fixed z-[2000] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] border border-[var(--lt-border)] rounded-xl p-1 flex flex-col max-w-[calc(100vw-16px)]",
                                contentWidth,
                                className
                            )}
                            style={{
                                top: position.top,
                                bottom: position.bottom,
                                left: position.left,
                                width: position.width,
                                maxHeight: position.maxHeight,
                                maxWidth: 'calc(100vw - 16px)',
                                boxShadow: 'var(--lt-shadow-overlay)',
                                transformOrigin: position.transformOrigin,
                                pointerEvents: position.ready ? 'auto' : 'none'
                            }}
                        >
                            <div className="overflow-y-auto min-h-0 flex-1 scrollbar-thin">
                                {children}
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}
        </>
    );
};

export const ColorPicker: React.FC<{ 
    icon: React.ReactNode; 
    color: string; 
    onChange: (c: string) => void;
    colors: string[];
    title: string;
}> = memo(({ icon, color, onChange, colors, title }) => {
    const [open, setOpen] = useState(false);
    
    const styledIcon = React.isValidElement(icon) 
        ? React.cloneElement(icon as React.ReactElement<any>, { size: 16, strokeWidth: 2 }) 
        : icon;

    return (
        <SmartDropdown
            open={open}
            onToggle={() => setOpen(!open)}
            contentWidth="w-40"
            trigger={
                <RibbonButton 
                    variant="icon-only" 
                    onClick={() => {}} 
                    title={title}
                    hasDropdown
                    icon={
                        <div className="relative flex flex-col items-center justify-center h-full w-full">
                            {styledIcon}
                            <div className="h-0.5 w-4 mt-0.5 rounded-sm shadow-sm" style={{ backgroundColor: color, border: color === 'transparent' ? '1px solid #e2e8f0' : 'none' }} />
                        </div>
                    }
                />
            }
        >
             <div className="grid grid-cols-5 gap-1.5 p-2">
                {colors.map(c => (
                    <button
                        type="button"
                        key={c}
                        className="w-6 h-6 rounded border border-slate-200 hover:scale-110 hover:border-slate-400 hover:shadow-sm transition-all relative overflow-hidden"
                        style={{ backgroundColor: c === 'transparent' ? 'white' : c }}
                        onClick={() => { onChange(c); setOpen(false); }}
                        title={c}
                        aria-label={`Color ${c}`}
                    >
                         {c === 'transparent' && (
                             <div className="absolute inset-0 flex items-center justify-center">
                                 <div className="w-full h-[1px] bg-red-500 rotate-45 transform" />
                             </div>
                         )}
                    </button>
                ))}
            </div>
        </SmartDropdown>
    )
});

export const Separator = memo(() => <div className="h-4/5 w-[1px] bg-[var(--lt-border)] mx-1 flex-shrink-0 my-auto" />);
