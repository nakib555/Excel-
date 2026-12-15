import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, Send, Loader2 } from 'lucide-react';
import { Tooltip } from './shared';
import { useOverlayLayer, useBackdropDismiss } from '../utils';

interface AIAssistantProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (data: any) => void;
}

const SAMPLE_PROMPTS = [
  'Create a monthly budget table JSON array',
  'Return a 5-row SaaS MRR tracker table',
  'Formula to sum range B2:B10 if > 100',
];

const AIAssistant: React.FC<AIAssistantProps> = ({ isOpen, onClose, onApply }) => {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  useEffect(() => {
    if (!isOpen) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setLoading(false);
      setResult(null);
      setPrompt('');
    }
  }, [isOpen]);

  useOverlayLayer({
    isOpen,
    onClose,
    trapFocus: true,
    restoreFocus: true,
    containerRef: dialogRef,
    initialFocusRef: inputRef,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  const handleGenerate = async (overridePrompt?: string) => {
    const query = (overridePrompt ?? prompt).trim();
    if (!query || loading) return;
    if (overridePrompt) setPrompt(overridePrompt);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setResult(null);

    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: query }),
        signal: controller.signal,
      });

      const rawResponseBody = await res.text();
      if (controller.signal.aborted || !isOpenRef.current) return;

      let payload: any = null;
      if (rawResponseBody) {
        try {
          payload = JSON.parse(rawResponseBody);
        } catch {
          payload = null;
        }
      }

      if (!res.ok) {
        throw new Error(
          payload?.error ||
            (res.status === 503 ? 'AI service is not configured.' : `Request failed (HTTP ${res.status}).`)
        );
      }
      if (!payload || typeof payload !== 'object') {
        throw new Error('Unexpected response format from AI service.');
      }

      const rawText = typeof payload?.text === 'string' ? payload.text.trim() : '';
      const cleanJsonText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();

      let handled = false;
      try {
        const json = JSON.parse(cleanJsonText);
        if (Array.isArray(json)) {
          onApply({ type: 'data', data: json });
          setResult('Generated table applied to your active sheet.');
          handled = true;
        }
      } catch {
        // Not a JSON array
      }

      if (!handled) {
        if (rawText.startsWith('=')) {
          onApply({ type: 'formula', formula: rawText });
          setResult(`Formula applied: ${rawText}`);
        } else {
          setResult(rawText);
        }
      }
    } catch (e: any) {
      if (e?.name === 'AbortError' || controller.signal.aborted) return;
      console.error(e);
      setResult(`Error: ${e.message || 'Failed to generate content'}`);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setLoading(false);
      }
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="ai-assistant-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onMouseDown={backdropHandlers.onMouseDown}
          onClick={backdropHandlers.onClick}
          className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs"
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Lattice AI Studio"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]"
          >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2 text-blue-700 font-display font-semibold">
            <Sparkles size={18} className="text-blue-600" />
            <span>Lattice AI Studio</span>
          </div>
          <Tooltip content="Close">
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="p-1.5 hover:bg-slate-200/70 rounded-full text-slate-500 transition-colors"
            >
              <X size={16} />
            </button>
          </Tooltip>
        </div>

        {/* Content */}
        <div className="p-4 flex-1 overflow-y-auto min-h-[140px] space-y-3">
          {result ? (
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-sm text-slate-700 whitespace-pre-wrap">
              {result}
            </div>
          ) : (
            <div className="text-center text-slate-500 py-4 text-sm space-y-3">
              <Sparkles size={28} className="mx-auto text-blue-600/30" />
              <p className="text-xs text-slate-500">
                Generate structured tables, spreadsheet formulas, or data insights.
              </p>
              <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                {SAMPLE_PROMPTS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => handleGenerate(sample)}
                    disabled={loading}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-[11px] font-medium text-slate-600 transition-colors text-left"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <div className="p-3 border-t border-slate-100 bg-white">
          <div className="relative">
            <input
              ref={inputRef}
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !loading && handleGenerate()}
              placeholder="Describe a table or formula to insert..."
              className="w-full pl-3.5 pr-12 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              autoFocus
              disabled={loading}
            />
            <Tooltip content="Send">
              <button
                type="button"
                aria-label="Send prompt"
                onClick={() => handleGenerate()}
                disabled={loading || !prompt.trim()}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-40 transition-colors"
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              </button>
            </Tooltip>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AIAssistant;
