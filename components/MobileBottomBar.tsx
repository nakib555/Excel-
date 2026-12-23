import React from 'react';
import { Layers, Edit3, SlidersHorizontal, Search } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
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

  const showStatsStrip = !hideStatsBar && Boolean(stats && stats.count > 1);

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
      className="md:hidden flex flex-col flex-shrink-0 z-40 bg-[var(--lt-bg-subtle)] border-b border-[var(--lt-border)]"
    >
      <nav
        aria-label="Mobile workspace controls"
        className="h-11 flex items-center justify-between px-2 gap-1.5"
      >
        <button
          type="button"
          onClick={onOpenSheets}
          aria-pressed={activePanel === 'sheets'}
          className={cn(
            'flex-1 min-w-0 h-8 inline-flex items-center justify-center gap-1.5 rounded-lg px-2 transition-all duration-150 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lt-mobile-accent)] cursor-pointer',
            activePanel === 'sheets'
              ? 'bg-[var(--lt-mobile-accent)] text-[var(--lt-accent-cta-text)] font-semibold shadow-2xs'
              : 'bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] text-[var(--lt-text-primary)] active:bg-[var(--lt-bg-hover)] font-medium'
          )}
        >
          <Layers size={14} className={activePanel === 'sheets' ? 'text-[var(--lt-accent-cta-text)] shrink-0' : 'text-[var(--lt-mobile-accent)] shrink-0'} />
          <span className="text-[11px] truncate">{activeSheetName}</span>
        </button>

        <button
          type="button"
          data-mobile-edit-switch="true"
          onClick={onOpenEditor}
          aria-pressed={activePanel === 'editor'}
          className={cn(
            'flex-1 min-w-0 h-8 inline-flex items-center justify-center gap-1.5 rounded-lg px-2 transition-all duration-150 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lt-mobile-accent)] cursor-pointer',
            activePanel === 'editor'
              ? 'bg-[var(--lt-mobile-accent)] text-[var(--lt-accent-cta-text)] font-semibold shadow-2xs'
              : 'bg-[var(--lt-mobile-accent-soft)] border border-[var(--lt-mobile-accent)]/40 text-[var(--lt-mobile-accent-text)] hover:opacity-90 font-semibold'
          )}
        >
          <Edit3 size={14} className={activePanel === 'editor' ? 'text-[var(--lt-accent-cta-text)] shrink-0' : 'text-[var(--lt-mobile-accent)] shrink-0'} />
          <span className="text-[11px] truncate">{activeCell ? `Edit ${activeCell}` : 'Edit'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenTools}
          aria-label={hasActiveTable ? 'Table workspace tools' : 'Ribbon workspace tools'}
          aria-pressed={activePanel === 'tools'}
          className={cn(
            'h-8 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg transition-all duration-150 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lt-mobile-accent)] cursor-pointer shrink-0',
            activePanel === 'tools'
              ? 'bg-[var(--lt-mobile-accent)] text-[var(--lt-accent-cta-text)] font-semibold shadow-2xs'
              : hasActiveTable
              ? 'bg-[var(--lt-mobile-accent-soft)] border border-[var(--lt-mobile-accent)]/40 text-[var(--lt-mobile-accent-text)] font-semibold'
              : 'bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] text-[var(--lt-text-primary)] active:bg-[var(--lt-bg-hover)] font-medium'
          )}
        >
          <SlidersHorizontal
            size={14}
            className={
              activePanel === 'tools'
                ? 'text-[var(--lt-accent-cta-text)] shrink-0'
                : hasActiveTable
                ? 'text-[var(--lt-mobile-accent)] shrink-0'
                : 'text-[var(--lt-text-secondary)] shrink-0'
            }
          />
          <span className="text-[11px]">{hasActiveTable ? 'Table' : 'Ribbon'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenFind}
          aria-label="Find and replace"
          className="h-8 px-2.5 inline-flex items-center justify-center gap-1 bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] text-[var(--lt-text-primary)] active:bg-[var(--lt-bg-hover)] active:scale-[0.98] rounded-lg font-medium transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lt-mobile-accent)] cursor-pointer shrink-0"
        >
          <Search size={14} className="text-[var(--lt-text-muted)] shrink-0" />
          <span className="text-[11px]">Find</span>
        </button>
      </nav>

      {/* Compact Selection Stats Strip (shown when bottom StatusBar is hidden behind a drawer) */}
      <AnimatePresence initial={false}>
        {showStatsStrip && stats && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="px-3 py-1 bg-[var(--lt-mobile-accent-soft)] border-t border-[var(--lt-border)] flex items-center justify-between text-[11px] text-[var(--lt-text-secondary)] font-mono tabular-nums overflow-x-auto no-scrollbar gap-3">
              <span>
                Count: <strong className="text-[var(--lt-text-primary)]">{stats.count}</strong>
              </span>
              {stats.hasNumeric && (
                <div className="flex items-center gap-3 shrink-0">
                  <span>
                    Avg:{' '}
                    <strong className="text-[var(--lt-text-primary)]">
                      {stats.average.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </strong>
                  </span>
                  <span>
                    Sum:{' '}
                    <strong className="text-[var(--lt-mobile-accent-text)]">
                      {stats.sum.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const MobileTopNav = MobileBottomBar;
export default MobileBottomBar;
