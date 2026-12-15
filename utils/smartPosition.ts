import { useState, useLayoutEffect, RefObject } from 'react';

export interface PositionState {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
    maxHeight: number;
    transformOrigin: string;
    width?: number | string;
    placement?: 'top' | 'bottom' | 'left' | 'right';
    ready: boolean;
}

export interface SmartPositionOptions {
    widthClass?: string;
    fixedWidth?: number;
    gap?: number;
    axis?: 'vertical' | 'horizontal';
    maxHeightCap?: number;
}

export interface RectLike {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
}

const VIEWPORT_PADDING = 8;

const getViewportMetrics = () => {
    if (typeof window === 'undefined') {
        return { width: 1024, height: 768, offsetTop: 0, offsetLeft: 0 };
    }
    const vv = window.visualViewport;
    return {
        width: Math.round(vv?.width ?? window.innerWidth),
        height: Math.round(vv?.height ?? window.innerHeight),
        offsetTop: Math.round(vv?.offsetTop ?? 0),
        offsetLeft: Math.round(vv?.offsetLeft ?? 0),
    };
};

export const calculatePosition = (
    triggerRect: Pick<RectLike, 'top' | 'bottom' | 'left' | 'right' | 'width' | 'height'>,
    contentRect: Pick<RectLike, 'width' | 'height'>,
    windowWidth: number,
    windowHeight: number,
    gap: number = 4,
    axis: 'vertical' | 'horizontal' = 'vertical',
    options?: { fixedWidth?: number; maxHeightCap?: number; mobileBreakpoint?: number }
): Omit<PositionState, 'ready'> => {
    const mobileBreakpoint = options?.mobileBreakpoint ?? 768;
    const isMobile = windowWidth < mobileBreakpoint;
    const viewportPadding = VIEWPORT_PADDING;
    const maxHeightCap = options?.maxHeightCap ?? 600;

    let finalAxis = axis;
    let finalGap = gap;

    if (isMobile && axis === 'horizontal') {
        finalAxis = 'vertical';
        finalGap = Math.abs(gap) < 4 ? 4 : Math.abs(gap);
    }

    const maxAllowedWidth = Math.max(120, windowWidth - viewportPadding * 2);
    const maxAllowedHeight = Math.max(80, windowHeight - viewportPadding * 2);

    const desiredWidth = options?.fixedWidth ?? (contentRect.width || 200);
    let finalWidth = Math.min(desiredWidth, maxAllowedWidth);
    const measuredHeight = Math.max(40, contentRect.height || 200);

    let left = viewportPadding;
    let top = viewportPadding;
    let transformOriginX = 'left';
    let transformOriginY = 'top';
    let placement: PositionState['placement'] = 'bottom';
    let maxHeight = maxAllowedHeight;

    if (finalAxis === 'vertical') {
        left = triggerRect.left;

        // Check Right Boundary
        if (left + finalWidth > windowWidth - viewportPadding) {
            const rightAligned = triggerRect.right - finalWidth;
            if (rightAligned >= viewportPadding) {
                left = rightAligned;
                transformOriginX = 'right';
            } else {
                left = Math.max(viewportPadding, windowWidth - finalWidth - viewportPadding);
            }
        }

        // Check Left Boundary
        if (left < viewportPadding) {
            left = viewportPadding;
        }
        if (left + finalWidth > windowWidth - viewportPadding) {
            finalWidth = maxAllowedWidth;
            left = viewportPadding;
        }

        const spaceBelow = Math.max(0, windowHeight - triggerRect.bottom - viewportPadding);
        const spaceAbove = Math.max(0, triggerRect.top - viewportPadding);

        const fitsBelow = measuredHeight <= spaceBelow - finalGap;
        const preferTop =
            (!fitsBelow && spaceAbove > spaceBelow) ||
            (spaceBelow < 110 && spaceAbove > spaceBelow);

        if (preferTop) {
            placement = 'top';
            transformOriginY = 'bottom';
            const availableAbove = Math.max(48, Math.min(maxHeightCap, spaceAbove - finalGap, maxAllowedHeight));
            maxHeight = availableAbove;
            const effectiveHeight = Math.min(measuredHeight, availableAbove);
            top = Math.max(viewportPadding, triggerRect.top - finalGap - effectiveHeight);
            // Bottom-anchor offset lets upward popovers expand cleanly to full content height up to maxHeight
            const bottom = Math.max(viewportPadding, windowHeight - triggerRect.top + finalGap);

            return {
                top: Math.round(top),
                bottom: Math.round(bottom),
                left: Math.round(left),
                maxHeight: Math.round(maxHeight),
                transformOrigin: `${transformOriginY} ${transformOriginX}`,
                width: Math.round(finalWidth),
                placement,
            };
        } else {
            placement = 'bottom';
            transformOriginY = 'top';
            const availableBelow = Math.max(48, Math.min(maxHeightCap, spaceBelow - finalGap, maxAllowedHeight));
            top = triggerRect.bottom + finalGap;

            // Clamp top inside viewport if trigger is outside/near bottom edge
            const minVisibleHeight = Math.min(measuredHeight, availableBelow);
            if (top + minVisibleHeight > windowHeight - viewportPadding) {
                top = Math.max(viewportPadding, windowHeight - viewportPadding - minVisibleHeight);
            }
            maxHeight = Math.max(48, Math.min(maxHeightCap, windowHeight - top - viewportPadding));
        }
    } else {
        // Horizontal Axis (side submenus on tablet/desktop)
        const rightSpace = windowWidth - triggerRect.right - finalGap - viewportPadding;
        const leftSpace = triggerRect.left - finalGap - viewportPadding;

        if (finalWidth <= rightSpace || rightSpace >= leftSpace) {
            placement = 'right';
            transformOriginX = 'left';
            left = triggerRect.right + finalGap;
            if (left + finalWidth > windowWidth - viewportPadding) {
                left = Math.max(viewportPadding, windowWidth - finalWidth - viewportPadding);
            }
        } else {
            placement = 'left';
            transformOriginX = 'right';
            left = triggerRect.left - finalWidth - finalGap;
            if (left < viewportPadding) {
                left = viewportPadding;
                const availableSide = Math.max(140, triggerRect.left - viewportPadding * 2);
                finalWidth = Math.min(finalWidth, availableSide, maxAllowedWidth);
            }
        }

        if (left < viewportPadding) left = viewportPadding;
        if (left + finalWidth > windowWidth - viewportPadding) {
            finalWidth = maxAllowedWidth;
            left = viewportPadding;
        }

        top = triggerRect.top - 4;
        const clampedContentHeight = Math.min(measuredHeight, maxAllowedHeight, maxHeightCap);
        if (top + clampedContentHeight > windowHeight - viewportPadding) {
            top = windowHeight - viewportPadding - clampedContentHeight;
            transformOriginY = 'bottom';
        }
        top = Math.max(viewportPadding, top);
        maxHeight = Math.max(48, Math.min(maxHeightCap, windowHeight - top - viewportPadding));
    }

    return {
        top: Math.round(top),
        left: Math.round(left),
        maxHeight: Math.round(maxHeight),
        transformOrigin: `${transformOriginY} ${transformOriginX}`,
        width: Math.round(finalWidth),
        placement,
    };
};

export const calculatePointPosition = (
    point: { x: number; y: number },
    contentRect: Pick<RectLike, 'width' | 'height'>,
    windowWidth: number,
    windowHeight: number,
    padding: number = VIEWPORT_PADDING
): Omit<PositionState, 'ready'> => {
    const maxAllowedWidth = Math.max(140, windowWidth - padding * 2);
    const maxAllowedHeight = Math.max(80, windowHeight - padding * 2);

    const width = Math.min(contentRect.width || 220, maxAllowedWidth);
    const height = Math.min(contentRect.height || 240, maxAllowedHeight);

    let left = point.x;
    let transformOriginX = 'left';
    if (left + width > windowWidth - padding) {
        const flippedLeft = point.x - width;
        if (flippedLeft >= padding) {
            left = flippedLeft;
            transformOriginX = 'right';
        } else {
            left = Math.max(padding, windowWidth - width - padding);
        }
    }
    left = Math.max(padding, left);

    let top = point.y;
    let transformOriginY = 'top';
    let placement: PositionState['placement'] = 'bottom';
    if (top + height > windowHeight - padding) {
        const flippedTop = point.y - height;
        if (flippedTop >= padding) {
            top = flippedTop;
            transformOriginY = 'bottom';
            placement = 'top';
        } else {
            top = Math.max(padding, windowHeight - height - padding);
        }
    }
    top = Math.max(padding, top);

    const maxHeight = Math.max(48, windowHeight - top - padding);

    return {
        top: Math.round(top),
        left: Math.round(left),
        maxHeight: Math.round(maxHeight),
        width: Math.round(width),
        transformOrigin: `${transformOriginY} ${transformOriginX}`,
        placement,
    };
};

const isPositionNearlyEqual = (a: PositionState | null, b: PositionState): boolean => {
    if (!a) return false;
    return (
        a.ready === b.ready &&
        a.placement === b.placement &&
        a.transformOrigin === b.transformOrigin &&
        a.width === b.width &&
        Math.abs((a.top ?? 0) - (b.top ?? 0)) <= 0.5 &&
        Math.abs((a.bottom ?? -1) - (b.bottom ?? -1)) <= 0.5 &&
        Math.abs((a.left ?? 0) - (b.left ?? 0)) <= 0.5 &&
        Math.abs(a.maxHeight - b.maxHeight) <= 0.5
    );
};

export function useSmartPosition(
    isOpen: boolean,
    triggerRef: RefObject<HTMLElement | null>,
    contentRef: RefObject<HTMLElement | null>,
    options?: SmartPositionOptions
) {
    const [position, setPosition] = useState<PositionState | null>(null);

    useLayoutEffect(() => {
        if (!isOpen || !triggerRef.current) {
            setPosition(null);
            return;
        }

        let animationFrameId = 0;
        let resizeObserver: ResizeObserver | null = null;

        const update = () => {
            if (!triggerRef.current) return;

            const triggerRect = triggerRef.current.getBoundingClientRect();
            const hasContent = !!contentRef.current;
            const vwMetrics = getViewportMetrics();

            const rawRect = hasContent
                ? contentRef.current!.getBoundingClientRect()
                : ({ width: options?.fixedWidth || 220, height: 220 } as DOMRect);

            const contentRect = {
                width: Math.max(rawRect.width, hasContent ? contentRef.current!.offsetWidth : 0) || options?.fixedWidth || 220,
                height: Math.max(rawRect.height, hasContent ? contentRef.current!.offsetHeight : 0) || 220,
            };

            const pos = calculatePosition(
                triggerRect,
                contentRect,
                vwMetrics.width,
                vwMetrics.height,
                options?.gap ?? (options?.axis === 'horizontal' ? -1 : 4),
                options?.axis,
                {
                    fixedWidth: options?.fixedWidth,
                    maxHeightCap: options?.maxHeightCap,
                }
            );

            const ready = hasContent;

            let finalWidth: string | number | undefined = undefined;
            if (options?.fixedWidth) {
                finalWidth = Math.min(options.fixedWidth, Math.max(120, vwMetrics.width - VIEWPORT_PADDING * 2));
            } else if (pos.width !== undefined && typeof pos.width === 'number') {
                if (pos.width < contentRect.width - 0.5 || pos.width >= vwMetrics.width - 20) {
                    finalWidth = pos.width;
                }
            }

            const nextState: PositionState = {
                ...pos,
                width: finalWidth,
                ready,
            };

            setPosition((prev) => (isPositionNearlyEqual(prev, nextState) ? prev : nextState));
        };

        update();

        const scheduleUpdate = () => {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = requestAnimationFrame(update);
        };

        const attachObserver = () => {
            if (contentRef.current) {
                update();
                resizeObserver = new ResizeObserver(scheduleUpdate);
                resizeObserver.observe(contentRef.current);
            } else {
                animationFrameId = requestAnimationFrame(attachObserver);
            }
        };

        attachObserver();

        window.addEventListener('scroll', scheduleUpdate, true);
        window.addEventListener('resize', scheduleUpdate);
        window.visualViewport?.addEventListener('resize', scheduleUpdate);
        window.visualViewport?.addEventListener('scroll', scheduleUpdate);

        return () => {
            cancelAnimationFrame(animationFrameId);
            window.removeEventListener('scroll', scheduleUpdate, true);
            window.removeEventListener('resize', scheduleUpdate);
            window.visualViewport?.removeEventListener('resize', scheduleUpdate);
            window.visualViewport?.removeEventListener('scroll', scheduleUpdate);
            resizeObserver?.disconnect();
        };
    }, [isOpen, options?.widthClass, options?.fixedWidth, options?.gap, options?.axis, options?.maxHeightCap, triggerRef, contentRef]);

    return position;
}

export function usePointPosition(
    isOpen: boolean,
    point: { x: number; y: number } | null,
    contentRef: RefObject<HTMLElement | null>,
    fallbackSize: { width: number; height: number } = { width: 220, height: 280 }
) {
    const [position, setPosition] = useState<PositionState | null>(null);

    useLayoutEffect(() => {
        if (!isOpen || !point) {
            setPosition(null);
            return;
        }

        let animationFrameId = 0;
        let resizeObserver: ResizeObserver | null = null;

        const update = () => {
            const vwMetrics = getViewportMetrics();
            const hasContent = !!contentRef.current;
            const rawRect = hasContent ? contentRef.current!.getBoundingClientRect() : fallbackSize;

            const pos = calculatePointPosition(
                point,
                {
                    width: rawRect.width || fallbackSize.width,
                    height: rawRect.height || fallbackSize.height,
                },
                vwMetrics.width,
                vwMetrics.height
            );

            const nextState: PositionState = {
                ...pos,
                ready: hasContent,
            };

            setPosition((prev) => (isPositionNearlyEqual(prev, nextState) ? prev : nextState));
        };

        update();

        const scheduleUpdate = () => {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = requestAnimationFrame(update);
        };

        const attachObserver = () => {
            if (contentRef.current) {
                update();
                resizeObserver = new ResizeObserver(scheduleUpdate);
                resizeObserver.observe(contentRef.current);
            } else {
                animationFrameId = requestAnimationFrame(attachObserver);
            }
        };

        attachObserver();

        window.addEventListener('resize', scheduleUpdate);
        window.visualViewport?.addEventListener('resize', scheduleUpdate);

        return () => {
            cancelAnimationFrame(animationFrameId);
            window.removeEventListener('resize', scheduleUpdate);
            window.visualViewport?.removeEventListener('resize', scheduleUpdate);
            resizeObserver?.disconnect();
        };
    }, [isOpen, point?.x, point?.y, fallbackSize.width, fallbackSize.height, contentRef]);

    return position;
}
