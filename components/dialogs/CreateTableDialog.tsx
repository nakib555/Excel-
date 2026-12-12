
import React, { useState, useEffect, useRef } from 'react';
import { X, Table, ArrowUp, RotateCcw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn, parseCellId, useOverlayLayer, useBackdropDismiss } from '../../utils';
import { Tooltip } from '../shared';

interface CreateTableDialogProps {
  isOpen: boolean;
  onClose: () => void;
  initialRange: string;
  onConfirm: (range: string, hasHeaders: boolean) => void;
}

const isValidRange = (raw: string): string | null => {
  const cleaned = raw.trim().toUpperCase().replace(/\$/g, '');
  if (!cleaned) return null;
  const parts = cleaned.split(':');
  if (parts.length > 2) return null;
  const start = parseCellId(parts[0]);
  const end = parseCellId(parts[1] || parts[0]);
  if (!start || !end) return null;
  return parts.length === 2 ? `${parts[0]}:${parts[1]}` : parts[0];
};

const CreateTableDialog: React.FC<CreateTableDialogProps> = ({ 
  isOpen, onClose, initialRange, onConfirm
}) => {
  const [range, setRange] = useState(initialRange);
  const [hasHeaders, setHasHeaders] = useState(true);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
        setRange(initialRange);
        setHasHeaders(true);
        setRangeError(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialRange]);

  useOverlayLayer({
    isOpen,
    onClose,
    trapFocus: true,
    restoreFocus: true,
    containerRef: dialogRef,
    initialFocusRef: inputRef,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  const handleConfirm = () => {
      const normalized = isValidRange(range);
      if (!normalized) {
          setRangeError('Enter a valid cell or range (e.g. A1:C5).');
          inputRef.current?.focus();
          return;
      }
      setRangeError(null);
      onConfirm(normalized, hasHeaders);
      onClose();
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
                className="fixed inset-0 z-[2002] flex items-center justify-center bg-slate-900/30 backdrop-blur-sm p-4"
            >
                <motion.div 
                    ref={dialogRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Create Table"
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    transition={{ type: "spring", duration: 0.4, bounce: 0.3 }}
                    onClick={(e) => e.stopPropagation()}
                    className="bg-white w-full max-w-[380px] shadow-2xl rounded-2xl flex flex-col overflow-hidden ring-1 ring-black/5"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-white">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                                <Table size={16} strokeWidth={2.5} />
                            </div>
                            <span className="text-[15px] font-bold text-slate-800 tracking-tight">Create Table</span>
                        </div>
                        <Tooltip content="Close">
                            <button 
                                type="button"
                                aria-label="Close"
                                onClick={onClose}
                                className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                            >
                                <X size={16} />
                            </button>
                        </Tooltip>
                    </div>

                    {/* Content */}
                    <div className="p-6 flex flex-col gap-6">
                        <div className="flex flex-col gap-2">
                            <label htmlFor="create-table-range" className="text-[13px] font-semibold text-slate-700">Where is the data for your table?</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <span className="text-slate-400 font-bold text-xs">REF:</span>
                                </div>
                                <input 
                                    id="create-table-range"
                                    ref={inputRef}
                                    type="text" 
                                    value={range}
                                    onChange={(e) => {
                                        setRange(e.target.value.toUpperCase());
                                        if (rangeError) setRangeError(null);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleConfirm();
                                        }
                                    }}
                                    className={cn(
                                        "w-full pl-10 pr-9 py-2.5 bg-slate-50 border rounded-xl text-[14px] font-mono font-medium text-slate-800 focus:bg-white focus:ring-4 outline-none transition-all uppercase shadow-sm",
                                        rangeError
                                            ? "border-red-400 focus:border-red-500 focus:ring-red-500/10"
                                            : "border-slate-200 focus:border-blue-600 focus:ring-blue-600/10"
                                    )}
                                    placeholder="A1:C5"
                                />
                                <Tooltip content={`Reset to Selection (${initialRange || 'A1'})`}>
                                    <button
                                        type="button"
                                        aria-label="Reset range to current selection"
                                        onClick={() => {
                                            setRange(initialRange);
                                            setRangeError(null);
                                            inputRef.current?.focus();
                                        }}
                                        className="absolute right-1 top-1 bottom-1 w-7 bg-white border border-slate-200 rounded-lg flex items-center justify-center hover:bg-slate-50 hover:border-blue-300 transition-colors group-focus-within:border-blue-200 shadow-sm"
                                    >
                                        <RotateCcw size={13} className="text-slate-500" />
                                    </button>
                                </Tooltip>
                            </div>
                            {rangeError && (
                                <p role="alert" className="text-xs font-medium text-red-600">{rangeError}</p>
                            )}
                        </div>
                        
                        <label className="flex items-center gap-3 cursor-pointer group select-none p-2 -mx-2 rounded-lg hover:bg-slate-50 transition-colors">
                            <input 
                                type="checkbox" 
                                checked={hasHeaders} 
                                onChange={(e) => setHasHeaders(e.target.checked)}
                                className="sr-only peer"
                            />
                            <div className={cn(
                                "w-5 h-5 rounded border-2 flex items-center justify-center transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-1",
                                hasHeaders ? "bg-blue-600 border-blue-600" : "bg-white border-slate-300 group-hover:border-blue-400"
                            )}>
                                {hasHeaders && <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}><ArrowUp size={12} className="text-white rotate-45 stroke-[4]" /></motion.div>}
                            </div>
                            <span className="text-[13px] font-medium text-slate-700">My table has headers</span>
                        </label>
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-3 px-5 py-4 bg-slate-50 border-t border-slate-100">
                        <button 
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-xl text-[13px] font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200/50 transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            type="button"
                            onClick={handleConfirm}
                            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-bold rounded-xl shadow-sm active:scale-95 transition-all"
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

export default CreateTableDialog;
