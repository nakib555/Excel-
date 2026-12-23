import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Target, CheckCircle2, AlertTriangle, RotateCcw, Play } from 'lucide-react';
import { CellId, Sheet } from '../../types';
import {
  GoalSeekResult,
  parseCellId,
  solveGoalSeek,
  useBackdropDismiss,
  useOverlayLayer,
} from '../../utils';

interface GoalSeekDialogProps {
  isOpen: boolean;
  onClose: () => void;
  sheets: Sheet[];
  activeSheetId: string;
  activeCell: CellId | null;
  onApplySolution: (args: {
    targetSheetId: string;
    targetCellId: CellId;
    changingSheetId: string;
    changingCellId: CellId;
    newValue: number;
  }) => void;
}

const normalizeRefInput = (val: string): string =>
  val.trim().toUpperCase().replace(/\$/g, '');

const parseQualifiedCellRef = (
  input: string,
  fallbackSheet: Sheet,
  sheets: Sheet[]
): { sheet: Sheet; cellId: CellId } | null => {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const bangIdx = trimmed.lastIndexOf('!');
  if (bangIdx > 0) {
    let rawSheet = trimmed.slice(0, bangIdx).trim();
    if (rawSheet.startsWith("'") && rawSheet.endsWith("'") && rawSheet.length >= 2) {
      rawSheet = rawSheet.slice(1, -1).replace(/''/g, "'");
    }
    const cellPart = normalizeRefInput(trimmed.slice(bangIdx + 1));
    const sheet = sheets.find((s) => s.name.toLowerCase() === rawSheet.toLowerCase());
    if (!sheet || !parseCellId(cellPart)) return null;
    return { sheet, cellId: cellPart };
  }

  const normalized = normalizeRefInput(trimmed);
  if (!parseCellId(normalized)) return null;
  return { sheet: fallbackSheet, cellId: normalized };
};

const GoalSeekDialog: React.FC<GoalSeekDialogProps> = ({
  isOpen,
  onClose,
  sheets,
  activeSheetId,
  activeCell,
  onApplySolution,
}) => {
  const activeSheet = useMemo(
    () => sheets.find((s) => s.id === activeSheetId) || sheets[0],
    [sheets, activeSheetId]
  );

  const [targetSheetId, setTargetSheetId] = useState<string>(activeSheetId);
  const [targetCellInput, setTargetCellInput] = useState<string>('A1');
  const [desiredValueInput, setDesiredValueInput] = useState<string>('0');
  const [changingCellInput, setChangingCellInput] = useState<string>('');
  const [result, setResult] = useState<GoalSeekResult | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const toValueInputRef = useRef<HTMLInputElement>(null);

  // Initialize sensible defaults whenever dialog opens
  useEffect(() => {
    if (!isOpen || !activeSheet) return;
    setTargetSheetId(activeSheet.id);
    const activeCellData = activeCell ? activeSheet.cells[activeCell] : undefined;
    if (activeCell && activeCellData?.raw?.startsWith('=')) {
      setTargetCellInput(activeCell);
    } else {
      const firstFormulaCell = Object.values(activeSheet.cells).find((c) =>
        (c?.raw || '').trim().startsWith('=')
      );
      setTargetCellInput(firstFormulaCell?.id || activeCell || 'A1');
    }
    setDesiredValueInput('0');
    setChangingCellInput('');
    setResult(null);
    setFormError(null);
    window.setTimeout(() => toValueInputRef.current?.focus(), 60);
  }, [isOpen, activeSheet, activeCell]);

  useOverlayLayer({
    isOpen,
    onClose,
    trapFocus: true,
    restoreFocus: true,
    containerRef: dialogRef,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  const selectedTargetSheet = useMemo(
    () => sheets.find((s) => s.id === targetSheetId) || activeSheet,
    [sheets, targetSheetId, activeSheet]
  );

  const resolvedTarget = useMemo(() => {
    if (!selectedTargetSheet) return null;
    return parseQualifiedCellRef(targetCellInput, selectedTargetSheet, sheets);
  }, [targetCellInput, selectedTargetSheet, sheets]);

  const resolvedChanging = useMemo(() => {
    const baseSheet = resolvedTarget?.sheet || selectedTargetSheet;
    if (!baseSheet) return null;
    return parseQualifiedCellRef(changingCellInput, baseSheet, sheets);
  }, [changingCellInput, resolvedTarget, selectedTargetSheet, sheets]);

  const targetCellPreview = useMemo(() => {
    if (!resolvedTarget) return null;
    return resolvedTarget.sheet.cells[resolvedTarget.cellId] || null;
  }, [resolvedTarget]);

  const changingCellPreview = useMemo(() => {
    if (!resolvedChanging) return null;
    return resolvedChanging.sheet.cells[resolvedChanging.cellId] || null;
  }, [resolvedChanging]);

  if (!isOpen) return null;

  const handleSolve = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(null);

    if (!resolvedTarget) {
      setFormError('Enter a valid cell reference in "Set cell" (for example, C5).');
      return;
    }
    const desired = Number(desiredValueInput.trim());
    if (desiredValueInput.trim() === '' || !Number.isFinite(desired)) {
      setFormError('Enter a valid finite number in "To value".');
      return;
    }
    if (!resolvedChanging) {
      setFormError('Enter a valid cell reference in "By changing cell" (for example, B2).');
      return;
    }

    const solved = solveGoalSeek({
      sheets,
      targetSheetName: resolvedTarget.sheet.name,
      targetCellId: resolvedTarget.cellId,
      desiredValue: desired,
      changingSheetName: resolvedChanging.sheet.name,
      changingCellId: resolvedChanging.cellId,
    });

    if (solved.error && solved.solution === null) {
      setResult(null);
      setFormError(solved.error);
      return;
    }
    setResult(solved);
  };

  const handleApply = () => {
    if (!result || result.solution === null || !resolvedTarget || !resolvedChanging) return;
    onApplySolution({
      targetSheetId: resolvedTarget.sheet.id,
      targetCellId: resolvedTarget.cellId,
      changingSheetId: resolvedChanging.sheet.id,
      changingCellId: resolvedChanging.cellId,
      newValue: result.solution,
    });
    onClose();
  };

  const formatNum = (val: number | null | undefined): string => {
    if (val === null || val === undefined || !Number.isFinite(val)) return '—';
    return Number.isInteger(val)
      ? String(val)
      : Number(val.toPrecision(8)).toString();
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
        aria-labelledby="goal-seek-dialog-title"
        className="w-full max-w-md rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
          <div className="flex items-center gap-2">
            <Target size={16} className="text-[var(--lt-accent-text)]" />
            <h2 id="goal-seek-dialog-title" className="text-sm font-semibold">
              Goal Seek (What-If Analysis)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Goal Seek"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSolve} className="p-4 space-y-3.5">
          {sheets.length > 1 && (
            <div>
              <label
                htmlFor="goal-seek-sheet"
                className="block text-[11px] font-medium text-[var(--lt-text-muted)] mb-1"
              >
                Target Worksheet
              </label>
              <select
                id="goal-seek-sheet"
                value={targetSheetId}
                onChange={(e) => {
                  setTargetSheetId(e.target.value);
                  setResult(null);
                  setFormError(null);
                }}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs text-[var(--lt-text-primary)] focus:outline-none focus:border-[var(--lt-accent)]"
              >
                {sheets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="goal-seek-set-cell"
                className="text-[11px] font-medium text-[var(--lt-text-muted)]"
              >
                Set cell (formula cell)
              </label>
              {targetCellPreview && (
                <span className="text-[11px] font-mono text-[var(--lt-text-secondary)] truncate max-w-[180px]">
                  Current: {targetCellPreview.value || '—'}
                </span>
              )}
            </div>
            <input
              id="goal-seek-set-cell"
              type="text"
              value={targetCellInput}
              onChange={(e) => {
                setTargetCellInput(e.target.value);
                setResult(null);
                setFormError(null);
              }}
              placeholder="e.g. D4"
              className="w-full px-3 py-1.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] font-mono text-xs text-[var(--lt-text-primary)] focus:outline-none focus:border-[var(--lt-accent)]"
            />
            {targetCellPreview?.raw && (
              <div className="mt-1 text-[11px] font-mono text-[var(--lt-text-muted)] truncate">
                Formula: {targetCellPreview.raw}
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="goal-seek-to-value"
              className="block text-[11px] font-medium text-[var(--lt-text-muted)] mb-1"
            >
              To value (desired numeric outcome)
            </label>
            <input
              ref={toValueInputRef}
              id="goal-seek-to-value"
              type="number"
              step="any"
              value={desiredValueInput}
              onChange={(e) => {
                setDesiredValueInput(e.target.value);
                setResult(null);
                setFormError(null);
              }}
              placeholder="e.g. 0 or 5000"
              className="w-full px-3 py-1.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] font-mono text-xs text-[var(--lt-text-primary)] focus:outline-none focus:border-[var(--lt-accent)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="goal-seek-by-changing"
                className="text-[11px] font-medium text-[var(--lt-text-muted)]"
              >
                By changing cell (input value cell)
              </label>
              {resolvedChanging && (
                <span className="text-[11px] font-mono text-[var(--lt-text-secondary)]">
                  Current: {changingCellPreview?.raw || '0'}
                </span>
              )}
            </div>
            <input
              id="goal-seek-by-changing"
              type="text"
              value={changingCellInput}
              onChange={(e) => {
                setChangingCellInput(e.target.value);
                setResult(null);
                setFormError(null);
              }}
              placeholder="e.g. B2 or Sheet1!B2"
              className="w-full px-3 py-1.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] font-mono text-xs text-[var(--lt-text-primary)] focus:outline-none focus:border-[var(--lt-accent)]"
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400 flex items-start gap-2"
            >
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {result && (
            <div
              data-testid="goal-seek-result"
              className={`rounded-lg border p-3 text-xs space-y-2 ${
                result.converged
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : 'border-amber-500/40 bg-amber-500/10'
              }`}
            >
              <div className="flex items-center justify-between font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  {result.converged ? (
                    <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertTriangle size={14} className="text-amber-600 dark:text-amber-400" />
                  )}
                  {result.converged ? 'Solution Found' : 'Closest Approximation Found'}
                </span>
                <span className="text-[11px] font-mono text-[var(--lt-text-muted)]">
                  {result.iterations} iter
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] bg-[var(--lt-bg-surface)] rounded-md p-2 border border-[var(--lt-border)]">
                <div>
                  <div className="text-[var(--lt-text-muted)]">Changing ({resolvedChanging?.cellId})</div>
                  <div className="font-mono font-semibold text-[var(--lt-text-primary)]">
                    {formatNum(result.initialChangingValue)} → {formatNum(result.solution)}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--lt-text-muted)]">Target ({resolvedTarget?.cellId})</div>
                  <div className="font-mono font-semibold text-[var(--lt-accent-text)]">
                    {formatNum(result.achievedValue)}
                  </div>
                </div>
              </div>

              {result.error && (
                <p className="text-[11px] text-[var(--lt-text-secondary)]">{result.error}</p>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-[var(--lt-border)] flex items-center justify-between gap-2">
            {result ? (
              <button
                type="button"
                onClick={() => setResult(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-[var(--lt-border)] hover:bg-[var(--lt-bg-hover)]"
              >
                <RotateCcw size={13} />
                Reset
              </button>
            ) : (
              <span className="text-[11px] text-[var(--lt-text-muted)]">
                Safeguarded secant + bisection
              </span>
            )}

            <div className="flex items-center gap-2">
              {result && result.solution !== null ? (
                <button
                  type="button"
                  onClick={handleApply}
                  data-testid="goal-seek-apply"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--lt-accent)] text-white hover:opacity-95"
                >
                  Apply Value
                </button>
              ) : (
                <button
                  type="submit"
                  data-testid="goal-seek-solve"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--lt-accent)] text-white hover:opacity-95"
                >
                  <Play size={12} />
                  Solve
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--lt-border)] hover:bg-[var(--lt-bg-hover)]"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default GoalSeekDialog;
