import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, Edit3, Check, Tag, ArrowUpRight, AlertCircle } from 'lucide-react';
import { NamedRange } from '../../types';
import { cn, isValidNamedRangeName, useOverlayLayer, useBackdropDismiss } from '../../utils';

interface NameManagerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  namedRanges: NamedRange[];
  activeSheetId: string;
  sheets: Array<{ id: string; name: string }>;
  currentSelectionRef: string;
  onSaveNamedRanges: (next: NamedRange[]) => void;
  onJumpToRef?: (ref: string, sheetId?: string) => void;
  initialCreateMode?: boolean;
  onNotify?: (message: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

const NameManagerDialog: React.FC<NameManagerDialogProps> = ({
  isOpen,
  onClose,
  namedRanges,
  activeSheetId,
  sheets,
  currentSelectionRef,
  onSaveNamedRanges,
  onJumpToRef,
  initialCreateMode = false,
  onNotify,
}) => {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftRef, setDraftRef] = useState('');
  const [draftScope, setDraftScope] = useState<string>('');
  const [draftComment, setDraftComment] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setErrorMsg(null);
      if (initialCreateMode) {
        setIsCreating(true);
        setEditingIndex(null);
        setDraftName('');
        setDraftRef(currentSelectionRef || 'A1');
        setDraftScope('');
        setDraftComment('');
        window.setTimeout(() => nameInputRef.current?.focus(), 60);
      } else {
        setIsCreating(false);
        setEditingIndex(null);
      }
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialCreateMode, currentSelectionRef]);

  useOverlayLayer({
    isOpen,
    onClose,
    trapFocus: true,
    restoreFocus: true,
    containerRef: dialogRef,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  if (!isOpen) return null;

  const startNew = () => {
    setIsCreating(true);
    setEditingIndex(null);
    setDraftName('');
    setDraftRef(currentSelectionRef || 'A1');
    setDraftScope('');
    setDraftComment('');
    setErrorMsg(null);
    window.setTimeout(() => nameInputRef.current?.focus(), 40);
  };

  const startEdit = (idx: number) => {
    const target = namedRanges[idx];
    if (!target) return;
    setIsCreating(false);
    setEditingIndex(idx);
    setDraftName(target.name);
    setDraftRef(target.ref);
    setDraftScope(target.sheetId || '');
    setDraftComment(target.comment || '');
    setErrorMsg(null);
    window.setTimeout(() => nameInputRef.current?.focus(), 40);
  };

  const cancelEditor = () => {
    setIsCreating(false);
    setEditingIndex(null);
    setErrorMsg(null);
  };

  const handleSaveEntry = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanName = draftName.trim();
    const cleanRef = draftRef.trim();

    if (!isValidNamedRangeName(cleanName)) {
      setErrorMsg(
        'Name must start with a letter, underscore, or backslash, contain no spaces, and must not match a cell reference (e.g. A1).'
      );
      return;
    }

    if (!cleanRef) {
      setErrorMsg('Enter a cell/range reference (e.g. B2:B10) or a formula (e.g. =LAMBDA(x, x*2)).');
      return;
    }

    const scopeVal = draftScope || undefined;
    const duplicateIdx = namedRanges.findIndex(
      (nr, i) =>
        i !== editingIndex &&
        nr.name.trim().toUpperCase() === cleanName.toUpperCase() &&
        (nr.sheetId || '') === (scopeVal || '')
    );

    if (duplicateIdx !== -1) {
      setErrorMsg(`"${cleanName}" already exists in this scope.`);
      return;
    }

    const entry: NamedRange = {
      name: cleanName,
      ref: cleanRef,
      sheetId: scopeVal,
      comment: draftComment.trim() || undefined,
    };

    const next = [...namedRanges];
    if (isCreating) {
      next.push(entry);
    } else if (editingIndex !== null) {
      next[editingIndex] = entry;
    }

    onSaveNamedRanges(next);
    onNotify?.(`Saved named definition "${cleanName}".`, 'success');
    cancelEditor();
  };

  const handleDelete = (idx: number) => {
    const removed = namedRanges[idx];
    const next = namedRanges.filter((_, i) => i !== idx);
    onSaveNamedRanges(next);
    if (editingIndex === idx) cancelEditor();
    if (removed) {
      onNotify?.(`Deleted "${removed.name}".`, 'info');
    }
  };

  const getScopeLabel = (sheetId?: string) => {
    if (!sheetId) return 'Workbook';
    return sheets.find((s) => s.id === sheetId)?.name || 'Sheet';
  };

  const showEditor = isCreating || editingIndex !== null;

  return createPortal(
    <div
      className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      {...backdropHandlers}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="name-manager-title"
        className="w-full max-w-2xl rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
          <div className="flex items-center gap-2">
            <Tag size={16} className="text-[var(--lt-accent-text)]" />
            <h2 id="name-manager-title" className="text-sm font-semibold">
              Name Manager
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Name Manager"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-[var(--lt-border)] flex flex-wrap items-center justify-between gap-2 bg-[var(--lt-bg-subtle)]">
          <p className="text-xs text-[var(--lt-text-secondary)]">
            Define named ranges, constants, or reusable <span className="font-mono">=LAMBDA(...)</span> functions.
          </p>
          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--lt-accent)] text-white hover:opacity-95 transition-opacity"
          >
            <Plus size={14} />
            New Name...
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {showEditor && (
            <form
              onSubmit={handleSaveEntry}
              className="rounded-lg border border-[var(--lt-accent)]/40 bg-[var(--lt-bg-surface)] p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--lt-accent-text)] uppercase tracking-wide">
                  {isCreating ? 'New Defined Name' : 'Edit Defined Name'}
                </span>
                <button
                  type="button"
                  onClick={cancelEditor}
                  className="text-xs text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)]"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--lt-text-secondary)] mb-1">
                    Name
                  </label>
                  <input
                    ref={nameInputRef}
                    type="text"
                    value={draftName}
                    onChange={(e) => {
                      setDraftName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="e.g. TaxRate or DoubleVal"
                    className="w-full h-9 px-2.5 rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-xs font-mono text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--lt-text-secondary)] mb-1">
                    Scope
                  </label>
                  <select
                    value={draftScope}
                    onChange={(e) => setDraftScope(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-xs text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                  >
                    <option value="">Workbook (Global)</option>
                    {sheets.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.id === activeSheetId ? '(Active)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--lt-text-secondary)] mb-1">
                  Refers To (Cell/Range, Constant, or =LAMBDA)
                </label>
                <input
                  type="text"
                  value={draftRef}
                  onChange={(e) => {
                    setDraftRef(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="e.g. B2:B15 or =0.08 or =LAMBDA(x, y, x*y)"
                  className="w-full h-9 px-2.5 rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-xs font-mono text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--lt-text-secondary)] mb-1">
                  Comment (Optional)
                </label>
                <input
                  type="text"
                  value={draftComment}
                  onChange={(e) => setDraftComment(e.target.value)}
                  placeholder="Describe purpose or parameters"
                  className="w-full h-9 px-2.5 rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-xs text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                />
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={cancelEditor}
                  className="px-3 py-1.5 rounded-md text-xs border border-[var(--lt-border)] hover:bg-[var(--lt-bg-hover)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium bg-[var(--lt-accent)] text-white hover:opacity-95"
                >
                  <Check size={13} />
                  Save Definition
                </button>
              </div>
            </form>
          )}

          {namedRanges.length === 0 ? (
            <div className="py-10 text-center rounded-lg border border-dashed border-[var(--lt-border)]">
              <Tag size={22} className="mx-auto mb-2 text-[var(--lt-text-muted)]" />
              <p className="text-xs font-medium text-[var(--lt-text-secondary)]">No defined names yet</p>
              <p className="text-[11px] text-[var(--lt-text-muted)] mt-1">
                Click &ldquo;New Name...&rdquo; to assign a name to <span className="font-mono">{currentSelectionRef || 'A1'}</span> or define a <span className="font-mono">LAMBDA</span>.
              </p>
            </div>
          ) : (
            <div className="border border-[var(--lt-border)] rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--lt-bg-surface)] border-b border-[var(--lt-border)] text-[11px] text-[var(--lt-text-muted)]">
                    <th className="py-2 px-3 font-medium">Name</th>
                    <th className="py-2 px-3 font-medium">Refers To</th>
                    <th className="py-2 px-3 font-medium">Scope</th>
                    <th className="py-2 px-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--lt-border)]">
                  {namedRanges.map((nr, idx) => {
                    const isLambda = /^=?\s*LAMBDA\s*\(/i.test(nr.ref);
                    return (
                      <tr
                        key={`${nr.sheetId || 'global'}-${nr.name}-${idx}`}
                        className={cn(
                          'hover:bg-[var(--lt-bg-hover)] transition-colors',
                          editingIndex === idx && 'bg-[var(--lt-accent-soft)]'
                        )}
                      >
                        <td className="py-2 px-3 font-mono font-semibold text-[var(--lt-text-primary)]">
                          <div>{nr.name}</div>
                          {nr.comment && (
                            <div className="font-sans font-normal text-[10px] text-[var(--lt-text-muted)] truncate max-w-[160px]">
                              {nr.comment}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-[var(--lt-text-secondary)] max-w-[240px] truncate">
                          {nr.ref}
                        </td>
                        <td className="py-2 px-3 text-[11px] text-[var(--lt-text-muted)]">
                          {getScopeLabel(nr.sheetId)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {!isLambda && onJumpToRef && (
                              <button
                                type="button"
                                title="Go to range"
                                onClick={() => {
                                  onJumpToRef(nr.ref, nr.sheetId);
                                  onClose();
                                }}
                                className="p-1.5 rounded text-[var(--lt-text-muted)] hover:text-[var(--lt-accent-text)] hover:bg-[var(--lt-bg-subtle)]"
                              >
                                <ArrowUpRight size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Edit name"
                              onClick={() => startEdit(idx)}
                              className="p-1.5 rounded text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-subtle)]"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              title="Delete name"
                              onClick={() => handleDelete(idx)}
                              className="p-1.5 rounded text-[var(--lt-text-muted)] hover:text-red-500 hover:bg-red-500/10"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--lt-border)] bg-[var(--lt-bg-surface)] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-medium border border-[var(--lt-border)] hover:bg-[var(--lt-bg-hover)]"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default NameManagerDialog;
