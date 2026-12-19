import type { CellStyle } from '../types';

export interface GridKeydownBlockContext {
  isEditingCell: boolean;
  isExternalEditBlocking: boolean;
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  targetTagName?: string;
  targetIsContentEditable?: boolean;
  targetInInteractiveAncestor?: boolean;
  hasOpenOverlayPortal?: boolean;
  activeCellIsCheckbox?: boolean;
}

const FORM_AND_INTERACTIVE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A']);

/**
 * Determines whether Grid's global window keydown listener (F2 / type-to-edit)
 * should ignore the event to prevent overwriting cells while buttons, menus,
 * dialogs, form inputs, or checkboxes are handling the key.
 */
export const isGridKeydownBlocked = (ctx: GridKeydownBlockContext): boolean => {
  if (ctx.isEditingCell || ctx.isExternalEditBlocking) return true;
  if (ctx.hasOpenOverlayPortal) return true;
  if (ctx.targetIsContentEditable) return true;
  if (ctx.targetTagName && FORM_AND_INTERACTIVE_TAGS.has(ctx.targetTagName.toUpperCase())) {
    return true;
  }
  if (ctx.targetInInteractiveAncestor) return true;
  if (ctx.key === ' ' && ctx.activeCellIsCheckbox) return true;
  if (ctx.key === '?' && !ctx.ctrlKey && !ctx.metaKey && !ctx.altKey) return true;
  return false;
};

export interface InlineEditorBoxParams {
  text: string;
  align?: CellStyle['align'];
  cellWidth: number;
  cellHeight: number;
  fontSize: number;
  scale: number;
  containerWidth: number;
  viewportWidth: number;
  cellLeftInContainer?: number;
}

export interface InlineEditorBox {
  widthPx: number;
  maxWidthPx: number;
  heightPx: number;
  fontSizePx: number;
  anchor: 'left' | 'right' | 'center';
  horizontalStyles: {
    left?: string | number;
    right?: string | number;
    transform?: string;
  };
}

/**
 * Computes responsive, alignment-aware, and viewport-clamped geometry for
 * Grid's inline cell <textarea> so right-aligned numbers never jump left,
 * multiline formulas expand cleanly, and mobile viewports avoid auto-zoom.
 */
export const computeInlineEditorBox = ({
  text,
  align,
  cellWidth,
  cellHeight,
  fontSize,
  scale,
  containerWidth,
  viewportWidth,
  cellLeftInContainer,
}: InlineEditorBoxParams): InlineEditorBox => {
  const safeCellW = Math.max(40, cellWidth);
  const safeCellH = Math.max(22, cellHeight);
  const effectiveFontSize = viewportWidth < 768 ? Math.max(16, fontSize) : fontSize;
  const charWidth = Math.max(6.5, effectiveFontSize * 0.62);

  const lines = (text || '').split('\n');
  const longestLineChars = lines.reduce((max, line) => Math.max(max, line.length), 0);
  const desiredWidth = Math.ceil(longestLineChars * charWidth + 26);

  const anchor: 'left' | 'right' | 'center' =
    align === 'right'
      ? 'right'
      : align === 'center' || align === 'centerAcross'
      ? 'center'
      : 'left';

  const safeContainerW = Math.max(safeCellW + 16, containerWidth || viewportWidth || 1024);
  const defaultCap = Math.max(safeCellW, Math.min(440 * Math.max(0.75, scale), safeContainerW - 60));

  let maxWidthPx = defaultCap;
  if (typeof cellLeftInContainer === 'number') {
    const rowHeaderReserve = Math.round(46 * scale);
    if (anchor === 'left') {
      maxWidthPx = Math.max(safeCellW, Math.min(defaultCap, safeContainerW - cellLeftInContainer - 12));
    } else if (anchor === 'right') {
      const cellRight = cellLeftInContainer + safeCellW;
      maxWidthPx = Math.max(safeCellW, Math.min(defaultCap, cellRight - rowHeaderReserve - 8));
    } else {
      const cellCenter = cellLeftInContainer + safeCellW / 2;
      const halfLeft = Math.max(safeCellW / 2, cellCenter - rowHeaderReserve - 8);
      const halfRight = Math.max(safeCellW / 2, safeContainerW - cellCenter - 12);
      maxWidthPx = Math.max(safeCellW, Math.min(defaultCap, Math.floor(Math.min(halfLeft, halfRight) * 2)));
    }
  }

  const widthPx =
    desiredWidth <= safeCellW
      ? safeCellW
      : Math.min(maxWidthPx, Math.max(safeCellW, desiredWidth));

  const innerContentWidth = Math.max(24, widthPx - 16);
  const charsPerLine = Math.max(6, Math.floor(innerContentWidth / charWidth));
  const visualLines = lines.reduce(
    (sum, line) => sum + Math.max(1, Math.ceil(Math.max(1, line.length) / charsPerLine)),
    0
  );
  const heightPx = Math.min(160, Math.max(safeCellH, Math.ceil(visualLines * (effectiveFontSize * 1.42) + 10)));

  const horizontalStyles: InlineEditorBox['horizontalStyles'] =
    anchor === 'right'
      ? { right: 0 }
      : anchor === 'center' && widthPx > safeCellW
      ? { left: '50%', transform: 'translateX(-50%)' }
      : { left: 0 };

  return {
    widthPx,
    maxWidthPx,
    heightPx,
    fontSizePx: effectiveFontSize,
    anchor,
    horizontalStyles,
  };
};

export type ExternalCommandRoute = 'local' | 'commit-grid' | 'cancel-grid' | 'handoff-grid' | 'blocked';

export const resolveFormulaBarExternalCommand = (
  externalSource: 'grid' | 'formulabar' | 'mobile' | null | undefined,
  action: 'commit' | 'cancel' | 'takeover'
): ExternalCommandRoute => {
  if (!externalSource || externalSource === 'formulabar') return 'local';
  if (externalSource === 'mobile') return 'blocked';
  if (action === 'commit') return 'commit-grid';
  if (action === 'cancel') return 'cancel-grid';
  return 'handoff-grid';
};
