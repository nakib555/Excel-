import { CellData, CellId } from '../types';
import { getCellId, numToChar, parseCellId } from './helpers';

export interface ChartSeries {
  name: string;
  values: number[];
  color: string;
}

export interface ParsedChartDataset {
  labels: string[];
  series: ChartSeries[];
  resolvedRange: string;
}

export const CHART_PALETTE = [
  '#2563EB', // Cobalt Blue
  '#0EA5E9', // Sky Blue
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#8B5CF6', // Violet
  '#EC4899', // Rose
];

const parseNumeric = (raw: string | number | undefined): number => {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (!raw) return 0;
  const cleaned = String(raw).replace(/[$,%\s,]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
};

const isNumericText = (raw: string | undefined): boolean => {
  if (!raw) return false;
  const cleaned = String(raw).replace(/[$,%\s,]/g, '');
  if (!cleaned) return false;
  return !Number.isNaN(Number(cleaned));
};

/**
 * Infers a rectangular cell bounds around selectionRange or activeCell
 * (expanding to contiguous populated block when only 1 cell is selected).
 */
export const resolveChartRangeBounds = (
  cells: Record<CellId, CellData>,
  selectionRange: CellId[] | null,
  activeCell: CellId | null
): { minCol: number; maxCol: number; minRow: number; maxRow: number } => {
  if (selectionRange && selectionRange.length > 1) {
    const coords = selectionRange
      .map((id) => parseCellId(id))
      .filter((p): p is { col: number; row: number } => Boolean(p));
    if (coords.length > 0) {
      return {
        minCol: Math.min(...coords.map((c) => c.col)),
        maxCol: Math.max(...coords.map((c) => c.col)),
        minRow: Math.min(...coords.map((c) => c.row)),
        maxRow: Math.max(...coords.map((c) => c.row)),
      };
    }
  }

  const origin = parseCellId(activeCell || 'A1') || { col: 0, row: 0 };
  const populated = Object.values(cells)
    .filter((c) => String(c.value ?? c.raw ?? '').trim() !== '')
    .map((c) => parseCellId(c.id))
    .filter((p): p is { col: number; row: number } => Boolean(p));

  if (populated.length === 0) {
    return { minCol: 0, maxCol: 2, minRow: 0, maxRow: 4 };
  }

  // If active cell is populated, flood-fill contiguous non-empty neighbors; otherwise pick top-left data block
  const hasOriginData = Boolean(
    cells[getCellId(origin.col, origin.row)] &&
      String(cells[getCellId(origin.col, origin.row)].value ?? '').trim() !== ''
  );

  const seed = hasOriginData ? origin : populated[0];
  let minCol = seed.col;
  let maxCol = seed.col;
  let minRow = seed.row;
  let maxRow = seed.row;

  // Expand up to populated edges within 2-cell proximity
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const p of populated) {
      if (p.col >= minCol - 1 && p.col <= maxCol + 1 && p.row >= minRow - 1 && p.row <= maxRow + 1) {
        if (p.col < minCol) { minCol = p.col; expanded = true; }
        if (p.col > maxCol) { maxCol = p.col; expanded = true; }
        if (p.row < minRow) { minRow = p.row; expanded = true; }
        if (p.row > maxRow) { maxRow = p.row; expanded = true; }
      }
    }
  }

  return { minCol, maxCol, minRow, maxRow };
};

export const extractChartDataset = (
  cells: Record<CellId, CellData>,
  rangeStr?: string,
  selectionRange: CellId[] | null = null,
  activeCell: CellId | null = 'A1'
): ParsedChartDataset => {
  let bounds: { minCol: number; maxCol: number; minRow: number; maxRow: number } | null = null;

  if (rangeStr && rangeStr.includes(':')) {
    const [s, e] = rangeStr.split(':');
    const p1 = parseCellId(s);
    const p2 = parseCellId(e);
    if (p1 && p2) {
      bounds = {
        minCol: Math.min(p1.col, p2.col),
        maxCol: Math.max(p1.col, p2.col),
        minRow: Math.min(p1.row, p2.row),
        maxRow: Math.max(p1.row, p2.row),
      };
    }
  }

  if (!bounds) {
    bounds = resolveChartRangeBounds(cells, selectionRange, activeCell);
  }

  const { minCol, maxCol, minRow, maxRow } = bounds;
  const resolvedRange = `${getCellId(minCol, minRow)}:${getCellId(maxCol, maxRow)}`;

  const colCount = maxCol - minCol + 1;
  const rowCount = maxRow - minRow + 1;

  // Check if first row looks like headers (contains at least one non-numeric string & rowCount > 1)
  let firstRowIsHeader = false;
  if (rowCount > 1) {
    for (let c = minCol; c <= maxCol; c++) {
      const val = String(cells[getCellId(c, minRow)]?.value ?? '').trim();
      if (val && !isNumericText(val)) {
        firstRowIsHeader = true;
        break;
      }
    }
  }

  // Check if first column looks like category labels (colCount > 1 and col minCol has non-numeric labels in data rows)
  let firstColIsLabel = false;
  const dataStartRow = firstRowIsHeader ? minRow + 1 : minRow;
  if (colCount > 1) {
    for (let r = dataStartRow; r <= maxRow; r++) {
      const val = String(cells[getCellId(minCol, r)]?.value ?? '').trim();
      if (val && !isNumericText(val)) {
        firstColIsLabel = true;
        break;
      }
    }
  }

  const seriesStartCol = firstColIsLabel ? minCol + 1 : minCol;
  const labels: string[] = [];
  for (let r = dataStartRow; r <= maxRow; r++) {
    if (firstColIsLabel) {
      const rawLabel = String(cells[getCellId(minCol, r)]?.value ?? '').trim();
      labels.push(rawLabel || `Row ${r + 1}`);
    } else {
      labels.push(`${r + 1}`);
    }
  }

  const series: ChartSeries[] = [];
  for (let c = seriesStartCol; c <= maxCol; c++) {
    const headerText = firstRowIsHeader
      ? String(cells[getCellId(c, minRow)]?.value ?? '').trim()
      : '';
    const name = headerText || `Series ${numToChar(c)}`;
    const values: number[] = [];
    for (let r = dataStartRow; r <= maxRow; r++) {
      values.push(parseNumeric(cells[getCellId(c, r)]?.value));
    }
    series.push({
      name,
      values,
      color: CHART_PALETTE[(c - seriesStartCol) % CHART_PALETTE.length],
    });
  }

  // Fallback sample if selected block is completely empty
  if (labels.length === 0 || series.length === 0) {
    return {
      labels: ['Q1', 'Q2', 'Q3', 'Q4'],
      series: [{ name: 'Sample Series', values: [24, 42, 36, 58], color: CHART_PALETTE[0] }],
      resolvedRange,
    };
  }

  return { labels, series, resolvedRange };
};

export const extractSparklineValues = (
  cells: Record<CellId, CellData>,
  sourceRange: string
): number[] => {
  const [s, e] = sourceRange.split(':');
  const p1 = parseCellId(s);
  const p2 = parseCellId(e || s);
  if (!p1 || !p2) return [];

  const minCol = Math.min(p1.col, p2.col);
  const maxCol = Math.max(p1.col, p2.col);
  const minRow = Math.min(p1.row, p2.row);
  const maxRow = Math.max(p1.row, p2.row);

  const values: number[] = [];
  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const cell = cells[getCellId(c, r)];
      if (cell && isNumericText(cell.value)) {
        values.push(parseNumeric(cell.value));
      }
    }
  }
  return values;
};
