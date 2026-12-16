import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search } from 'lucide-react';
import { cn, useSmartPosition, useOverlayLayer } from '../../../utils';
import { AnimatePresence, motion } from 'framer-motion';

export interface ModernSelectOption {
  value: string | number;
  label: React.ReactNode;
  searchTerms?: string;
  [key: string]: any;
}

interface ModernSelectProps {
  value: string | number;
  options: ModernSelectOption[];
  onChange: (val: any) => void;
  placeholder?: string;
  searchable?: boolean;
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
  renderOption?: (option: ModernSelectOption) => React.ReactNode;
}

const ModernSelect: React.FC<ModernSelectProps> = ({
  value,
  options,
  onChange,
  placeholder = 'Select...',
  searchable = false,
  className,
  triggerClassName,
  ariaLabel,
  renderOption,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isMobile, setIsMobile] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement>(null);

  const closeMenu = useCallback(() => {
    setIsOpen(false);
    setSearchTerm('');
  }, []);

  useEffect(() => {
    const checkMobile = () => {
      const hasTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      const isSmallScreen = window.innerWidth < 768;
      setIsMobile(isSmallScreen || (hasTouch && window.innerWidth < 1024));
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const coords = useSmartPosition(isOpen, triggerRef, dropdownRef, {
    axis: 'vertical',
    gap: 6,
    maxHeightCap: isMobile ? 260 : 320,
  });

  useOverlayLayer({
    isOpen,
    onClose: closeMenu,
    trapFocus: false,
    restoreFocus: true,
    containerRef: dropdownRef,
  });

  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      selectedItemRef.current?.scrollIntoView({ block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        closeMenu();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen, closeMenu]);

  const filteredOptions = useMemo(() => {
    if (!searchable || !searchTerm) return options;
    const needle = searchTerm.toLowerCase();
    return options.filter((opt) => {
      const labelStr = typeof opt.label === 'string' ? opt.label : '';
      const searchStr = (opt.searchTerms || labelStr || String(opt.value)).toLowerCase();
      return searchStr.includes(needle);
    });
  }, [options, searchTerm, searchable]);

  const selectedOption = options.find((o) => o.value === value);
  const vw = typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1024;
  const maxViewportWidth = Math.max(140, vw - 16);
  const triggerWidth = triggerRef.current?.offsetWidth ?? 160;
  const computedMinWidth = Math.min(Math.max(triggerWidth, 152), maxViewportWidth);

  const handleSelectOption = (optValue: any) => {
    onChange(optValue);
    closeMenu();
  };

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    const container = dropdownRef.current;
    if (!container) return;
    const items = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    if (items.length === 0) return;

    e.preventDefault();
    const activeIdx = items.findIndex((el) => el === document.activeElement);
    let nextIdx = 0;
    if (e.key === 'ArrowDown') nextIdx = activeIdx < items.length - 1 ? activeIdx + 1 : 0;
    else if (e.key === 'ArrowUp') nextIdx = activeIdx > 0 ? activeIdx - 1 : items.length - 1;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = items.length - 1;

    items[nextIdx]?.focus();
  };

  return (
    <div className={cn('relative w-full', className)}>
      <button
        type="button"
        ref={triggerRef}
        aria-label={ariaLabel || placeholder}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          if (isOpen) closeMenu();
          else setIsOpen(true);
        }}
        className={cn(
          'w-full h-9 bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] rounded-lg px-2.5 sm:px-3 text-[12.5px] text-[var(--lt-text-primary)] flex items-center justify-between gap-1.5 transition-colors duration-150 outline-none group cursor-pointer',
          isOpen
            ? 'border-[var(--lt-accent)] ring-2 ring-[var(--lt-accent)]/20'
            : 'hover:border-[var(--lt-border-strong)]',
          triggerClassName
        )}
      >
        <span
          className={cn(
            'truncate font-medium flex items-center gap-2 w-full text-left',
            !selectedOption && 'text-[var(--lt-text-muted)]'
          )}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          size={15}
          className={cn(
            'text-[var(--lt-text-muted)] transition-transform duration-150 flex-shrink-0 group-hover:text-[var(--lt-text-secondary)]',
            isOpen && 'rotate-180 text-[var(--lt-accent-text)]'
          )}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && coords && (
              <motion.div
                ref={dropdownRef}
                role="listbox"
                aria-label={ariaLabel || placeholder || 'Options'}
                data-modern-select-menu="true"
                data-dropdown-portal="true"
                onKeyDown={handleListKeyDown}
                initial={{ opacity: 0, y: coords.placement === 'top' ? 4 : -4 }}
                animate={coords.ready ? { opacity: 1, y: 0 } : { opacity: 0 }}
                exit={{ opacity: 0, y: coords.placement === 'top' ? 4 : -4 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  'fixed z-[10050] bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] rounded-xl shadow-2xl flex flex-col overflow-hidden ring-1 ring-black/10 max-w-[calc(100vw-16px)]',
                  coords.placement === 'top' ? 'origin-bottom' : 'origin-top'
                )}
                style={{
                  top: coords.placement === 'top' && coords.bottom !== undefined ? undefined : coords.top,
                  bottom: coords.placement === 'top' ? coords.bottom : undefined,
                  left: coords.left,
                  width: coords.width,
                  minWidth: computedMinWidth,
                  maxHeight: coords.maxHeight,
                  transformOrigin: coords.transformOrigin,
                  visibility: coords.ready ? 'visible' : 'hidden',
                  pointerEvents: coords.ready ? 'auto' : 'none',
                }}
              >
                {searchable && (
                  <div className="p-2 border-b border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] shrink-0">
                    <div className="relative">
                      <Search
                        size={13}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--lt-text-muted)]"
                      />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search..."
                        className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[var(--lt-bg-surface)] text-[var(--lt-text-primary)] border border-[var(--lt-border)] rounded-lg focus:outline-none focus:border-[var(--lt-accent)] focus:ring-2 focus:ring-[var(--lt-accent)]/20"
                        autoFocus={!isMobile}
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>
                  </div>
                )}

                <div className="overflow-y-auto scrollbar-thin p-1 space-y-0.5 flex-1 min-h-0">
                  {filteredOptions.length > 0 ? (
                    filteredOptions.map((option, idx) => {
                      const isSelected = option.value === value;
                      return (
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          key={`${String(option.value)}-${idx}`}
                          ref={isSelected ? selectedItemRef : null}
                          onClick={() => handleSelectOption(option.value)}
                          className={cn(
                            'w-full px-3 sm:px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-[13px] sm:text-[12.5px] text-left cursor-pointer rounded-lg transition-colors duration-100 flex items-center justify-between focus:outline-none',
                            isSelected
                              ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] font-semibold'
                              : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)] active:bg-[var(--lt-bg-hover)]'
                          )}
                        >
                          <div className="flex-1 truncate mr-2">
                            {renderOption ? renderOption(option) : option.label}
                          </div>
                          {isSelected && (
                            <Check size={14} className="text-[var(--lt-accent-text)] flex-shrink-0" />
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-4 py-3 text-xs text-[var(--lt-text-muted)] text-center">
                      No matches found
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default ModernSelect;
