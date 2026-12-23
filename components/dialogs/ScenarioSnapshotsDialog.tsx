import React, { useMemo, useRef, useState } from 'react';
import { Layers, Plus, Trash2, Play, GitCompareArrows, X } from 'lucide-react';
import { CellId, ScenarioSnapshot, Sheet } from '../../types';
import {
  buildScenarioComparisonMatrix,
  parseCellRefList,
  validateScenarioValues,
  useOverlayLayer,
} from '../../utils';

interface ScenarioSnapshotsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  sheet: Sheet;
  activeCell: CellId | null;
  selectionRange: CellId[] | null;
  scenarios: ScenarioSnapshot[];
  onSaveScenario: (scenario: ScenarioSnapshot) => void;
  onDeleteScenario: (id: string) => void;
  onApplyScenario: (scenario: ScenarioSnapshot) => void;
}

const formatDelta = (delta: number | null): string => {
  if (delta === null) return '—';
  const rounded = Math.abs(delta) < 1e-10 ? 0 : Number(delta.toFixed(4));
  return `${rounded > 0 ? '+' : ''}${rounded}`;
};

const ScenarioSnapshotsDialog: React.FC<ScenarioSnapshotsDialogProps> = ({
  isOpen,
  onClose,
  sheet,
  activeCell,
  selectionRange,
  scenarios,
  onSaveScenario,
  onDeleteScenario,
  onApplyScenario,
}) => {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [changingRefInput, setChangingRefInput] = useState('');
  const [resultRefInput, setResultRefInput] = useState('');
  const [draftValues, setDraftValues] = useState<Record<CellId, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'manage' | 'compare'>('manage');

  const dialogRef = useRef<HTMLDivElement>(null);

  useOverlayLayer({
    isOpen,
    onClose,
    closeOnEscape: true,
    trapFocus: true,
    restoreFocus: true,
    containerRef: dialogRef,
  });

  const sheetScenarios = useMemo(
    () => scenarios.filter((s) => s.sheetId === sheet.id),
    [scenarios, sheet.id]
  );

  const parsedChangingCells = useMemo(
    () => parseCellRefList(changingRefInput),
    [changingRefInput]
  );

  const parsedResultCells = useMemo(
    () => parseCellRefList(resultRefInput),
    [resultRefInput]
  );

  const comparison = useMemo(
    () => buildScenarioComparisonMatrix(sheet, sheetScenarios, parsedResultCells),
    [sheet, sheetScenarios, parsedResultCells]
  );

  if (!isOpen) return null;

  const handleLoadFromSelection = () => {
    const refs =
      selectionRange && selectionRange.length > 0
        ? selectionRange
        : activeCell
          ? [activeCell]
          : [];
    if (refs.length === 0) return;
    const capped = refs.slice(0, 12);
    setChangingRefInput(capped.join(', '));
    const nextDraft: Record<CellId, string> = {};
    for (const id of capped) {
      nextDraft[id] = String(sheet.cells[id]?.raw ?? '');
    }
    setDraftValues(nextDraft);
    setError(null);
  };

  const handleEditScenario = (s: ScenarioSnapshot) => {
    setName(s.name);
    setNote(s.note || '');
    setChangingRefInput(Object.keys(s.values).join(', '));
    setResultRefInput(s.resultCells.join(', '));
    setDraftValues({ ...s.values });
    setViewMode('manage');
    setError(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Enter a name for this scenario snapshot.');
      return;
    }
    if (parsedChangingCells.length === 0) {
      setError('Enter one or more changing cell references (e.g., B2, C2).');
      return;
    }
    const values: Record<CellId, string> = {};
    for (const id of parsedChangingCells) {
      values[id] =
        id in draftValues ? draftValues[id] : String(sheet.cells[id]?.raw ?? '');
    }
    const validationError = validateScenarioValues(sheet, values);
    if (validationError) {
      setError(validationError);
      return;
    }

    const existing = sheetScenarios.find(
      (s) => s.name.toLowerCase() === trimmedName.toLowerCase()
    );

    const snapshot: ScenarioSnapshot = {
      id: existing ? existing.id : `scn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sheetId: sheet.id,
      name: trimmedName,
      note: note.trim() || undefined,
      values,
      resultCells: parsedResultCells,
      updatedAt: Date.now(),
    };

    onSaveScenario(snapshot);
    setError(null);
    setName('');
    setNote('');
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scenario-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
          <div className="flex items-center gap-2 min-w-0">
            <Layers size={16} className="text-[var(--lt-accent-text)] shrink-0" />
            <div className="min-w-0">
              <h2 id="scenario-dialog-title" className="text-sm font-semibold truncate">
                Scenario Snapshots
              </h2>
              <p className="text-[11px] text-[var(--lt-text-muted)] truncate">
                Save, preview, compare deltas, and switch cases on {sheet.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('manage')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                viewMode === 'manage'
                  ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] border-[var(--lt-accent)]'
                  : 'border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
              }`}
            >
              Manage ({sheetScenarios.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('compare')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                viewMode === 'compare'
                  ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] border-[var(--lt-accent)]'
                  : 'border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
              }`}
            >
              <GitCompareArrows size={12} />
              Compare
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Scenario Snapshots"
              className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-4 space-y-4">
          {viewMode === 'manage' ? (
            <>
              <form
                onSubmit={handleSave}
                className="rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--lt-text-primary)]">
                    Create or Update Snapshot
                  </span>
                  <button
                    type="button"
                    onClick={handleLoadFromSelection}
                    className="text-[11px] font-medium px-2 py-1 rounded border border-[var(--lt-border)] hover:bg-[var(--lt-bg-hover)] text-[var(--lt-accent-text)] transition-colors"
                  >
                    Use Current Selection
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--lt-text-secondary)]">
                      Scenario name
                    </span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Upside Case"
                      className="w-full h-8 px-2.5 text-xs rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-canvas)] text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--lt-text-secondary)]">
                      Note (optional)
                    </span>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Assumptions or context"
                      className="w-full h-8 px-2.5 text-xs rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-canvas)] text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--lt-text-secondary)]">
                      Changing cells
                    </span>
                    <input
                      type="text"
                      value={changingRefInput}
                      onChange={(e) => setChangingRefInput(e.target.value)}
                      placeholder="e.g. B2, C2:C3"
                      className="w-full h-8 px-2.5 text-xs font-mono rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-canvas)] text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--lt-text-secondary)]">
                      Result cells to track (optional)
                    </span>
                    <input
                      type="text"
                      value={resultRefInput}
                      onChange={(e) => setResultRefInput(e.target.value)}
                      placeholder="e.g. D5"
                      className="w-full h-8 px-2.5 text-xs font-mono rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-canvas)] text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                    />
                  </label>
                </div>

                {parsedChangingCells.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-[var(--lt-text-secondary)]">
                      Snapshot values
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {parsedChangingCells.slice(0, 12).map((id) => (
                        <label key={id} className="block space-y-0.5">
                          <span className="text-[10px] font-mono text-[var(--lt-text-muted)]">
                            {id}
                          </span>
                          <input
                            type="text"
                            aria-label={`Value for ${id}`}
                            value={
                              id in draftValues
                                ? draftValues[id]
                                : String(sheet.cells[id]?.raw ?? '')
                            }
                            onChange={(e) =>
                              setDraftValues((prev) => ({ ...prev, [id]: e.target.value }))
                            }
                            className="w-full h-7 px-2 text-xs font-mono rounded border border-[var(--lt-border)] bg-[var(--lt-bg-canvas)] text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="text-xs px-2.5 py-1.5 rounded-md border border-red-300 bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800"
                  >
                    {error}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--lt-accent)] text-white hover:opacity-95 transition-opacity"
                  >
                    <Plus size={13} />
                    Save Snapshot
                  </button>
                </div>
              </form>

              {/* Saved list */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--lt-text-secondary)]">
                  Saved Scenarios on {sheet.name}
                </h3>
                {sheetScenarios.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--lt-border)] p-4 text-center text-xs text-[var(--lt-text-muted)]">
                    No snapshots saved yet. Capture a baseline and alternative inputs above to compare outcomes side by side.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--lt-border)] rounded-lg border border-[var(--lt-border)] overflow-hidden">
                    {sheetScenarios.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-[var(--lt-bg-canvas)] hover:bg-[var(--lt-bg-hover)] transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold truncate">{s.name}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--lt-bg-subtle)] text-[var(--lt-text-muted)] border border-[var(--lt-border)]">
                              {Object.keys(s.values).join(', ')}
                            </span>
                          </div>
                          {s.note && (
                            <p className="text-[11px] text-[var(--lt-text-muted)] truncate mt-0.5">
                              {s.note}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditScenario(s)}
                            className="px-2 py-1 text-[11px] rounded border border-[var(--lt-border)] hover:bg-[var(--lt-bg-surface)] text-[var(--lt-text-secondary)] transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onApplyScenario(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-[var(--lt-accent)] text-white hover:opacity-95 transition-opacity"
                          >
                            <Play size={11} />
                            Apply
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteScenario(s.id)}
                            aria-label={`Delete scenario ${s.name}`}
                            className="p-1.5 rounded text-[var(--lt-text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-[var(--lt-bg-surface)] transition-colors"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {sheetScenarios.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--lt-border)] p-6 text-center text-xs text-[var(--lt-text-muted)]">
                  Save at least one scenario in the Manage tab to view side-by-side live comparisons and deltas.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[var(--lt-border)]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[var(--lt-bg-subtle)] border-b border-[var(--lt-border)] text-[11px] font-semibold text-[var(--lt-text-secondary)]">
                      <tr>
                        <th className="py-2 px-3">Cell</th>
                        {comparison.columns.map((col) => (
                          <th key={col.id} className="py-2 px-3 font-semibold whitespace-nowrap">
                            {col.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--lt-border)]">
                      {comparison.changingCells.map((id) => (
                        <tr key={`chg_${id}`} className="bg-[var(--lt-bg-canvas)]">
                          <td className="py-1.5 px-3 font-mono font-medium text-[var(--lt-text-secondary)]">
                            {id} <span className="text-[10px] text-[var(--lt-text-muted)]">(input)</span>
                          </td>
                          {comparison.columns.map((col) => (
                            <td key={col.id} className="py-1.5 px-3 font-mono tabular-nums">
                              {col.changingValues[id] || '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                      {comparison.resultCells.map((id) => (
                        <tr key={`res_${id}`} className="bg-[var(--lt-accent-soft)]/30">
                          <td className="py-1.5 px-3 font-mono font-semibold text-[var(--lt-accent-text)]">
                            {id} <span className="text-[10px] font-normal">(result)</span>
                          </td>
                          {comparison.columns.map((col) => {
                            const delta = col.resultDeltas[id];
                            return (
                              <td key={col.id} className="py-1.5 px-3 font-mono tabular-nums">
                                <span className="font-semibold">{col.resultValues[id] || '—'}</span>
                                {!col.isCurrent && delta !== null && (
                                  <span
                                    className={`ml-1.5 text-[10px] ${
                                      delta > 0
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : delta < 0
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-[var(--lt-text-muted)]'
                                    }`}
                                  >
                                    ({formatDelta(delta)})
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ScenarioSnapshotsDialog;
