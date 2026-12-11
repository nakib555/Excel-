import React, { useState, memo } from 'react';
import { ChevronDown, Type, Check } from 'lucide-react';
import { SmartDropdown, TabProps, Tooltip } from '../../shared';

const FONTS = [
  'DM Sans',
  'Plus Jakarta Sans',
  'JetBrains Mono',
  'Arial',
  'Georgia',
  'Times New Roman',
  'Courier New',
  'Verdana',
];

interface FontSelectorProps extends Partial<Pick<TabProps, 'currentStyle' | 'onToggleStyle'>> {}

const FontSelector: React.FC<FontSelectorProps> = ({ currentStyle, onToggleStyle }) => {
  const [open, setOpen] = useState(false);
  const selected = currentStyle?.fontFamily || 'DM Sans';

  return (
    <SmartDropdown
      open={open}
      onToggle={() => setOpen(!open)}
      contentWidth="w-48"
      triggerClassName="h-auto"
      trigger={
        <Tooltip content="Font Family">
          <div className="w-28 lg:w-32 h-7 bg-white border border-slate-200 hover:border-slate-300 rounded-md flex items-center justify-between px-2 text-xs text-slate-700 cursor-pointer transition-colors">
            <span className="truncate">{selected}</span>
            <ChevronDown size={12} className="opacity-50 flex-shrink-0 ml-1" />
          </div>
        </Tooltip>
      }
    >
      <div className="flex flex-col p-1">
        {FONTS.map((font) => {
          const isSelected = selected === font;
          return (
            <button
              type="button"
              key={font}
              onClick={() => {
                onToggleStyle?.('fontFamily', font);
                setOpen(false);
              }}
              className="px-2 py-1.5 hover:bg-blue-50 cursor-pointer text-xs rounded-md text-slate-700 flex items-center gap-2 text-left transition-colors"
              style={{ fontFamily: font }}
            >
              <div className="w-5 h-5 flex items-center justify-center rounded bg-slate-50 border border-slate-100 text-slate-500 shrink-0">
                <Type size={11} className="text-blue-600" />
              </div>
              <span className="flex-1 truncate">{font}</span>
              {isSelected && <Check size={12} className="text-blue-600 shrink-0" />}
            </button>
          );
        })}
      </div>
    </SmartDropdown>
  );
};

export default memo(FontSelector);
