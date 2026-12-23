import React, { useMemo } from 'react';
import { Eye, Plus, Trash2, X } from 'lucide-react';
import { CellId, NamedRange, Sheet, WatchEntry } from '../types';
import { formatCellValue, parseCellId } from '../utils';

interface WatchWindowPanelProps {
  isOpen: boolean;
  onClose: () => void;
  sheets: Sheet[];
  activeSheet: Sheet;
  namedRanges: NamedRange[];
  entries: WatchEntry[];
  onAddCurrentSelection: () => void;
  onRemoveEntry: (id: string) => void;
  onClearAll: () => void;
  onJumpToCell: (sheetId: string, cellId: CellId) => void;
  hideOnMobile?: boolean;
}

const findMatchingNamedRange = (
  sheet: Sheet,
  cellId: CellId,
  namedRanges: NamedRange[]
): string => {
  const coords = parseCellId(cellId);
  if (!coords) return '—';

  for (const nr of namedRanges) {
    if (nr.sheetId && nr.sheetId !== sheet.id) continue;
    let ref = nr.ref.trim();
    if (ref.startsWith('=')) continue;
    const bang = ref.lastIndexOf('!');
    if (bang >= 0) {
      let sName = ref.slice(0, bang).trim();
      if (sName.startsWith("'") && sName.endsWith("'") && sName.length >= 2) {
        sName = sName.slice(1, -1).replace(/''/g, "'");
      }
      if (sName.toLowerCase() !== sheet.name.toLowerCase()) continue;
      ref = ref.slice(bang + 1).trim();
    }
    const clean = ref.replace(/\$/g, '').toUpperCase();
    const parts = clean.split(':');
    if (parts.length === 1 && parts[0] === cellId) {
      return nr.name;
    }
    if (parts.length === 2) {
      const start = parseCellId(parts[0]);
      const end = parseCellId(parts[1]);
      if (
        start &&
        end &&
        coords.col >= Math.min(start.col, end.col) &&
        coords.col <= Math.max(start.col, end.col) &&
        coords.row >= Math.min(start.row, end.row) &&
        coords.row <= Math.max(start.row, end.row)
      ) {
        return nr.name;
      }
    }
  }
  return '—';
};

const WatchWindowPanel: React.FC<WatchWindowPanelProps> = ({
  isOpen,
  onClose,
  sheets,
  activeSheet,
  namedRanges,
  entries,
  onAddCurrentSelection,
  onRemoveEntry,
  onClearAll,
  onJumpToCell,
  hideOnMobile = false,
}) => {
  const resolvedRows = useMemo(() => {
    return entries
      .map((entry) => {
        const sheet = sheets.find((s) => s.id === entry.sheetId);
        if (!sheet) return null;
        const cell = sheet.cells[entry.cellId];
        const style = cell?.styleId ? sheet.styles?.[cell.styleId] : undefined;
        const rawVal = cell?.value ?? cell?.raw ?? '';
        const formattedValue = rawVal !== '' ? formatCellValue(String(rawVal), style) : '(empty)';
        const rawFormula = (cell?.raw || '').startsWith('=')
          ? cell!.raw
          : cell?.raw
            ? String(cell.raw)
            : '—';
        const rangeName = findMatchingNamedRange(sheet, entry.cellId, namedRanges);
        const isCurrent =
          sheet.id === activeSheet.id && activeSheet.activeCell === entry.cellId;
        return {
          entry,
          sheetName: sheet.name,
          rangeName,
          formattedValue,
          rawFormula,
          isError: typeof rawVal === 'string' && rawVal.startsWith('#'),
          isCurrent,
        };
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r));
  }, [entries, sheets, namedRanges, activeSheet]);

  if (!isOpen) return null;

  return (
    <aside
      role="region"
      aria-label="Watch Window"
      data-testid="watch-window-panel"
      className={`fixed z-[35] bottom-14 right-2 left-2 sm:right-auto sm:left-4 sm:w-[540px] max-h-[42vh] rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] shadow-2xl flex-col overflow-hidden ${
        hideOnMobile ? 'hidden md:flex' : 'flex'
      }`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
        <div className="flex items-center gap-2 min-w-0">
          <Eye size={15} className="text-[var(--lt-accent-text)] shrink-0" />
          <h2 className="text-xs font-semibold truncate">Watch Window</h2>
          <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-[var(--lt-bg-subtle)] text-[var(--lt-text-muted)] border border-[var(--lt-border)]">
            {resolvedRows.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onAddCurrentSelection}
            data-testid="watch-add-btn"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--lt-accent)] text-white hover:opacity-95 transition-opacity"
          >
            <Plus size={12} />
            Add Watch
          </button>
          {resolvedRows.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-2 py-1 rounded-md text-xs text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] border border-[var(--lt-border)] transition-colors"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Watch Window"
            className="w-7 h-7 flex items-center justify-center rounded-md text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] transition-colors"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="overflow-auto flex-1">
        {resolvedRows.length === 0 ? (
          <div className="p-4 text-center text-xs text-[var(--lt-text-muted)]">
            Select a cell (or range) on any sheet and click <strong>Add Watch</strong> to monitor live formula values while navigating across tabs.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[var(--lt-bg-subtle)] text-[11px] font-medium text-[var(--lt-text-muted)] border-b border-[var(--lt-border)]">
              <tr>
                <th className="py-1.5 px-2.5">Sheet</th>
                <th className="py-1.5 px-2">Name</th>
                <th className="py-1.5 px-2">Cell</th>
                <th className="py-1.5 px-2">Value</th>
                <th className="py-1.5 px-2">Formula</th>
                <th className="py-1.5 px-2 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--lt-border)]">
              {resolvedRows.map((row) => (
                <tr
                  key={row.entry.id}
                  onClick={() => onJumpToCell(row.entry.sheetId, row.entry.cellId)}
                  className={`cursor-pointer transition-colors ${
                    row.isCurrent
                      ? 'bg-[var(--lt-accent-soft)]'
                      : 'hover:bg-[var(--lt-bg-hover)]'
                  }`}
                  title={`Jump to ${row.sheetName}!${row.entry.cellId}`}
                >
                  <td className="py-1.5 px-2.5 font-medium truncate max-w-[96px]">
                    {row.sheetName}
                  </td>
                  <td className="py-1.5 px-2 text-[var(--lt-text-secondary)] truncate max-w-[80px]">
                    {row.rangeName}
                  </td>
                  <td className="py-1.5 px-2 font-mono font-semibold text-[var(--lt-accent-text)]">
                    {row.entry.cellId}
                  </td>
                  <td
                    className={`py-1.5 px-2 font-mono tabular-nums truncate max-w-[110px] ${
                      row.isError
                        ? 'text-red-600 dark:text-red-400 font-semibold'
                        : 'text-[var(--lt-text-primary)]'
                    }`}
                  >
                    {row.formattedValue}
                  </td>
                  <td className="py-1.5 px-2 font-mono text-[11px] text-[var(--lt-text-muted)] truncate max-w-[150px]">
                    {row.rawFormula}
                  </td>
                  <td className="py-1.5 px-2 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveEntry(row.entry.id);
                      }}
                      aria-label={`Remove watch ${row.sheetName} ${row.entry.cellId}`}
                      className="p-1 rounded text-[var(--lt-text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-[var(--lt-bg-hover)] transition-colors"
                    >
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </aside>
  );
};

export default WatchWindowPanel;
