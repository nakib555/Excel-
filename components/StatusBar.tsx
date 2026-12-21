import React, { memo } from 'react';
import {
  Grid3X3,
  Minus,
  Plus,
  Scaling,
  Undo2,
  Redo2,
  Calculator,
  Keyboard
} from 'lucide-react';
import { Tooltip } from './shared';
import { cn, formatZoomPercent, stepZoom, clampZoom, ZOOM_MIN_PCT, ZOOM_MAX_PCT, ZOOM_STEP_PCT } from '../utils';

interface StatusBarProps {
  selectionCount: number;
  activeSelectionRef?: string;
  stats: {
    sum: number;
    count: number;
    numericCount?: number;
    average: number;
    min?: number;
    max?: number;
    hasNumeric: boolean;
  } | null;
  zoom: number;
  onZoomChange: (value: number) => void;
  showGridlines?: boolean;
  onToggleGridlines?: () => void;
  onToggleMobileResize?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onOpenShortcuts?: () => void;
  onRecalculate?: () => void;
  isLiveEditing?: boolean;
  onBlockedWhileEditing?: () => void;
}

const StatusBar: React.FC<StatusBarProps> = ({
  selectionCount,
  activeSelectionRef,
  stats,
  zoom,
  onZoomChange,
  showGridlines = true,
  onToggleGridlines,
  onToggleMobileResize,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onOpenShortcuts,
  onRecalculate,
  isLiveEditing = false,
  onBlockedWhileEditing
}) => {
  const displayZoom = formatZoomPercent(zoom);
  const handleZoomIn = () => onZoomChange(stepZoom(zoom, ZOOM_STEP_PCT));
  const handleZoomOut = () => onZoomChange(stepZoom(zoom, -ZOOM_STEP_PCT));
  const sliderPct = Math.max(0, Math.min(100, ((displayZoom - ZOOM_MIN_PCT) / (ZOOM_MAX_PCT - ZOOM_MIN_PCT)) * 100));

  return (
    <footer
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
      className="flex h-8 bg-[var(--lt-bg-surface)] text-[var(--lt-text-secondary)] border-t border-[var(--lt-border)] items-center justify-between px-2.5 md:px-4 text-[11px] select-none z-50 pb-safe"
    >
      {/* Left: Desktop/Tablet Undo/Redo, Gridlines & Shortcuts */}
      <div className="hidden md:flex items-center gap-3 overflow-hidden">
        <div className="flex items-center gap-0.5">
          <Tooltip content="Undo (Ctrl+Z)" side="top">
            <button
              type="button"
              aria-label="Undo"
              onClick={() => onUndo?.()}
              disabled={!canUndo}
              className="w-6 h-6 flex items-center justify-center rounded text-[var(--lt-text-muted)] hover:text-[var(--lt-accent-text)] hover:bg-[var(--lt-bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <Undo2 size={13} />
            </button>
          </Tooltip>
          <Tooltip content="Redo (Ctrl+Y)" side="top">
            <button
              type="button"
              aria-label="Redo"
              onClick={() => onRedo?.()}
              disabled={!canRedo}
              className="w-6 h-6 flex items-center justify-center rounded text-[var(--lt-text-muted)] hover:text-[var(--lt-accent-text)] hover:bg-[var(--lt-bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <Redo2 size={13} />
            </button>
          </Tooltip>
        </div>

        <div className="w-px h-3.5 bg-[var(--lt-border)]" />

        <Tooltip content="Toggle Gridlines" side="top">
          <button
            type="button"
            onClick={onToggleGridlines}
            className={cn(
              'flex items-center gap-1.5 px-2 py-0.5 rounded transition-colors',
              showGridlines ? 'text-[var(--lt-accent-text)] bg-[var(--lt-accent-soft)] font-medium' : 'text-[var(--lt-text-muted)] hover:bg-[var(--lt-bg-hover)]'
            )}
          >
            <Grid3X3 size={12} />
            <span>Gridlines</span>
          </button>
        </Tooltip>

        <Tooltip content="Keyboard Shortcuts (Ctrl+/)" side="top">
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="flex items-center gap-1.5 px-2 py-0.5 rounded text-[var(--lt-text-muted)] hover:text-[var(--lt-accent-text)] hover:bg-[var(--lt-bg-hover)] transition-colors"
          >
            <Keyboard size={12} />
            <span>Shortcuts</span>
          </button>
        </Tooltip>

        {onRecalculate && (
          <Tooltip content="Calculate Now (F9)" side="top">
            <button
              type="button"
              onClick={onRecalculate}
              className="flex items-center gap-1.5 px-2 py-0.5 rounded text-[var(--lt-text-muted)] hover:text-[var(--lt-accent-text)] hover:bg-[var(--lt-bg-hover)] transition-colors"
            >
              <Calculator size={12} />
              <span>Calculate</span>
            </button>
          </Tooltip>
        )}
      </div>

      {/* Left (Mobile): Selection ref + summary stats */}
      <div className="flex md:hidden items-center gap-2 min-w-0 overflow-x-auto no-scrollbar text-[11px] font-mono tabular-nums">
        <span className="font-semibold text-[var(--lt-text-primary)] shrink-0">
          {activeSelectionRef || 'Ready'}
        </span>
        {stats && selectionCount > 1 && (
          <>
            <span className="text-[var(--lt-text-muted)] shrink-0">·</span>
            <span className="text-[var(--lt-text-muted)] shrink-0">
              Cnt <strong className="text-[var(--lt-text-primary)]">{stats.count}</strong>
            </span>
            {stats.hasNumeric && (
              <>
                <span className="text-[var(--lt-text-muted)] shrink-0">
                  Avg <strong className="text-[var(--lt-text-primary)]">{stats.average.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong>
                </span>
                <span className="text-[var(--lt-text-muted)] shrink-0">
                  Sum <strong className="text-[var(--lt-mobile-accent-text)]">{stats.sum.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong>
                </span>
              </>
            )}
          </>
        )}
      </div>

      {/* Right: Desktop/Tablet Selection Summary + Mobile/Tablet Resize + Zoom Controls */}
      <div className="flex items-center gap-2 md:gap-4 shrink-0">
        {stats && (
          <div className="hidden md:flex items-center gap-2 text-[var(--lt-text-secondary)] font-mono tabular-nums text-[11px]">
            {stats.hasNumeric && (
              <>
                <span>
                  <span className="text-[var(--lt-text-muted)] font-sans uppercase text-[10px] mr-1">Avg</span>
                  <span className="font-semibold text-[var(--lt-text-primary)]">{stats.average.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                </span>
                <span className="text-[var(--lt-border-strong)]">·</span>
              </>
            )}
            <span>
              <span className="text-[var(--lt-text-muted)] font-sans uppercase text-[10px] mr-1">Count</span>
              <span className="font-semibold text-[var(--lt-text-primary)]">{stats.count}</span>
            </span>
            {stats.hasNumeric && (
              <>
                {typeof stats.min === 'number' && (
                  <>
                    <span className="text-[var(--lt-border-strong)]">·</span>
                    <span className="hidden lg:inline">
                      <span className="text-[var(--lt-text-muted)] font-sans uppercase text-[10px] mr-1">Min</span>
                      <span className="font-semibold text-[var(--lt-text-primary)]">{stats.min.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                    </span>
                  </>
                )}
                {typeof stats.max === 'number' && (
                  <>
                    <span className="hidden lg:inline text-[var(--lt-border-strong)]">·</span>
                    <span className="hidden lg:inline">
                      <span className="text-[var(--lt-text-muted)] font-sans uppercase text-[10px] mr-1">Max</span>
                      <span className="font-semibold text-[var(--lt-text-primary)]">{stats.max.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                    </span>
                  </>
                )}
                <span className="text-[var(--lt-border-strong)]">·</span>
                <span>
                  <span className="text-[var(--lt-text-muted)] font-sans uppercase text-[10px] mr-1">Sum</span>
                  <span className="font-semibold text-[var(--lt-accent-text)]">{stats.sum.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                </span>
              </>
            )}
          </div>
        )}

        <div className="flex items-center gap-1 md:hidden">
          <button
            type="button"
            aria-label="Toggle gridlines"
            onClick={onToggleGridlines}
            className={cn(
              'p-1 rounded transition-colors cursor-pointer',
              showGridlines ? 'text-[var(--lt-mobile-accent-text)] bg-[var(--lt-mobile-accent-soft)]' : 'text-[var(--lt-text-muted)] hover:bg-[var(--lt-bg-hover)]'
            )}
          >
            <Grid3X3 size={13} />
          </button>
        </div>

        <div className="lg:hidden flex items-center border-l border-[var(--lt-border)] pl-2 md:pl-3">
          <Tooltip content="Resize Cell" side="top">
            <button
              type="button"
              aria-label="Resize active cell"
              onClick={onToggleMobileResize}
              className="p-1 text-[var(--lt-mobile-accent)] hover:bg-[var(--lt-mobile-accent-soft)] md:text-[var(--lt-accent)] md:hover:bg-[var(--lt-accent-soft)] rounded transition-colors cursor-pointer"
            >
              <Scaling size={14} />
            </button>
          </Tooltip>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 md:gap-1.5 pl-2 md:pl-3 border-l border-[var(--lt-border)]">
          <Tooltip content="Zoom Out" side="top">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={handleZoomOut}
              disabled={displayZoom <= ZOOM_MIN_PCT}
              className="p-1 text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] rounded disabled:opacity-30 transition-colors cursor-pointer"
            >
              <Minus size={13} />
            </button>
          </Tooltip>

          <div className="hidden lg:flex items-center w-24 relative py-2">
            <div className="absolute left-0 right-0 h-1 bg-[var(--lt-border)] rounded-full overflow-hidden">
              <div
                className="h-full bg-[var(--lt-accent)]"
                style={{ width: `${sliderPct}%` }}
              />
            </div>
            <input
              type="range"
              min={ZOOM_MIN_PCT}
              max={ZOOM_MAX_PCT}
              step="1"
              value={displayZoom}
              onChange={(e) => onZoomChange(clampZoom(Number(e.target.value) / 100))}
              aria-label="Zoom level"
              className="w-full h-4 opacity-0 cursor-pointer z-10"
            />
          </div>

          <Tooltip content="Reset Zoom to 100%" side="top">
            <button
              type="button"
              aria-label={`${displayZoom}% — Reset zoom to 100%`}
              onClick={() => onZoomChange(1)}
              className="min-w-[2.5rem] md:min-w-[2.75rem] text-center font-mono font-semibold text-[var(--lt-text-primary)] tabular-nums text-[11px] hover:bg-[var(--lt-bg-hover)] rounded py-0.5 transition-colors cursor-pointer"
            >
              {displayZoom}%
            </button>
          </Tooltip>

          <Tooltip content="Zoom In" side="top">
            <button
              type="button"
              aria-label="Zoom in"
              onClick={handleZoomIn}
              disabled={displayZoom >= ZOOM_MAX_PCT}
              className="p-1 text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] rounded disabled:opacity-30 transition-colors cursor-pointer"
            >
              <Plus size={13} />
            </button>
          </Tooltip>
        </div>
      </div>
    </footer>
  );
};

export default memo(StatusBar);
