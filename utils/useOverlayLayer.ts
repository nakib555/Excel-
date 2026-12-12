import React, { useEffect, useId, useRef, useCallback } from 'react';

interface OverlayEntry {
    id: string;
    onClose: () => void;
    closeOnEscape: boolean;
    trapFocus: boolean;
    containerRef?: React.RefObject<HTMLElement | null>;
}

const overlayStack: OverlayEntry[] = [];
let listenerAttached = false;

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
    '[contenteditable="true"]'
].join(', ');

const getFocusableElements = (container: HTMLElement): HTMLElement[] => {
    const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
    return nodes.filter((el) => {
        if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        return el.getClientRects().length > 0;
    });
};

const handleGlobalKeyDown = (e: KeyboardEvent) => {
    if (overlayStack.length === 0) return;
    if (e.isComposing) return;

    const top = overlayStack[overlayStack.length - 1];
    if (!top) return;

    if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (top.closeOnEscape) {
            top.onClose();
        }
        return;
    }

    if (e.key === 'Tab' && top.trapFocus && top.containerRef?.current) {
        const container = top.containerRef.current;
        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
            e.preventDefault();
            container.focus({ preventScroll: true });
            return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        const inside = active ? container.contains(active) : false;

        if (e.shiftKey) {
            if (!inside || active === first || active === container) {
                e.preventDefault();
                last.focus({ preventScroll: true });
            }
        } else {
            if (!inside || active === last) {
                e.preventDefault();
                first.focus({ preventScroll: true });
            }
        }
    }
};

const ensureListener = () => {
    if (typeof window === 'undefined') return;
    if (overlayStack.length > 0 && !listenerAttached) {
        window.addEventListener('keydown', handleGlobalKeyDown, true);
        listenerAttached = true;
    } else if (overlayStack.length === 0 && listenerAttached) {
        window.removeEventListener('keydown', handleGlobalKeyDown, true);
        listenerAttached = false;
    }
};

export interface UseOverlayLayerOptions {
    isOpen: boolean;
    onClose: () => void;
    closeOnEscape?: boolean;
    trapFocus?: boolean;
    restoreFocus?: boolean;
    containerRef?: React.RefObject<HTMLElement | null>;
    initialFocusRef?: React.RefObject<HTMLElement | null>;
}

/**
 * Registers an overlay/dialog/popover/menu on a global LIFO layer stack.
 * - Capture-phase Escape dismisses ONLY the topmost layer without leaking to parent layers or Grid.
 * - Optional Tab focus trapping keeps keyboard navigation inside modal dialogs.
 * - Optional focus restoration returns focus to the triggering element on close unless focus intentionally moved elsewhere.
 */
export const useOverlayLayer = ({
    isOpen,
    onClose,
    closeOnEscape = true,
    trapFocus = false,
    restoreFocus = false,
    containerRef,
    initialFocusRef,
}: UseOverlayLayerOptions) => {
    const id = useId();
    const onCloseRef = useRef(onClose);
    const closeOnEscapeRef = useRef(closeOnEscape);
    const trapFocusRef = useRef(trapFocus);
    const containerRefHolder = useRef(containerRef);
    const initialFocusRefHolder = useRef(initialFocusRef);
    const previousFocusRef = useRef<HTMLElement | null>(null);

    onCloseRef.current = onClose;
    closeOnEscapeRef.current = closeOnEscape;
    trapFocusRef.current = trapFocus;
    containerRefHolder.current = containerRef;
    initialFocusRefHolder.current = initialFocusRef;

    useEffect(() => {
        if (!isOpen) return;

        const containerEl = containerRefHolder.current?.current ?? null;
        if (restoreFocus && typeof document !== 'undefined') {
            const active = document.activeElement as HTMLElement | null;
            if (active && (!containerEl || !containerEl.contains(active))) {
                previousFocusRef.current = active;
            }
        }

        const entry: OverlayEntry = {
            id,
            onClose: () => onCloseRef.current(),
            get closeOnEscape() {
                return closeOnEscapeRef.current;
            },
            get trapFocus() {
                return trapFocusRef.current;
            },
            get containerRef() {
                return containerRefHolder.current;
            },
        };

        const existingIdx = overlayStack.findIndex((item) => item.id === id);
        if (existingIdx !== -1) {
            overlayStack.splice(existingIdx, 1);
        }
        overlayStack.push(entry);
        ensureListener();

        let rafFocus = 0;
        if (trapFocus) {
            rafFocus = window.requestAnimationFrame(() => {
                const container = containerRefHolder.current?.current;
                if (!container) return;
                const active = document.activeElement as HTMLElement | null;
                if (active && container.contains(active) && active !== container) return;

                const explicitTarget = initialFocusRefHolder.current?.current;
                if (explicitTarget && container.contains(explicitTarget)) {
                    explicitTarget.focus({ preventScroll: true });
                    return;
                }

                const focusables = getFocusableElements(container);
                if (focusables.length > 0) {
                    focusables[0].focus({ preventScroll: true });
                } else {
                    if (!container.hasAttribute('tabindex')) {
                        container.setAttribute('tabindex', '-1');
                    }
                    container.focus({ preventScroll: true });
                }
            });
        }

        return () => {
            if (rafFocus) window.cancelAnimationFrame(rafFocus);
            const idx = overlayStack.findIndex((item) => item.id === id);
            if (idx !== -1) {
                overlayStack.splice(idx, 1);
            }
            ensureListener();

            if (restoreFocus && previousFocusRef.current) {
                const prev = previousFocusRef.current;
                previousFocusRef.current = null;
                window.requestAnimationFrame(() => {
                    if (overlayStack.length > 0) {
                        const topContainer = overlayStack[overlayStack.length - 1]?.containerRef?.current;
                        if (topContainer && !topContainer.contains(prev)) return;
                    }
                    const currentActive = document.activeElement as HTMLElement | null;
                    const closedContainer = containerRefHolder.current?.current;
                    const activeWasLost =
                        !currentActive ||
                        currentActive === document.body ||
                        (closedContainer ? closedContainer.contains(currentActive) : false);
                    if (activeWasLost && document.contains(prev) && typeof prev.focus === 'function') {
                        prev.focus({ preventScroll: true });
                    }
                });
            }
        };
    }, [isOpen, id, restoreFocus, trapFocus]);
};

/**
 * Prevents accidental modal dismissal when text selection starts inside the dialog
 * and finishes on the backdrop.
 */
export const useBackdropDismiss = (onDismiss: () => void, enabled: boolean = true) => {
    const startedOnBackdropRef = useRef(false);

    const onMouseDown = useCallback(
        (e: React.MouseEvent<HTMLElement>) => {
            startedOnBackdropRef.current = enabled && e.target === e.currentTarget;
        },
        [enabled]
    );

    const onClick = useCallback(
        (e: React.MouseEvent<HTMLElement>) => {
            const shouldDismiss = enabled && startedOnBackdropRef.current && e.target === e.currentTarget;
            startedOnBackdropRef.current = false;
            if (shouldDismiss) {
                onDismiss();
            }
        },
        [enabled, onDismiss]
    );

    return { onMouseDown, onClick };
};
