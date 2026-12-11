// Coalesces ResizeObserver notifications onto the next animation frame so
// virtualized grids (react-data-grid) never re-enter layout synchronously
// inside a ResizeObserver pass ("ResizeObserver loop completed with undelivered notifications").

if (typeof window !== 'undefined' && typeof window.ResizeObserver === 'function') {
  const NativeResizeObserver = window.ResizeObserver;

  if (!(NativeResizeObserver as unknown as { __latticePatched?: boolean }).__latticePatched) {
    class FrameCoalescedResizeObserver extends NativeResizeObserver {
      private pendingByTarget = new Map<Element, ResizeObserverEntry>();
      private rafId = 0;
      private isDisconnected = false;

      constructor(callback: ResizeObserverCallback) {
        super((entries, observer) => {
          if (this.isDisconnected) return;
          for (const entry of entries) {
            this.pendingByTarget.set(entry.target, entry);
          }
          if (!this.rafId) {
            this.rafId = window.requestAnimationFrame(() => {
              this.rafId = 0;
              if (this.isDisconnected || this.pendingByTarget.size === 0) return;
              const batch = Array.from(this.pendingByTarget.values());
              this.pendingByTarget.clear();
              callback(batch, observer);
            });
          }
        });
      }

      observe(target: Element, options?: ResizeObserverOptions): void {
        this.isDisconnected = false;
        super.observe(target, options);
      }

      unobserve(target: Element): void {
        this.pendingByTarget.delete(target);
        super.unobserve(target);
      }

      disconnect(): void {
        this.isDisconnected = true;
        this.pendingByTarget.clear();
        if (this.rafId) {
          window.cancelAnimationFrame(this.rafId);
          this.rafId = 0;
        }
        super.disconnect();
      }
    }

    Object.defineProperty(FrameCoalescedResizeObserver, '__latticePatched', {
      value: true,
      enumerable: false,
    });

    window.ResizeObserver = FrameCoalescedResizeObserver;
  }
}

export {};
