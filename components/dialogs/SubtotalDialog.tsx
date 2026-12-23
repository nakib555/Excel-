import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Calculator, AlertCircle, Trash2 } from 'lucide-react';
import { CellData, CellId } from '../../types';
import {
  SUBTOTAL_FUNCTIONS,
  extractSourceDataset,
  useBackdropDismiss,
  useOverlayLayer,
} from '../../utils';

export interface SubtotalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  cells: Record<CellId, CellData>;
  selectionRange: CellId[] | null;
  activeCell: CellId | null;
  onApplySubtotals: (options: {
    groupByHeader: string;
    functionCode: number;
    subtotalHeaders: string[];
    replaceExisting: boolean;
    summaryBelowData: boolean;
  }) => void;
  onRemoveSubtotals: () => void;
}

const SubtotalDialog: React.FC<SubtotalDialogProps> = ({
  isOpen,
  onClose,
  cells,
  selectionRange,
  activeCell,
  onApplySubtotals,
  onRemoveSubtotals,
}) => {
  const dataset = useMemo(
    () => extractSourceDataset(cells, null, selectionRange, activeCell),
    [cells, selectionRange, activeCell]
  );

  const [groupByHeader, setGroupByHeader] = useState<string>('');
  const [functionCode, setFunctionCode] = useState<number>(9);
  const [subtotalHeaders, setSubtotalHeaders] = useState<string[]>([]);
  const [replaceExisting, setReplaceExisting] = useState<boolean>(true);
  const [summaryBelowData, setSummaryBelowData] = useState<boolean>(true);

  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !dataset) return;
    const defaultGroup =
      dataset.headers.find((h) => !dataset.numericHeaders.includes(h)) ||
      dataset.headers[0] ||
      '';
    setGroupByHeader(defaultGroup);
    setFunctionCode(9);
    const defaultTargets =
      dataset.numericHeaders.length > 0
        ? dataset.numericHeaders
        : dataset.headers.filter((h) => h !== defaultGroup).slice(-1);
    setSubtotalHeaders(defaultTargets);
    setReplaceExisting(true);
    setSummaryBelowData(true);
  }, [isOpen, dataset]);

  useOverlayLayer({
    isOpen,
    onClose,
    trapFocus: true,
    restoreFocus: true,
    containerRef: dialogRef,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  if (!isOpen) return null;

  const toggleHeader = (header: string) => {
    setSubtotalHeaders((prev) =>
      prev.includes(header) ? prev.filter((h) => h !== header) : [...prev, header]
    );
  };

  const handleApply = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!groupByHeader || subtotalHeaders.length === 0) return;
    onApplySubtotals({
      groupByHeader,
      functionCode,
      subtotalHeaders,
      replaceExisting,
      summaryBelowData,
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
        aria-labelledby="subtotal-dialog-title"
        className="w-full max-w-md rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
          <div className="flex items-center gap-2">
            <Calculator size={16} className="text-[var(--lt-accent-text)]" />
            <h2 id="subtotal-dialog-title" className="text-sm font-semibold">
              Data Subtotals ({dataset?.rangeRef || 'No Table'})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Subtotals Dialog"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)]"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleApply} className="flex-1 overflow-y-auto p-4 space-y-4">
          {!dataset ? (
            <div className="flex items-center gap-2 p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs">
              <AlertCircle size={15} className="text-amber-500 shrink-0" />
              <span>Select a table with column headers and data rows before inserting subtotals.</span>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                  At Each Change In
                </label>
                <select
                  value={groupByHeader}
                  onChange={(e) => setGroupByHeader(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs text-[var(--lt-text-primary)]"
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
                  Use Function
                </label>
                <select
                  value={functionCode}
                  onChange={(e) => setFunctionCode(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs text-[var(--lt-text-primary)]"
                >
                  {SUBTOTAL_FUNCTIONS.map((fn) => (
                    <option key={fn.code} value={fn.code}>
                      {fn.label} (=SUBTOTAL({fn.code}, ...))
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1.5">
                  Add Subtotal To Columns
                </label>
                <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] p-2 space-y-1.5">
                  {dataset.headers.map((h) => (
                    <label
                      key={h}
                      className="flex items-center gap-2 text-xs text-[var(--lt-text-primary)] cursor-pointer px-1.5 py-1 rounded hover:bg-[var(--lt-bg-hover)]"
                    >
                      <input
                        type="checkbox"
                        checked={subtotalHeaders.includes(h)}
                        onChange={() => toggleHeader(h)}
                        className="rounded accent-[var(--lt-accent)]"
                      />
                      <span>{h}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2 text-xs text-[var(--lt-text-secondary)]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="rounded accent-[var(--lt-accent)]"
                  />
                  Replace current subtotals
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={summaryBelowData}
                    onChange={(e) => setSummaryBelowData(e.target.checked)}
                    className="rounded accent-[var(--lt-accent)]"
                  />
                  Summary below data (with Grand Total)
                </label>
              </div>
            </>
          )}

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--lt-border)]">
            <button
              type="button"
              disabled={!dataset}
              onClick={() => {
                onRemoveSubtotals();
                onClose();
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-500/40 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40"
            >
              <Trash2 size={13} />
              Remove All
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg border border-[var(--lt-border)] text-xs font-medium text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!dataset || subtotalHeaders.length === 0}
                className="px-4 py-1.5 rounded-lg bg-[var(--lt-accent-cta)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-45"
              >
                Apply Subtotals
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default SubtotalDialog;
