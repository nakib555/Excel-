import React, { useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { cn, calculatePointPosition } from '../utils';
import { FUNCTION_DEFINITIONS } from '../app/constants/functionDefinitions';
import { CornerDownLeft, Sparkles } from 'lucide-react';

interface AutocompleteListProps {
    suggestions: string[];
    selectedIndex: number;
    onSelect: (suggestion: string) => void;
    position: { top: number; left: number } | null;
}

const AutocompleteList: React.FC<AutocompleteListProps> = ({ 
    suggestions, 
    selectedIndex, 
    onSelect, 
    position 
}) => {
    const listRef = useRef<HTMLDivElement>(null);
    const activeItemRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (activeItemRef.current) {
            activeItemRef.current.scrollIntoView({ block: 'nearest' });
        }
    }, [selectedIndex]);

    if (typeof document === 'undefined') return null;

    const isVisible = suggestions.length > 0 && Boolean(position);
    const currentFnName = suggestions[selectedIndex] || suggestions[0];
    const activeDef = currentFnName ? FUNCTION_DEFINITIONS[currentFnName] : undefined;

    const vw = typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1024;
    const vh = typeof window !== 'undefined' ? (window.visualViewport?.height ?? window.innerHeight) : 768;
    const panelWidth = Math.min(460, Math.max(220, vw - 16));
    const panelHeight = Math.min(280, Math.max(120, vh - 16));
    const computed = position
        ? calculatePointPosition(
            { x: position.left, y: position.top },
            { width: panelWidth, height: panelHeight },
            vw,
            vh,
            8
        )
        : null;

    return createPortal(
        <AnimatePresence>
            {isVisible && computed && (
                <motion.div
                    key="autocomplete-list-portal"
                    data-autocomplete-list="true"
                    initial={{ opacity: 0, scale: 0.97, y: computed.placement === 'top' ? 5 : -5 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97, y: computed.placement === 'top' ? 5 : -5, transition: { duration: 0.11, ease: [0.22, 1, 0.36, 1] } }}
                    transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                    className="fixed z-[9999] bg-white/95 backdrop-blur-xl border border-slate-200 shadow-2xl rounded-xl flex flex-col md:flex-row overflow-hidden ring-1 ring-black/5 text-xs text-slate-700"
                    style={{
                        top: computed.top,
                        left: computed.left,
                        width: computed.width,
                        maxHeight: computed.maxHeight,
                        transformOrigin: computed.transformOrigin,
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerDown={(e) => e.preventDefault()}
                >
            {/* Left: Functions List */}
            <div 
                ref={listRef}
                className="w-full md:w-[220px] max-h-[150px] md:max-h-[240px] overflow-y-auto scrollbar-thin divide-y divide-slate-100 flex-shrink-0"
            >
                {suggestions.map((suggestion, index) => {
                    const isSelected = index === selectedIndex;
                    const def = FUNCTION_DEFINITIONS[suggestion];
                    return (
                        <div
                            key={suggestion}
                            ref={isSelected ? activeItemRef : null}
                            className={cn(
                                "px-3 py-2 cursor-pointer flex items-center justify-between transition-colors select-none min-h-[38px]",
                                isSelected 
                                    ? "bg-blue-50 text-blue-900 font-semibold" 
                                    : "hover:bg-slate-50 text-slate-700"
                            )}
                            onClick={() => onSelect(suggestion)}
                        >
                            <div className="flex items-center gap-2 truncate">
                                <span className={cn(
                                    "w-5 h-5 rounded flex items-center justify-center font-serif italic font-bold text-[10px] flex-shrink-0 shadow-2xs",
                                    isSelected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"
                                )}>
                                    fx
                                </span>
                                <span className="font-mono text-[12px]">{suggestion}</span>
                            </div>
                            {def?.category && (
                                <span className="text-[9px] uppercase tracking-wider text-slate-500 font-sans font-medium px-1.5 py-0.5 bg-slate-100 rounded">
                                    {def.category}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Right: Function Syntax & Description Pane */}
            <div className="flex-1 bg-slate-50/70 border-t md:border-t-0 md:border-l border-slate-200/80 p-3 flex flex-col justify-between overflow-hidden min-h-0">
                {activeDef ? (
                    <div className="flex flex-col gap-2 overflow-y-auto pr-1">
                        <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1">
                                <Sparkles size={11} className="text-blue-600" />
                                Function Syntax
                            </div>
                            <div className="font-mono font-bold text-[12px] text-slate-900 bg-white border border-slate-200/70 rounded-md px-2 py-1 select-all shadow-2xs">
                                {activeDef.syntax}
                            </div>
                        </div>

                        <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                                Description
                            </div>
                            <p className="text-[11px] leading-relaxed text-slate-600 font-normal">
                                {activeDef.description}
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="text-xs text-slate-400 italic flex items-center justify-center h-full">
                        Formula Reference
                    </div>
                )}

                <div className="pt-2 border-t border-slate-200/60 mt-2 flex items-center justify-between text-[10px] text-slate-500 flex-shrink-0">
                    <span className="flex items-center gap-1">
                        Press <kbd className="px-1 py-0.5 bg-white border border-slate-300 rounded shadow-2xs font-mono text-[9px] text-slate-700">Tab</kbd> to insert
                    </span>
                    <span className="hidden md:flex items-center gap-1 text-slate-400">
                        <CornerDownLeft size={10} /> Enter
                    </span>
                </div>
            </div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
};

export default AutocompleteList;
