import React, { useState, useCallback, createContext, useContext, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle2, AlertTriangle, Info, AlertCircle } from 'lucide-react';
import { cn, useOverlayLayer, useBackdropDismiss } from '../../utils';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

export interface PromptOptions {
  title: string;
  description?: string;
  defaultValue?: string;
  placeholder?: string;
  inputType?: 'text' | 'number';
  confirmLabel?: string;
  onConfirm: (value: string) => void;
  onCancel?: () => void;
}

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}

interface WorkspaceFeedbackContextValue {
  notify: (message: string, variant?: ToastVariant) => void;
  openPrompt: (options: PromptOptions) => void;
  openConfirm: (options: ConfirmOptions) => void;
}

const WorkspaceFeedbackContext = createContext<WorkspaceFeedbackContextValue | null>(null);

export const useWorkspaceFeedback = () => {
  const ctx = useContext(WorkspaceFeedbackContext);
  if (!ctx) {
    return {
      notify: (msg: string) => console.log('[Notice]', msg),
      openPrompt: (opts?: PromptOptions) => { opts?.onCancel?.(); },
      openConfirm: (opts?: ConfirmOptions) => { opts?.onCancel?.(); },
    };
  }
  return ctx;
};

export const WorkspaceFeedbackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [promptState, setPromptState] = useState<PromptOptions | null>(null);
  const [promptValue, setPromptValue] = useState('');
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const promptInputRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);

  const notify = useCallback((message: string, variant: ToastVariant = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const openPrompt = useCallback((options: PromptOptions) => {
    setPromptValue(options.defaultValue ?? '');
    setPromptState(options);
  }, []);

  const openConfirm = useCallback((options: ConfirmOptions) => {
    setConfirmState(options);
  }, []);

  const closePromptCancelled = useCallback(() => {
    setPromptState((prev) => {
      prev?.onCancel?.();
      return null;
    });
  }, []);

  const closeConfirmCancelled = useCallback(() => {
    setConfirmState((prev) => {
      prev?.onCancel?.();
      return null;
    });
  }, []);

  useOverlayLayer({
    isOpen: Boolean(promptState),
    onClose: closePromptCancelled,
    trapFocus: true,
    restoreFocus: true,
    containerRef: promptRef,
    initialFocusRef: promptInputRef,
  });

  useOverlayLayer({
    isOpen: Boolean(confirmState),
    onClose: closeConfirmCancelled,
    trapFocus: true,
    restoreFocus: true,
    containerRef: confirmRef,
  });

  const promptBackdropHandlers = useBackdropDismiss(closePromptCancelled, Boolean(promptState));
  const confirmBackdropHandlers = useBackdropDismiss(closeConfirmCancelled, Boolean(confirmState));

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <WorkspaceFeedbackContext.Provider value={{ notify, openPrompt, openConfirm }}>
      {children}

      {/* Toasts Portal */}
      {toasts.length > 0 &&
        createPortal(
          <div className="fixed bottom-14 right-3 md:right-5 z-[9999] flex flex-col gap-2 max-w-sm w-[calc(100vw-24px)] sm:w-auto pointer-events-none">
            {toasts.map((t) => {
              const Icon =
                t.variant === 'success'
                  ? CheckCircle2
                  : t.variant === 'warning'
                    ? AlertTriangle
                    : t.variant === 'error'
                      ? AlertCircle
                      : Info;
              return (
                <div
                  key={t.id}
                  role="status"
                  className={cn(
                    'pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-elevation bg-white text-slate-800 text-xs font-medium animate-in fade-in slide-in-from-bottom-2 duration-150',
                    t.variant === 'success' && 'border-emerald-200',
                    t.variant === 'warning' && 'border-amber-200',
                    t.variant === 'error' && 'border-red-200',
                    t.variant === 'info' && 'border-slate-200'
                  )}
                >
                  <Icon
                    size={16}
                    className={cn(
                      'shrink-0',
                      t.variant === 'success' && 'text-emerald-600',
                      t.variant === 'warning' && 'text-amber-600',
                      t.variant === 'error' && 'text-red-600',
                      t.variant === 'info' && 'text-blue-600'
                    )}
                  />
                  <span className="flex-1 leading-snug">{t.message}</span>
                  <button
                    type="button"
                    onClick={() => dismissToast(t.id)}
                    className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
                    aria-label="Dismiss notice"
                  >
                    <X size={14} />
                  </button>
                </div>
              );
            })}
          </div>,
          document.body
        )}

      {/* Prompt Modal */}
      {promptState &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150"
            onMouseDown={promptBackdropHandlers.onMouseDown}
            onClick={promptBackdropHandlers.onClick}
          >
            <div
              ref={promptRef}
              role="dialog"
              aria-modal="true"
              aria-label={promptState.title}
              className="bg-white rounded-2xl border border-slate-200 shadow-elevation w-full max-w-sm p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 mb-2">
                <h3 className="font-display font-semibold text-base text-slate-900">{promptState.title}</h3>
                <button
                  type="button"
                  onClick={closePromptCancelled}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                  aria-label="Close dialog"
                >
                  <X size={16} />
                </button>
              </div>
              {promptState.description && (
                <p className="text-xs text-slate-500 mb-3 leading-relaxed">{promptState.description}</p>
              )}
              <input
                ref={promptInputRef}
                autoFocus
                type={promptState.inputType || 'text'}
                value={promptValue}
                onChange={(e) => setPromptValue(e.target.value)}
                placeholder={promptState.placeholder}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    promptState.onConfirm(promptValue);
                    setPromptState(null);
                  }
                }}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-slate-900 mb-4"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closePromptCancelled}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors min-h-[38px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    promptState.onConfirm(promptValue);
                    setPromptState(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors min-h-[38px]"
                >
                  {promptState.confirmLabel || 'Apply'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Confirm Modal */}
      {confirmState &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150"
            onMouseDown={confirmBackdropHandlers.onMouseDown}
            onClick={confirmBackdropHandlers.onClick}
          >
            <div
              ref={confirmRef}
              role="dialog"
              aria-modal="true"
              aria-label={confirmState.title}
              className="bg-white rounded-2xl border border-slate-200 shadow-elevation w-full max-w-sm p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 mb-2">
                <h3 className="font-display font-semibold text-base text-slate-900">{confirmState.title}</h3>
                <button
                  type="button"
                  onClick={closeConfirmCancelled}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                  aria-label="Close dialog"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-slate-600 mb-5 leading-relaxed">{confirmState.description}</p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeConfirmCancelled}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors min-h-[38px]"
                >
                  {confirmState.cancelLabel || 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    confirmState.onConfirm();
                    setConfirmState(null);
                  }}
                  className={cn(
                    'px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors min-h-[38px]',
                    confirmState.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
                  )}
                >
                  {confirmState.confirmLabel || 'Confirm'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </WorkspaceFeedbackContext.Provider>
  );
};
