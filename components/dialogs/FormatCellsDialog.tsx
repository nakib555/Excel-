
import React, { useState, useEffect, useRef, Suspense } from 'react';
import { X, MousePointer2, Hash, AlignLeft, Type, Grid3X3, PaintBucket, Shield } from 'lucide-react';
import { CellStyle } from '../../types';
import { cn, useOverlayLayer, useBackdropDismiss } from '../../utils';
import { motion, AnimatePresence } from 'framer-motion';
import { DropdownGridSkeleton } from '../Skeletons';
import { Tooltip } from '../shared';

// Import modular tabs
import NumberTab from './formatCells/NumberTab';
import AlignmentTab from './formatCells/AlignmentTab';
import FontTab from './formatCells/FontTab';
import BorderTab from './formatCells/BorderTab';
import FillTab from './formatCells/FillTab';
import ProtectionTab from './formatCells/ProtectionTab';

interface FormatCellsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  initialStyle: CellStyle;
  onApply: (style: CellStyle) => void;
  initialTab?: string;
}

const TABS = [
    { id: 'Number', label: 'Number', icon: Hash, color: 'text-cyan-600', bg: 'bg-cyan-50' },
    { id: 'Alignment', label: 'Alignment', icon: AlignLeft, color: 'text-orange-500', bg: 'bg-orange-50' },
    { id: 'Font', label: 'Font', icon: Type, color: 'text-rose-500', bg: 'bg-rose-50' },
    { id: 'Border', label: 'Border', icon: Grid3X3, color: 'text-blue-600', bg: 'bg-blue-50' },
    { id: 'Fill', label: 'Fill', icon: PaintBucket, color: 'text-violet-500', bg: 'bg-violet-50' },
    { id: 'Protection', label: 'Protection', icon: Shield, color: 'text-amber-500', bg: 'bg-amber-50' },
];

const FormatCellsDialog: React.FC<FormatCellsDialogProps> = ({ isOpen, onClose, initialStyle, onApply, initialTab = 'Number' }) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [style, setStyle] = useState<CellStyle>(initialStyle);
  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const dragRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Only initialize draft state when transitioning closed -> open
  useEffect(() => {
      if (isOpen && !wasOpenRef.current) {
          setStyle(JSON.parse(JSON.stringify(initialStyle)));
          const tabExists = TABS.find(t => t.id === initialTab);
          setActiveTab(tabExists ? initialTab : 'Number');
          setPosition({ x: 0, y: 0 });
      }
      if (!isOpen) {
          setIsDragging(false);
      }
      wasOpenRef.current = isOpen;
  }, [isOpen, initialStyle, initialTab]);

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
          const maxX = Math.max(80, Math.floor(window.innerWidth / 2 - 120));
          const maxY = Math.max(80, Math.floor(window.innerHeight / 2 - 100));
          setPosition(prev => ({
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

  const updateStyle = (key: keyof CellStyle, value: any) => {
      setStyle(prev => ({ ...prev, [key]: value }));
  };

  const handleApply = () => {
      onApply(style);
      onClose();
  };

  const floatingClass = isMobile 
    ? "fixed bottom-3 left-3 right-3 z-[2001] bg-white flex flex-col overflow-hidden rounded-2xl shadow-2xl border border-slate-200 max-h-[85vh]" 
    : "relative w-[720px] max-w-[95vw] h-[600px] max-h-[90vh] rounded-2xl shadow-2xl z-[2001] bg-white border border-slate-200 overflow-hidden flex flex-col";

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
                className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
            >
                <motion.div 
                    ref={dialogRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Format Cells"
                    initial={isMobile ? { y: '100%', opacity: 0 } : { scale: 0.95, opacity: 0 }}
                    animate={isMobile ? { y: 0, opacity: 1 } : { scale: 1, opacity: 1, x: position.x, y: position.y }}
                    exit={isMobile ? { y: '100%', opacity: 0 } : { scale: 0.95, opacity: 0 }}
                    transition={{ type: 'spring', damping: 25, stiffness: 220 }}
                    onClick={(e) => e.stopPropagation()}
                    className={cn(floatingClass)}
                >
                    <div 
                        ref={dragRef}
                        className={cn("min-h-[68px] flex items-center justify-between px-6 md:px-8 pt-5 pb-2 select-none flex-shrink-0 relative z-50 bg-white", !isMobile && "cursor-move")}
                        onMouseDown={(e) => {
                            if (!isMobile && (e.target === dragRef.current || (e.target as HTMLElement).tagName === 'SPAN')) {
                                setIsDragging(true);
                            }
                        }}
                    >
                        {isMobile && <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-12 h-1.5 bg-slate-200 rounded-full" />}
                        <div className="flex items-center gap-3">
                             <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-sm">
                                <MousePointer2 size={18} className="fill-white" />
                             </div>
                             <div className="flex flex-col">
                                <span className="text-[16px] font-bold text-slate-900 tracking-tight leading-tight">Format Cells</span>
                                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-[0.14em]">Properties</span>
                             </div>
                        </div>
                        <Tooltip content="Close">
                            <button type="button" aria-label="Close" onClick={onClose} className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-full transition-all">
                                <X size={20} />
                            </button>
                        </Tooltip>
                    </div>

                    <div className="px-6 md:px-8 py-3 flex-shrink-0 z-40 bg-white">
                        <div role="tablist" aria-label="Format categories" className="w-fit mx-auto max-w-full flex bg-slate-100/80 p-1 rounded-[16px] gap-1 overflow-x-auto no-scrollbar border border-slate-200/50 shadow-inner snap-x scroll-smooth items-center">
                            {TABS.map(tab => {
                                const active = activeTab === tab.id;
                                const Icon = tab.icon;
                                return (
                                    <Tooltip key={tab.id} content={tab.label} delayDuration={500}>
                                        <button
                                            type="button"
                                            role="tab"
                                            aria-selected={active}
                                            onClick={() => setActiveTab(tab.id)}
                                            className={cn(
                                                "pl-2.5 pr-3 py-1.5 text-[12px] font-bold rounded-[12px] transition-all whitespace-nowrap flex-shrink-0 snap-center min-w-max flex items-center gap-2 group",
                                                active 
                                                    ? "bg-white text-slate-800 shadow-sm ring-1 ring-black/5" 
                                                    : "text-slate-500 hover:text-slate-700 hover:bg-white/50"
                                            )}
                                        >
                                            <div className={cn(
                                                "w-6 h-6 rounded-full flex items-center justify-center transition-all",
                                                active ? tab.bg : "bg-white/50 group-hover:bg-white"
                                            )}>
                                                <Icon size={13} className={cn(active ? tab.color : "text-slate-400 group-hover:text-slate-500", "stroke-[2.5]")} />
                                            </div>
                                            {tab.label}
                                        </button>
                                    </Tooltip>
                                );
                            })}
                        </div>
                    </div>

                    <div className="flex-1 bg-white px-6 md:px-8 pt-10 pb-4 overflow-y-auto scrollbar-thin relative z-0">
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={activeTab}
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -10 }}
                                transition={{ duration: 0.15 }}
                                className="h-full"
                            >
                                <Suspense fallback={<DropdownGridSkeleton />}>
                                    {activeTab === 'Number' && <NumberTab style={style} onChange={updateStyle} isMobile={isMobile} />}
                                    {activeTab === 'Alignment' && <AlignmentTab style={style} onChange={updateStyle} isMobile={isMobile} />}
                                    {activeTab === 'Font' && <FontTab style={style} onChange={updateStyle} isMobile={isMobile} />}
                                    {activeTab === 'Border' && <BorderTab style={style} onChange={updateStyle} isMobile={isMobile} />}
                                    {activeTab === 'Fill' && <FillTab style={style} onChange={updateStyle} isMobile={isMobile} />}
                                    {activeTab === 'Protection' && <ProtectionTab style={style} onChange={updateStyle} isMobile={isMobile} />}
                                </Suspense>
                            </motion.div>
                        </AnimatePresence>
                    </div>

                    <div className="h-16 border-t border-slate-100 bg-slate-50/80 flex items-center justify-end px-6 md:px-8 gap-3 flex-shrink-0 z-50">
                        <button 
                            type="button"
                            onClick={onClose} 
                            className="px-5 py-2 rounded-xl text-[13px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            type="button"
                            onClick={handleApply} 
                            className="px-7 py-2 bg-blue-600 rounded-xl text-[13px] font-bold text-white hover:bg-blue-700 shadow-sm active:scale-95 transition-all"
                        >
                            OK
                        </button>
                    </div>
                </motion.div>
            </motion.div>
        )}
    </AnimatePresence>
  );
};

export default FormatCellsDialog;
