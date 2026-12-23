import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Table2, Layers, Check, AlertCircle } from 'lucide-react';
import { CellData, CellId, PivotAggregationType } from '../../types';
import {
  buildCrossTabPivot,
  cn,
  extractSourceDataset,
  getRange,
  useBackdropDismiss,
  useOverlayLayer,
} from '../../utils';

export interface PivotBuilderDialogProps {
  isOpen: boolean;
  onClose: () => void;
  cells: Record<CellId, CellData>;
  sheetName: string;
  selectionRange: CellId[] | null;
  activeCell: CellId | null;
  onCreatePivot: (options: {
    sourceRange: string;
    rowFields: string[];
    colField?: string;
    valueField: string;
    aggregation: PivotAggregationType;
    sortBy: 'keyAsc' | 'keyDesc' | 'totalDesc';
    showRowGrandTotals: boolean;
    showColGrandTotals: boolean;
    destinationMode: 'newSheet' | 'existingCell';
    targetCellId: string;
    useDynamicFormula: boolean;
  }) => void;
}

const AGG_OPTIONS: Array<{ value: PivotAggregationType; label: string }> = [
  { value: 'SUM', label: 'Sum' },
  { value: 'COUNT', label: 'Count Numbers' },
  { value: 'COUNTA', label: 'Count All' },
  { value: 'AVERAGE', label: 'Average' },
  { value: 'MIN', label: 'Min' },
  { value: 'MAX', label: 'Max' },
  { value: 'COUNTDISTINCT', label: 'Distinct Count' },
];

const parseRangeSelection = (rangeInput: string): CellId[] | null => {
  const clean = rangeInput.trim().toUpperCase().replace(/\$/g, '');
  const parts = clean.split(':').map((s) => s.trim());
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expanded = getRange(parts[0], parts[1]);
  return expanded.length > 1 ? expanded : null;
};

const PivotBuilderDialog: React.FC<PivotBuilderDialogProps> = ({
  isOpen,
  onClose,
  cells,
  sheetName,
  selectionRange,
  activeCell,
  onCreatePivot,
}) => {
  const initialDataset = useMemo(
    () => extractSourceDataset(cells, null, selectionRange, activeCell),
    [cells, selectionRange, activeCell]
  );

  const [sourceRangeInput, setSourceRangeInput] = useState<string>('');
  const [rowFields, setRowFields] = useState<string[]>([]);
  const [colField, setColField] = useState<string>('');
  const [valueField, setValueField] = useState<string>('');
  const [aggregation, setAggregation] = useState<PivotAggregationType>('SUM');
  const [sortBy, setSortBy] = useState<'keyAsc' | 'keyDesc' | 'totalDesc'>('keyAsc');
  const [showRowGrandTotals, setShowRowGrandTotals] = useState<boolean>(true);
  const [showColGrandTotals, setShowColGrandTotals] = useState<boolean>(true);
  const [destinationMode, setDestinationMode] = useState<'newSheet' | 'existingCell'>('newSheet');
  const [targetCellId, setTargetCellId] = useState<string>('A1');
  const [useDynamicFormula, setUseDynamicFormula] = useState<boolean>(false);

  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialDataset) {
      setSourceRangeInput(initialDataset.rangeRef);
      const nonNumeric = initialDataset.headers.filter((h) => !initialDataset.numericHeaders.includes(h));
      const defaultRow = nonNumeric[0] || initialDataset.headers[0] || '';
      const defaultCol = nonNumeric[1] || '';
      const defaultVal =
        initialDataset.numericHeaders[0] ||
        initialDataset.headers[initialDataset.headers.length - 1] ||
        '';
      setRowFields(defaultRow ? [defaultRow] : []);
      setColField(defaultCol && defaultCol !== defaultRow ? defaultCol : '');
      setValueField(defaultVal);
    } else {
      setSourceRangeInput('');
      setRowFields([]);
      setColField('');
      setValueField('');
    }
    setAggregation('SUM');
    setSortBy('keyAsc');
    setShowRowGrandTotals(true);
    setShowColGrandTotals(true);
    setDestinationMode('newSheet');
    setTargetCellId('A1');
    setUseDynamicFormula(false);
  }, [isOpen, initialDataset]);

  useOverlayLayer({
    isOpen,
    onClose,
    trapFocus: true,
    restoreFocus: true,
    containerRef: dialogRef,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  const dataset = useMemo(() => {
    const hasValidCustomRange = Boolean(parseRangeSelection(sourceRangeInput));
    return extractSourceDataset(
      cells,
      hasValidCustomRange ? sourceRangeInput : null,
      selectionRange,
      activeCell
    );
  }, [cells, sourceRangeInput, selectionRange, activeCell]);

  const preview = useMemo(() => {
    if (!dataset || rowFields.length === 0 || !valueField) return null;
    return buildCrossTabPivot({
      dataset,
      sourceSheetName: sheetName,
      rowFields,
      colField: colField || undefined,
      valueField,
      aggregation,
      sortBy,
      showRowGrandTotals,
      showColGrandTotals,
      targetStartCellId: destinationMode === 'newSheet' ? 'A1' : targetCellId || 'A1',
      useDynamicFormula,
    });
  }, [
    dataset,
    sheetName,
    rowFields,
    colField,
    valueField,
    aggregation,
    sortBy,
    showRowGrandTotals,
    showColGrandTotals,
    destinationMode,
    targetCellId,
    useDynamicFormula,
  ]);

  if (!isOpen) return null;

  const toggleRowField = (header: string) => {
    setRowFields((prev) => {
      if (prev.includes(header)) {
        return prev.length > 1 ? prev.filter((h) => h !== header) : prev;
      }
      return [...prev, header];
    });
    if (colField === header) setColField('');
  };

  const handleApply = () => {
    if (!dataset || !preview) return;
    onCreatePivot({
      sourceRange: dataset.rangeRef,
      rowFields,
      colField: colField || undefined,
      valueField,
      aggregation,
      sortBy,
      showRowGrandTotals,
      showColGrandTotals,
      destinationMode,
      targetCellId: destinationMode === 'newSheet' ? 'A1' : targetCellId.trim().toUpperCase() || 'A1',
      useDynamicFormula,
    });
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-3 sm:p-4"
      {...backdropHandlers}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pivot-builder-title"
        className="w-full max-w-3xl rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
          <div className="flex items-center gap-2">
            <Table2 size={16} className="text-[var(--lt-accent-text)]" />
            <h2 id="pivot-builder-title" className="text-sm font-semibold">
              Cross-Tab Pivot Summary Builder
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pivot Builder"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!dataset ? (
            <div className="flex items-center gap-2 p-4 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-[var(--lt-text-primary)]">
              <AlertCircle size={16} className="text-amber-500 shrink-0" />
              <span>
                Select a multi-row table with a header row first, then open Cross-Tab Pivot Summary.
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                    Source Range
                  </label>
                  <input
                    type="text"
                    value={sourceRangeInput}
                    onChange={(e) => setSourceRangeInput(e.target.value)}
                    placeholder="e.g. A1:D20"
                    className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs font-mono text-[var(--lt-text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                    Output Target
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={destinationMode}
                      onChange={(e) => setDestinationMode(e.target.value as 'newSheet' | 'existingCell')}
                      className="flex-1 h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs text-[var(--lt-text-primary)]"
                    >
                      <option value="newSheet">New Summary Sheet</option>
                      <option value="existingCell">Existing Sheet Cell</option>
                    </select>
                    {destinationMode === 'existingCell' && (
                      <input
                        type="text"
                        value={targetCellId}
                        onChange={(e) => setTargetCellId(e.target.value)}
                        placeholder="F1"
                        className="w-24 h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs font-mono text-[var(--lt-text-primary)]"
                      />
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Row Fields */}
                <div className="p-3 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)]">
                      Row Groups
                    </span>
                    <Layers size={13} className="text-[var(--lt-text-muted)]" />
                  </div>
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {dataset.headers.map((header) => {
                      const active = rowFields.includes(header);
                      return (
                        <button
                          key={header}
                          type="button"
                          onClick={() => toggleRowField(header)}
                          className={cn(
                            'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-left transition-colors',
                            active
                              ? 'bg-[var(--lt-accent-subtle)] text-[var(--lt-accent-text)] font-semibold'
                              : 'hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-secondary)]'
                          )}
                        >
                          <span className="truncate">{header}</span>
                          {active && <Check size={12} />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Column Field + Sort */}
                <div className="p-3 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                      Column Split (Optional)
                    </label>
                    <select
                      value={colField}
                      onChange={(e) => setColField(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-xs text-[var(--lt-text-primary)]"
                    >
                      <option value="">None (1D Group Summary)</option>
                      {dataset.headers
                        .filter((h) => !rowFields.includes(h))
                        .map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                      Row Sort Order
                    </label>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'keyAsc' | 'keyDesc' | 'totalDesc')}
                      className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-xs text-[var(--lt-text-primary)]"
                    >
                      <option value="keyAsc">Label (A → Z)</option>
                      <option value="keyDesc">Label (Z → A)</option>
                      <option value="totalDesc">Total Value (High → Low)</option>
                    </select>
                  </div>
                </div>

                {/* Value Field + Options */}
                <div className="p-3 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                      Value Column
                    </label>
                    <select
                      value={valueField}
                      onChange={(e) => setValueField(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-xs text-[var(--lt-text-primary)]"
                    >
                      {dataset.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                      Aggregation
                    </label>
                    <select
                      value={aggregation}
                      onChange={(e) => setAggregation(e.target.value as PivotAggregationType)}
                      className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-xs text-[var(--lt-text-primary)]"
                    >
                      {AGG_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--lt-text-secondary)]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showRowGrandTotals}
                    onChange={(e) => setShowRowGrandTotals(e.target.checked)}
                    className="rounded accent-[var(--lt-accent)]"
                  />
                  Row Grand Totals
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showColGrandTotals}
                    onChange={(e) => setShowColGrandTotals(e.target.checked)}
                    className="rounded accent-[var(--lt-accent)]"
                  />
                  Column Grand Totals
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useDynamicFormula}
                    onChange={(e) => setUseDynamicFormula(e.target.checked)}
                    className="rounded accent-[var(--lt-accent)]"
                  />
                  Insert as Dynamic Spill Formula ({colField ? '=PIVOTBY' : '=GROUPBY'})
                </label>
              </div>

              {preview && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[var(--lt-text-secondary)]">
                    <span className="font-semibold uppercase tracking-wide">Live Summary Preview</span>
                    {useDynamicFormula && (
                      <code className="px-2 py-0.5 rounded bg-[var(--lt-bg-subtle)] border border-[var(--lt-border)] font-mono text-[10px]">
                        {preview.formulaPreview}
                      </code>
                    )}
                  </div>
                  <div className="overflow-auto max-h-52 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
                    <table className="w-full text-xs border-collapse">
                      <tbody>
                        {preview.matrix.slice(0, 12).map((rowVals, rIdx) => {
                          const isHeader = rIdx === 0;
                          const isTotal =
                            showColGrandTotals && rIdx === preview.matrix.length - 1;
                          return (
                            <tr
                              key={rIdx}
                              className={cn(
                                isHeader
                                  ? 'bg-[var(--lt-bg-subtle)] font-semibold'
                                  : isTotal
                                  ? 'bg-[var(--lt-accent-subtle)] font-semibold'
                                  : 'border-t border-[var(--lt-border-subtle)]'
                              )}
                            >
                              {rowVals.map((val, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={cn(
                                    'px-2.5 py-1.5 whitespace-nowrap',
                                    cIdx > 0 && 'text-right font-mono'
                                  )}
                                >
                                  {typeof val === 'number'
                                    ? Number(val.toFixed(2)).toLocaleString()
                                    : String(val)}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-[var(--lt-border)] text-xs font-medium text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!preview}
            onClick={handleApply}
            className="px-4 py-1.5 rounded-lg bg-[var(--lt-accent-cta)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-45"
          >
            Insert Pivot Summary
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default PivotBuilderDialog;
