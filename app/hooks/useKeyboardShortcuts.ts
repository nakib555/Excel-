import { useEffect } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { CellId, CellStyle } from '../../types';

interface UseKeyboardShortcutsProps {
  selectionRange: CellId[] | null;
  activeCell: CellId | null;
  cells: any;
  isLiveEditing?: boolean;
  isModalOpen?: boolean;
  onBlockedWhileEditing?: () => void;
  onCellChange: (id: string, val: string) => void;
  onNavigate: (dir: any, isShift: boolean) => void;
  onEnterOrTabNavigate?: (dir: 'up' | 'down' | 'left' | 'right') => void;
  onJumpToEdge?: (dir: any, isShift: boolean) => void;
  onJumpHome?: (isShift: boolean) => void;
  onJumpCtrlHome?: () => void;
  onJumpCtrlEnd?: () => void;
  onSmartSelectAll?: () => void;
  onSelectColumns?: () => void;
  onSelectRows?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: () => void;
  onOpenShortcuts?: () => void;
  onFindReplace?: (mode: 'find' | 'replace' | 'goto') => void;
  onOpenFormatDialog?: () => void;
  onToggleStyle?: (key: keyof CellStyle, val: any) => void;
  onFillDirection?: (dir: 'down' | 'up' | 'left' | 'right') => void;
  onToggleShowFormulas?: () => void;
  onToggleFilter?: () => void;
  onOpenNameManager?: () => void;
  onRecalculateWorkbook?: () => void;
  onFlashFill?: () => void;
}

const isFormElement = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    Boolean(el.isContentEditable)
  );
};

const isInteractiveOrOverlayTarget = (target: EventTarget | null): boolean => {
  if (isFormElement(target)) return true;
  const el = target as HTMLElement | null;
  if (el) {
    if (el.tagName === 'BUTTON' || el.tagName === 'A' || el.closest('button, a, [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) {
      return true;
    }
  }
  if (typeof document !== 'undefined') {
    if (document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"], [role="menu"], [role="listbox"]')) {
      return true;
    }
  }
  return false;
};

export const useKeyboardShortcuts = ({
  selectionRange,
  activeCell,
  cells,
  isLiveEditing = false,
  isModalOpen = false,
  onBlockedWhileEditing,
  onCellChange,
  onNavigate,
  onEnterOrTabNavigate,
  onJumpToEdge,
  onJumpHome,
  onJumpCtrlHome,
  onJumpCtrlEnd,
  onSmartSelectAll,
  onSelectColumns,
  onSelectRows,
  onUndo,
  onRedo,
  onCopy,
  onCut,
  onPaste,
  onOpenShortcuts,
  onFindReplace,
  onOpenFormatDialog,
  onToggleStyle,
  onFillDirection,
  onToggleShowFormulas,
  onToggleFilter,
  onOpenNameManager,
  onRecalculateWorkbook,
  onFlashFill,
}: UseKeyboardShortcutsProps) => {
  const shouldIgnoreGridShortcut = (target: EventTarget | null) =>
    isModalOpen || isLiveEditing || isInteractiveOrOverlayTarget(target);

  // Native keydown listener for Excel shortcuts whose keys collide or vary across layouts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key;

      // F9: Calculate Now (allowed even outside grid focus, unless inside modal)
      if (key === 'F9' && !isModalOpen && !isInteractiveOrOverlayTarget(e.target)) {
        e.preventDefault();
        onRecalculateWorkbook?.();
        return;
      }

      // Ctrl+F3: Name Manager
      if (mod && key === 'F3') {
        if (isModalOpen || isLiveEditing || isFormElement(e.target)) return;
        e.preventDefault();
        onOpenNameManager?.();
        return;
      }

      if (shouldIgnoreGridShortcut(e.target)) return;

      // Home / Shift+Home / Ctrl+Home / Ctrl+End
      if (key === 'Home') {
        e.preventDefault();
        if (mod) onJumpCtrlHome?.();
        else onJumpHome?.(e.shiftKey);
        return;
      }
      if (key === 'End' && mod) {
        e.preventDefault();
        onJumpCtrlEnd?.();
        return;
      }

      // Ctrl+; (Insert Date) and Ctrl+Shift+; (Insert Time)
      if (mod && (key === ';' || key === ':' || e.code === 'Semicolon')) {
        if (!activeCell) return;
        e.preventDefault();
        const now = new Date();
        const val = e.shiftKey
          ? now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : now.toISOString().slice(0, 10);
        onCellChange(activeCell, val);
        return;
      }

      // Ctrl+` (Toggle Show Formulas)
      if (mod && !e.shiftKey && (key === '`' || e.code === 'Backquote')) {
        e.preventDefault();
        onToggleShowFormulas?.();
        return;
      }

      // Ctrl+Shift+L (Toggle Column Filters)
      if (mod && e.shiftKey && (key.toUpperCase() === 'L' || e.code === 'KeyL')) {
        e.preventDefault();
        onToggleFilter?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isModalOpen,
    isLiveEditing,
    activeCell,
    onCellChange,
    onJumpHome,
    onJumpCtrlHome,
    onJumpCtrlEnd,
    onToggleShowFormulas,
    onToggleFilter,
    onOpenNameManager,
    onRecalculateWorkbook,
  ]);

  // Delete / Backspace
  useHotkeys(
    ['delete', 'backspace'],
    (e) => {
      if (shouldIgnoreGridShortcut(e.target)) return;

      if (selectionRange && selectionRange.length > 0) {
        e.preventDefault();
        selectionRange.forEach((id) => onCellChange(id, ''));
      } else if (activeCell) {
        e.preventDefault();
        onCellChange(activeCell, '');
      }
    },
    { enableOnFormTags: false },
    [selectionRange, activeCell, isLiveEditing, isModalOpen, onCellChange]
  );

  // Navigation (Arrows + Shift+Arrows)
  useHotkeys('up', (e) => { if (shouldIgnoreGridShortcut(e.target)) return; e.preventDefault(); onNavigate('up', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onNavigate]);
  useHotkeys('down', (e) => { if (shouldIgnoreGridShortcut(e.target)) return; e.preventDefault(); onNavigate('down', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onNavigate]);
  useHotkeys('left', (e) => { if (shouldIgnoreGridShortcut(e.target)) return; e.preventDefault(); onNavigate('left', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onNavigate]);
  useHotkeys('right', (e) => { if (shouldIgnoreGridShortcut(e.target)) return; e.preventDefault(); onNavigate('right', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onNavigate]);

  // Excel Ctrl/Cmd+Arrow & Ctrl/Cmd+Shift+Arrow (Jump / Extend to Data Edge)
  useHotkeys(['ctrl+up', 'meta+up', 'ctrl+shift+up', 'meta+shift+up'], (e) => { if (shouldIgnoreGridShortcut(e.target)) return; e.preventDefault(); (onJumpToEdge || onNavigate)('up', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onJumpToEdge, onNavigate]);
  useHotkeys(['ctrl+down', 'meta+down', 'ctrl+shift+down', 'meta+shift+down'], (e) => { if (shouldIgnoreGridShortcut(e.target)) return; e.preventDefault(); (onJumpToEdge || onNavigate)('down', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onJumpToEdge, onNavigate]);
  useHotkeys(['ctrl+left', 'meta+left', 'ctrl+shift+left', 'meta+shift+left'], (e) => { if (shouldIgnoreGridShortcut(e.target)) return; e.preventDefault(); (onJumpToEdge || onNavigate)('left', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onJumpToEdge, onNavigate]);
  useHotkeys(['ctrl+right', 'meta+right', 'ctrl+shift+right', 'meta+shift+right'], (e) => { if (shouldIgnoreGridShortcut(e.target)) return; e.preventDefault(); (onJumpToEdge || onNavigate)('right', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onJumpToEdge, onNavigate]);

  // Excel Ctrl+A (Smart Region / Select All), Ctrl+Space (Column), Shift+Space (Row)
  useHotkeys(['ctrl+a', 'meta+a'], (e) => { if (shouldIgnoreGridShortcut(e.target)) return; e.preventDefault(); onSmartSelectAll?.(); }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onSmartSelectAll]);
  useHotkeys(['ctrl+space', 'meta+space'], (e) => { if (shouldIgnoreGridShortcut(e.target)) return; e.preventDefault(); onSelectColumns?.(); }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onSelectColumns]);
  useHotkeys('shift+space', (e) => { if (shouldIgnoreGridShortcut(e.target)) return; e.preventDefault(); onSelectRows?.(); }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onSelectRows]);

  // Tab / Enter (cycles active cell inside multi-cell selection without clearing selection)
  useHotkeys(
    'tab',
    (e) => {
      if (shouldIgnoreGridShortcut(e.target)) return;
      e.preventDefault();
      const dir = e.shiftKey ? 'left' : 'right';
      if (onEnterOrTabNavigate) onEnterOrTabNavigate(dir);
      else onNavigate(dir, false);
    },
    { enableOnFormTags: false },
    [isLiveEditing, isModalOpen, onEnterOrTabNavigate, onNavigate]
  );
  useHotkeys(
    'enter',
    (e) => {
      if (shouldIgnoreGridShortcut(e.target)) return;
      e.preventDefault();
      const dir = e.shiftKey ? 'up' : 'down';
      if (onEnterOrTabNavigate) onEnterOrTabNavigate(dir);
      else onNavigate(dir, false);
    },
    { enableOnFormTags: false },
    [isLiveEditing, isModalOpen, onEnterOrTabNavigate, onNavigate]
  );

  // Undo / Redo — NEVER hijack native text undo while typing in an input/textarea or live cell edit
  useHotkeys('ctrl+z, meta+z', (e) => {
    if (isModalOpen || isInteractiveOrOverlayTarget(e.target)) return;
    if (isLiveEditing) {
      e.preventDefault();
      onBlockedWhileEditing?.();
      return;
    }
    e.preventDefault();
    onUndo?.();
  }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onBlockedWhileEditing, onUndo]);

  useHotkeys('ctrl+y, meta+y, ctrl+shift+z, meta+shift+z', (e) => {
    if (isModalOpen || isInteractiveOrOverlayTarget(e.target)) return;
    if (isLiveEditing) {
      e.preventDefault();
      onBlockedWhileEditing?.();
      return;
    }
    e.preventDefault();
    onRedo?.();
  }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onBlockedWhileEditing, onRedo]);

  // Clipboard (Ctrl+C, Ctrl+X, Ctrl+V)
  useHotkeys(['meta+c', 'ctrl+c'], (e) => {
    if (shouldIgnoreGridShortcut(e.target)) return;
    e.preventDefault();
    onCopy?.();
  }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onCopy]);

  useHotkeys(['meta+x', 'ctrl+x'], (e) => {
    if (shouldIgnoreGridShortcut(e.target)) return;
    e.preventDefault();
    onCut?.();
  }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onCut]);

  useHotkeys(['meta+v', 'ctrl+v'], (e) => {
    if (shouldIgnoreGridShortcut(e.target)) return;
    e.preventDefault();
    onPaste?.();
  }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onPaste]);

  // Bold, Italic, Underline
  useHotkeys(['ctrl+b', 'meta+b'], (e) => {
    if (shouldIgnoreGridShortcut(e.target)) return;
    e.preventDefault();
    onToggleStyle?.('bold', undefined);
  }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onToggleStyle]);

  useHotkeys(['ctrl+i', 'meta+i'], (e) => {
    if (shouldIgnoreGridShortcut(e.target)) return;
    e.preventDefault();
    onToggleStyle?.('italic', undefined);
  }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onToggleStyle]);

  useHotkeys(['ctrl+u', 'meta+u'], (e) => {
    if (shouldIgnoreGridShortcut(e.target)) return;
    e.preventDefault();
    onToggleStyle?.('underline', undefined);
  }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onToggleStyle]);

  // Find, Replace, Go To, Format Cells, Fill Down/Right — guard while live editing or overlays open
  useHotkeys(['ctrl+f', 'meta+f'], (e) => {
    if (isModalOpen || isInteractiveOrOverlayTarget(e.target) || isLiveEditing) {
      if (isLiveEditing) {
        e.preventDefault();
        onBlockedWhileEditing?.();
      }
      return;
    }
    e.preventDefault();
    onFindReplace?.('find');
  }, { enableOnFormTags: true }, [isLiveEditing, isModalOpen, onBlockedWhileEditing, onFindReplace]);

  useHotkeys(['ctrl+h', 'meta+h'], (e) => {
    if (isModalOpen || isInteractiveOrOverlayTarget(e.target) || isLiveEditing) {
      if (isLiveEditing) {
        e.preventDefault();
        onBlockedWhileEditing?.();
      }
      return;
    }
    e.preventDefault();
    onFindReplace?.('replace');
  }, { enableOnFormTags: true }, [isLiveEditing, isModalOpen, onBlockedWhileEditing, onFindReplace]);

  useHotkeys(['ctrl+g', 'meta+g'], (e) => {
    if (isModalOpen || isInteractiveOrOverlayTarget(e.target) || isLiveEditing) {
      if (isLiveEditing) {
        e.preventDefault();
        onBlockedWhileEditing?.();
      }
      return;
    }
    e.preventDefault();
    onFindReplace?.('goto');
  }, { enableOnFormTags: true }, [isLiveEditing, isModalOpen, onBlockedWhileEditing, onFindReplace]);

  useHotkeys(['ctrl+1', 'meta+1'], (e) => {
    if (isModalOpen || isInteractiveOrOverlayTarget(e.target) || isLiveEditing) {
      if (isLiveEditing) {
        e.preventDefault();
        onBlockedWhileEditing?.();
      }
      return;
    }
    e.preventDefault();
    onOpenFormatDialog?.();
  }, { enableOnFormTags: true }, [isLiveEditing, isModalOpen, onBlockedWhileEditing, onOpenFormatDialog]);

  useHotkeys(['ctrl+d', 'meta+d'], (e) => {
    if (shouldIgnoreGridShortcut(e.target)) return;
    e.preventDefault();
    onFillDirection?.('down');
  }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onFillDirection]);

  useHotkeys(['ctrl+r', 'meta+r'], (e) => {
    if (shouldIgnoreGridShortcut(e.target)) return;
    e.preventDefault();
    onFillDirection?.('right');
  }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onFillDirection]);

  useHotkeys(['ctrl+e', 'meta+e'], (e) => {
    if (shouldIgnoreGridShortcut(e.target)) return;
    e.preventDefault();
    onFlashFill?.();
  }, { enableOnFormTags: false }, [isLiveEditing, isModalOpen, onFlashFill]);

  // Checkbox toggle (Space)
  useHotkeys(
    'space',
    (e) => {
      if (shouldIgnoreGridShortcut(e.target)) return;

      if (activeCell) {
        const cell = cells[activeCell];
        if (cell && cell.isCheckbox) {
          e.preventDefault();
          const currentVal = String(cell.value).toUpperCase() === 'TRUE';
          onCellChange(activeCell, currentVal ? 'FALSE' : 'TRUE');
        }
      }
    },
    { enableOnFormTags: false },
    [activeCell, cells, isLiveEditing, isModalOpen, onCellChange]
  );

  // Keyboard Shortcuts Dialog (Ctrl+/ or ?)
  useHotkeys(
    ['ctrl+/, meta+/, ?'],
    (e) => {
      if (shouldIgnoreGridShortcut(e.target)) return;
      e.preventDefault();
      onOpenShortcuts?.();
    },
    { enableOnFormTags: false },
    [isLiveEditing, isModalOpen, onOpenShortcuts]
  );
};

