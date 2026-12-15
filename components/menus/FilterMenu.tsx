import React, { useState, useRef, useEffect, useMemo, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownAZ,
  ArrowUpAZ,
  ChevronRight,
  ChevronDown,
  Search,
  FilterX,
  Check,
  Calculator
} from 'lucide-react';
import { cn, useSmartPosition, useOverlayLayer } from '../../utils';
import { ColumnFilterCriteria } from '../../types';
import { DropdownListSkeleton } from '../Skeletons';

const NumberFilterMenu = lazy(() =>
  import('./FilterSubMenus').then((m) => ({ default: m.NumberFilterMenu }))
);

interface FilterMenuProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
  columnIndex?: number;
  columnName?: string;
  columnValues?: string[];
  activeCriteria?: ColumnFilterCriteria;
  onApplyFilter?: (colIdx: number, criteria: ColumnFilterCriteria | null) => void;
  onSortColumn?: (colIdx: number, order: 'asc' | 'desc') => void;
}

const SmartSubMenuContent = ({
  isOpen,
  children,
  parentRef,
  onMouseEnter,
  onMouseLeave
}: {
  isOpen: boolean;
  children?: React.ReactNode;
  parentRef: React.RefObject<HTMLElement | null>;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const position = useSmartPosition(isOpen, parentRef, menuRef, { axis: 'horizontal', gap: -4 });

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && position && (
        <motion.div
          ref={menuRef}
          data-submenu-portal="true"
          initial={{ opacity: 0, x: position.placement === 'left' ? 6 : -6, scale: 0.96 }}
          animate={position.ready ? { opacity: 1, x: 0, scale: 1 } : { opacity: 0 }}
          exit={{ opacity: 0, x: position.placement === 'left' ? 6 : -6, scale: 0.96 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="z-[2020] bg-white border border-slate-200 shadow-xl rounded-lg py-1.5 flex flex-col fixed scrollbar-thin ring-1 ring-black/5 overflow-y-auto"
          style={{
            top: position.top ?? 0,
            left: position.left ?? 0,
            maxHeight: position.maxHeight,
            transformOrigin: position.transformOrigin,
            maxWidth: 'calc(100vw - 16px)',
            width: position.width,
            pointerEvents: position.ready ? 'auto' : 'none',
          }}
          onMouseEnter={onMouseEnter}
          onMouseLeave={onMouseLeave}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <Suspense fallback={<DropdownListSkeleton count={4} />}>{children}</Suspense>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

const FilterMenu: React.FC<FilterMenuProps> = ({
  isOpen,
  onClose,
  triggerRef,
  columnIndex = 0,
  columnName = 'Column',
  columnValues = [],
  activeCriteria,
  onApplyFilter,
  onSortColumn
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const conditionTriggerRef = useRef<HTMLButtonElement>(null);
  const position = useSmartPosition(isOpen, triggerRef, menuRef, { fixedWidth: 300, gap: 4 });

  const [isCompactViewport, setIsCompactViewport] = useState(false);
  const [showConditionSub, setShowConditionSub] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [selectedSet, setSelectedSet] = useState<Set<string>>(() => new Set(columnValues));
  const [condition, setCondition] = useState<ColumnFilterCriteria['condition'] | undefined>(
    activeCriteria?.condition
  );

  const wasOpenRef = useRef(false);
  const subTimerRef = useRef<number | null>(null);

  const clearSubTimer = () => {
    if (subTimerRef.current !== null) {
      window.clearTimeout(subTimerRef.current);
      subTimerRef.current = null;
    }
  };

  const openConditionSub = () => {
    clearSubTimer();
    setShowConditionSub(true);
  };

  const scheduleCloseConditionSub = () => {
    clearSubTimer();
    subTimerRef.current = window.setTimeout(() => {
      setShowConditionSub(false);
    }, 150);
  };

  useEffect(() => {
    const updateViewport = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setIsCompactViewport(window.innerWidth < 768 || coarse);
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => {
      clearSubTimer();
      window.removeEventListener('resize', updateViewport);
    };
  }, []);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSearchText('');
      setShowConditionSub(false);
      setCondition(activeCriteria?.condition);
      if (activeCriteria?.selectedValues) {
        setSelectedSet(new Set(activeCriteria.selectedValues));
      } else {
        setSelectedSet(new Set(columnValues));
      }
    } else if (!isOpen && wasOpenRef.current) {
      clearSubTimer();
      setShowConditionSub(false);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, columnValues, activeCriteria]);

  useOverlayLayer({
    isOpen,
    onClose,
    containerRef: menuRef,
    trapFocus: false,
    restoreFocus: false,
  });

  useOverlayLayer({
    isOpen: Boolean(isOpen && showConditionSub && !isCompactViewport),
    onClose: () => {
      clearSubTimer();
      setShowConditionSub(false);
    },
    trapFocus: false,
    restoreFocus: false,
  });

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        !target.closest('[data-submenu-portal="true"]')
      ) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen, onClose, triggerRef]);

  const filteredValues = useMemo(() => {
    if (!searchText.trim()) return columnValues;
    const q = searchText.trim().toLowerCase();
    return columnValues.filter((v) => v.toLowerCase().includes(q));
  }, [columnValues, searchText]);

  const allSelected =
    columnValues.length > 0 && columnValues.every((v) => selectedSet.has(v));
  const hasActiveFilter = Boolean(
    activeCriteria && (activeCriteria.selectedValues !== null || activeCriteria.condition)
  );

  const toggleAll = () => {
    if (allSelected) {
      setSelectedSet(new Set());
    } else {
      setSelectedSet(new Set(columnValues));
    }
  };

  const toggleValue = (val: string) => {
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return next;
    });
  };

  const handleApply = () => {
    const selectedArr = allSelected ? null : Array.from(selectedSet);
    if (selectedArr === null && !condition) {
      onApplyFilter?.(columnIndex, null);
    } else {
      onApplyFilter?.(columnIndex, { selectedValues: selectedArr, condition });
    }
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && position && (
        <motion.div
          ref={menuRef}
          role="dialog"
          aria-label={`Filter and sort ${columnName}`}
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          initial={{ opacity: 0, y: position.placement === 'top' ? 6 : -6, scale: 0.96 }}
          animate={position.ready ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0 }}
          exit={{ opacity: 0, y: position.placement === 'top' ? 6 : -6, scale: 0.96 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="fixed z-[2005] bg-white border border-slate-200 shadow-2xl rounded-xl flex flex-col font-sans text-slate-800 overflow-hidden ring-1 ring-slate-900/5"
          style={{
            top: position.top ?? 0,
            left: position.left ?? 0,
            width: position.width ?? 300,
            maxWidth: 'calc(100vw - 16px)',
            maxHeight: position.maxHeight,
            transformOrigin: position.transformOrigin,
            pointerEvents: position.ready ? 'auto' : 'none',
          }}
        >
      {/* Sort & Filter Actions */}
      <div className="py-1.5 flex-shrink-0 border-b border-slate-100">
        <button
          type="button"
          onClick={() => {
            onSortColumn?.(columnIndex, 'asc');
            onClose();
          }}
          className="flex items-center w-full px-3.5 py-2 text-[13px] text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors gap-2.5"
        >
          <ArrowDownAZ size={15} className="text-slate-500" />
          <span>Sort A → Z / Smallest First</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSortColumn?.(columnIndex, 'desc');
            onClose();
          }}
          className="flex items-center w-full px-3.5 py-2 text-[13px] text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors gap-2.5"
        >
          <ArrowUpAZ size={15} className="text-slate-500" />
          <span>Sort Z → A / Largest First</span>
        </button>

        <div className="h-[1px] bg-slate-100 my-1 mx-3" />

        <button
          type="button"
          disabled={!hasActiveFilter}
          onClick={() => {
            onApplyFilter?.(columnIndex, null);
            onClose();
          }}
          className={cn(
            'flex items-center w-full px-3.5 py-2 text-[13px] gap-2.5 transition-colors',
            hasActiveFilter
              ? 'text-slate-700 hover:bg-rose-50 hover:text-rose-700'
              : 'text-slate-400 cursor-not-allowed opacity-60'
          )}
        >
          <FilterX size={15} className={hasActiveFilter ? 'text-rose-500' : 'text-slate-400'} />
          <span className="truncate">Clear Filter from "{columnName}"</span>
        </button>

        <div
          className="relative"
          onMouseEnter={() => {
            if (!isCompactViewport) openConditionSub();
          }}
          onMouseLeave={() => {
            if (!isCompactViewport) scheduleCloseConditionSub();
          }}
        >
          <button
            ref={conditionTriggerRef}
            type="button"
            onClick={() => {
              clearSubTimer();
              setShowConditionSub((prev) => !prev);
            }}
            className={cn(
              'flex items-center justify-between w-full px-3.5 py-2 text-[13px] transition-colors gap-2.5',
              showConditionSub || condition
                ? 'bg-blue-50 text-blue-700 font-medium'
                : 'text-slate-700 hover:bg-slate-50'
            )}
          >
            <span className="flex items-center gap-2.5">
              <Calculator size={15} className="text-blue-600" />
              <span>Condition Filter{condition ? ' (Active)' : ''}</span>
            </span>
            {isCompactViewport ? (
              <ChevronDown size={13} className={cn('transition-transform', showConditionSub && 'rotate-180')} />
            ) : (
              <ChevronRight size={13} />
            )}
          </button>

          <AnimatePresence initial={false}>
            {showConditionSub && isCompactViewport && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="mx-3 mb-2 rounded-lg border border-slate-200 bg-slate-50/70 overflow-hidden"
              >
                <Suspense fallback={<DropdownListSkeleton count={4} />}>
                  <NumberFilterMenu
                    activeCondition={condition}
                    onApplyCondition={(nextCond) => {
                      setCondition(nextCond);
                      setShowConditionSub(false);
                    }}
                  />
                </Suspense>
              </motion.div>
            )}
          </AnimatePresence>

          {!isCompactViewport && (
            <SmartSubMenuContent
              isOpen={Boolean(isOpen && showConditionSub)}
              parentRef={conditionTriggerRef}
              onMouseEnter={clearSubTimer}
              onMouseLeave={scheduleCloseConditionSub}
            >
              <NumberFilterMenu
                activeCondition={condition}
                onApplyCondition={(nextCond) => {
                  setCondition(nextCond);
                  setShowConditionSub(false);
                }}
              />
            </SmartSubMenuContent>
          )}
        </div>
      </div>

      {/* Value Search + Checkboxes */}
      <div className="px-3.5 py-2.5 flex flex-col gap-2.5 flex-1 min-h-0 bg-slate-50/50">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search values..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="w-full border border-slate-200 rounded-lg py-1.5 pl-8 pr-3 text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none placeholder:text-slate-400 bg-white"
          />
        </div>

        <div className="flex-1 overflow-y-auto min-h-[120px] max-h-[210px] border border-slate-200 rounded-lg bg-white p-1 scrollbar-thin">
          <button
            type="button"
            onClick={toggleAll}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-blue-50 rounded-md transition-colors text-left"
          >
            <div
              className={cn(
                'w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors',
                allSelected ? 'bg-blue-600 border-blue-600' : 'bg-white border-slate-300'
              )}
            >
              {allSelected && <Check size={10} className="text-white stroke-[3.5]" />}
            </div>
            <span className="text-xs font-bold text-slate-800">(Select All)</span>
          </button>

          {filteredValues.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-slate-400">No matching values</div>
          ) : (
            filteredValues.map((val) => {
              const checked = selectedSet.has(val);
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => toggleValue(val)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-blue-50 rounded-md transition-colors text-left"
                >
                  <div
                    className={cn(
                      'w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors',
                      checked ? 'bg-blue-600 border-blue-600' : 'bg-white border-slate-300'
                    )}
                  >
                    {checked && <Check size={10} className="text-white stroke-[3.5]" />}
                  </div>
                  <span className="text-xs text-slate-700 truncate">{val}</span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end px-3.5 py-2.5 border-t border-slate-100 bg-white gap-2 flex-shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleApply}
          className="px-5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors"
        >
          OK
        </button>
      </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default FilterMenu;