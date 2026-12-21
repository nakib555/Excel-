import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Calculator, StepForward, RotateCcw } from 'lucide-react';
import { CellData, CellId } from '../../types';
import { evaluateFormulaSteps, FormulaEvalStep, useOverlayLayer, useBackdropDismiss } from '../../utils';

interface EvaluateFormulaDialogProps {
  isOpen: boolean;
  onClose: () => void;
  cellId: CellId | null;
  formula: string;
  cells: Record<CellId, CellData>;
  sheetName: string;
}

const EvaluateFormulaDialog: React.FC<EvaluateFormulaDialogProps> = ({
  isOpen,
  onClose,
  cellId,
  formula,
  cells,
  sheetName,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [hasSteppedCurrent, setHasSteppedCurrent] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const evaluateBtnRef = useRef<HTMLButtonElement>(null);

  const steps: FormulaEvalStep[] = useMemo(() => {
    if (!isOpen || !formula || !formula.startsWith('=')) return [];
    return evaluateFormulaSteps(formula, cells, sheetName);
  }, [isOpen, formula, cells, sheetName]);

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      setHasSteppedCurrent(false);
      window.setTimeout(() => evaluateBtnRef.current?.focus(), 60);
    }
  }, [isOpen, cellId, formula]);

  useOverlayLayer({
    isOpen,
    onClose,
    trapFocus: true,
    restoreFocus: true,
    containerRef: dialogRef,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  if (!isOpen) return null;

  const isFormula = Boolean(formula && formula.startsWith('='));
  const currentStep = steps[stepIndex] || null;
  const isAtEnd = steps.length === 0 || (stepIndex >= steps.length - 1 && hasSteppedCurrent);

  const handleEvaluateNext = () => {
    if (steps.length === 0) return;
    if (!hasSteppedCurrent) {
      setHasSteppedCurrent(true);
      return;
    }
    if (stepIndex < steps.length - 1) {
      setStepIndex((prev) => prev + 1);
      setHasSteppedCurrent(false);
    }
  };

  const handleRestart = () => {
    setStepIndex(0);
    setHasSteppedCurrent(false);
  };

  const renderHighlightedExpression = (step: FormulaEvalStep) => {
    const { expression, highlightStart, highlightEnd } = step;
    const before = expression.slice(0, highlightStart);
    const active = expression.slice(highlightStart, highlightEnd);
    const after = expression.slice(highlightEnd);
    return (
      <>
        <span>{before}</span>
        <span className="underline decoration-2 decoration-[var(--lt-accent)] bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] font-bold px-0.5 rounded-sm">
          {active}
        </span>
        <span>{after}</span>
      </>
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      {...backdropHandlers}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="evaluate-formula-title"
        className="w-full max-w-lg rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
          <div className="flex items-center gap-2">
            <Calculator size={16} className="text-[var(--lt-accent-text)]" />
            <h2 id="evaluate-formula-title" className="text-sm font-semibold">
              Evaluate Formula
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Evaluate Formula"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between text-xs">
            <div>
              <span className="text-[var(--lt-text-muted)] mr-1.5">Reference:</span>
              <span className="font-mono font-semibold text-[var(--lt-text-primary)]">
                {sheetName}!{cellId || 'A1'}
              </span>
            </div>
            {steps.length > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-[var(--lt-text-muted)]">
                Step {Math.min(stepIndex + 1, steps.length)} / {steps.length}
              </span>
            )}
          </div>

          {!isFormula ? (
            <div className="rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] p-4 text-xs text-[var(--lt-text-secondary)]">
              Select a cell containing a formula starting with <span className="font-mono font-semibold">=</span> to step through its evaluation.
            </div>
          ) : (
            <>
              <div>
                <div className="text-[11px] font-medium text-[var(--lt-text-muted)] mb-1">
                  Evaluation Expression (underlined part evaluates next)
                </div>
                <div className="min-h-[76px] p-3 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] font-mono text-xs leading-relaxed break-all text-[var(--lt-text-primary)]">
                  {currentStep ? renderHighlightedExpression(currentStep) : formula}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-medium text-[var(--lt-text-muted)] mb-1">
                  Sub-Expression Result
                </div>
                <div className="min-h-[40px] px-3 py-2 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] font-mono text-xs flex items-center text-[var(--lt-accent-text)] font-semibold break-all">
                  {currentStep
                    ? hasSteppedCurrent
                      ? currentStep.evaluated
                      : 'Click "Evaluate" to compute underlined segment'
                    : '—'}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[var(--lt-border)] bg-[var(--lt-bg-surface)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleRestart}
            disabled={!isFormula || (stepIndex === 0 && !hasSteppedCurrent)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-[var(--lt-border)] hover:bg-[var(--lt-bg-hover)] disabled:opacity-40 disabled:pointer-events-none"
          >
            <RotateCcw size={13} />
            Restart
          </button>

          <div className="flex items-center gap-2">
            <button
              ref={evaluateBtnRef}
              type="button"
              onClick={handleEvaluateNext}
              disabled={!isFormula || isAtEnd}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--lt-accent)] text-white hover:opacity-95 disabled:opacity-40 disabled:pointer-events-none"
            >
              <StepForward size={13} />
              {hasSteppedCurrent && stepIndex < steps.length - 1 ? 'Next Step' : 'Evaluate'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--lt-border)] hover:bg-[var(--lt-bg-hover)]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default EvaluateFormulaDialog;
