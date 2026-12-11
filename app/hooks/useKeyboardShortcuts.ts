import { useHotkeys } from 'react-hotkeys-hook';
import { CellId, CellStyle } from '../../types';

interface UseKeyboardShortcutsProps {
  selectionRange: CellId[] | null;
  activeCell: CellId | null;
  cells: any;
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

export const useKeyboardShortcuts = ({
  selectionRange,
  activeCell,
  cells,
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
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;

      if (selectionRange && selectionRange.length > 0) {
        e.preventDefault();
        selectionRange.forEach((id) => onCellChange(id, ''));
      } else if (activeCell) {
        e.preventDefault();
        onCellChange(activeCell, '');
      }
    },
    { enableOnFormTags: false },
    [selectionRange, activeCell, onCellChange]
  );

  // Navigation (Arrows)
  useHotkeys('up', (e) => { e.preventDefault(); onNavigate('up', e.shiftKey); }, { enableOnFormTags: false }, [onNavigate]);
  useHotkeys('down', (e) => { e.preventDefault(); onNavigate('down', e.shiftKey); }, { enableOnFormTags: false }, [onNavigate]);
  useHotkeys('left', (e) => { e.preventDefault(); onNavigate('left', e.shiftKey); }, { enableOnFormTags: false }, [onNavigate]);
  useHotkeys('right', (e) => { e.preventDefault(); onNavigate('right', e.shiftKey); }, { enableOnFormTags: false }, [onNavigate]);

  // Tab / Enter
  useHotkeys(
    'tab',
    (e) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.dataset?.gridInlineEditor === 'true' || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      e.preventDefault();
      onNavigate(e.shiftKey ? 'left' : 'right', false);
    },
    { enableOnFormTags: true },
    [onNavigate]
  );
  useHotkeys('enter', (e) => { e.preventDefault(); onNavigate(e.shiftKey ? 'up' : 'down', false); }, { enableOnFormTags: false }, [onNavigate]);

  // Undo / Redo
  useHotkeys('ctrl+z, meta+z', (e) => { e.preventDefault(); onUndo?.(); }, { enableOnFormTags: true }, [onUndo]);
  useHotkeys('ctrl+y, meta+y, ctrl+shift+z, meta+shift+z', (e) => { e.preventDefault(); onRedo?.(); }, { enableOnFormTags: true }, [onRedo]);

  // Clipboard (Ctrl+C, Ctrl+X, Ctrl+V)
  useHotkeys(['meta+c', 'ctrl+c'], (e) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    onCopy?.();
  }, { enableOnFormTags: false }, [onCopy]);

  useHotkeys(['meta+x', 'ctrl+x'], (e) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    onCut?.();
  }, { enableOnFormTags: false }, [onCut]);

  useHotkeys(['meta+v', 'ctrl+v'], (e) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    onPaste?.();
  }, { enableOnFormTags: false }, [onPaste]);

  // Bold, Italic, Underline
  useHotkeys(['ctrl+b', 'meta+b'], (e) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    onToggleStyle?.('bold', undefined);
  }, { enableOnFormTags: false }, [onToggleStyle]);

  useHotkeys(['ctrl+i', 'meta+i'], (e) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    onToggleStyle?.('italic', undefined);
  }, { enableOnFormTags: false }, [onToggleStyle]);

  useHotkeys(['ctrl+u', 'meta+u'], (e) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    onToggleStyle?.('underline', undefined);
  }, { enableOnFormTags: false }, [onToggleStyle]);

  // Find, Replace, Go To, Format Cells, Fill Down/Right
  useHotkeys(['ctrl+f', 'meta+f'], (e) => { e.preventDefault(); onFindReplace?.('find'); }, { enableOnFormTags: true }, [onFindReplace]);
  useHotkeys(['ctrl+h', 'meta+h'], (e) => { e.preventDefault(); onFindReplace?.('replace'); }, { enableOnFormTags: true }, [onFindReplace]);
  useHotkeys(['ctrl+g', 'meta+g'], (e) => { e.preventDefault(); onFindReplace?.('goto'); }, { enableOnFormTags: true }, [onFindReplace]);
  useHotkeys(['ctrl+1', 'meta+1'], (e) => { e.preventDefault(); onOpenFormatDialog?.(); }, { enableOnFormTags: true }, [onOpenFormatDialog]);
  useHotkeys(['ctrl+d', 'meta+d'], (e) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    onFillDirection?.('down');
  }, { enableOnFormTags: false }, [onFillDirection]);
  useHotkeys(['ctrl+r', 'meta+r'], (e) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    onFillDirection?.('right');
  }, { enableOnFormTags: false }, [onFillDirection]);

  // Checkbox toggle (Space)
  useHotkeys(
    'space',
    (e) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;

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
    [activeCell, cells, onCellChange]
  );

  // Keyboard Shortcuts Dialog (Ctrl+/ or ?)
  useHotkeys(
    ['ctrl+/, meta+/, ?'],
    (e) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      e.preventDefault();
      onOpenShortcuts?.();
    },
    { enableOnFormTags: false },
    [onOpenShortcuts]
  );
};
