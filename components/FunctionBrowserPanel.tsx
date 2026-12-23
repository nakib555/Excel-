import React, { useMemo, useState, memo } from 'react';
import { motion } from 'framer-motion';
import {
  Search,
  Calculator,
  Type,
  Calendar,
  Binary,
  Database,
  BarChart3,
  Clock,
  Sparkles,
  FunctionSquare,
  DollarSign,
  Compass,
  Info,
  Table2,
  type LucideIcon
} from 'lucide-react';
import { cn } from '../utils';
import { FUNCTION_DEFINITIONS, FUNCTION_NAMES, FunctionDefinition } from '../app/constants/functionDefinitions';

export type FunctionBrowserCategory =
  | 'Popular'
  | 'All'
  | 'Math'
  | 'Statistical'
  | 'Text'
  | 'Logical'
  | 'Date'
  | 'Lookup'
  | 'Financial'
  | 'Engineering'
  | 'Database'
  | 'Information';

const POPULAR_FN_NAMES = [
  'SUM',
  'AVERAGE',
  'COUNT',
  'COUNTA',
  'IF',
  'SUMIF',
  'SUMIFS',
  'COUNTIF',
  'MAX',
  'MIN',
  'VLOOKUP',
  'XLOOKUP',
  'ROUND',
  'CONCAT',
  'TEXTJOIN',
  'IFERROR',
  'PMT',
  'TODAY',
];

const CATEGORIES: { id: FunctionBrowserCategory; label: string; icon: LucideIcon }[] = [
  { id: 'Popular', label: 'Popular', icon: Clock },
  { id: 'All', label: 'All', icon: Sparkles },
  { id: 'Math', label: 'Math', icon: Calculator },
  { id: 'Statistical', label: 'Stats', icon: BarChart3 },
  { id: 'Logical', label: 'Logical', icon: Binary },
  { id: 'Text', label: 'Text', icon: Type },
  { id: 'Date', label: 'Date', icon: Calendar },
  { id: 'Lookup', label: 'Lookup', icon: Database },
  { id: 'Financial', label: 'Finance', icon: DollarSign },
  { id: 'Engineering', label: 'Eng', icon: Compass },
  { id: 'Database', label: 'DB', icon: Table2 },
  { id: 'Information', label: 'Info', icon: Info },
];

interface FunctionBrowserPanelProps {
  onSelectFunction: (fnName: string) => void;
  layout?: 'split' | 'stacked';
  maxHeightClass?: string;
  searchPlaceholder?: string;
  autoFocusSearch?: boolean;
  className?: string;
}

export const FunctionBrowserPanel: React.FC<FunctionBrowserPanelProps> = memo(({
  onSelectFunction,
  layout = 'split',
  maxHeightClass = 'max-h-[260px]',
  searchPlaceholder = `Search ${FUNCTION_NAMES.length}+ Lattice functions (SUM, XLOOKUP, TRIMRANGE, FORECAST.ETS...)`,
  autoFocusSearch = false,
  className,
}) => {
  const [category, setCategory] = useState<FunctionBrowserCategory>('Popular');
  const [search, setSearch] = useState('');
  const [hoveredFn, setHoveredFn] = useState<FunctionDefinition | null>(null);

  const allDefinitions = useMemo(() => Object.values(FUNCTION_DEFINITIONS), []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q) {
      return allDefinitions
        .filter(
          (fn) =>
            fn.name.toLowerCase().includes(q) ||
            fn.description.toLowerCase().includes(q) ||
            fn.category.toLowerCase().includes(q)
        )
        .sort((a, b) => {
          const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
          const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
          if (aStarts !== bStarts) return aStarts - bStarts;
          return a.name.localeCompare(b.name);
        });
    }

    if (category === 'Popular') {
      return POPULAR_FN_NAMES.map((name) => FUNCTION_DEFINITIONS[name]).filter(Boolean);
    }
    if (category === 'All') {
      return [...allDefinitions].sort((a, b) => a.name.localeCompare(b.name));
    }
    return allDefinitions
      .filter((fn) => fn.category === category)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allDefinitions, category, search]);

  const activePreview = hoveredFn || filtered[0] || FUNCTION_DEFINITIONS.SUM;

  return (
    <div
      className={cn(
        'flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden',
        className
      )}
    >
      {/* Search Bar */}
      <div className="px-2.5 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2 flex-shrink-0">
        <div className="relative flex-1">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            aria-label="Search functions"
            placeholder={searchPlaceholder}
            value={search}
            autoFocus={autoFocusSearch}
            onChange={(e) => setSearch(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/15 transition-all"
          />
        </div>
        <span className="text-[11px] font-medium text-slate-500 tabular-nums whitespace-nowrap hidden sm:inline">
          {filtered.length} {filtered.length === 1 ? 'fn' : 'fns'}
        </span>
      </div>

      {layout === 'stacked' ? (
        /* Mobile / Compact Stacked Layout */
        <>
          <div className="flex items-center gap-1 px-2 py-1.5 bg-slate-50 border-b border-slate-200 overflow-x-auto no-scrollbar flex-shrink-0">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isActive = !search && category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearch('');
                    setCategory(cat.id);
                  }}
                  className={cn(
                    'relative min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                    isActive
                      ? 'text-white'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="fnBrowserCategoryMobile"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-0 bg-blue-600 rounded-lg shadow-xs"
                    />
                  )}
                  <Icon size={12} className="relative z-10" />
                  <span className="relative z-10">{cat.label}</span>
                </button>
              );
            })}
          </div>

          <div className={cn('overflow-y-auto scrollbar-thin divide-y divide-slate-100', maxHeightClass)}>
            <motion.div
              key={`${category}-${search ? 'q' : 'cat'}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="divide-y divide-slate-100"
            >
              {filtered.length > 0 ? (
                filtered.map((fn) => (
                  <button
                    key={fn.name}
                    type="button"
                    aria-label={`${fn.name} — ${fn.description}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectFunction(fn.name);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-blue-50/80 active:bg-blue-100/70 transition-colors flex items-start justify-between gap-3 cursor-pointer group focus-visible:outline-none focus-visible:bg-blue-50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="w-5 h-5 rounded bg-blue-50 text-blue-700 font-serif italic font-bold text-[10px] flex items-center justify-center flex-shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors"
                        >
                          fx
                        </span>
                        <span className="font-mono font-bold text-xs text-slate-900 group-hover:text-blue-700">
                          {fn.name}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400 truncate">
                          ({fn.params.join(', ')})
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-1 pl-7">
                        {fn.description}
                      </p>
                    </div>
                    <span className="text-[10px] font-medium text-slate-400 flex-shrink-0 pt-0.5">
                      {fn.category}
                    </span>
                  </button>
                ))
              ) : (
                <div className="p-6 text-center text-xs text-slate-400">
                  No matching functions for "{search}".
                </div>
              )}
            </motion.div>
          </div>
        </>
      ) : (
        /* Desktop / Tablet Split Layout */
        <div className={cn('flex flex-1 min-h-0', maxHeightClass)}>
          {/* Categories Column */}
          <div className="w-[116px] sm:w-[128px] bg-slate-50/80 border-r border-slate-200 flex flex-col overflow-y-auto scrollbar-thin flex-shrink-0 py-1">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isActive = !search && category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearch('');
                    setCategory(cat.id);
                  }}
                  className={cn(
                    'relative px-2.5 py-2 text-[11px] font-medium text-left flex items-center gap-2 transition-colors cursor-pointer',
                    isActive
                      ? 'text-blue-700 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="fnBrowserCategoryDesktop"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-0 bg-white border-r-2 border-r-blue-600"
                    />
                  )}
                  <Icon size={12} className={cn('relative z-10', isActive ? 'text-blue-600' : 'text-slate-400')} />
                  <span className="relative z-10 truncate">{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Functions List */}
          <div className="flex-1 flex flex-col min-w-0 bg-white">
            <div className="flex-1 overflow-y-auto scrollbar-thin p-1.5 space-y-0.5">
              {filtered.length > 0 ? (
                filtered.map((fn) => (
                  <button
                    key={fn.name}
                    type="button"
                    aria-label={`${fn.name} — ${fn.description}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setHoveredFn(fn)}
                    onFocus={() => setHoveredFn(fn)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectFunction(fn.name);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-blue-50 text-slate-800 hover:text-blue-800 transition-colors flex items-center justify-between gap-2 cursor-pointer group"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FunctionSquare
                        size={12}
                        className="text-slate-300 group-hover:text-blue-600 flex-shrink-0 transition-colors"
                      />
                      <span className="font-mono font-semibold text-xs text-slate-900 group-hover:text-blue-700">
                        {fn.name}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 truncate">
                        ({fn.params.join(', ')})
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 flex-shrink-0 hidden sm:inline">
                      {fn.category}
                    </span>
                  </button>
                ))
              ) : (
                <div className="p-6 text-center text-xs text-slate-400">
                  No matching functions found.
                </div>
              )}
            </div>

            {/* Active Function Syntax & Description Footer */}
            {activePreview && (
              <motion.div
                key={activePreview.name}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.12 }}
                className="px-3 py-2 border-t border-slate-100 bg-slate-50/70 flex-shrink-0"
              >
                <div className="font-mono text-[11px] font-semibold text-blue-700 truncate">
                  {activePreview.syntax}
                </div>
                <div className="text-[11px] text-slate-600 line-clamp-1 mt-0.5">
                  {activePreview.description}
                </div>
              </motion.div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

FunctionBrowserPanel.displayName = 'FunctionBrowserPanel';
export default FunctionBrowserPanel;
