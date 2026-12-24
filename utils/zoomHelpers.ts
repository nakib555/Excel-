export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;
export const ZOOM_MIN_PCT = 25;
export const ZOOM_MAX_PCT = 400;
export const ZOOM_STEP_PCT = 10;

export const BASE_HEADER_ROW_HEIGHT = 32;
export const BASE_ROW_HEADER_WIDTH = 46;
export const BASE_CELL_FONT_SIZE = 13;
export const BASE_COL_HEADER_FONT_SIZE = 12;
export const BASE_ROW_HEADER_FONT_SIZE = 11;

/**
 * Clamps and snaps a zoom ratio to an exact 1% integer step inside [0.25, 4],
 * eliminating floating-point drift (e.g. 0.7999999999999999 -> 0.8).
 */
export const clampZoom = (zoom: number): number => {
  if (!Number.isFinite(zoom)) return 1;
  const pct = Math.round(zoom * 100);
  const clampedPct = Math.max(ZOOM_MIN_PCT, Math.min(ZOOM_MAX_PCT, pct));
  return clampedPct / 100;
};

/**
 * Returns the rounded integer zoom percentage in [25, 400].
 */
export const formatZoomPercent = (zoom: number): number => {
  return Math.round(clampZoom(zoom) * 100);
};

/**
 * Steps zoom by an exact integer percentage delta (positive or negative)
 * and clamps cleanly to [0.25, 4].
 */
export const stepZoom = (zoom: number, deltaPct: number): number => {
  const currentPct = formatZoomPercent(zoom);
  const safeDelta = Number.isFinite(deltaPct) ? Math.round(deltaPct) : 0;
  const nextPct = Math.max(ZOOM_MIN_PCT, Math.min(ZOOM_MAX_PCT, currentPct + safeDelta));
  return nextPct / 100;
};

export interface ScaledGridMetrics {
  scale: number;
  headerRowHeightPx: number;
  rowHeaderWidthPx: number;
  defaultRowHeightPx: number;
  colHeaderFontSizePx: number;
  rowHeaderFontSizePx: number;
  cellPadX: number;
  cellPadY: number;
  cellWrapPadY: number;
  borderThinPx: number;
  borderMedPx: number;
  borderThickPx: number;
  actionBtnSizePx: number;
  actionIconSizePx: number;
  filterIconSizePx: number;
  linkIconSizePx: number;
  checkboxSizePx: number;
  errorTrianglePx: number;
  commentTrianglePx: number;
  getCellFontSizePx: (baseFontSize?: number) => number;
  getCellLineHeight: (wrapText?: boolean) => number;
  getRightActionInsetPx: (hasAction: boolean) => number;
}

/**
 * Single source of truth for integer-snapped, proportionally scaled grid metrics
 * across all zoom levels (25% through 400%) with no cliff jumps or oversized icons.
 */
export const getScaledGridMetrics = (
  rawScale: number,
  defaultRowHeight = 28
): ScaledGridMetrics => {
  const scale = clampZoom(rawScale);
  const headerRowHeightPx = Math.max(12, Math.round(BASE_HEADER_ROW_HEIGHT * scale));
  const rowHeaderWidthPx = Math.max(24, Math.round(BASE_ROW_HEADER_WIDTH * scale));
  const defaultRowHeightPx = Math.max(9, Math.round(defaultRowHeight * scale));
  const colHeaderFontSizePx = Math.max(8, Math.round(BASE_COL_HEADER_FONT_SIZE * scale));
  const rowHeaderFontSizePx = Math.max(7, Math.round(BASE_ROW_HEADER_FONT_SIZE * scale));
  const cellPadX = Math.max(1, Math.round(5 * scale));
  const cellPadY = scale < 0.7 ? 0 : 1;
  const cellWrapPadY = Math.max(1, Math.round(3 * scale));
  const borderThinPx = Math.max(1, Math.round(1 * scale));
  const borderMedPx = Math.max(2, Math.round(2 * scale));
  const borderThickPx = Math.max(3, Math.round(3 * scale));
  const actionBtnSizePx = Math.max(6, Math.min(28, Math.round(17 * scale)));
  const actionIconSizePx = Math.max(5, Math.min(18, Math.round(11 * scale)));
  const filterIconSizePx = Math.max(5, Math.min(16, Math.round(10 * scale)));
  const linkIconSizePx = Math.max(5, Math.min(18, Math.round(10 * scale)));
  const checkboxSizePx = Math.max(6, Math.min(26, Math.round(15 * scale)));
  const errorTrianglePx = Math.max(3, Math.min(14, Math.round(7 * scale)));
  const commentTrianglePx = Math.max(3, Math.min(12, Math.round(6 * scale)));
  const actionGapPx = Math.max(2, Math.round(5 * scale));

  return {
    scale,
    headerRowHeightPx,
    rowHeaderWidthPx,
    defaultRowHeightPx,
    colHeaderFontSizePx,
    rowHeaderFontSizePx,
    cellPadX,
    cellPadY,
    cellWrapPadY,
    borderThinPx,
    borderMedPx,
    borderThickPx,
    actionBtnSizePx,
    actionIconSizePx,
    filterIconSizePx,
    linkIconSizePx,
    checkboxSizePx,
    errorTrianglePx,
    commentTrianglePx,
    getCellFontSizePx: (baseFontSize = BASE_CELL_FONT_SIZE) =>
      Math.max(6, Math.round(baseFontSize * scale)),
    getCellLineHeight: (wrapText = false) =>
      wrapText ? 1.25 : scale < 0.55 ? 1.05 : 1.18,
    getRightActionInsetPx: (hasAction: boolean) =>
      hasAction ? actionBtnSizePx + actionGapPx : 0,
  };
};
