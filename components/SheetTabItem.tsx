import React, { memo, useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { Tooltip } from './shared';
import { Edit2, Trash2, Copy, MoreHorizontal, ArrowLeft, ArrowRight, Palette, Ban } from 'lucide-react';
import { usePointPosition, useOverlayLayer } from '../utils';

export const SHEET_TAB_COLORS = [
    '#2563eb', // Royal Blue
    '#059669', // Emerald
    '#d97706', // Amber
    '#dc2626', // Crimson
    '#7c3aed', // Violet
    '#0891b2', // Cyan
    '#db2777', // Pink
];

const MENU_FALLBACK_SIZE = { width: 212, height: 270 };

interface SheetTabItemProps {
    id: string;
    name: string;
    tabColor?: string;
    isActive: boolean;
    canDelete: boolean;
    canMoveLeft?: boolean;
    canMoveRight?: boolean;
    isMenuOpen?: boolean;
    menuPos?: { x: number, y: number } | null;
    onOpenMenu?: (pos: { x: number, y: number }) => void;
    onCloseMenu?: () => void;
    onClick: (id: string) => void;
    onRename?: (id: string, newName: string) => void;
    onDelete?: (id: string) => void;
    onDuplicate?: (id: string) => void;
    onMoveLeft?: (id: string) => void;
    onMoveRight?: (id: string) => void;
    onSetColor?: (id: string, color?: string) => void;
}

const SheetTabItem = ({ 
    id, 
    name, 
    tabColor,
    isActive, 
    canDelete, 
    canMoveLeft = false,
    canMoveRight = false,
    isMenuOpen = false,
    menuPos = null,
    onOpenMenu,
    onCloseMenu,
    onClick, 
    onRename, 
    onDelete, 
    onDuplicate,
    onMoveLeft,
    onMoveRight,
    onSetColor
}: SheetTabItemProps) => {
    const [isEditing, setIsEditing] = useState(false);
    const [editValue, setEditValue] = useState(name);
    const inputRef = useRef<HTMLInputElement>(null);
    const tabRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const skipBlurCommitRef = useRef(false);

    const computedMenuPos = usePointPosition(isMenuOpen, menuPos, menuRef, MENU_FALLBACK_SIZE);

    useEffect(() => {
        setEditValue(name);
    }, [name]);

    useEffect(() => {
        if (isEditing && inputRef.current) {
            skipBlurCommitRef.current = false;
            inputRef.current.focus();
            inputRef.current.select();
        }
    }, [isEditing]);

    useOverlayLayer({
        isOpen: isMenuOpen,
        onClose: () => onCloseMenu?.(),
        containerRef: menuRef,
        trapFocus: false,
        restoreFocus: false,
    });

    useEffect(() => {
        if (!isMenuOpen) return;
        const handleOutside = (e: MouseEvent | TouchEvent) => {
            const target = e.target as Node;
            if (
                menuRef.current &&
                !menuRef.current.contains(target) &&
                (!tabRef.current || !tabRef.current.contains(target))
            ) {
                onCloseMenu?.();
            }
        };
        window.addEventListener('mousedown', handleOutside);
        window.addEventListener('touchstart', handleOutside, { passive: true });
        return () => {
            window.removeEventListener('mousedown', handleOutside);
            window.removeEventListener('touchstart', handleOutside);
        };
    }, [isMenuOpen, onCloseMenu]);

    const handleCommitRename = () => {
        if (skipBlurCommitRef.current) {
            skipBlurCommitRef.current = false;
            setEditValue(name);
            setIsEditing(false);
            return;
        }
        setIsEditing(false);
        const trimmed = editValue.trim();
        if (trimmed && trimmed !== name && onRename) {
            onRename(id, trimmed);
        } else {
            setEditValue(name);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            handleCommitRename();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            skipBlurCommitRef.current = true;
            setEditValue(name);
            setIsEditing(false);
        }
    };

    const handleContextMenu = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onClick(id);
        onOpenMenu?.({ x: e.clientX, y: e.clientY });
    };

    const handleMoreClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        onClick(id);
        if (isMenuOpen) {
            onCloseMenu?.();
            return;
        }
        const rect = tabRef.current?.getBoundingClientRect();
        const pos = rect ? { x: rect.left, y: Math.max(8, rect.top - 4) } : { x: e.clientX, y: e.clientY };
        onOpenMenu?.(pos);
    };

    const accentColor = tabColor || (isActive ? 'var(--lt-accent)' : 'transparent');

    return (
        <>
            <Tooltip content={isEditing ? '' : `${name} (Double-click to rename, right-click for options)`} side="top" delayDuration={600}>
                <motion.div
                  ref={tabRef}
                  onClick={() => !isEditing && onClick(id)}
                  onDoubleClick={(e) => {
                      e.stopPropagation();
                      setIsEditing(true);
                      setEditValue(name);
                  }}
                  onContextMenu={handleContextMenu}
                  style={{
                      borderTopColor: accentColor,
                      backgroundColor: !isActive && tabColor ? `${tabColor}14` : undefined,
                  }}
                  className={`
                    group flex items-center px-2.5 md:px-3 py-1 md:py-1.5 text-xs font-medium transition-all flex-shrink-0
                    min-w-[84px] md:min-w-[100px] justify-between relative cursor-pointer gap-1.5
                    rounded-t-md border-t-2 select-none
                    ${isActive 
                      ? 'bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] shadow-xs font-semibold border-x border-[var(--lt-border)]' 
                      : 'bg-transparent text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)] border-x border-transparent'
                    }
                  `}
                >
                  {isEditing ? (
                      <input 
                          ref={inputRef}
                          type="text"
                          aria-label={`Rename ${name}`}
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={handleCommitRename}
                          onKeyDown={handleKeyDown}
                          className="bg-[var(--lt-bg-surface)] border border-[var(--lt-accent)] rounded px-1 py-0.5 text-xs text-[var(--lt-text-primary)] outline-none w-24 font-medium shadow-sm"
                          onClick={(e) => e.stopPropagation()}
                      />
                  ) : (
                      <>
                          <span className="flex items-center gap-1.5 min-w-0 pointer-events-none">
                              {tabColor && (
                                  <span
                                      data-preserve-fill="true"
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{ backgroundColor: tabColor }}
                                  />
                              )}
                              <span
                                  className="truncate max-w-[110px] md:max-w-[125px]"
                                  style={isActive && !tabColor ? { color: 'var(--lt-accent-text)' } : undefined}
                              >
                                  {name}
                              </span>
                          </span>
                          <button
                              type="button"
                              aria-label={`Options for ${name}`}
                              onClick={handleMoreClick}
                              className={`p-0.5 rounded hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] transition-opacity ${
                                  isActive ? 'opacity-85 group-hover:opacity-100' : 'opacity-0 group-hover:opacity-100'
                              }`}
                              title="Sheet options"
                          >
                              <MoreHorizontal size={13} />
                          </button>
                      </>
                  )}
                </motion.div>
            </Tooltip>

            {typeof document !== 'undefined' && createPortal(
                <AnimatePresence>
                    {isMenuOpen && menuPos && computedMenuPos && (
                        <motion.div 
                            ref={menuRef}
                            data-sheet-tab-menu="true"
                            initial={{ opacity: 0, y: 6, scale: 0.96 }}
                            animate={computedMenuPos.ready ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0 }}
                            exit={{ opacity: 0, y: 6, scale: 0.96 }}
                            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                            className="fixed z-[9999] bg-[var(--lt-bg-elevated)] backdrop-blur-xl rounded-xl border border-[var(--lt-border)] py-1.5 w-[212px] max-w-[calc(100vw-16px)] text-xs font-normal text-[var(--lt-text-primary)] p-1 overflow-y-auto scrollbar-thin"
                            style={{
                                top: computedMenuPos.top,
                                left: computedMenuPos.left,
                                maxHeight: computedMenuPos.maxHeight,
                                boxShadow: 'var(--lt-shadow-overlay)',
                                transformOrigin: computedMenuPos.transformOrigin,
                                pointerEvents: computedMenuPos.ready ? 'auto' : 'none',
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--lt-text-muted)] border-b border-[var(--lt-border)] mb-1 flex items-center gap-1.5">
                        {tabColor && <span data-preserve-fill="true" className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: tabColor }} />}
                        <span className="truncate">{name}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            onCloseMenu?.();
                            setIsEditing(true);
                            setEditValue(name);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-primary)] rounded-lg transition-colors text-left cursor-pointer"
                    >
                        <Edit2 size={13} className="text-[var(--lt-accent-text)]" />
                        <span>Rename</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            onCloseMenu?.();
                            onDuplicate?.(id);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-primary)] rounded-lg transition-colors text-left cursor-pointer"
                    >
                        <Copy size={13} className="text-[var(--lt-accent-text)]" />
                        <span>Duplicate</span>
                    </button>
                    {(onMoveLeft || onMoveRight) && (
                        <div className="grid grid-cols-2 gap-1 px-1 py-0.5">
                            <button
                                type="button"
                                disabled={!canMoveLeft}
                                onClick={() => {
                                    onCloseMenu?.();
                                    if (canMoveLeft) onMoveLeft?.(id);
                                }}
                                className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] transition-colors ${
                                    canMoveLeft
                                        ? 'text-[var(--lt-text-secondary)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] cursor-pointer'
                                        : 'text-[var(--lt-text-muted)] opacity-40 cursor-not-allowed'
                                }`}
                            >
                                <ArrowLeft size={12} />
                                <span>Move Left</span>
                            </button>
                            <button
                                type="button"
                                disabled={!canMoveRight}
                                onClick={() => {
                                    onCloseMenu?.();
                                    if (canMoveRight) onMoveRight?.(id);
                                }}
                                className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] transition-colors ${
                                    canMoveRight
                                        ? 'text-[var(--lt-text-secondary)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] cursor-pointer'
                                        : 'text-[var(--lt-text-muted)] opacity-40 cursor-not-allowed'
                                }`}
                            >
                                <span>Move Right</span>
                                <ArrowRight size={12} />
                            </button>
                        </div>
                    )}
                    {onSetColor && (
                        <div className="border-t border-[var(--lt-border)] my-1 pt-1.5 px-2 pb-1">
                            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--lt-text-muted)] mb-1.5">
                                <Palette size={11} />
                                <span>Tab Color</span>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                                <button
                                    type="button"
                                    aria-label="Clear tab color"
                                    title="No color"
                                    onClick={() => {
                                        onCloseMenu?.();
                                        onSetColor(id, undefined);
                                    }}
                                    className={`w-5 h-5 rounded-full border flex items-center justify-center text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] cursor-pointer ${
                                        !tabColor ? 'ring-2 ring-[var(--lt-accent)] ring-offset-1 border-[var(--lt-accent)]' : 'border-[var(--lt-border-strong)]'
                                    }`}
                                >
                                    <Ban size={10} />
                                </button>
                                {SHEET_TAB_COLORS.map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        data-preserve-fill="true"
                                        data-swatch="true"
                                        aria-label={`Set tab color ${c}`}
                                        onClick={() => {
                                            onCloseMenu?.();
                                            onSetColor(id, c);
                                        }}
                                        style={{ backgroundColor: c }}
                                        className={`w-4 h-4 rounded-full transition-transform hover:scale-110 cursor-pointer ${
                                            tabColor === c ? 'ring-2 ring-[var(--lt-text-primary)] ring-offset-1' : 'ring-1 ring-black/15'
                                        }`}
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                    <div className="border-t border-[var(--lt-border)] my-1" />
                    <button
                        type="button"
                        disabled={!canDelete}
                        onClick={() => {
                            onCloseMenu?.();
                            if (canDelete) onDelete?.(id);
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-left rounded-lg transition-colors ${
                            canDelete 
                                ? 'text-rose-500 hover:bg-rose-500/15 cursor-pointer' 
                                : 'text-[var(--lt-text-muted)] opacity-50 cursor-not-allowed'
                        }`}
                        title={canDelete ? 'Delete sheet' : 'Cannot delete the only sheet in workbook'}
                    >
                        <Trash2 size={13} />
                        <span>Delete Sheet</span>
                    </button>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}
        </>
    );
};

export default memo(SheetTabItem);
