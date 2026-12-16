import React, { memo, useState, useEffect } from 'react';
import {
  Minus,
  Plus,
  X,
  MoveHorizontal,
  MoveVertical,
  RotateCcw,
  BoxSelect,
  Columns,
  Rows,
  MessageSquare,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn, useOverlayLayer } from '../utils';
import { Tooltip } from './shared';

interface MobileResizeToolProps {
  isOpen: boolean;
  onClose: () => void;
  activeCell: string | null;
  onResizeRow: (delta: number) => void;
  onResizeCol: (delta: number) => void;
  onReset: () => void;
  onEditComment?: () => void;
}

const RESIZE_MODES = [
  { id: 'cell', label: 'Cell', ariaLabel: 'Resize individual cell', tooltip: 'Individual Cell', Icon: BoxSelect },
  { id: 'row', label: 'Row', ariaLabel: 'Resize entire row', tooltip: 'Entire Row', Icon: Rows },
  { id: 'col', label: 'Col', ariaLabel: 'Resize entire column', tooltip: 'Entire Column', Icon: Columns },
] as const;

const MobileResizeToolContent: React.FC<{
  activeCell: string;
  onClose: () => void;
  onResizeRow: (delta: number) => void;
  onResizeCol: (delta: number) => void;
  onReset: () => void;
  onEditComment?: () => void;
}> = ({
  activeCell,
  onClose,
  onResizeRow,
  onResizeCol,
  onReset,
  onEditComment,
}) => {
  const [resizeMode, setResizeMode] = useState<'cell' | 'row' | 'col'>('cell');

  useOverlayLayer({
    isOpen: true,
    onClose,
    trapFocus: false,
    restoreFocus: false,
  });

  return (
    <div className="fixed bottom-[76px] left-1/2 -translate-x-1/2 w-fit max-w-[calc(100%-16px)] lg:hidden z-[1000] pointer-events-auto">
      <motion.div
        role="region"
        aria-label={`Resize ${activeCell}`}
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 14, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        drag="y"
        dragConstraints={{ top: -12, bottom: 96 }}
        dragElastic={0.2}
        dragSnapToOrigin
        onDragEnd={(_, info) => {
          if (info.offset.y > 48 || info.velocity.y > 420) {
            onClose();
          }
        }}
        className="min-h-[58px] py-1.5 bg-[var(--lt-bg-elevated)] backdrop-blur-xl border border-[var(--lt-border)] shadow-2xl rounded-2xl flex items-center px-2 gap-1.5 ring-1 ring-black/5 overflow-hidden mx-auto touch-pan-x"
      >
        {/* Close Button & Excel Cell Name Box */}
        <Tooltip content="Close">
          <button
            type="button"
            aria-label="Close resize tool"
            onClick={onClose}
            className="flex-shrink-0 w-10 h-10 flex items-center justify-center text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] rounded-xl transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </Tooltip>

        <span className="h-8 px-2 rounded-lg bg-[var(--lt-mobile-accent-soft)] border border-[var(--lt-mobile-accent)]/40 text-[var(--lt-mobile-accent-text)] font-mono text-xs font-bold inline-flex items-center tabular-nums flex-shrink-0">
          {activeCell}
        </span>

        {/* Vertical Divider */}
        <div className="w-[1px] h-6 bg-[var(--lt-border)] flex-shrink-0" />

        {/* Scrollable Content Area */}
        <div className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth px-0.5">
          {/* Mode Switcher with gliding indicator */}
          <div className="flex items-center bg-[var(--lt-bg-subtle)] border border-[var(--lt-border)] p-0.5 rounded-xl flex-shrink-0 gap-0.5">
            {RESIZE_MODES.map(({ id, label, ariaLabel, tooltip, Icon }) => {
              const active = resizeMode === id;
              return (
                <Tooltip key={id} content={tooltip}>
                  <button
                    type="button"
                    aria-label={ariaLabel}
                    aria-pressed={active}
                    onClick={() => setResizeMode(id)}
                    className={cn(
                      'relative h-9 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer',
                      active ? 'text-white' : 'text-[var(--lt-text-secondary)] hover:text-[var(--lt-text-primary)]'
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="mobileResizeModePill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 bg-[var(--lt-mobile-accent)] rounded-lg shadow-xs"
                      />
                    )}
                    <Icon size={14} className="relative z-10" />
                    <span className="relative z-10">{label}</span>
                  </button>
                </Tooltip>
              );
            })}
          </div>

          {/* Controls Group */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <AnimatePresence initial={false} mode="popLayout">
              {(resizeMode === 'col' || resizeMode === 'cell') && (
                <motion.div
                  key="col-controls"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center gap-1 bg-[var(--lt-bg-subtle)] border border-[var(--lt-border)] rounded-xl p-0.5 pr-1"
                >
                  <div className="w-7 h-9 flex items-center justify-center text-[var(--lt-mobile-accent)] rounded-lg">
                    <MoveHorizontal size={14} />
                  </div>
                  <Tooltip content="Decrease Width">
                    <button
                      type="button"
                      aria-label="Decrease column width"
                      onClick={() => onResizeCol(-5)}
                      className="w-10 h-10 flex items-center justify-center bg-[var(--lt-bg-surface)] rounded-lg shadow-2xs border border-[var(--lt-border)] text-[var(--lt-text-primary)] active:scale-95 transition-all hover:border-[var(--lt-mobile-accent)] cursor-pointer"
                    >
                      <Minus size={14} strokeWidth={2.5} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Increase Width">
                    <button
                      type="button"
                      aria-label="Increase column width"
                      onClick={() => onResizeCol(5)}
                      className="w-10 h-10 flex items-center justify-center bg-[var(--lt-bg-surface)] rounded-lg shadow-2xs border border-[var(--lt-border)] text-[var(--lt-text-primary)] active:scale-95 transition-all hover:border-[var(--lt-mobile-accent)] cursor-pointer"
                    >
                      <Plus size={14} strokeWidth={2.5} />
                    </button>
                  </Tooltip>
                </motion.div>
              )}

              {(resizeMode === 'row' || resizeMode === 'cell') && (
                <motion.div
                  key="row-controls"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center gap-1 bg-[var(--lt-bg-subtle)] border border-[var(--lt-border)] rounded-xl p-0.5 pr-1"
                >
                  <div className="w-7 h-9 flex items-center justify-center text-[var(--lt-mobile-accent)] rounded-lg">
                    <MoveVertical size={14} />
                  </div>
                  <Tooltip content="Decrease Height">
                    <button
                      type="button"
                      aria-label="Decrease row height"
                      onClick={() => onResizeRow(-5)}
                      className="w-10 h-10 flex items-center justify-center bg-[var(--lt-bg-surface)] rounded-lg shadow-2xs border border-[var(--lt-border)] text-[var(--lt-text-primary)] active:scale-95 transition-all hover:border-[var(--lt-mobile-accent)] cursor-pointer"
                    >
                      <Minus size={14} strokeWidth={2.5} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Increase Height">
                    <button
                      type="button"
                      aria-label="Increase row height"
                      onClick={() => onResizeRow(5)}
                      className="w-10 h-10 flex items-center justify-center bg-[var(--lt-bg-surface)] rounded-lg shadow-2xs border border-[var(--lt-border)] text-[var(--lt-text-primary)] active:scale-95 transition-all hover:border-[var(--lt-mobile-accent)] cursor-pointer"
                    >
                      <Plus size={14} strokeWidth={2.5} />
                    </button>
                  </Tooltip>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Actions Divider */}
        <div className="w-[1px] h-6 bg-[var(--lt-border)] flex-shrink-0" />

        {/* Additional Actions */}
        <div className="flex items-center gap-1 flex-shrink-0 pl-0.5">
          {onEditComment && (
            <Tooltip content="Edit Comment">
              <button
                type="button"
                aria-label="Edit cell comment"
                onClick={onEditComment}
                className="w-10 h-10 flex items-center justify-center text-[var(--lt-text-secondary)] hover:text-amber-500 hover:bg-amber-500/10 rounded-xl transition-colors cursor-pointer"
              >
                <MessageSquare size={16} />
              </button>
            </Tooltip>
          )}

          <Tooltip content="Reset to Default">
            <button
              type="button"
              aria-label="Reset cell size to default"
              onClick={onReset}
              className="w-10 h-10 flex items-center justify-center text-[var(--lt-text-muted)] hover:text-[var(--lt-mobile-accent)] hover:bg-[var(--lt-mobile-accent-soft)] rounded-xl transition-colors active:rotate-180 duration-500 cursor-pointer"
            >
              <RotateCcw size={16} />
            </button>
          </Tooltip>
        </div>
      </motion.div>
    </div>
  );
};

const MobileResizeTool: React.FC<MobileResizeToolProps> = ({
  isOpen,
  onClose,
  activeCell,
  onResizeRow,
  onResizeCol,
  onReset,
  onEditComment,
}) => {
  useEffect(() => {
    if (isOpen && !activeCell) {
      onClose();
    }
  }, [isOpen, activeCell, onClose]);

  return (
    <AnimatePresence>
      {isOpen && activeCell && (
        <MobileResizeToolContent
          key={activeCell}
          activeCell={activeCell}
          onClose={onClose}
          onResizeRow={onResizeRow}
          onResizeCol={onResizeCol}
          onReset={onReset}
          onEditComment={onEditComment}
        />
      )}
    </AnimatePresence>
  );
};

export default memo(MobileResizeTool);
