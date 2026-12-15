import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search, X } from 'lucide-react';
import { cn, useSmartPosition, useOverlayLayer, useBackdropDismiss } from '../../../utils';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';

interface ModernSelectProps {
  value: string | number;
  options: { value: string | number; label: React.ReactNode; searchTerms?: string; [key: string]: any }[];
  onChange: (val: any) => void;
  placeholder?: string;
  searchable?: boolean;
  className?: string;
  renderOption?: (option: any) => React.ReactNode;
}

const ModernSelect: React.FC<ModernSelectProps> = ({
  value,
  options,
  onChange,
  placeholder = 'Select...',
  searchable = false,
  className,
  renderOption,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isMobile, setIsMobile] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileDragControls = useDragControls();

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

  const coords = useSmartPosition(isOpen && !isMobile, triggerRef, dropdownRef);

  useOverlayLayer({
    isOpen,
    onClose: closeMenu,
    trapFocus: isMobile,
    restoreFocus: true,
    containerRef: isMobile ? mobileDrawerRef : dropdownRef,
    initialFocusRef: isMobile && (searchable || options.length > 7) ? searchInputRef : undefined,
  });

  const mobileBackdropHandlers = useBackdropDismiss(closeMenu, isOpen && isMobile);

  useEffect(() => {
    if (isOpen && isMobile) {
      const timer = setTimeout(() => {
        if (selectedItemRef.current) {
          selectedItemRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen, isMobile]);

  useEffect(() => {
    if (!isOpen || isMobile) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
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
  }, [isOpen, isMobile, closeMenu]);

  const isSearchActive = searchable || (isMobile && options.length > 7);

  const filteredOptions = useMemo(() => {
    if (!isSearchActive || !searchTerm) return options;
    const needle = searchTerm.toLowerCase();
    return options.filter((opt) => {
      const labelStr = typeof opt.label === 'string' ? opt.label : '';
      const searchStr = (opt.searchTerms || labelStr || String(opt.value)).toLowerCase();
      return searchStr.includes(needle);
    });
  }, [options, searchTerm, isSearchActive]);

  const selectedOption = options.find((o) => o.value === value);
  const minWidth = triggerRef.current ? triggerRef.current.offsetWidth : undefined;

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
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          if (isOpen) closeMenu();
          else setIsOpen(true);
        }}
        className={cn(
          'w-full h-9 bg-white border border-slate-200 rounded-lg px-3 text-[12.5px] text-slate-800 flex items-center justify-between gap-2 transition-colors duration-150 outline-none group cursor-pointer',
          isOpen
            ? 'border-blue-600 ring-2 ring-blue-600/15'
            : 'hover:border-slate-300'
        )}
      >
        <span className={cn('truncate font-medium flex items-center gap-2 w-full text-left', !selectedOption && 'text-slate-400')}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          size={15}
          className={cn(
            'text-slate-400 transition-transform duration-150 flex-shrink-0 group-hover:text-slate-600',
            isOpen && 'rotate-180 text-blue-600'
          )}
        />
      </button>

      {createPortal(
        <AnimatePresence>
          {isOpen && isMobile && (
            <div className="fixed inset-0 z-[10000] flex flex-col justify-end">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                onMouseDown={mobileBackdropHandlers.onMouseDown}
                onClick={mobileBackdropHandlers.onClick}
                className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              />

              <motion.div
                ref={mobileDrawerRef}
                role="dialog"
                aria-modal="true"
                aria-label={placeholder || 'Select Option'}
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                drag="y"
                dragControls={mobileDragControls}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 260 }}
                dragElastic={{ top: 0.04, bottom: 0.35 }}
                dragSnapToOrigin
                onDragEnd={(_, info) => {
                  if (info.offset.y > 70 || info.velocity.y > 480) {
                    closeMenu();
                  }
                }}
                className="relative z-10 bg-white rounded-t-2xl shadow-2xl max-h-[82vh] flex flex-col overflow-hidden border-t border-slate-200"
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  onPointerDown={(e) => mobileDragControls.start(e)}
                  className="py-2.5 flex justify-center touch-none cursor-grab active:cursor-grabbing flex-shrink-0"
                >
                  <div className="w-10 h-1 bg-slate-300 rounded-full" />
                </div>

                <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
                  <div className="font-semibold text-sm text-slate-800">
                    {placeholder || 'Select Option'}
                  </div>
                  <button
                    type="button"
                    aria-label="Close options"
                    onClick={closeMenu}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
                  >
                    <X size={17} />
                  </button>
                </div>

                {isSearchActive && (
                  <div className="p-3 border-b border-slate-100 bg-slate-50 flex-shrink-0">
                    <div className="relative">
                      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search options..."
                        className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                      />
                    </div>
                  </div>
                )}

                <div role="listbox" className="overflow-y-auto scrollbar-thin p-2 space-y-1 flex-1 min-h-0">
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
                            'w-full px-3.5 py-2.5 text-sm text-left cursor-pointer rounded-lg transition-colors flex items-center justify-between min-h-[44px] select-none',
                            isSelected
                              ? 'bg-blue-50 text-blue-800 font-semibold border border-blue-200/80'
                              : 'text-slate-700 hover:bg-slate-50 active:bg-slate-100'
                          )}
                        >
                          <div className="flex-1 truncate mr-3">
                            {renderOption ? renderOption(option) : option.label}
                          </div>
                          {isSelected && <Check size={16} className="text-blue-600 flex-shrink-0" />}
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-4 py-8 text-sm text-slate-400 text-center">
                      No options found
                    </div>
                  )}
                </div>
              </motion.div>
            </div>
          )}

          {isOpen && !isMobile && coords && (
            <motion.div
              ref={dropdownRef}
              role="listbox"
              onKeyDown={handleListKeyDown}
              initial={{ opacity: 0, y: coords.placement === 'bottom' ? -4 : 4 }}
              animate={coords.ready ? { opacity: 1, y: 0 } : { opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
              className={cn(
                'fixed z-[9999] bg-white border border-slate-200 rounded-lg shadow-xl flex flex-col overflow-hidden ring-1 ring-slate-900/5 origin-top',
                coords.placement === 'top' && 'origin-bottom'
              )}
              style={{
                top: coords.top,
                bottom: coords.bottom,
                left: coords.left,
                width: coords.width,
                minWidth,
                maxHeight: coords.maxHeight,
                transformOrigin: coords.transformOrigin,
                visibility: coords.ready ? 'visible' : 'hidden',
              }}
            >
              {searchable && (
                <div className="p-2 border-b border-slate-100 bg-slate-50 sticky top-0 z-10">
                  <div className="relative">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                      autoFocus
                      onClick={(e) => e.stopPropagation()}
                    />
                  </div>
                </div>
              )}

              <div className="overflow-y-auto scrollbar-thin p-1 space-y-0.5">
                {filteredOptions.length > 0 ? (
                  filteredOptions.map((option, idx) => {
                    const isSelected = option.value === value;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        key={`${String(option.value)}-${idx}`}
                        onClick={() => handleSelectOption(option.value)}
                        className={cn(
                          'w-full px-2.5 py-1.5 text-[12.5px] text-left cursor-pointer rounded-md transition-colors duration-100 flex items-center justify-between focus:outline-none focus:bg-blue-50/70',
                          isSelected
                            ? 'bg-blue-50 text-blue-800 font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        )}
                      >
                        <div className="flex-1 truncate mr-2">
                          {renderOption ? renderOption(option) : option.label}
                        </div>
                        {isSelected && <Check size={14} className="text-blue-600 flex-shrink-0" />}
                      </button>
                    );
                  })
                ) : (
                  <div className="px-4 py-3 text-xs text-slate-400 text-center">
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
