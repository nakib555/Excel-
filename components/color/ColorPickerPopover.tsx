import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Ban, Bookmark, Check, ChevronRight, Palette, RotateCcw, X } from 'lucide-react';
import { cn, useOverlayLayer, useSmartPosition } from '../../utils';
import {
  getColorName,
  getContrastRatio,
  getWcagBadge,
  loadRecentColors,
  loadSavedPalette,
  normalizeHex,
  pushRecentColor,
  saveSavedPalette,
  STANDARD_COLORS_10,
  THEME_COLOR_ROWS,
} from '../../app/color/colorUtils';
import type { StudioColorRole } from './ColorsStudioModal';

export interface ColorPickerPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement | null>;
  title: string;
  role?: StudioColorRole;
  currentColor?: string | null;
  referenceColor?: string | null;
  allowAutomatic?: boolean;
  automaticLabel?: string;
  onSelectColor: (color: string) => void;
  onResetAutomatic?: () => void;
  onOpenStudio: () => void;
}

export const ColorPickerPopover: React.FC<ColorPickerPopoverProps> = ({
  isOpen,
  onClose,
  anchorRef,
  title,
  role = 'general',
  currentColor,
  referenceColor,
  allowAutomatic = true,
  automaticLabel = 'Automatic',
  onSelectColor,
  onResetAutomatic,
  onOpenStudio,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [savedPalette, setSavedPalette] = useState<string[]>(() => loadSavedPalette());
  const [recentColors, setRecentColors] = useState<string[]>(() => loadRecentColors());

  useEffect(() => {
    if (!isOpen) return;
    setSavedPalette(loadSavedPalette());
    setRecentColors(loadRecentColors());
  }, [isOpen]);

  const position = useSmartPosition(isOpen, anchorRef, popoverRef, {
    fixedWidth: 288,
    gap: 6,
    axis: 'vertical',
    maxHeightCap: 500,
  });

  useOverlayLayer({
    isOpen,
    onClose,
    containerRef: popoverRef,
    trapFocus: false,
    restoreFocus: false,
  });

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        anchorRef.current &&
        !anchorRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [isOpen, anchorRef, onClose]);

  const normalizedCurrent = useMemo(() => normalizeHex(currentColor), [currentColor]);
  const previewHex = normalizedCurrent || (role === 'fill' ? '#FFFFFF' : '#0F172A');
  const displayName = normalizedCurrent ? getColorName(normalizedCurrent) : automaticLabel;
  const contrastAgainst = normalizeHex(referenceColor) || '#FFFFFF';
  const ratio = useMemo(() => getContrastRatio(previewHex, contrastAgainst), [previewHex, contrastAgainst]);
  const badge = useMemo(() => getWcagBadge(ratio), [ratio]);
  const isCurrentSaved = Boolean(normalizedCurrent && savedPalette.includes(normalizedCurrent));

  const handlePickColor = (hex: string) => {
    const norm = normalizeHex(hex) || hex;
    setRecentColors(pushRecentColor(norm));
    onSelectColor(norm);
    onClose();
  };

  const handleReset = () => {
    if (onResetAutomatic) {
      onResetAutomatic();
    } else {
      onSelectColor(role === 'fill' ? 'transparent' : '');
    }
    onClose();
  };

  const handleBookmarkCurrent = () => {
    if (!normalizedCurrent) return;
    const next = isCurrentSaved
      ? savedPalette.filter((c) => c !== normalizedCurrent)
      : [normalizedCurrent, ...savedPalette];
    setSavedPalette(saveSavedPalette(next));
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && position && (
        <motion.div
          key="color-picker-popover"
          ref={popoverRef}
          role="dialog"
          aria-modal="false"
          aria-label={title}
          data-color-popover="true"
          data-dropdown-portal="true"
          initial={{ opacity: 0, scale: 0.96, y: position.placement === 'top' ? 5 : -5 }}
          animate={
            position.ready
              ? { opacity: 1, scale: 1, y: 0 }
              : { opacity: 0, scale: 0.96, y: position.placement === 'top' ? 5 : -5 }
          }
          exit={{
            opacity: 0,
            scale: 0.96,
            y: position.placement === 'top' ? 5 : -5,
            transition: { duration: 0.12, ease: [0.22, 1, 0.36, 1] },
          }}
          transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[10060] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] border border-[var(--lt-border)] rounded-xl shadow-2xl flex flex-col overflow-hidden ring-1 ring-black/10"
          style={{
            top: position.placement === 'top' && position.bottom !== undefined ? undefined : position.top,
            bottom: position.placement === 'top' ? position.bottom : undefined,
            left: position.left,
            width: position.width ?? 288,
            maxWidth: 'calc(100vw - 16px)',
            maxHeight: position.maxHeight,
            transformOrigin: position.transformOrigin,
            pointerEvents: position.ready ? 'auto' : 'none',
          }}
        >
          {/* Header */}
          <div className="px-3 py-2 border-b border-[var(--lt-border-subtle)] flex items-center justify-between shrink-0">
            <span className="text-xs font-bold tracking-tight text-[var(--lt-text-primary)]">{title}</span>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-2.5 space-y-2.5">
            {/* Live Preview Banner */}
            <div className="px-2.5 py-2 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  data-preserve-fill="true"
                  data-swatch="true"
                  className="w-8 h-8 rounded-md border border-black/15 flex items-center justify-center text-xs font-bold shrink-0"
                  style={
                    role === 'font'
                      ? { backgroundColor: contrastAgainst, color: previewHex }
                      : { backgroundColor: previewHex, color: getContrastRatio('#FFFFFF', previewHex) > 4.5 ? '#FFFFFF' : '#0F172A' }
                  }
                >
                  {role === 'fill' && !normalizedCurrent ? <Ban size={13} /> : 'Aa'}
                </div>
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold truncate text-[var(--lt-text-primary)]">
                    {displayName}
                  </div>
                  <div className="text-[10px] font-mono text-[var(--lt-text-muted)]">
                    {normalizedCurrent || (role === 'fill' ? 'Transparent' : 'Automatic')}
                  </div>
                </div>
              </div>
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded text-[9.5px] font-bold border shrink-0',
                  badge.level === 'AAA'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                    : badge.level === 'AA'
                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300'
                      : 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                )}
              >
                {badge.level === 'Low Contrast' ? 'Low' : badge.level} · {ratio.toFixed(1)}
              </span>
            </div>

            {/* Automatic / No Fill Reset */}
            {allowAutomatic && (
              <button
                type="button"
                onClick={handleReset}
                className={cn(
                  'w-full h-8 px-2.5 rounded-lg border flex items-center justify-between text-xs font-medium transition-colors cursor-pointer',
                  !normalizedCurrent
                    ? 'bg-[var(--lt-accent-soft)] border-[var(--lt-accent-border)] text-[var(--lt-accent-text)] font-semibold'
                    : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
                )}
              >
                <span className="flex items-center gap-2">
                  <RotateCcw size={12} />
                  <span>{automaticLabel}</span>
                </span>
                {!normalizedCurrent && <Check size={13} />}
              </button>
            )}

            {/* Theme Colors (10x6) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)] px-0.5">
                <span>Theme Colors</span>
                <span>Base & 5 Shades</span>
              </div>
              <div className="space-y-1">
                {THEME_COLOR_ROWS.map((row, rowIdx) => (
                  <div key={`pop-theme-row-${rowIdx}`} className="grid grid-cols-10 gap-1">
                    {row.map((hex) => {
                      const active = normalizedCurrent === hex;
                      return (
                        <button
                          key={`pop-theme-${rowIdx}-${hex}`}
                          type="button"
                          data-preserve-fill="true"
                          data-swatch="true"
                          onClick={() => handlePickColor(hex)}
                          aria-label={`${title} ${hex}`}
                          title={`${getColorName(hex)} (${hex})`}
                          className={cn(
                            'aspect-square rounded-[3px] border border-black/15 transition-transform hover:scale-110 hover:z-10 cursor-pointer',
                            active && 'ring-2 ring-[var(--lt-accent)] ring-offset-1 z-10'
                          )}
                          style={{ backgroundColor: hex }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* Standard Colors */}
            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)] px-0.5">
                Standard Colors
              </div>
              <div className="grid grid-cols-10 gap-1">
                {STANDARD_COLORS_10.map((hex) => {
                  const active = normalizedCurrent === hex;
                  return (
                    <button
                      key={`pop-std-${hex}`}
                      type="button"
                      data-preserve-fill="true"
                      data-swatch="true"
                      onClick={() => handlePickColor(hex)}
                      aria-label={`Standard ${hex}`}
                      title={`${getColorName(hex)} (${hex})`}
                      className={cn(
                        'aspect-square rounded-[3px] border border-black/15 transition-transform hover:scale-110 hover:z-10 cursor-pointer',
                        active && 'ring-2 ring-[var(--lt-accent)] ring-offset-1 z-10'
                      )}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Saved Palette */}
            <div className="space-y-1 pt-0.5 border-t border-[var(--lt-border-subtle)]">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)] px-0.5">
                <span>Saved Palette</span>
                {normalizedCurrent && (
                  <button
                    type="button"
                    onClick={handleBookmarkCurrent}
                    className="text-[10px] font-semibold normal-case text-[var(--lt-accent-text)] inline-flex items-center gap-0.5 hover:underline cursor-pointer"
                  >
                    <Bookmark size={10} className={isCurrentSaved ? 'fill-current' : ''} />
                    <span>{isCurrentSaved ? 'Saved' : 'Save current'}</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {savedPalette.slice(0, 10).map((hex) => (
                  <button
                    key={`pop-saved-${hex}`}
                    type="button"
                    data-preserve-fill="true"
                    data-swatch="true"
                    onClick={() => handlePickColor(hex)}
                    aria-label={`Saved palette color ${hex}`}
                    title={`${getColorName(hex)} (${hex})`}
                    className={cn(
                      'w-5 h-5 rounded border border-black/15 transition-transform hover:scale-110 cursor-pointer',
                      normalizedCurrent === hex && 'ring-2 ring-[var(--lt-accent)] ring-offset-1'
                    )}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {/* Recent Colors */}
            {recentColors.length > 0 && (
              <div className="space-y-1 pt-0.5 border-t border-[var(--lt-border-subtle)]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)] px-0.5">
                  Recent Colors
                </div>
                <div className="flex flex-wrap gap-1">
                  {recentColors.slice(0, 10).map((hex) => (
                    <button
                      key={`pop-recent-${hex}`}
                      type="button"
                      data-preserve-fill="true"
                      data-swatch="true"
                      onClick={() => handlePickColor(hex)}
                      aria-label={`Recent color ${hex}`}
                      title={`${getColorName(hex)} (${hex})`}
                      className={cn(
                        'w-5 h-5 rounded border border-black/15 transition-transform hover:scale-110 cursor-pointer',
                        normalizedCurrent === hex && 'ring-2 ring-[var(--lt-accent)] ring-offset-1'
                      )}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Stage 2 Launcher Footer */}
          <div className="p-2 border-t border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] shrink-0">
            <button
              type="button"
              data-more-colors-btn="true"
              onClick={() => {
                onClose();
                onOpenStudio();
              }}
              className="w-full h-8 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] hover:bg-[var(--lt-bg-hover)] text-xs font-semibold text-[var(--lt-text-primary)] flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Palette size={13} className="text-[var(--lt-accent-text)]" />
                <span>More Colors...</span>
              </span>
              <ChevronRight size={13} className="text-[var(--lt-text-muted)]" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default ColorPickerPopover;
