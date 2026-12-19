import { CellData, CellId } from '../types';
import { adjustFormulaReferences } from './evaluator';
import { getCellId, parseCellId } from './helpers';

export type AutoFillMode = 'auto' | 'copy' | 'series' | 'formatsOnly' | 'valuesOnly';
export type AutoFillAxis = 'vertical' | 'horizontal';

export interface AutoFillGridBounds {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

export interface ResolveAutoFillAxisOptions {
  currentAxis: AutoFillAxis | null;
  vCells: number;
  hCells: number;
  vExcursionPx: number;
  hExcursionPx: number;
  lockDeadzonePx?: number;
  switchLeadPx?: number;
  switchRatio?: number;
  releaseExcursionPx?: number;
}

/**
 * Resolves the active AutoFill drag axis using sticky hysteresis so diagonal
 * finger wobble never flickers between vertical and horizontal fill previews.
 */
export const resolveAutoFillAxis = ({
  currentAxis,
  vCells,
  hCells,
  vExcursionPx,
  hExcursionPx,
  lockDeadzonePx = 8,
  switchLeadPx = 28,
  switchRatio = 1.45,
  releaseExcursionPx = 10,
}: ResolveAutoFillAxisOptions): AutoFillAxis | null => {
  const safeVCells = Number.isFinite(vCells) ? Math.max(0, vCells) : 0;
  const safeHCells = Number.isFinite(hCells) ? Math.max(0, hCells) : 0;
  const safeVPx = Number.isFinite(vExcursionPx) ? Math.max(0, vExcursionPx) : 0;
  const safeHPx = Number.isFinite(hExcursionPx) ? Math.max(0, hExcursionPx) : 0;

  if (safeVCells === 0 && safeHCells === 0) return null;

  // Release lock if user drags back inside/near the source selection
  if (currentAxis && safeVPx <= releaseExcursionPx && safeHPx <= releaseExcursionPx) {
    if (safeVCells > 0 && safeHCells === 0) return 'vertical';
    if (safeHCells > 0 && safeVCells === 0) return 'horizontal';
    return safeVPx >= safeHPx ? 'vertical' : 'horizontal';
  }

  // Only one axis extends outside the source bounds
  if (safeVCells > 0 && safeHCells === 0) return 'vertical';
  if (safeHCells > 0 && safeVCells === 0) return 'horizontal';

  // Initial lock: wait for slight deadzone preference, then pick dominant excursion
  if (!currentAxis) {
    if (Math.abs(safeVPx - safeHPx) >= lockDeadzonePx) {
      return safeVPx >= safeHPx ? 'vertical' : 'horizontal';
    }
    return safeVPx >= safeHPx ? 'vertical' : 'horizontal';
  }

  // Already locked: require a decisive lead & ratio to cross over to the other axis
  if (currentAxis === 'vertical') {
    if (safeHPx >= safeVPx + switchLeadPx && safeHPx >= Math.max(1, safeVPx) * switchRatio) {
      return 'horizontal';
    }
    return 'vertical';
  }

  if (safeVPx >= safeHPx + switchLeadPx && safeVPx >= Math.max(1, safeHPx) * switchRatio) {
    return 'vertical';
  }
  return 'horizontal';
};

/**
 * Computes the AutoFill target bounds extending strictly along the resolved axis.
 */
export const computeAutoFillTargetBounds = (
  source: AutoFillGridBounds,
  hoverRow: number,
  hoverCol: number,
  axis: AutoFillAxis | null
): AutoFillGridBounds => {
  let { minRow, maxRow, minCol, maxCol } = source;
  if (axis === 'vertical') {
    if (hoverRow > maxRow) maxRow = hoverRow;
    else if (hoverRow < minRow) minRow = hoverRow;
  } else if (axis === 'horizontal') {
    if (hoverCol > maxCol) maxCol = hoverCol;
    else if (hoverCol < minCol) minCol = hoverCol;
  }
  return { minRow, maxRow, minCol, maxCol };
};

const SHORT_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const FULL_MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'
];
const SHORT_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const FULL_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const matchCaseStyle = (template: string, replacementLower: string): string => {
  if (template === template.toUpperCase()) return replacementLower.toUpperCase();
  if (template === template.toLowerCase()) return replacementLower.toLowerCase();
  return replacementLower.charAt(0).toUpperCase() + replacementLower.slice(1).toLowerCase();
};

const tryCycleListValue = (samples: string[], stepIndex: number): string | null => {
  if (samples.length === 0) return null;
  const lists = [FULL_MONTHS, SHORT_MONTHS, FULL_DAYS, SHORT_DAYS];
  for (const list of lists) {
    const indices = samples.map((s) => list.indexOf(s.trim().toLowerCase()));
    if (indices.every((idx) => idx !== -1)) {
      let delta = 1;
      if (indices.length >= 2) {
        const diff = (indices[indices.length - 1] - indices[indices.length - 2] + list.length) % list.length;
        delta = diff === 0 ? 0 : diff;
      }
      const baseIdx = indices[0];
      const len = list.length;
      const targetIdx = (((baseIdx + stepIndex * delta) % len) + len) % len;
      return matchCaseStyle(samples[0].trim(), list[targetIdx]);
    }
  }
  return null;
};

const tryNumberOrPrefixSeries = (
  samples: string[],
  stepIndex: number,
  allowSingleNumericIncrement: boolean
): string | null => {
  if (samples.length === 0 || samples.some((s) => !s || s.startsWith('='))) return null;

  // 1. Pure numeric series (e.g. "1, 2" -> "3, 4" or "10, 20" -> "30, 40")
  const pureNumRegex = /^-?\d+(?:\.\d+)?$/;
  if (samples.every((s) => pureNumRegex.test(s.trim()))) {
    const nums = samples.map((s) => parseFloat(s.trim()));
    if (nums.length >= 2) {
      const step = nums[nums.length - 1] - nums[nums.length - 2];
      const base = nums[0];
      const val = base + stepIndex * step;
      const rounded = Math.round(val * 1e10) / 1e10;
      return String(rounded);
    }
    if (allowSingleNumericIncrement) {
      return String(Math.round((nums[0] + stepIndex) * 1e10) / 1e10);
    }
    return null;
  }

  // 1b. Currency-prefixed numbers (e.g. "$10, $20" -> "$30, $40")
  const currencyRegex = /^([$€£¥])(-?\d+(?:\.\d+)?)$/;
  const currencyParsed = samples.map((s) => s.trim().match(currencyRegex));
  if (currencyParsed.every((m) => Boolean(m)) && currencyParsed.every((m) => m![1] === currencyParsed[0]![1])) {
    const sym = currencyParsed[0]![1];
    const nums = currencyParsed.map((m) => parseFloat(m![2]));
    if (nums.length >= 2) {
      const step = nums[nums.length - 1] - nums[nums.length - 2];
      const rounded = Math.round((nums[0] + stepIndex * step) * 1e10) / 1e10;
      return `${sym}${rounded}`;
    }
    if (allowSingleNumericIncrement) {
      return `${sym}${Math.round((nums[0] + stepIndex) * 1e10) / 1e10}`;
    }
    return null;
  }

  // 2. Text + integer suffix (e.g. "Item 1", "Q1", "Row-02")
  const textNumRegex = /^(.*?)(\d+)$/;
  const parsed = samples.map((s) => s.trim().match(textNumRegex));
  if (parsed.every((m) => Boolean(m))) {
    const matches = parsed as RegExpMatchArray[];
    const prefix = matches[0][1];
    if (matches.every((m) => m[1] === prefix)) {
      const nums = matches.map((m) => parseInt(m[2], 10));
      const padLen = matches[0][2].startsWith('0') && matches[0][2].length > 1 ? matches[0][2].length : 0;
      const step = nums.length >= 2 ? nums[nums.length - 1] - nums[nums.length - 2] : 1;
      const nextNum = Math.max(0, nums[0] + stepIndex * step);
      const formattedNum = padLen > 0 ? String(nextNum).padStart(padLen, '0') : String(nextNum);
      return `${prefix}${formattedNum}`;
    }
  }

  return null;
};

export interface AutoFillPatch {
  targetId: CellId;
  nextRaw: string;
  nextStyleId?: string;
  preserveTargetValue?: boolean;
  preserveTargetStyle?: boolean;
  shouldDelete?: boolean;
}

/**
 * Computes Excel-compatible AutoFill patches from `sourceRange` across `targetRange`.
 * Supports vertical & horizontal fills (positive and reverse directions), series progressions,
 * date/weekday cycles, formula reference shifting, and Auto Fill Options modes.
 */
export const computeAutoFillPatches = (
  sourceRange: CellId[],
  targetRange: CellId[],
  cells: Record<CellId, CellData | undefined>,
  mode: AutoFillMode = 'auto'
): AutoFillPatch[] => {
  if (!sourceRange.length || !targetRange.length) return [];

  const srcCoords = sourceRange.map(parseCellId).filter(Boolean) as { col: number; row: number }[];
  const tgtCoords = targetRange.map(parseCellId).filter(Boolean) as { col: number; row: number }[];
  if (!srcCoords.length || !tgtCoords.length) return [];

  const sMinRow = Math.min(...srcCoords.map((p) => p.row));
  const sMaxRow = Math.max(...srcCoords.map((p) => p.row));
  const sMinCol = Math.min(...srcCoords.map((p) => p.col));
  const sMaxCol = Math.max(...srcCoords.map((p) => p.col));
  const srcRowCount = sMaxRow - sMinRow + 1;
  const srcColCount = sMaxCol - sMinCol + 1;

  const tMinRow = Math.min(...tgtCoords.map((p) => p.row));
  const tMaxRow = Math.max(...tgtCoords.map((p) => p.row));
  const tMinCol = Math.min(...tgtCoords.map((p) => p.col));
  const tMaxCol = Math.max(...tgtCoords.map((p) => p.col));

  const srcSet = new Set(sourceRange);
  const vExt = Math.max(tMaxRow - sMaxRow, sMinRow - tMinRow, 0);
  const hExt = Math.max(tMaxCol - sMaxCol, sMinCol - tMinCol, 0);
  const fillAlongVertical = vExt >= hExt && vExt > 0;
  const fillAlongHorizontal = hExt > vExt && hExt > 0;

  const modPos = (n: number, m: number) => ((n % m) + m) % m;

  // Build strip sample caches along primary fill axis
  const getColSeriesSamples = (srcCol: number): string[] => {
    const out: string[] = [];
    for (let r = sMinRow; r <= sMaxRow; r++) {
      out.push(cells[getCellId(srcCol, r)]?.raw ?? '');
    }
    return out;
  };
  const getRowSeriesSamples = (srcRow: number): string[] => {
    const out: string[] = [];
    for (let c = sMinCol; c <= sMaxCol; c++) {
      out.push(cells[getCellId(c, srcRow)]?.raw ?? '');
    }
    return out;
  };

  const patches: AutoFillPatch[] = [];

  for (const targetId of targetRange) {
    if (srcSet.has(targetId)) continue;
    const tPos = parseCellId(targetId);
    if (!tPos) continue;

    const rowOffset = tPos.row - sMinRow;
    const colOffset = tPos.col - sMinCol;
    const srcRowIdx = sMinRow + modPos(rowOffset, srcRowCount);
    const srcColIdx = sMinCol + modPos(colOffset, srcColCount);
    const sourceId = getCellId(srcColIdx, srcRowIdx);
    const sourceCell = cells[sourceId];

    if (mode === 'formatsOnly') {
      patches.push({
        targetId,
        nextRaw: cells[targetId]?.raw ?? '',
        nextStyleId: sourceCell?.styleId,
        preserveTargetValue: true,
      });
      continue;
    }

    if (!sourceCell) {
      if (mode !== 'valuesOnly' && cells[targetId]) {
        patches.push({ targetId, nextRaw: '', shouldDelete: true });
      }
      continue;
    }

    let nextRaw = sourceCell.raw;

    if (nextRaw.startsWith('=')) {
      const rDelta = tPos.row - srcRowIdx;
      const cDelta = tPos.col - srcColIdx;
      nextRaw = adjustFormulaReferences(nextRaw, rDelta, cDelta);
    } else if (mode === 'auto' || mode === 'series') {
      const allowSingleNum = mode === 'series';
      if (fillAlongVertical) {
        const samples = getColSeriesSamples(srcColIdx);
        const stepIdx = tPos.row - sMinRow;
        const cycled =
          tryCycleListValue(samples, stepIdx) ??
          tryNumberOrPrefixSeries(samples, stepIdx, allowSingleNum);
        if (cycled !== null) nextRaw = cycled;
      } else if (fillAlongHorizontal) {
        const samples = getRowSeriesSamples(srcRowIdx);
        const stepIdx = tPos.col - sMinCol;
        const cycled =
          tryCycleListValue(samples, stepIdx) ??
          tryNumberOrPrefixSeries(samples, stepIdx, allowSingleNum);
        if (cycled !== null) nextRaw = cycled;
      }
    }

    patches.push({
      targetId,
      nextRaw,
      nextStyleId: mode === 'valuesOnly' ? cells[targetId]?.styleId : sourceCell.styleId,
      preserveTargetStyle: mode === 'valuesOnly',
    });
  }

  return patches;
};
