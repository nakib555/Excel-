
import React, { useState, useEffect, useRef } from 'react';
import { X, Search, Replace, ArrowRight, Check, MapPin, List, Eye } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn, parseCellId, useOverlayLayer, useBackdropDismiss } from '../../utils';
import { Tooltip } from '../shared';

interface SearchResult {
    id: string;
    content: string;
}

interface FindReplaceDialogProps {
  isOpen: boolean;
  initialMode: 'find' | 'replace' | 'goto';
  onClose: () => void;
  onFind: (
    query: string,
    matchCase: boolean,
    matchEntire: boolean,
    direction?: 'next' | 'prev',
    lookIn?: 'values' | 'formulas'
  ) => number | void;
  onReplace: (
    query: string,
    replaceWith: string,
    matchCase: boolean,
    matchEntire: boolean,
    replaceAll: boolean,
    lookIn?: 'values' | 'formulas'
  ) => void;
  onGoTo: (reference: string) => void;
  onSearchAll?: (query: string, matchCase: boolean, lookIn?: 'values' | 'formulas') => SearchResult[];
  onGetCellData?: (id: string) => { value: string, raw: string } | null;
  onHighlight?: (id: string) => void;
}

const FindReplaceDialog: React.FC<FindReplaceDialogProps> = ({ 
  isOpen, initialMode, onClose, onFind, onReplace, onGoTo,
  onSearchAll, onGetCellData, onHighlight
}) => {
  const [activeTab, setActiveTab] = useState(initialMode);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [matchEntire, setMatchEntire] = useState(false);
  const [lookIn, setLookIn] = useState<'values' | 'formulas'>('values');
  const [currentMatchIdx, setCurrentMatchIdx] = useState<number>(0);
  const [gotoRef, setGotoRef] = useState('');
  const [findError, setFindError] = useState<string | null>(null);
  const [gotoError, setGotoError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [gotoPreview, setGotoPreview] = useState<{ id: string, value: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
        setActiveTab(initialMode);
        setFindText('');
        setReplaceText('');
        setResults([]);
        setFindError(null);
        setGotoRef('');
        setGotoError(null);
        setGotoPreview(null);
        setTimeout(() => inputRef.current?.focus(), 100);
    } else if (isOpen && wasOpenRef.current) {
        setActiveTab(initialMode);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialMode]);

  useOverlayLayer({
      isOpen,
      onClose,
      trapFocus: true,
      restoreFocus: true,
      containerRef: dialogRef,
      initialFocusRef: inputRef,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  // Debounced Search for Find/Replace
  useEffect(() => {
      if (!isOpen) return;
      if ((activeTab === 'find' || activeTab === 'replace') && onSearchAll) {
          const timer = setTimeout(() => {
              if (findText.trim().length > 0) {
                  const matches = onSearchAll(findText, matchCase, lookIn);
                  const filtered = matchEntire 
                    ? matches.filter(m => matchCase ? m.content === findText : m.content.toLowerCase() === findText.toLowerCase())
                    : matches;
                  setResults(filtered);
                  setCurrentMatchIdx(filtered.length > 0 ? 1 : 0);
              } else {
                  setResults([]);
                  setCurrentMatchIdx(0);
              }
          }, 300);
          return () => clearTimeout(timer);
      }
  }, [isOpen, findText, matchCase, matchEntire, lookIn, activeTab, onSearchAll]);

  // Debounced Preview for Go To
  useEffect(() => {
      if (!isOpen) return;
      if (activeTab === 'goto' && onGetCellData) {
          const timer = setTimeout(() => {
              const trimmed = gotoRef.trim().toUpperCase();
              if (/^[A-Z]+[0-9]+$/.test(trimmed) && parseCellId(trimmed)) {
                  const data = onGetCellData(trimmed);
                  setGotoPreview({ id: trimmed, value: data ? data.value : '(Empty)' });
              } else {
                  setGotoPreview(null);
              }
          }, 200);
          return () => clearTimeout(timer);
      }
  }, [isOpen, gotoRef, activeTab, onGetCellData]);

  const TABS = [
      { id: 'find', label: 'Find', icon: Search },
      { id: 'replace', label: 'Replace', icon: Replace },
      { id: 'goto', label: 'Go To', icon: ArrowRight },
  ];

  const highlightMatch = (text: string, query: string) => {
      if (!query) return text;
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
      return parts.map((part, i) => 
        part.toLowerCase() === query.toLowerCase() 
            ? <span key={i} className="bg-amber-200 text-amber-950 font-semibold rounded-[2px] px-0.5 border border-amber-300">{part}</span> 
            : part
      );
  };

  const handleResultClick = (id: string, idx?: number) => {
      if (typeof idx === 'number') setCurrentMatchIdx(idx + 1);
      if (onHighlight) onHighlight(id);
  };

  const handleFindSubmit = (direction: 'next' | 'prev' = 'next') => {
      if (!findText.trim()) {
          setFindError('Enter text or a value to search for.');
          inputRef.current?.focus();
          return;
      }
      setFindError(null);
      const matchedIdx = onFind(findText, matchCase, matchEntire, direction, lookIn);
      if (typeof matchedIdx === 'number' && matchedIdx >= 0) {
          setCurrentMatchIdx(matchedIdx + 1);
      } else if (results.length > 0) {
          setCurrentMatchIdx((prev) => {
              if (direction === 'prev') return prev <= 1 ? results.length : prev - 1;
              return prev >= results.length ? 1 : prev + 1;
          });
      }
  };

  const handleReplaceSubmit = (replaceAll: boolean) => {
      if (!findText.trim()) {
          setFindError('Enter the text you want to find and replace.');
          inputRef.current?.focus();
          return;
      }
      setFindError(null);
      onReplace(findText, replaceText, matchCase, matchEntire, replaceAll, lookIn);
  };

  const handleGoToSubmit = () => {
      const normalized = gotoRef.trim().toUpperCase();
      if (!normalized || !parseCellId(normalized)) {
          setGotoError('Enter a valid cell reference (e.g. A1, C12).');
          inputRef.current?.focus();
          return;
      }
      setGotoError(null);
      onGoTo(normalized);
  };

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
                className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
            >
                <motion.div 
                    ref={dialogRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Find & Select"
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    transition={{ type: "spring", duration: 0.5, bounce: 0.3 }}
                    onClick={(e) => e.stopPropagation()}
                    className="bg-white w-full max-w-[480px] rounded-2xl shadow-2xl overflow-hidden ring-1 ring-black/5 flex flex-col relative max-h-[85vh]"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-white/50 backdrop-blur-md sticky top-0 z-10 flex-shrink-0">
                        <span className="text-lg font-bold text-slate-800 tracking-tight">Find & Select</span>
                        <Tooltip content="Close">
                            <button 
                                type="button"
                                aria-label="Close"
                                onClick={onClose}
                                className="w-8 h-8 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </Tooltip>
                    </div>

                    {/* Segmented Control */}
                    <div className="px-5 pt-5 pb-2 flex-shrink-0">
                        <div role="tablist" aria-label="Find and replace modes" className="flex p-1 bg-slate-100/80 rounded-xl relative select-none">
                            {TABS.map(tab => {
                                const isActive = activeTab === tab.id;
                                const Icon = tab.icon;
                                return (
                                    <Tooltip key={tab.id} content={tab.label} delayDuration={500}>
                                        <button
                                            type="button"
                                            role="tab"
                                            aria-selected={isActive}
                                            onClick={() => {
                                                setActiveTab(tab.id as any);
                                                setFindError(null);
                                                setGotoError(null);
                                            }}
                                            className={cn(
                                                "flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-[13px] font-semibold transition-all relative z-10",
                                                isActive ? "text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"
                                            )}
                                        >
                                            <Icon size={14} className={isActive ? "text-primary-600" : "opacity-50"} />
                                            {tab.label}
                                        </button>
                                    </Tooltip>
                                );
                            })}
                            <motion.div 
                                className="absolute top-1 bottom-1 bg-white rounded-lg shadow-sm z-0"
                                layoutId="tab-bg"
                                initial={false}
                                animate={{ 
                                    left: `${(TABS.findIndex(t => t.id === activeTab) * (100 / TABS.length))}%`
                                }}
                                transition={{ type: "spring", stiffness: 400, damping: 30 }}
                                style={{ width: `${100 / TABS.length}%` }} 
                            />
                        </div>
                    </div>

                    {/* Body Content */}
                    <div className="p-6 flex flex-col gap-6 overflow-y-auto scrollbar-thin">
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={activeTab}
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -10 }}
                                transition={{ duration: 0.2 }}
                                className="flex flex-col gap-5"
                            >
                                {activeTab === 'goto' ? (
                                    <div className="flex flex-col gap-4">
                                        <div className="space-y-2">
                                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Reference</label>
                                            <div className="relative">
                                                <input 
                                                    ref={inputRef}
                                                    type="text" 
                                                    value={gotoRef}
                                                    onChange={(e) => {
                                                        setGotoRef(e.target.value);
                                                        if (gotoError) setGotoError(null);
                                                    }}
                                                    className={cn(
                                                        "w-full px-4 py-3 bg-slate-50 border rounded-xl text-base font-medium focus:outline-none focus:ring-4 transition-all placeholder:text-slate-400 text-slate-800 uppercase",
                                                        gotoError
                                                            ? "border-red-400 focus:border-red-500 focus:ring-red-500/10"
                                                            : "border-slate-200 focus:border-primary-500 focus:ring-primary-500/10"
                                                    )}
                                                    placeholder="e.g. A1, C12..."
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            handleGoToSubmit();
                                                        }
                                                    }}
                                                />
                                            </div>
                                            {gotoError && (
                                                <p role="alert" className="text-xs font-medium text-red-600 ml-1">{gotoError}</p>
                                            )}
                                        </div>

                                        {/* Go To Preview Card */}
                                        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm min-h-[100px] flex items-center justify-center transition-all">
                                            {gotoPreview ? (
                                                <div className="flex items-center gap-4 w-full animate-in fade-in zoom-in duration-200">
                                                    <div className="w-12 h-12 rounded-xl bg-primary-50 flex items-center justify-center border border-primary-100 flex-shrink-0">
                                                        <MapPin size={24} className="text-primary-600" />
                                                    </div>
                                                    <div className="flex flex-col flex-1 min-w-0">
                                                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Target Cell</span>
                                                        <div className="flex items-baseline gap-2">
                                                            <span className="text-lg font-black text-slate-800">{gotoPreview.id}</span>
                                                            <span className="text-sm text-slate-500 truncate border-l border-slate-200 pl-2">{gotoPreview.value}</span>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        aria-label={`Go to ${gotoPreview.id}`}
                                                        onClick={handleGoToSubmit}
                                                        className="p-2 hover:bg-slate-50 rounded-lg text-primary-600 transition-colors"
                                                    >
                                                        <ArrowRight size={20} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="text-center text-slate-400 text-sm flex flex-col items-center gap-2">
                                                    <MapPin size={24} className="opacity-20" />
                                                    <span>Enter a coordinate to preview</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex flex-col gap-4">
                                        {/* Search Input */}
                                        <div className="space-y-2">
                                            <label htmlFor="find-replace-query" className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Find what</label>
                                            <div className="relative group">
                                                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary-500 transition-colors" />
                                                <input 
                                                    id="find-replace-query"
                                                    ref={inputRef}
                                                    type="text" 
                                                    value={findText}
                                                    onChange={(e) => {
                                                        setFindText(e.target.value);
                                                        if (findError) setFindError(null);
                                                    }}
                                                    className={cn(
                                                        "w-full pl-10 pr-4 py-3 bg-slate-50 border rounded-xl text-sm font-medium focus:outline-none focus:ring-4 transition-all text-slate-800",
                                                        findError
                                                            ? "border-red-400 focus:border-red-500 focus:ring-red-500/10"
                                                            : "border-slate-200 focus:border-primary-500 focus:ring-primary-500/10"
                                                    )}
                                                    placeholder="Search text or number..."
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            handleFindSubmit(e.shiftKey ? 'prev' : 'next');
                                                        }
                                                    }}
                                                />
                                            </div>
                                            {findError && (
                                                <p role="alert" className="text-xs font-medium text-red-600 ml-1">{findError}</p>
                                            )}
                                        </div>

                                        {/* Replace Input */}
                                        {activeTab === 'replace' && (
                                            <div className="space-y-2 animate-in slide-in-from-top-2 fade-in duration-200">
                                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Replace with</label>
                                                <div className="relative group">
                                                    <Replace size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary-500 transition-colors" />
                                                    <input 
                                                        type="text" 
                                                        value={replaceText}
                                                        onChange={(e) => setReplaceText(e.target.value)}
                                                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-500/10 transition-all text-slate-800"
                                                        placeholder="Replacement text..."
                                                    />
                                                </div>
                                            </div>
                                        )}

                                        {/* Options */}
                                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 px-1">
                                            <div className="flex gap-4">
                                                <label className="flex items-center gap-2 cursor-pointer group select-none">
                                                    <input type="checkbox" className="sr-only peer" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />
                                                    <div className={cn("w-4 h-4 rounded border flex items-center justify-center transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-1", matchCase ? "bg-primary-500 border-primary-500" : "bg-white border-slate-300 group-hover:border-primary-400")}>
                                                        {matchCase && <Check size={10} className="text-white stroke-[4]" />}
                                                    </div>
                                                    <span className="text-xs text-slate-600 font-medium group-hover:text-slate-800">Match case</span>
                                                </label>
                                                <label className="flex items-center gap-2 cursor-pointer group select-none">
                                                    <input type="checkbox" className="sr-only peer" checked={matchEntire} onChange={(e) => setMatchEntire(e.target.checked)} />
                                                    <div className={cn("w-4 h-4 rounded border flex items-center justify-center transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-1", matchEntire ? "bg-primary-500 border-primary-500" : "bg-white border-slate-300 group-hover:border-primary-400")}>
                                                        {matchEntire && <Check size={10} className="text-white stroke-[4]" />}
                                                    </div>
                                                    <span className="text-xs text-slate-600 font-medium group-hover:text-slate-800">Whole cell</span>
                                                </label>
                                            </div>

                                            <div className="inline-flex items-center bg-slate-100 rounded-lg p-0.5 text-[11px] font-medium">
                                                <button
                                                    type="button"
                                                    onClick={() => setLookIn('values')}
                                                    className={cn(
                                                        'px-2 py-0.5 rounded-md transition-colors cursor-pointer',
                                                        lookIn === 'values' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-500 hover:text-slate-800'
                                                    )}
                                                >
                                                    Values
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setLookIn('formulas')}
                                                    className={cn(
                                                        'px-2 py-0.5 rounded-md transition-colors cursor-pointer',
                                                        lookIn === 'formulas' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-500 hover:text-slate-800'
                                                    )}
                                                >
                                                    Formulas
                                                </button>
                                            </div>
                                        </div>

                                        {/* Live Preview List */}
                                        <div className="flex-1 mt-2 min-h-[160px] max-h-[220px] bg-slate-50 border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                                            <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                                                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                                                    <List size={12} />
                                                    Results {results.length > 0 && <span className="bg-white px-1.5 rounded-full text-slate-700 shadow-sm border border-slate-200 tabular-nums">{currentMatchIdx > 0 ? `${Math.min(currentMatchIdx, results.length)}/${results.length}` : results.length}</span>}
                                                </span>
                                            </div>
                                            <div className="overflow-y-auto scrollbar-thin flex-1 bg-white p-1">
                                                {results.length > 0 ? (
                                                    <div className="flex flex-col">
                                                        {results.map((res, i) => (
                                                            <div 
                                                                key={`${res.id}-${i}`}
                                                                className="flex items-center gap-1 hover:bg-primary-50 rounded-lg group transition-colors border-b border-slate-50 last:border-0 pr-1"
                                                            >
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleResultClick(res.id, i)}
                                                                    className="flex-1 min-w-0 flex items-center gap-3 p-2 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                                                                >
                                                                    <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 group-hover:bg-white group-hover:border-primary-200 group-hover:text-primary-700 transition-colors w-10 text-center flex-shrink-0">
                                                                        {res.id}
                                                                    </span>
                                                                    <span className="text-sm text-slate-700 truncate flex-1">
                                                                        {highlightMatch(res.content, findText)}
                                                                    </span>
                                                                </button>
                                                                <Tooltip content="Highlight">
                                                                    <button
                                                                        type="button"
                                                                        aria-label={`Highlight ${res.id}`}
                                                                        onClick={() => handleResultClick(res.id)}
                                                                        className="opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 p-1.5 text-primary-500 hover:bg-white rounded transition-all cursor-pointer"
                                                                    >
                                                                        <Eye size={14} />
                                                                    </button>
                                                                </Tooltip>
                                                            </div>
                                                        ))}
                                                        {results.length === 50 && (
                                                            <div className="text-center py-2 text-[10px] text-slate-400 italic">
                                                                Showing first 50 matches...
                                                            </div>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-2 opacity-60">
                                                        <Search size={24} />
                                                        <span className="text-xs">{findText ? "No matches found" : "Type to preview matches"}</span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </motion.div>
                        </AnimatePresence>
                    </div>

                    {/* Footer / Actions */}
                    <div className="p-5 bg-slate-50 border-t border-slate-100 flex justify-end gap-3 flex-shrink-0">
                        {activeTab === 'find' && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => handleFindSubmit('prev')}
                                    className="px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-all"
                                >
                                    Find Prev
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => handleFindSubmit('next')}
                                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-all flex items-center gap-2"
                                >
                                    Find Next
                                </button>
                            </>
                        )}
                        {activeTab === 'replace' && (
                            <>
                                <button 
                                    type="button"
                                    onClick={() => handleReplaceSubmit(true)}
                                    className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-all"
                                >
                                    Replace All
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => handleReplaceSubmit(false)}
                                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-all"
                                >
                                    Replace
                                </button>
                            </>
                        )}
                        {activeTab === 'goto' && (
                            <button 
                                type="button"
                                onClick={handleGoToSubmit}
                                className="px-8 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-all flex items-center gap-2"
                            >
                                Go <ArrowRight size={16} />
                            </button>
                        )}
                    </div>
                </motion.div>
            </motion.div>
        )}
    </AnimatePresence>
  );
};

export default FindReplaceDialog;
