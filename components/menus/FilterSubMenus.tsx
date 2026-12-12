import React, { useState, useEffect } from 'react';
import { ColumnFilterCriteria } from '../../types';

const Separator = () => <div className="h-[1px] bg-slate-100 my-1 mx-3" />;

export const ColorSortMenu = ({ onSelect }: { onSelect?: (color: string | null) => void }) => {
  return (
    <div className="py-1.5 w-full min-w-[170px]">
      <div className="px-3 py-1.5 text-[10px] text-slate-400 font-bold uppercase tracking-wider">Cell Color</div>
      <button
        type="button"
        onClick={() => onSelect?.('#fee2e2')}
        className="w-full text-left px-3 py-2 text-[13px] hover:bg-blue-50 text-slate-700 flex items-center gap-2.5 transition-colors"
      >
        <div className="w-4 h-4 bg-red-100 border border-red-200 rounded-[3px]" />
        <span>Soft Red Highlight</span>
      </button>
      <button
        type="button"
        onClick={() => onSelect?.('#dbeafe')}
        className="w-full text-left px-3 py-2 text-[13px] hover:bg-blue-50 text-slate-700 flex items-center gap-2.5 transition-colors"
      >
        <div className="w-4 h-4 bg-blue-100 border border-blue-200 rounded-[3px]" />
        <span>Cobalt Tint</span>
      </button>
      <button
        type="button"
        onClick={() => onSelect?.(null)}
        className="w-full text-left px-3 py-2 text-[13px] hover:bg-blue-50 text-slate-700 flex items-center gap-2.5 transition-colors"
      >
        <div className="w-4 h-4 bg-white border border-slate-200 rounded-[3px]" />
        <span>No Fill</span>
      </button>
    </div>
  );
};

export const ColorFilterMenu = ({ onSelect }: { onSelect?: (color: string | null) => void }) => {
  return (
    <div className="py-1.5 w-full min-w-[170px]">
      <div className="px-3 py-1.5 text-[10px] text-slate-400 font-bold uppercase tracking-wider">Filter by Tint</div>
      <button
        type="button"
        onClick={() => onSelect?.('#fee2e2')}
        className="w-full text-left px-3 py-2 text-[13px] hover:bg-blue-50 text-slate-700 flex items-center gap-2.5 transition-colors"
      >
        <div className="w-4 h-4 bg-red-100 border border-red-200 rounded-[3px]" />
        <span>Soft Red Highlight</span>
      </button>
      <button
        type="button"
        onClick={() => onSelect?.(null)}
        className="w-full text-left px-3 py-2 text-[13px] hover:bg-blue-50 text-slate-700 flex items-center gap-2.5 transition-colors"
      >
        <div className="w-4 h-4 bg-white border border-slate-200 rounded-[3px]" />
        <span>No Fill</span>
      </button>
    </div>
  );
};

export const NumberFilterMenu = ({
  activeCondition,
  onApplyCondition
}: {
  activeCondition?: ColumnFilterCriteria['condition'];
  onApplyCondition?: (condition: ColumnFilterCriteria['condition'] | undefined) => void;
}) => {
  const [operator, setOperator] = useState<'equals' | 'notEquals' | 'contains' | 'greaterThan' | 'lessThan'>(
    activeCondition?.operator || 'greaterThan'
  );
  const [value, setValue] = useState(activeCondition?.value || '');

  useEffect(() => {
    setOperator(activeCondition?.operator || 'greaterThan');
    setValue(activeCondition?.value || '');
  }, [activeCondition]);

  const PRESETS: { label: string; op: 'equals' | 'notEquals' | 'contains' | 'greaterThan' | 'lessThan' }[] = [
    { label: 'Equals...', op: 'equals' },
    { label: 'Does Not Equal...', op: 'notEquals' },
    { label: 'Contains Text...', op: 'contains' },
    { label: 'Greater Than...', op: 'greaterThan' },
    { label: 'Less Than...', op: 'lessThan' }
  ];

  return (
    <div className="py-2 px-3 w-[230px] max-w-full flex flex-col gap-2">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Condition Rule</div>
      <div className="flex flex-col gap-0.5">
        {PRESETS.map((item) => (
          <button
            key={item.op}
            type="button"
            onClick={() => setOperator(item.op)}
            className={`w-full text-left px-2.5 py-1.5 rounded-md text-[12px] transition-colors ${
              operator === item.op
                ? 'bg-blue-50 text-blue-700 font-semibold'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <Separator />
      <div className="flex flex-col gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && value.trim()) {
              e.preventDefault();
              e.stopPropagation();
              onApplyCondition?.({ operator, value: value.trim() });
            }
          }}
          placeholder="Value or threshold..."
          className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
        />
        <div className="flex items-center justify-end gap-1.5">
          {activeCondition && (
            <button
              type="button"
              onClick={() => onApplyCondition?.(undefined)}
              className="px-2 py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            disabled={!value.trim()}
            onClick={() => onApplyCondition?.({ operator, value: value.trim() })}
            className="px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-[11px] font-semibold transition-colors"
          >
            Apply Rule
          </button>
        </div>
      </div>
    </div>
  );
};
