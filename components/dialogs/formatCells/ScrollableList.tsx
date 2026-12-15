import React, { useRef, useEffect } from 'react';
import { cn } from '../../../utils';

export interface ScrollableListItem {
  value: string | number;
  label: React.ReactNode;
  secondary?: React.ReactNode;
  style?: React.CSSProperties;
}

interface ScrollableListProps {
  items: (string | number | ScrollableListItem)[];
  selected: string | number;
  onSelect: (val: any) => void;
  className?: string;
  itemStyle?: (item: any) => React.CSSProperties;
  ariaLabel?: string;
  tabular?: boolean;
}

const ScrollableList: React.FC<ScrollableListProps> = ({
  items,
  selected,
  onSelect,
  className,
  itemStyle,
  ariaLabel,
  tabular = false,
}) => {
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (selectedRef.current) {
      selectedRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [selected]);

  const normalized: ScrollableListItem[] = items.map((item): ScrollableListItem =>
    typeof item === 'string' || typeof item === 'number'
      ? { value: item, label: item }
      : item
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    if (normalized.length === 0) return;
    const currentIdx = normalized.findIndex((it) => it.value === selected);
    let nextIdx = 0;
    if (e.key === 'ArrowDown') nextIdx = currentIdx < normalized.length - 1 ? currentIdx + 1 : 0;
    else if (e.key === 'ArrowUp') nextIdx = currentIdx > 0 ? currentIdx - 1 : normalized.length - 1;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = normalized.length - 1;
    onSelect(normalized[nextIdx].value);
  };

  return (
    <div
      role="listbox"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className={cn(
        'border border-slate-200 bg-white overflow-y-auto flex flex-col select-none rounded-lg scrollbar-thin focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 p-1 gap-0.5',
        tabular && 'tabular-nums',
        className
      )}
    >
      {normalized.map((item, idx) => {
        const isSelected = selected === item.value;
        const customStyle = item.style || (itemStyle ? itemStyle(item.value) : undefined);
        return (
          <button
            type="button"
            role="option"
            aria-selected={isSelected}
            key={`${String(item.value)}-${idx}`}
            ref={isSelected ? selectedRef : null}
            onClick={() => onSelect(item.value)}
            style={customStyle}
            className={cn(
              'w-full px-2.5 py-1.5 text-[12.5px] text-left rounded-md cursor-pointer whitespace-nowrap transition-colors duration-150 flex items-center justify-between gap-2 focus:outline-none',
              isSelected
                ? 'bg-blue-600 text-white font-semibold'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            )}
          >
            <span className="truncate">{item.label}</span>
            {item.secondary && (
              <span className={cn('text-[11px] flex-shrink-0', isSelected ? 'text-blue-100' : 'text-slate-400')}>
                {item.secondary}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default ScrollableList;
