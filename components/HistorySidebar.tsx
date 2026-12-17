
import React, { useState, memo, useEffect, useRef, useCallback } from 'react';
import { X, Clock, Plus, RotateCcw, Trash2, CalendarDays, Save, RefreshCw, Eye, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Revision } from '../types';
import { cn, useOverlayLayer, useBackdropDismiss } from '../utils';
import { Tooltip } from './shared';

interface HistorySidebarProps {
  isOpen: boolean;
  onClose: () => void;
  revisions: Revision[];
  onCreateRevision: (name: string) => void;
  onRestoreRevision: (id: string) => void;
  onDeleteRevision: (id: string) => void;
  onPreviewRevision: (id: string | null) => void;
  activePreviewId: string | null;
}

const RevisionItem = memo(({ 
    revision, 
    idx, 
    isLast, 
    onRestore, 
    onDelete,
    onPreview,
    isPreviewing
}: { 
    revision: Revision, 
    idx: number, 
    isLast: boolean, 
    onRestore: (id: string) => void, 
    onDelete: (id: string) => void,
    onPreview: (id: string) => void,
    isPreviewing: boolean
}) => {
    const formatTime = (ts: number) => {
        const date = new Date(ts);
        const now = new Date();
        const diffMins = Math.floor((now.getTime() - date.getTime()) / 60000);
        
        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffMins < 1440) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        return date.toLocaleDateString();
    };

    const handleDelete = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onDelete(revision.id);
    };

    const handleRestore = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onRestore(revision.id);
    };

    const handlePreview = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onPreview(revision.id);
    };

    const isAuto = revision.source === 'Auto';

    return (
        <div 
            className={cn(
                "group relative pl-4 pr-3 py-3 transition-all border-b border-[var(--lt-border-subtle)] last:border-0",
                isPreviewing ? "bg-[var(--lt-accent-soft)]" : "hover:bg-[var(--lt-bg-hover)]"
            )}
        >
            {/* Timeline Line */}
            <div className="absolute left-[19px] top-0 bottom-0 w-[1px] bg-[var(--lt-border)] -z-10 group-hover:bg-[var(--lt-border-strong)] transition-colors" />
            
            <div className="flex items-start gap-3">
                {/* Timeline Dot / Icon */}
                <div className={cn(
                    "mt-1 w-5 h-5 rounded-full flex items-center justify-center border-2 shadow-sm z-10 bg-[var(--lt-bg-surface)] transition-colors relative",
                    isPreviewing
                      ? "border-[var(--lt-accent)] text-[var(--lt-accent-text)] scale-110"
                      : isAuto
                        ? "border-[var(--lt-border-strong)] text-[var(--lt-text-muted)]"
                        : "border-[var(--lt-accent)] text-[var(--lt-accent-text)]"
                )}>
                    {isAuto ? <RefreshCw size={10} /> : <Save size={10} />}
                    {isPreviewing && (
                        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[var(--lt-accent)] rounded-full border-2 border-[var(--lt-bg-surface)]" />
                    )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                        <span className={cn(
                            "text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-[4px]",
                            isPreviewing
                              ? "bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] border border-[var(--lt-accent-border)]"
                              : isAuto
                                ? "bg-[var(--lt-bg-subtle)] text-[var(--lt-text-muted)]"
                                : "bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)]"
                        )}>
                            {isAuto ? "Auto-Save" : "Snapshot"}
                        </span>
                        <span className="text-[10px] text-[var(--lt-text-muted)] font-medium tabular-nums">{formatTime(revision.timestamp)}</span>
                    </div>
                    
                    <h4 className={cn("text-[13px] font-semibold truncate leading-snug pl-0.5", isPreviewing ? "text-[var(--lt-accent-text)]" : "text-[var(--lt-text-primary)]")}>
                        {revision.name}
                    </h4>
                    
                    {/* Action Buttons */}
                    <div className="flex items-center justify-between mt-2">
                        {isPreviewing ? (
                            <span className="text-[10px] font-bold text-[var(--lt-accent-text)] flex items-center gap-1">
                                <Eye size={12} /> Previewing
                            </span>
                        ) : (
                            <button 
                                type="button"
                                onClick={handlePreview}
                                className="text-[11px] font-medium text-[var(--lt-text-secondary)] hover:text-[var(--lt-accent-text)] flex items-center gap-1.5 px-2 py-1 rounded hover:bg-[var(--lt-bg-surface)] hover:shadow-sm border border-transparent hover:border-[var(--lt-border)] transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 md:translate-y-1 md:group-hover:translate-y-0"
                            >
                                <Eye size={12} /> Preview
                            </button>
                        )}

                        <div className={cn(
                            "flex gap-1 transition-all duration-200",
                            isPreviewing ? "opacity-100" : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 md:translate-y-1 md:group-hover:translate-y-0"
                        )}>
                            <Tooltip content="Delete Version">
                                <button 
                                    type="button"
                                    onClick={handleDelete}
                                    aria-label={`Delete ${revision.name}`}
                                    className="p-1.5 text-[var(--lt-text-muted)] hover:text-red-500 hover:bg-[var(--lt-bg-surface)] hover:shadow-sm rounded-md transition-all"
                                >
                                    <Trash2 size={13} />
                                </button>
                            </Tooltip>
                            <Tooltip content="Restore Version">
                                <button 
                                    type="button"
                                    onClick={handleRestore}
                                    className={cn(
                                        "flex items-center gap-1.5 px-2.5 py-1.5 text-white text-[10px] font-bold rounded-md shadow-sm active:scale-95 transition-all",
                                        isPreviewing ? "bg-[var(--lt-accent)] hover:bg-[var(--lt-accent-hover)]" : "bg-[var(--lt-text-primary)]/85 hover:bg-[var(--lt-accent)]"
                                    )}
                                >
                                    <RotateCcw size={11} />
                                    Restore
                                </button>
                            </Tooltip>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
});

const HistorySidebar: React.FC<HistorySidebarProps> = ({
  isOpen,
  onClose,
  revisions,
  onCreateRevision,
  onRestoreRevision,
  onDeleteRevision,
  onPreviewRevision,
  activePreviewId
}) => {
  const [newVersionName, setNewVersionName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setIsCreating(false);
      setNewVersionName('');
    }
  }, [isOpen]);

  const handleLayerEscape = useCallback(() => {
    if (isCreating) {
      setIsCreating(false);
      setNewVersionName('');
      return;
    }
    onClose();
  }, [isCreating, onClose]);

  useOverlayLayer({
    isOpen,
    onClose: handleLayerEscape,
    trapFocus: false,
    restoreFocus: true,
    containerRef: sidebarRef,
  });

  const mobileBackdropHandlers = useBackdropDismiss(onClose, isOpen);

  const handleCreate = () => {
      onCreateRevision(newVersionName.trim() || `Snapshot ${revisions.length + 1}`);
      setNewVersionName('');
      setIsCreating(false);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <React.Fragment key="history-sidebar-layer">
          {/* Backdrop for mobile/tablet */}
          <motion.div
            key="history-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onMouseDown={mobileBackdropHandlers.onMouseDown}
            onClick={mobileBackdropHandlers.onClick}
            className="fixed inset-0 bg-black/35 z-[90] md:hidden backdrop-blur-[2px]"
          />

          {/* Sidebar Panel */}
          <motion.div
            key="history-panel"
            ref={sidebarRef}
            role="dialog"
            aria-modal="false"
            aria-label="Version History"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-[340px] bg-[var(--lt-bg-surface)] text-[var(--lt-text-primary)] shadow-2xl z-[100] border-l border-[var(--lt-border)] flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)] flex-shrink-0">
              <div className="flex items-center gap-2.5 text-[var(--lt-text-primary)]">
                <div className="p-1.5 bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] rounded-lg border border-[var(--lt-accent-border)]">
                  <Clock size={18} />
                </div>
                <div className="flex flex-col">
                  <span className="font-bold text-[14px] leading-tight">Version History</span>
                  <span className="text-[10px] text-[var(--lt-text-muted)] font-medium">Manage snapshots</span>
                </div>
              </div>
              <Tooltip content="Close">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close version history"
                  className="p-1.5 hover:bg-[var(--lt-bg-hover)] rounded-full text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </Tooltip>
            </div>

            {/* Current Status Banner */}
            {!activePreviewId ? (
              <div className="px-4 sm:px-5 py-2.5 bg-[var(--lt-accent-soft)] border-b border-[var(--lt-accent-border)] flex items-center gap-2">
                <CheckCircle2 size={14} className="text-[var(--lt-accent-text)] shrink-0" />
                <span className="text-xs font-semibold text-[var(--lt-accent-text)]">Viewing Current Version</span>
              </div>
            ) : (
              <div className="px-4 sm:px-5 py-2.5 bg-amber-500/15 border-b border-amber-500/30 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Eye size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-xs font-semibold text-[var(--lt-text-primary)] truncate">Preview Mode</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onClose}
                    className="md:hidden text-[10px] font-semibold bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] px-2 py-1 rounded transition-colors cursor-pointer"
                  >
                    View Sheet
                  </button>
                  <button
                    type="button"
                    onClick={() => onPreviewRevision(null)}
                    className="text-[10px] font-bold bg-amber-600 text-white hover:bg-amber-700 px-2.5 py-1 rounded transition-colors cursor-pointer"
                  >
                    Exit
                  </button>
                </div>
              </div>
            )}

            {/* Create Section */}
            <div className="p-4 border-b border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] flex-shrink-0">
              {!isCreating ? (
                <button
                  type="button"
                  onClick={() => setIsCreating(true)}
                  disabled={!!activePreviewId}
                  className={cn(
                    'w-full flex items-center justify-center gap-2 py-2.5 font-semibold rounded-lg border shadow-sm transition-all active:scale-95 text-xs group',
                    activePreviewId
                      ? 'bg-[var(--lt-bg-subtle)] text-[var(--lt-text-muted)] border-[var(--lt-border)] cursor-not-allowed opacity-60'
                      : 'bg-[var(--lt-bg-surface)] hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-primary)] border-[var(--lt-border)] hover:border-[var(--lt-border-strong)] cursor-pointer'
                  )}
                >
                  <Plus size={14} className="group-hover:scale-110 transition-transform" />
                  <span>Create Named Version</span>
                </button>
              ) : (
                <div className="flex flex-col gap-2">
                  <input
                    autoFocus
                    type="text"
                    value={newVersionName}
                    onChange={(e) => setNewVersionName(e.target.value)}
                    placeholder="Version name (e.g. Before Audit)"
                    className="w-full px-3 py-2 bg-[var(--lt-bg-surface)] text-[var(--lt-text-primary)] border border-[var(--lt-border-strong)] focus:border-[var(--lt-accent)] rounded-md text-sm outline-none shadow-sm"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreate();
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setIsCreating(false);
                        setNewVersionName('');
                      }
                    }}
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleCreate}
                      className="flex-1 py-1.5 bg-[var(--lt-accent)] hover:bg-[var(--lt-accent-hover)] text-white text-xs font-bold rounded transition-colors shadow-sm cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreating(false);
                        setNewVersionName('');
                      }}
                      className="flex-1 py-1.5 bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] text-[var(--lt-text-secondary)] text-xs font-bold rounded hover:bg-[var(--lt-bg-hover)] transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto scrollbar-thin bg-[var(--lt-bg-surface)] p-0 relative">
              {revisions.length === 0 ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-[var(--lt-text-muted)] gap-3 opacity-75">
                  <div className="w-16 h-16 rounded-full bg-[var(--lt-bg-subtle)] flex items-center justify-center">
                    <CalendarDays size={28} strokeWidth={1.5} />
                  </div>
                  <span className="text-xs font-medium">No versions saved yet</span>
                </div>
              ) : (
                <div className="flex flex-col pb-4">
                  {revisions.map((rev, idx) => (
                    <RevisionItem
                      key={rev.id}
                      revision={rev}
                      idx={idx}
                      isLast={idx === revisions.length - 1}
                      onRestore={onRestoreRevision}
                      onDelete={onDeleteRevision}
                      onPreview={onPreviewRevision}
                      isPreviewing={activePreviewId === rev.id}
                    />
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </React.Fragment>
      )}
    </AnimatePresence>
  );
};

export default HistorySidebar;
