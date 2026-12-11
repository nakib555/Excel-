import React, { useState } from 'react';
import { Clipboard, Calculator, Binary, Paintbrush, ArrowLeftRight, ChevronDown } from 'lucide-react';
import { RibbonButton, SmartDropdown, Tooltip } from '../../shared';
import { cn } from '../../../../utils';

interface PasteProps {
  onPaste?: () => void;
  onPasteSpecial?: (mode: 'all' | 'formulas' | 'values' | 'formats' | 'transpose') => void;
  compact?: boolean;
}

const Paste: React.FC<PasteProps> = ({ onPaste, onPasteSpecial, compact = false }) => {
  const [open, setOpen] = useState(false);

  const handleSelect = (mode: 'all' | 'formulas' | 'values' | 'formats' | 'transpose') => {
    if (onPasteSpecial) {
      onPasteSpecial(mode);
    } else if (onPaste) {
      onPaste();
    }
    setOpen(false);
  };

  return (
    <div className={cn('flex items-center', compact ? 'h-auto' : 'h-full')}>
      <SmartDropdown
        open={open}
        onToggle={() => setOpen(!open)}
        contentWidth="w-52"
        triggerClassName={compact ? 'h-auto' : 'h-full'}
        trigger={
          compact ? (
            <Tooltip content="Paste & Paste Special (Ctrl+V)">
              <button
                type="button"
                aria-label="Paste Options"
                className={cn(
                  'h-7 px-1.5 inline-flex items-center gap-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                  open
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                )}
              >
                <Clipboard size={14} />
                <ChevronDown size={10} className="opacity-60" />
              </button>
            </Tooltip>
          ) : (
            <div className="flex flex-col items-center justify-center h-full">
              <RibbonButton
                variant="large"
                icon={<Clipboard size={20} className="stroke-[1.75] text-blue-600" />}
                label="Paste"
                onClick={onPaste || (() => {})}
                title="Paste (Ctrl+V)"
                hasDropdown
                active={open}
              />
            </div>
          )
        }
      >
        <div className="flex flex-col py-1">
          <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/50 mb-1">
            Paste Options
          </div>
          <Tooltip content="Paste everything (content and formatting)" side="right">
            <button
              type="button"
              onClick={() => handleSelect('all')}
              className="flex items-center gap-3 px-3 py-2 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors text-left w-full group rounded"
            >
              <Clipboard size={14} className="text-blue-600" />
              <span className="flex-1 font-medium">Paste All</span>
              <span className="text-[9px] text-slate-400 font-mono">Ctrl+V</span>
            </button>
          </Tooltip>
          <Tooltip content="Paste formulas without formatting" side="right">
            <button
              type="button"
              onClick={() => handleSelect('formulas')}
              className="flex items-center gap-3 px-3 py-2 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors text-left w-full group rounded"
            >
              <Calculator size={14} className="text-indigo-600" />
              <span>Formulas Only</span>
            </button>
          </Tooltip>
          <Tooltip content="Paste values only (calculated results)" side="right">
            <button
              type="button"
              onClick={() => handleSelect('values')}
              className="flex items-center gap-3 px-3 py-2 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors text-left w-full group rounded"
            >
              <Binary size={14} className="text-blue-600" />
              <span>Values (123)</span>
            </button>
          </Tooltip>
          <Tooltip content="Paste cell formatting only" side="right">
            <button
              type="button"
              onClick={() => handleSelect('formats')}
              className="flex items-center gap-3 px-3 py-2 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors text-left w-full group rounded"
            >
              <Paintbrush size={14} className="text-amber-500" />
              <span>Formatting (%$)</span>
            </button>
          </Tooltip>
          <div className="h-[1px] bg-slate-100 my-1 mx-2" />
          <Tooltip content="Transpose rows and columns" side="right">
            <button
              type="button"
              onClick={() => handleSelect('transpose')}
              className="flex items-center gap-3 px-3 py-2 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors text-left w-full group rounded"
            >
              <ArrowLeftRight size={14} className="text-sky-600" />
              <span>Transpose</span>
            </button>
          </Tooltip>
        </div>
      </SmartDropdown>
    </div>
  );
};

export default Paste;