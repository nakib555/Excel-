import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Columns3 } from 'lucide-react';
import { CellData, CellId } from '../../types';
import {
  TextSplitMode,
  TextToColumnsConfig,
  buildTextToColumnsPreview,
  cn,
  parseCellId,
  useBackdropDismiss,
  useOverlayLayer,
} from '../../utils';

export interface TextToColumnsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  cells: Record<CellId, CellData>;
  targetCellIds: CellId[];
  onApplySplit: (sourceCellIds: CellId[], config: TextToColumnsConfig) => void;
}

const DELIMITER_CHOICES = [
  { id: 'comma', label: 'Comma (,)', char: ',' },
  { id: 'tab', label: 'Tab (\\t)', char: '\t' },
  { id: 'semicolon', label: 'Semicolon (;)', char: ';' },
  { id: 'space', label: 'Space', char: ' ' },
  { id: 'pipe', label: 'Pipe (|)', char: '|' },
];

const TextToColumnsDialog: React.FC<TextToColumnsDialogProps> = ({
  isOpen,
  onClose,
  cells,
  targetCellIds,
  onApplySplit,
}) => {
  const [mode, setMode] = useState<TextSplitMode>('delimited');
  const [selectedDelims, setSelectedDelims] = useState<string[]>([',']);
  const [customDelim, setCustomDelim] = useState<string>('');
  const [treatConsecutiveAsOne, setTreatConsecutiveAsOne] = useState<boolean>(false);
  const [textQualifier, setTextQualifier] = useState<'"' | "'" | 'none'>('"');
  const [trimWhitespace, setTrimWhitespace] = useState<boolean>(true);
  const [fixedBreaksInput, setFixedBreaksInput] = useState<string>('5, 12');
  const [destinationCell, setDestinationCell] = useState<string>('');

  const dialogRef = useRef<HTMLDivElement>(null);

  const orderedSourceIds = useMemo(() => {
    return targetCellIds
      .map((id) => ({ id, coords: parseCellId(id) }))
      .filter((x): x is { id: CellId; coords: { col: number; row: number } } => Boolean(x.coords))
      .sort((a, b) => (a.coords.row !== b.coords.row ? a.coords.row - b.coords.row : a.coords.col - b.coords.col))
      .map((x) => x.id);
  }, [targetCellIds]);

  useEffect(() => {
    if (!isOpen) return;
    setMode('delimited');
    setSelectedDelims([',']);
    setCustomDelim('');
    setTreatConsecutiveAsOne(false);
    setTextQualifier('"');
    setTrimWhitespace(true);
    setFixedBreaksInput('5, 12');
    setDestinationCell(orderedSourceIds[0] || 'A1');
  }, [isOpen, orderedSourceIds]);

  useOverlayLayer({
    isOpen,
    onClose,
    trapFocus: true,
    restoreFocus: true,
    containerRef: dialogRef,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  const config: TextToColumnsConfig = useMemo(() => {
    const fixedBreakOffsets = fixedBreaksInput
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => Number.isInteger(n) && n > 0);
    const delims = customDelim ? [...selectedDelims, customDelim[0]] : selectedDelims;
    return {
      mode,
      delimiters: delims,
      treatConsecutiveAsOne,
      textQualifier,
      trimWhitespace,
      fixedBreakOffsets,
      destinationCellId: destinationCell.trim().toUpperCase() || undefined,
    };
  }, [
    mode,
    selectedDelims,
    customDelim,
    treatConsecutiveAsOne,
    textQualifier,
    trimWhitespace,
    fixedBreaksInput,
    destinationCell,
  ]);

  const sampleLines = useMemo(() => {
    return orderedSourceIds
      .map((id) => String(cells[id]?.value ?? cells[id]?.raw ?? ''))
      .filter((txt) => txt.trim() !== '')
      .slice(0, 8);
  }, [orderedSourceIds, cells]);

  const preview = useMemo(
    () => buildTextToColumnsPreview(sampleLines, config),
    [sampleLines, config]
  );

  if (!isOpen) return null;

  const toggleDelimiter = (char: string) => {
    setSelectedDelims((prev) =>
      prev.includes(char) ? prev.filter((c) => c !== char) : [...prev, char]
    );
  };

  const handleApply = () => {
    if (orderedSourceIds.length === 0) return;
    onApplySplit(orderedSourceIds, config);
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
        aria-labelledby="ttc-dialog-title"
        className="w-full max-w-xl rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
          <div className="flex items-center gap-2">
            <Columns3 size={16} className="text-[var(--lt-accent-text)]" />
            <h2 id="ttc-dialog-title" className="text-sm font-semibold">
              Text to Columns Split
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Text to Columns Dialog"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('delimited')}
              className={cn(
                'px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors',
                mode === 'delimited'
                  ? 'bg-[var(--lt-accent)] text-white'
                  : 'border border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
              )}
            >
              Delimited
            </button>
            <button
              type="button"
              onClick={() => setMode('fixedWidth')}
              className={cn(
                'px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors',
                mode === 'fixedWidth'
                  ? 'bg-[var(--lt-accent)] text-white'
                  : 'border border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
              )}
            >
              Fixed Width
            </button>
          </div>

          {mode === 'delimited' ? (
            <div className="space-y-3 p-3 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)]">
                Delimiters
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {DELIMITER_CHOICES.map((d) => (
                  <label
                    key={d.id}
                    className="inline-flex items-center gap-2 text-xs text-[var(--lt-text-primary)] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedDelims.includes(d.char)}
                      onChange={() => toggleDelimiter(d.char)}
                      className="rounded accent-[var(--lt-accent)]"
                    />
                    {d.label}
                  </label>
                ))}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[var(--lt-text-secondary)]">Other:</span>
                  <input
                    type="text"
                    maxLength={1}
                    value={customDelim}
                    onChange={(e) => setCustomDelim(e.target.value)}
                    placeholder="/"
                    aria-label="Custom delimiter character"
                    className="w-10 h-7 px-1.5 rounded border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-xs font-mono text-center"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--lt-border-subtle)]">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--lt-text-secondary)] mb-1">
                    Text Qualifier
                  </label>
                  <select
                    value={textQualifier}
                    onChange={(e) => setTextQualifier(e.target.value as '"' | "'" | 'none')}
                    className="w-full h-8 px-2 rounded border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-xs"
                  >
                    <option value='"'>Double Quote (")</option>
                    <option value="'">Single Quote (')</option>
                    <option value="none">None</option>
                  </select>
                </div>

                <div className="flex flex-col justify-center gap-1.5 text-xs text-[var(--lt-text-secondary)]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={treatConsecutiveAsOne}
                      onChange={(e) => setTreatConsecutiveAsOne(e.target.checked)}
                      className="rounded accent-[var(--lt-accent)]"
                    />
                    Treat consecutive delimiters as one
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={trimWhitespace}
                      onChange={(e) => setTrimWhitespace(e.target.checked)}
                      className="rounded accent-[var(--lt-accent)]"
                    />
                    Trim surrounding spaces
                  </label>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2 p-3 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)]">
                Column Break Character Offsets (comma-separated)
              </label>
              <input
                type="text"
                value={fixedBreaksInput}
                onChange={(e) => setFixedBreaksInput(e.target.value)}
                placeholder="e.g. 4, 12, 20"
                className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-xs font-mono"
              />
            </div>
          )}

          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-[var(--lt-text-secondary)] shrink-0">
              Destination Top-Left Cell:
            </label>
            <input
              type="text"
              value={destinationCell}
              onChange={(e) => setDestinationCell(e.target.value)}
              placeholder="A1"
              className="w-28 h-8 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)]">
              Live Split Preview ({preview.maxCols} column{preview.maxCols === 1 ? '' : 's'})
            </div>
            <div className="overflow-auto max-h-44 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
              {preview.rows.length === 0 ? (
                <div className="p-4 text-xs text-[var(--lt-text-muted)] text-center">
                  No text cells in current selection.
                </div>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[var(--lt-bg-subtle)] text-[var(--lt-text-secondary)]">
                      {Array.from({ length: preview.maxCols }, (_, idx) => (
                        <th key={idx} className="px-2.5 py-1.5 text-left font-medium border-r border-[var(--lt-border-subtle)] last:border-r-0">
                          Col {idx + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((parts, rIdx) => (
                      <tr key={rIdx} className="border-t border-[var(--lt-border-subtle)]">
                        {Array.from({ length: preview.maxCols }, (_, cIdx) => (
                          <td key={cIdx} className="px-2.5 py-1.5 border-r border-[var(--lt-border-subtle)] last:border-r-0 whitespace-nowrap font-mono">
                            {parts[cIdx] ?? ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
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
            disabled={sampleLines.length === 0}
            onClick={handleApply}
            className="px-4 py-1.5 rounded-lg bg-[var(--lt-accent-cta)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-45"
          >
            Split Columns
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default TextToColumnsDialog;
