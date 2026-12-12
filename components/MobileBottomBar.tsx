import React from 'react';
import { Layers, Edit3, SlidersHorizontal, Search } from 'lucide-react';
import { cn } from '../utils';

interface SelectionStatsSummary {
  sum: number;
  count: number;
  average: number;
  hasNumeric: boolean;
}

export type ActiveMobilePanel = 'sheets' | 'editor' | 'tools' | null;

interface MobileBottomBarProps {
  activeSheetName: string;
  activeCell: string | null;
  stats?: SelectionStatsSummary | null;
  hideStatsBar?: boolean;
  hasActiveTable?: boolean;
  activePanel?: ActiveMobilePanel;
  onOpenSheets: () => void;
  onOpenEditor: () => void;
  onOpenTools: () => void;
  onOpenFind: () => void;
  isLiveEditing?: boolean;
  liveEditSource?: 'grid' | 'formulabar' | 'mobile' | null;
  onBlockedWhileEditing?: () => void;
}

/**
 * Mobile Top Navigation Strip (< 768px).
 * Positioned at the top beneath the workspace header so bottom sheets (cell editor & tools drawer)
 * have unobstructed vertical room along the bottom of the screen.
 */
export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  activeSheetName,
  activeCell,
  stats,
  hideStatsBar = false,
  hasActiveTable = false,
  activePanel = null,
  onOpenSheets,
  onOpenEditor,
  onOpenTools,
  onOpenFind,
  isLiveEditing = false,
  liveEditSource = null,
  onBlockedWhileEditing,
}) => {
  const isAllowedDuringMobileEdit = (target: EventTarget | null) => {
    if (!isLiveEditing || liveEditSource !== 'mobile') return false;
    return target instanceof Element && Boolean(target.closest('[data-mobile-edit-switch="true"]'));
  };

  return (
    <div
      data-live-edit-guard="true"
      data-mobile-top-nav="true"
      onMouseDownCapture={(e) => {
        if (isLiveEditing && !isAllowedDuringMobileEdit(e.target)) {
          e.preventDefault();
        }
      }}
      onClickCapture={(e) => {
        if (isLiveEditing && !isAllowedDuringMobileEdit(e.target)) {
          e.stopPropagation();
          e.preventDefault();
          onBlockedWhileEditing?.();
        }
      }}
      className="md:hidden flex flex-col flex-shrink-0 z-40 bg-slate-50/95 border-b border-slate-200"
    >
      <nav
        aria-label="Mobile workspace controls"
        className="h-10 flex items-center justify-between px-2 gap-1"
      >
        <button
          type="button"
          onClick={onOpenSheets}
          aria-pressed={activePanel === 'sheets'}
          className={cn(
            'flex-1 min-w-0 h-8 inline-flex items-center justify-center gap-1.5 rounded-lg px-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer',
            activePanel === 'sheets'
              ? 'bg-blue-600 text-white font-semibold shadow-2xs'
              : 'bg-white border border-slate-200/90 text-slate-700 active:bg-slate-100 font-medium'
          )}
        >
          <Layers size={14} className={activePanel === 'sheets' ? 'text-white shrink-0' : 'text-slate-500 shrink-0'} />
          <span className="text-[11px] truncate">{activeSheetName}</span>
        </button>

        <button
          type="button"
          data-mobile-edit-switch="true"
          onClick={onOpenEditor}
          aria-pressed={activePanel === 'editor'}
          className={cn(
            'flex-1 min-w-0 h-8 inline-flex items-center justify-center gap-1.5 rounded-lg px-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer',
            activePanel === 'editor'
              ? 'bg-blue-600 text-white font-semibold shadow-2xs'
              : 'bg-blue-50 border border-blue-200 text-blue-700 active:bg-blue-100 font-semibold'
          )}
        >
          <Edit3 size={14} className={activePanel === 'editor' ? 'text-white shrink-0' : 'text-blue-600 shrink-0'} />
          <span className="text-[11px] truncate">{activeCell ? `Edit ${activeCell}` : 'Edit'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenTools}
          aria-label="Workspace Tools"
          aria-pressed={activePanel === 'tools'}
          className={cn(
            'h-8 px-2.5 inline-flex items-center justify-center gap-1 rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer shrink-0',
            activePanel === 'tools'
              ? 'bg-blue-600 text-white font-semibold shadow-2xs'
              : hasActiveTable
              ? 'bg-blue-50 border border-blue-200 text-blue-700 active:bg-blue-100 font-semibold'
              : 'bg-white border border-slate-200/90 text-slate-700 active:bg-slate-100 font-medium'
          )}
        >
          <SlidersHorizontal
            size={14}
            className={
              activePanel === 'tools'
                ? 'text-white shrink-0'
                : hasActiveTable
                ? 'text-blue-600 shrink-0'
                : 'text-slate-500 shrink-0'
            }
          />
          <span className="text-[11px]">{hasActiveTable ? 'Table' : 'Tools'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenFind}
          aria-label="Find and replace"
          className="h-8 px-2.5 inline-flex items-center justify-center gap-1 bg-white border border-slate-200/90 text-slate-700 active:bg-slate-100 rounded-lg font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer shrink-0"
        >
          <Search size={14} className="text-slate-500 shrink-0" />
          <span className="text-[11px]">Find</span>
        </button>
      </nav>

      {/* Compact Selection Stats Strip (shown when bottom StatusBar is hidden behind a drawer) */}
      {!hideStatsBar && stats && stats.count > 1 && (
        <div className="px-3 py-1 bg-blue-50/60 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-600 font-mono tabular-nums overflow-x-auto no-scrollbar gap-3">
          <span>
            Count: <strong className="text-slate-900">{stats.count}</strong>
          </span>
          {stats.hasNumeric && (
            <div className="flex items-center gap-3 shrink-0">
              <span>
                Avg:{' '}
                <strong className="text-slate-900">
                  {stats.average.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </strong>
              </span>
              <span>
                Sum:{' '}
                <strong className="text-blue-700">
                  {stats.sum.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </strong>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const MobileTopNav = MobileBottomBar;
export default MobileBottomBar;
