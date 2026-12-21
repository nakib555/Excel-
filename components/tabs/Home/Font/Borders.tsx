import React, { useState, useRef, useEffect, memo } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Palette, Minus } from 'lucide-react';
import { cn, useSmartPosition, useOverlayLayer } from '../../../../utils';
import { Tooltip } from '../../../shared';
import ColorControlButton from '../../../color/ColorControlButton';

export type BorderPlacement =
  | 'bottom'
  | 'top'
  | 'left'
  | 'right'
  | 'all'
  | 'outside'
  | 'thick-outside'
  | 'none'
  | 'bottom-double'
  | 'thick-bottom'
  | 'top-bottom'
  | 'top-double-bottom';

export type LineStyle = 'thin' | 'medium' | 'thick' | 'double' | 'dashed' | 'dotted';

interface BordersProps {
  onApplyBorder?: (placement: BorderPlacement, lineStyle: LineStyle, lineColor: string) => void;
}

const COLOR_SWATCHES = [
  '#0f172a', '#475569', '#dc2626', '#ea580c', '#d97706',
  '#16a34a', '#0284c7', '#2563eb', '#7c3aed', '#db2777'
];

const LINE_STYLES: { id: LineStyle; label: string; preview: React.ReactNode }[] = [
  {
    id: 'thin',
    label: 'Thin',
    preview: <div className="w-16 h-[1px] bg-[var(--lt-text-primary)]" />
  },
  {
    id: 'medium',
    label: 'Medium',
    preview: <div className="w-16 h-[2px] bg-[var(--lt-text-primary)]" />
  },
  {
    id: 'thick',
    label: 'Thick',
    preview: <div className="w-16 h-[3px] bg-[var(--lt-text-primary)]" />
  },
  {
    id: 'double',
    label: 'Double',
    preview: (
      <div className="w-16 flex flex-col gap-[1px]">
        <div className="w-full h-[1px] bg-[var(--lt-text-primary)]" />
        <div className="w-full h-[1px] bg-[var(--lt-text-primary)]" />
      </div>
    )
  },
  {
    id: 'dashed',
    label: 'Dashed',
    preview: <div className="w-16 border-t-2 border-dashed border-[var(--lt-text-primary)]" />
  },
  {
    id: 'dotted',
    label: 'Dotted',
    preview: <div className="w-16 border-t-2 border-dotted border-[var(--lt-text-primary)]" />
  }
];

const BORDER_PRESETS: { id: BorderPlacement; label: string; icon: React.ReactNode }[] = [
  { id: 'bottom', label: 'Bottom Border', icon: <div className="w-4 h-4 border border-dashed border-[var(--lt-border-strong)] border-b-[var(--lt-text-primary)] border-b-2" /> },
  { id: 'top', label: 'Top Border', icon: <div className="w-4 h-4 border border-dashed border-[var(--lt-border-strong)] border-t-[var(--lt-text-primary)] border-t-2" /> },
  { id: 'left', label: 'Left Border', icon: <div className="w-4 h-4 border border-dashed border-[var(--lt-border-strong)] border-l-[var(--lt-text-primary)] border-l-2" /> },
  { id: 'right', label: 'Right Border', icon: <div className="w-4 h-4 border border-dashed border-[var(--lt-border-strong)] border-r-[var(--lt-text-primary)] border-r-2" /> },
  { id: 'none', label: 'No Border', icon: <div className="w-4 h-4 border border-dashed border-[var(--lt-border-strong)]" /> },
  { id: 'all', label: 'All Borders', icon: <div className="w-4 h-4 grid grid-cols-2 grid-rows-2 border border-[var(--lt-text-primary)]"><div className="border border-[var(--lt-text-primary)]" /><div className="border border-[var(--lt-text-primary)]" /><div className="border border-[var(--lt-text-primary)]" /><div className="border border-[var(--lt-text-primary)]" /></div> },
  { id: 'outside', label: 'Outside Borders', icon: <div className="w-4 h-4 border-2 border-[var(--lt-text-primary)]" /> },
  { id: 'thick-outside', label: 'Thick Outside Borders', icon: <div className="w-4 h-4 border-[3px] border-[var(--lt-text-primary)]" /> },
  { id: 'thick-bottom', label: 'Thick Bottom Border', icon: <div className="w-4 h-4 border border-dashed border-[var(--lt-border-strong)] border-b-[var(--lt-text-primary)] border-b-[3px]" /> },
  { id: 'bottom-double', label: 'Bottom Double Border', icon: <div className="w-4 h-4 border border-dashed border-[var(--lt-border-strong)] border-b-[var(--lt-text-primary)] border-b-[3px] border-b-double" /> },
  { id: 'top-bottom', label: 'Top and Bottom Border', icon: <div className="w-4 h-4 border-t-2 border-b-2 border-[var(--lt-text-primary)] border-dashed border-x-[var(--lt-border-strong)]" /> },
  { id: 'top-double-bottom', label: 'Top and Double Bottom', icon: <div className="w-4 h-4 border-t-2 border-b-[3px] border-b-double border-[var(--lt-text-primary)] border-dashed border-x-[var(--lt-border-strong)]" /> },
];

const Borders: React.FC<BordersProps> = ({ onApplyBorder }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [lineColor, setLineColor] = useState('#0f172a');
  const [lineStyle, setLineStyle] = useState<LineStyle>('thin');
  const [activePlacement, setActivePlacement] = useState<BorderPlacement>('bottom');
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const position = useSmartPosition(isOpen, containerRef, dropdownRef, { fixedWidth: 260, gap: 4 });

  useOverlayLayer({
    isOpen,
    onClose: () => setIsOpen(false),
    containerRef: dropdownRef,
    trapFocus: false,
    restoreFocus: false,
  });

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-color-popover="true"], [data-colors-studio-modal="true"]')) {
        return;
      }
      if (
        containerRef.current && !containerRef.current.contains(target as Node) &&
        dropdownRef.current && !dropdownRef.current.contains(target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [isOpen]);

  const handleApply = (placement: BorderPlacement) => {
    setActivePlacement(placement);
    onApplyBorder?.(placement, lineStyle, lineColor);
    setIsOpen(false);
  };

  const handleQuickClick = () => {
    onApplyBorder?.(activePlacement, lineStyle, lineColor);
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <Tooltip content="Borders (Apply border to selection)">
        <div className="flex items-center rounded-md hover:bg-[var(--lt-bg-hover)] transition-colors">
          <button
            type="button"
            onClick={handleQuickClick}
            className="h-7 px-1.5 text-[var(--lt-text-secondary)] hover:text-[var(--lt-accent-text)] flex items-center justify-center cursor-pointer"
            aria-label="Apply border"
          >
            <div className="w-3.5 h-3.5 border-2 border-current rounded-[1px] relative flex items-center justify-center">
              <div className="w-1.5 h-[1px] bg-current" />
            </div>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen((prev) => !prev);
            }}
            className={cn(
              'h-7 min-w-6 px-1 text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] cursor-pointer flex items-center justify-center',
              isOpen && 'text-[var(--lt-accent-text)]'
            )}
            aria-label="More border options"
            aria-expanded={isOpen}
          >
            <ChevronDown size={11} className={cn('transition-transform', isOpen && 'rotate-180')} />
          </button>
        </div>
      </Tooltip>

      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isOpen && position && (
            <motion.div
              key="borders-dropdown-portal"
              ref={dropdownRef}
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
                transition: { duration: 0.12, ease: [0.22, 1, 0.36, 1] }
              }}
              transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
              className="fixed z-[9999] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] border border-[var(--lt-border)] shadow-2xl rounded-xl p-2 text-xs ring-1 ring-black/10 overflow-y-auto scrollbar-thin"
              style={{
                top: position.top,
                left: position.left,
                width: position.width ?? 260,
                maxWidth: 'calc(100vw - 16px)',
                maxHeight: position.maxHeight,
                transformOrigin: position.transformOrigin,
                pointerEvents: position.ready ? 'auto' : 'none',
              }}
              onClick={(e) => e.stopPropagation()}
            >
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)]">
            Border Placements
          </div>
          <div className="space-y-0.5 mb-2">
            {BORDER_PRESETS.map((preset) => (
              <button
                type="button"
                key={preset.id}
                onClick={() => handleApply(preset.id)}
                className={cn(
                  'w-full px-2.5 py-1.5 flex items-center gap-2.5 rounded-lg text-left transition-colors hover:bg-[var(--lt-bg-hover)] cursor-pointer',
                  activePlacement === preset.id && 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] font-semibold'
                )}
              >
                <span className="flex-shrink-0 flex items-center justify-center w-5 h-5">
                  {preset.icon}
                </span>
                <span className="flex-1 truncate">{preset.label}</span>
                {activePlacement === preset.id && (
                  <Check size={13} className="text-[var(--lt-accent-text)] flex-shrink-0" />
                )}
              </button>
            ))}
          </div>

          <div className="border-t border-[var(--lt-border-subtle)] my-2" />

          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)] flex items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5">
              <Palette size={11} />
              Line Color
            </span>
            <ColorControlButton
              title="Border Line Color"
              role="border"
              currentColor={lineColor}
              allowAutomatic={false}
              onSelectColor={(c) => setLineColor(c)}
            >
              {({ triggerRef, togglePopover }) => (
                <button
                  ref={triggerRef}
                  type="button"
                  onClick={togglePopover}
                  className="text-[10px] font-semibold normal-case text-[var(--lt-accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span
                    data-preserve-fill="true"
                    data-swatch="true"
                    className="w-2.5 h-2.5 rounded-xs border border-black/20"
                    style={{ backgroundColor: lineColor }}
                  />
                  <span>More...</span>
                </button>
              )}
            </ColorControlButton>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1.5 mb-1 flex-wrap">
            {COLOR_SWATCHES.map((color) => (
              <button
                type="button"
                key={color}
                data-preserve-fill="true"
                data-swatch="true"
                onClick={() => setLineColor(color)}
                className={cn(
                  'w-5 h-5 rounded-full border border-black/20 transition-transform hover:scale-110 cursor-pointer relative flex items-center justify-center shadow-2xs',
                  lineColor === color && 'ring-2 ring-[var(--lt-accent)] ring-offset-1'
                )}
                style={{ backgroundColor: color }}
                aria-label={`Line color ${color}`}
              >
                {lineColor === color && (
                  <div data-preserve-fill="true" className="w-1.5 h-1.5 rounded-full bg-white shadow-xs" />
                )}
              </button>
            ))}
          </div>

          <div className="border-t border-[var(--lt-border-subtle)] my-2" />

          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)] flex items-center gap-1.5">
            <Minus size={11} />
            Line Style
          </div>
          <div className="space-y-1 px-1">
            {LINE_STYLES.map((style) => (
              <button
                type="button"
                key={style.id}
                onClick={() => setLineStyle(style.id)}
                className={cn(
                  'w-full px-2.5 py-1.5 flex items-center justify-between rounded-lg hover:bg-[var(--lt-bg-hover)] transition-colors cursor-pointer',
                  lineStyle === style.id && 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] font-semibold'
                )}
              >
                <span className="text-[11px]">{style.label}</span>
                <div className="flex items-center gap-2">
                  {style.preview}
                  {lineStyle === style.id && <Check size={12} className="text-[var(--lt-accent-text)]" />}
                </div>
              </button>
            ))}
          </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

export default memo(Borders);
