import { useHotkeys } from 'react-hotkeys-hook';
import { CellId, CellStyle } from '../../types';

interface UseKeyboardShortcutsProps {
  selectionRange: CellId[] | null;
  activeCell: CellId | null;
  cells: any;
  isLiveEditing?: boolean;
  onBlockedWhileEditing?: () => void;
  onCellChange: (id: string, val: string) => void;
  onNavigate: (dir: any, isShift: boolean) => void;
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

export const useKeyboardShortcuts = ({
  selectionRange,
  activeCell,
  cells,
  isLiveEditing = false,
  onBlockedWhileEditing,
  onCellChange,
  onNavigate,
  onUndo,
  onRedo,
  onCopy,
  onCut,
  onPaste,
  onOpenShortcuts,
  onFindReplace,
  onOpenFormatDialog,
  onToggleStyle,
  onFillDirection
}: UseKeyboardShortcutsProps) => {
  // Delete / Backspace
  useHotkeys(
    ['delete', 'backspace'],
    (e) => {
      if (isFormElement(e.target) || isLiveEditing) return;

      if (selectionRange && selectionRange.length > 0) {
        e.preventDefault();
        selectionRange.forEach((id) => onCellChange(id, ''));
      } else if (activeCell) {
        e.preventDefault();
        onCellChange(activeCell, '');
      }
    },
    { enableOnFormTags: false },
    [selectionRange, activeCell, isLiveEditing, onCellChange]
  );

  // Navigation (Arrows)
  useHotkeys('up', (e) => { if (isLiveEditing) return; e.preventDefault(); onNavigate('up', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, onNavigate]);
  useHotkeys('down', (e) => { if (isLiveEditing) return; e.preventDefault(); onNavigate('down', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, onNavigate]);
  useHotkeys('left', (e) => { if (isLiveEditing) return; e.preventDefault(); onNavigate('left', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, onNavigate]);
  useHotkeys('right', (e) => { if (isLiveEditing) return; e.preventDefault(); onNavigate('right', e.shiftKey); }, { enableOnFormTags: false }, [isLiveEditing, onNavigate]);

  // Tab / Enter
  useHotkeys(
    'tab',
    (e) => {
      if (isFormElement(e.target) || isLiveEditing) return;
      e.preventDefault();
      onNavigate(e.shiftKey ? 'left' : 'right', false);
    },
    { enableOnFormTags: false },
    [isLiveEditing, onNavigate]
  );
  useHotkeys('enter', (e) => { if (isLiveEditing) return; e.preventDefault(); onNavigate(e.shiftKey ? 'up' : 'down', false); }, { enableOnFormTags: false }, [isLiveEditing, onNavigate]);

  // Undo / Redo — NEVER hijack native text undo while typing in an input/textarea or live cell edit
  useHotkeys('ctrl+z, meta+z', (e) => {
    if (isFormElement(e.target)) return;
    if (isLiveEditing) {
      e.preventDefault();
      onBlockedWhileEditing?.();
      return;
    }
    e.preventDefault();
    onUndo?.();
  }, { enableOnFormTags: false }, [isLiveEditing, onBlockedWhileEditing, onUndo]);

  useHotkeys('ctrl+y, meta+y, ctrl+shift+z, meta+shift+z', (e) => {
    if (isFormElement(e.target)) return;
    if (isLiveEditing) {
      e.preventDefault();
      onBlockedWhileEditing?.();
      return;
    }
    e.preventDefault();
    onRedo?.();
  }, { enableOnFormTags: false }, [isLiveEditing, onBlockedWhileEditing, onRedo]);

  // Clipboard (Ctrl+C, Ctrl+X, Ctrl+V)
  useHotkeys(['meta+c', 'ctrl+c'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) return;
    e.preventDefault();
    onCopy?.();
  }, { enableOnFormTags: false }, [isLiveEditing, onCopy]);

  useHotkeys(['meta+x', 'ctrl+x'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) return;
    e.preventDefault();
    onCut?.();
  }, { enableOnFormTags: false }, [isLiveEditing, onCut]);

  useHotkeys(['meta+v', 'ctrl+v'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) return;
    e.preventDefault();
    onPaste?.();
  }, { enableOnFormTags: false }, [isLiveEditing, onPaste]);

  // Bold, Italic, Underline
  useHotkeys(['ctrl+b', 'meta+b'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) return;
    e.preventDefault();
    onToggleStyle?.('bold', undefined);
  }, { enableOnFormTags: false }, [isLiveEditing, onToggleStyle]);

  useHotkeys(['ctrl+i', 'meta+i'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) return;
    e.preventDefault();
    onToggleStyle?.('italic', undefined);
  }, { enableOnFormTags: false }, [isLiveEditing, onToggleStyle]);

  useHotkeys(['ctrl+u', 'meta+u'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) return;
    e.preventDefault();
    onToggleStyle?.('underline', undefined);
  }, { enableOnFormTags: false }, [isLiveEditing, onToggleStyle]);

  // Find, Replace, Go To, Format Cells, Fill Down/Right — guard while live editing
  useHotkeys(['ctrl+f', 'meta+f'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) {
      if (isLiveEditing) {
        e.preventDefault();
        onBlockedWhileEditing?.();
      }
      return;
    }
    e.preventDefault();
    onFindReplace?.('find');
  }, { enableOnFormTags: true }, [isLiveEditing, onBlockedWhileEditing, onFindReplace]);

  useHotkeys(['ctrl+h', 'meta+h'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) {
      if (isLiveEditing) {
        e.preventDefault();
        onBlockedWhileEditing?.();
      }
      return;
    }
    e.preventDefault();
    onFindReplace?.('replace');
  }, { enableOnFormTags: true }, [isLiveEditing, onBlockedWhileEditing, onFindReplace]);

  useHotkeys(['ctrl+g', 'meta+g'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) {
      if (isLiveEditing) {
        e.preventDefault();
        onBlockedWhileEditing?.();
      }
      return;
    }
    e.preventDefault();
    onFindReplace?.('goto');
  }, { enableOnFormTags: true }, [isLiveEditing, onBlockedWhileEditing, onFindReplace]);

  useHotkeys(['ctrl+1', 'meta+1'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) {
      if (isLiveEditing) {
        e.preventDefault();
        onBlockedWhileEditing?.();
      }
      return;
    }
    e.preventDefault();
    onOpenFormatDialog?.();
  }, { enableOnFormTags: true }, [isLiveEditing, onBlockedWhileEditing, onOpenFormatDialog]);

  useHotkeys(['ctrl+d', 'meta+d'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) return;
    e.preventDefault();
    onFillDirection?.('down');
  }, { enableOnFormTags: false }, [isLiveEditing, onFillDirection]);

  useHotkeys(['ctrl+r', 'meta+r'], (e) => {
    if (isFormElement(e.target) || isLiveEditing) return;
    e.preventDefault();
    onFillDirection?.('right');
  }, { enableOnFormTags: false }, [isLiveEditing, onFillDirection]);

  // Checkbox toggle (Space)
  useHotkeys(
    'space',
    (e) => {
      if (isFormElement(e.target) || isLiveEditing) return;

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
    [activeCell, cells, isLiveEditing, onCellChange]
  );

  // Keyboard Shortcuts Dialog (Ctrl+/ or ?)
  useHotkeys(
    ['ctrl+/, meta+/, ?'],
    (e) => {
      if (isFormElement(e.target) || isLiveEditing) return;
      e.preventDefault();
      onOpenShortcuts?.();
    },
    { enableOnFormTags: false },
    [isLiveEditing, onOpenShortcuts]
  );
};

