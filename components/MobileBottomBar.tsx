import React from 'react';
import { Layers, Edit3, SlidersHorizontal, Search, FunctionSquare } from 'lucide-react';
import { cn } from '../utils';

interface SelectionStatsSummary {
  sum: number;
  count: number;
  average: number;
  hasNumeric: boolean;
}

export type ActiveMobilePanel = 'sheets' | 'editor' | 'fx' | 'tools' | null;

interface MobileBottomBarProps {
  activeSheetName: string;
  activeCell: string | null;
  stats?: SelectionStatsSummary | null;
  hasActiveTable?: boolean;
  activePanel?: ActiveMobilePanel;
  onOpenSheets: () => void;
  onOpenEditor: () => void;
  onOpenFunctions?: () => void;
  onOpenTools: () => void;
  onOpenFind: () => void;
  isLiveEditing?: boolean;
  onBlockedWhileEditing?: () => void;
}

export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  activeSheetName,
  activeCell,
  stats,
  hasActiveTable = false,
  activePanel = null,
  onOpenSheets,
  onOpenEditor,
  onOpenFunctions,
  onOpenTools,
  onOpenFind,
  isLiveEditing = false,
  onBlockedWhileEditing,
}) => {
  return (
    <div
      data-live-edit-guard="true"
      onMouseDownCapture={(e) => {
        if (isLiveEditing) {
          e.preventDefault();
        }
      }}
      onClickCapture={(e) => {
        if (isLiveEditing) {
          e.stopPropagation();
          e.preventDefault();
          onBlockedWhileEditing?.();
        }
      }}
      className="md:hidden flex flex-col flex-shrink-0 z-40 bg-white border-t border-slate-200 pb-safe"
    >
      {/* Compact Selection Stats Strip (parity with Desktop StatusBar) */}
      {stats && stats.count > 1 && (
        <div className="px-3 py-1 bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between text-[11px] text-slate-600 font-mono tabular-nums overflow-x-auto no-scrollbar gap-3">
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

      <nav
        aria-label="Mobile workspace controls"
        className="h-12 flex items-center justify-around px-1.5 gap-0.5"
      >
        <button
          type="button"
          onClick={onOpenSheets}
          aria-pressed={activePanel === 'sheets'}
          className={cn(
            'flex-1 min-h-[42px] flex flex-col items-center justify-center gap-0.5 rounded-lg px-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
            activePanel === 'sheets'
              ? 'bg-blue-50 text-blue-700 font-semibold'
              : 'text-slate-600 active:bg-slate-100 font-medium'
          )}
        >
          <Layers size={16} className={activePanel === 'sheets' ? 'text-blue-600' : 'text-slate-500'} />
          <span className="text-[10px] truncate max-w-[64px]">{activeSheetName}</span>
        </button>

        <button
          type="button"
          onClick={onOpenEditor}
          aria-pressed={activePanel === 'editor'}
          className={cn(
            'flex-1 min-h-[42px] flex flex-col items-center justify-center gap-0.5 rounded-lg px-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
            activePanel === 'editor'
              ? 'bg-blue-50 text-blue-700 font-semibold'
              : 'text-blue-700 active:bg-blue-50/70 font-semibold'
          )}
        >
          <Edit3 size={16} className="text-blue-600" />
          <span className="text-[10px] truncate max-w-[68px]">{activeCell ? `Edit ${activeCell}` : 'Edit'}</span>
        </button>

        {onOpenFunctions && (
          <button
            type="button"
            onClick={onOpenFunctions}
            aria-label="Insert formula or function"
            aria-pressed={activePanel === 'fx'}
            className={cn(
              'flex-1 min-h-[42px] flex flex-col items-center justify-center gap-0.5 rounded-lg px-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
              activePanel === 'fx'
                ? 'bg-blue-50 text-blue-700 font-semibold'
                : 'text-blue-700 active:bg-blue-50/70 font-semibold'
            )}
          >
            <FunctionSquare size={16} className="text-blue-600" />
            <span className="text-[10px]">fx</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenTools}
          aria-label="Workspace Tools"
          aria-pressed={activePanel === 'tools'}
          className={cn(
            'flex-1 min-h-[42px] flex flex-col items-center justify-center gap-0.5 rounded-lg px-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
            activePanel === 'tools'
              ? 'bg-blue-50 text-blue-700 font-semibold'
              : hasActiveTable
              ? 'text-blue-700 active:bg-slate-100 font-semibold'
              : 'text-slate-600 active:bg-slate-100 font-medium'
          )}
        >
          <SlidersHorizontal
            size={16}
            className={activePanel === 'tools' || hasActiveTable ? 'text-blue-600' : 'text-slate-500'}
          />
          <span className="text-[10px]">{hasActiveTable ? 'Table' : 'Tools'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenFind}
          className="flex-1 min-h-[42px] flex flex-col items-center justify-center gap-0.5 text-slate-600 active:bg-slate-100 rounded-lg px-1 font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Search size={16} className="text-slate-500" />
          <span className="text-[10px]">Find</span>
        </button>
      </nav>
    </div>
  );
};

export default MobileBottomBar;
