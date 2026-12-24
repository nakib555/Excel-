import {
  CellData,
  CellId,
  ConditionalFormatDatePreset,
  ConditionalFormatIconStyle,
  ConditionalFormatRule,
} from '../types';
import { getCellId, getRange, numToChar, parseCellId } from './helpers';

export interface CFStylePreset {
  id: string;
  label: string;
  style: {
    bg: string;
    color: string;
    bold?: boolean;
  };
}

export const CF_STYLE_PRESETS: CFStylePreset[] = [
  {
    id: 'coral',
    label: 'Soft Coral Fill',
    style: { bg: '#fee2e2', color: '#991b1b', bold: false },
  },
  {
    id: 'sage',
    label: 'Sage Mint Fill',
    style: { bg: '#dcfce7', color: '#166534', bold: false },
  },
  {
    id: 'amber',
    label: 'Amber Sand Fill',
    style: { bg: '#fef3c7', color: '#92400e', bold: false },
  },
  {
    id: 'cobalt',
    label: 'Cobalt Mist Fill',
    style: { bg: '#dbeafe', color: '#1e40af', bold: false },
  },
  {
    id: 'plum',
    label: 'Violet Haze Fill',
    style: { bg: '#f3e8ff', color: '#6b21a8', bold: true },
  },
  {
    id: 'slate',
    label: 'Slate Accent Text',
    style: { bg: '#f1f5f9', color: '#0f172a', bold: true },
  },
];

export interface EvaluatedCellCF {
  style?: {
    bg?: string;
    color?: string;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
  };
  dataBar?: {
    ratio: number;
    zeroOffsetPct: number;
    isNegative: boolean;
    color: string;
    gradient: boolean;
  };
  iconSet?: {
    style: ConditionalFormatIconStyle;
    tier: 'high' | 'mid' | 'low';
  };
}

export const parseCFRangeCellIds = (rangeStr: string): CellId[] => {
  if (!rangeStr || typeof rangeStr !== 'string') return [];
  const cleaned = rangeStr.trim().toUpperCase().replace(/\$/g, '');
  if (!cleaned) return [];
  const segments = cleaned
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const seen = new Set<CellId>();
  const out: CellId[] = [];
  for (const seg of segments) {
    if (seg.includes(':')) {
      const [start, end] = seg.split(':').map((p) => p.trim());
      if (!start || !end) continue;
      for (const cid of getRange(start, end)) {
        if (!seen.has(cid)) {
          seen.add(cid);
          out.push(cid);
        }
      }
    } else if (parseCellId(seg)) {
      if (!seen.has(seg)) {
        seen.add(seg);
        out.push(seg);
      }
    }
  }
  return out;
};

const parseStrictNumeric = (rawVal: unknown): number | null => {
  if (typeof rawVal === 'number') {
    return Number.isFinite(rawVal) ? rawVal : null;
  }
  if (typeof rawVal !== 'string') return null;
  const trimmed = rawVal.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(/[$,%\s]/g, '').replace(/,/g, '');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) {
    return null;
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
};

const parseLocalDay = (rawVal: unknown): Date | null => {
  if (rawVal instanceof Date && !Number.isNaN(rawVal.getTime())) {
    return new Date(rawVal.getFullYear(), rawVal.getMonth(), rawVal.getDate());
  }
  const num = parseStrictNumeric(rawVal);
  if (num !== null && num >= 20000 && num < 100000) {
    const utcMs = Math.round((num - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }
  if (typeof rawVal !== 'string') return null;
  const s = rawVal.trim();
  if (!s || /^\d+$/.test(s)) return null;
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }
  const parsed = Date.parse(s);
  if (Number.isNaN(parsed)) return null;
  const d = new Date(parsed);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

const matchesDatePreset = (day: Date, preset: ConditionalFormatDatePreset, now = new Date()): boolean => {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((day.getTime() - today.getTime()) / 86400000);
  switch (preset) {
    case 'today':
      return diffDays === 0;
    case 'yesterday':
      return diffDays === -1;
    case 'tomorrow':
      return diffDays === 1;
    case 'last7Days':
      return diffDays >= -6 && diffDays <= 0;
    case 'thisMonth':
      return day.getFullYear() === today.getFullYear() && day.getMonth() === today.getMonth();
    case 'lastMonth': {
      const prevMonth = today.getMonth() === 0 ? 11 : today.getMonth() - 1;
      const prevYear = today.getMonth() === 0 ? today.getFullYear() - 1 : today.getFullYear();
      return day.getFullYear() === prevYear && day.getMonth() === prevMonth;
    }
    default:
      return false;
  }
};

const hexToRgb = (hex: string): [number, number, number] => {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const n = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const interpolateHex = (hexA: string, hexB: string, t: number): string => {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

const interpolateScaleColor = (stops: string[], ratio: number): string => {
  if (!stops.length) return '#ffffff';
  if (stops.length === 1) return stops[0];
  const t = Math.max(0, Math.min(1, ratio));
  if (stops.length === 2) {
    return interpolateHex(stops[0], stops[1], t);
  }
  if (t <= 0.5) {
    return interpolateHex(stops[0], stops[1], t * 2);
  }
  return interpolateHex(stops[1], stops[2], (t - 0.5) * 2);
};

export const evaluateSheetConditionalFormats = (
  cells: Record<CellId, CellData>,
  rules?: ConditionalFormatRule[]
): Record<CellId, EvaluatedCellCF> => {
  const out: Record<CellId, EvaluatedCellCF> = {};
  if (!rules || rules.length === 0) return out;

  const sortedRules = [...rules]
    .map((rule, index) => ({ rule, index }))
    .filter(({ rule }) => rule && rule.enabled !== false)
    .sort((a, b) => {
      const pa = a.rule.priority ?? a.index + 1;
      const pb = b.rule.priority ?? b.index + 1;
      return pa !== pb ? pa - pb : a.index - b.index;
    });

  const stoppedCells = new Set<CellId>();
  const now = new Date();

  for (const { rule } of sortedRules) {
    const targetIds = parseCFRangeCellIds(rule.range);
    if (targetIds.length === 0) continue;

    // Collect numeric and text distributions for range-level rules
    const numericItems: Array<{ id: CellId; val: number }> = [];
    const textCounts = new Map<string, number>();

    for (const cid of targetIds) {
      const cell = cells[cid];
      const strVal = cell ? String(cell.value ?? cell.raw ?? '').trim() : '';
      if (strVal !== '') {
        const key = strVal.toLowerCase();
        textCounts.set(key, (textCounts.get(key) ?? 0) + 1);
      }
      const numVal = cell ? parseStrictNumeric(cell.value ?? cell.raw) : null;
      if (numVal !== null) {
        numericItems.push({ id: cid, val: numVal });
      }
    }

    let minNum = Infinity;
    let maxNum = -Infinity;
    let sumNum = 0;
    for (const item of numericItems) {
      if (item.val < minNum) minNum = item.val;
      if (item.val > maxNum) maxNum = item.val;
      sumNum += item.val;
    }
    const avgNum = numericItems.length > 0 ? sumNum / numericItems.length : 0;

    let topBottomThresholdSet: Set<CellId> | null = null;
    if (
      rule.type === 'topN' ||
      rule.type === 'topPercent' ||
      rule.type === 'bottomN' ||
      rule.type === 'bottomPercent'
    ) {
      if (numericItems.length > 0) {
        const sortedNums = [...numericItems].sort((a, b) =>
          rule.type.startsWith('top') ? b.val - a.val : a.val - b.val
        );
        const rawRank = Math.max(1, rule.rank ?? 10);
        const takeCount = rule.type.endsWith('Percent')
          ? Math.max(1, Math.ceil((Math.min(100, rawRank) / 100) * sortedNums.length))
          : Math.min(sortedNums.length, Math.round(rawRank));
        const cutoffVal = sortedNums[takeCount - 1].val;
        topBottomThresholdSet = new Set(
          sortedNums
            .filter((item) => (rule.type.startsWith('top') ? item.val >= cutoffVal : item.val <= cutoffVal))
            .map((item) => item.id)
        );
      } else {
        topBottomThresholdSet = new Set();
      }
    }

    const v1Num = parseStrictNumeric(rule.value1);
    const v2Num = parseStrictNumeric(rule.value2);

    for (const cid of targetIds) {
      if (stoppedCells.has(cid)) continue;
      const cell = cells[cid];
      const rawText = cell ? String(cell.value ?? cell.raw ?? '') : '';
      const trimmedText = rawText.trim();
      const numVal = cell ? parseStrictNumeric(cell.value ?? cell.raw) : null;

      let matched = false;

      if (rule.type === 'databar') {
        if (numVal !== null && numericItems.length > 0) {
          const effMin = Math.min(0, minNum);
          const effMax = Math.max(0, maxNum);
          const span = effMax - effMin;
          const zeroOffsetPct = span > 0 ? ((0 - effMin) / span) * 100 : 0;
          const isNegative = numVal < 0;
          const ratio =
            span > 0
              ? isNegative
                ? Math.abs(numVal) / Math.max(1e-9, Math.abs(effMin))
                : numVal / Math.max(1e-9, effMax)
              : 1;
          out[cid] = {
            ...out[cid],
            dataBar: {
              ratio: Math.max(0, Math.min(1, ratio)),
              zeroOffsetPct,
              isNegative,
              color: rule.barColor || '#2563eb',
              gradient: rule.barGradient !== false,
            },
          };
          matched = true;
        }
      } else if (rule.type === 'colorscale') {
        if (numVal !== null && numericItems.length > 0) {
          const ratio = maxNum === minNum ? 0.5 : (numVal - minNum) / (maxNum - minNum);
          const bg = interpolateScaleColor(rule.scaleColors || ['#22c55e', '#facc15', '#ef4444'], ratio);
          out[cid] = {
            ...out[cid],
            style: {
              ...out[cid]?.style,
              bg,
            },
          };
          matched = true;
        }
      } else if (rule.type === 'iconset') {
        if (numVal !== null && numericItems.length > 0) {
          const ratio = maxNum === minNum ? 0.5 : (numVal - minNum) / (maxNum - minNum);
          const tier: 'high' | 'mid' | 'low' = ratio >= 0.67 ? 'high' : ratio >= 0.33 ? 'mid' : 'low';
          out[cid] = {
            ...out[cid],
            iconSet: {
              style: rule.iconStyle || 'arrows',
              tier,
            },
          };
          matched = true;
        }
      } else {
        switch (rule.type) {
          case 'greaterThan':
            if (numVal !== null && v1Num !== null) matched = numVal > v1Num;
            break;
          case 'lessThan':
            if (numVal !== null && v1Num !== null) matched = numVal < v1Num;
            break;
          case 'between':
            if (numVal !== null && v1Num !== null && v2Num !== null) {
              const lo = Math.min(v1Num, v2Num);
              const hi = Math.max(v1Num, v2Num);
              matched = numVal >= lo && numVal <= hi;
            }
            break;
          case 'equal':
            if (numVal !== null && v1Num !== null) {
              matched = numVal === v1Num;
            } else if (rule.value1 !== undefined) {
              matched = trimmedText.toLowerCase() === rule.value1.trim().toLowerCase();
            }
            break;
          case 'containsText':
            if (rule.value1 && trimmedText !== '') {
              matched = trimmedText.toLowerCase().includes(rule.value1.trim().toLowerCase());
            }
            break;
          case 'dateOccurring': {
            const d = parseLocalDay(cell?.value ?? cell?.raw);
            if (d) matched = matchesDatePreset(d, rule.datePreset || 'today', now);
            break;
          }
          case 'topN':
          case 'topPercent':
          case 'bottomN':
          case 'bottomPercent':
            matched = Boolean(topBottomThresholdSet?.has(cid));
            break;
          case 'aboveAverage':
            if (numVal !== null && numericItems.length > 0) matched = numVal > avgNum;
            break;
          case 'belowAverage':
            if (numVal !== null && numericItems.length > 0) matched = numVal < avgNum;
            break;
          case 'duplicate':
            if (trimmedText !== '') {
              matched = (textCounts.get(trimmedText.toLowerCase()) ?? 0) > 1;
            }
            break;
          case 'unique':
            if (trimmedText !== '') {
              matched = (textCounts.get(trimmedText.toLowerCase()) ?? 0) === 1;
            }
            break;
        }

        if (matched && rule.style) {
          out[cid] = {
            ...out[cid],
            style: {
              ...out[cid]?.style,
              ...rule.style,
            },
          };
        }
      }

      if (matched && rule.stopIfTrue) {
        stoppedCells.add(cid);
      }
    }
  }

  return out;
};

const compactCellIdsToRangeString = (cellIds: CellId[]): string => {
  if (cellIds.length === 0) return '';
  if (cellIds.length === 1) return cellIds[0];
  let minCol = Infinity;
  let maxCol = -Infinity;
  let minRow = Infinity;
  let maxRow = -Infinity;
  const coordsSet = new Set<string>();
  for (const id of cellIds) {
    const p = parseCellId(id);
    if (!p) continue;
    minCol = Math.min(minCol, p.col);
    maxCol = Math.max(maxCol, p.col);
    minRow = Math.min(minRow, p.row);
    maxRow = Math.max(maxRow, p.row);
    coordsSet.add(`${p.col}:${p.row}`);
  }
  const rectCount = (maxCol - minCol + 1) * (maxRow - minRow + 1);
  if (coordsSet.size === rectCount && rectCount > 0) {
    return `${getCellId(minCol, minRow)}:${numToChar(maxCol)}${maxRow + 1}`;
  }
  return cellIds.join(', ');
};

export const clearCFRulesForScope = (
  rules: ConditionalFormatRule[] | undefined,
  scope: 'selection' | 'sheet',
  targets: CellId[]
): ConditionalFormatRule[] => {
  if (!rules || rules.length === 0 || scope === 'sheet') return [];
  if (!targets || targets.length === 0) return rules;
  const targetSet = new Set(targets.map((t) => t.toUpperCase()));
  const next: ConditionalFormatRule[] = [];

  for (const rule of rules) {
    const ruleCells = parseCFRangeCellIds(rule.range);
    const remaining = ruleCells.filter((cid) => !targetSet.has(cid.toUpperCase()));
    if (remaining.length === 0) continue;
    next.push({
      ...rule,
      range: compactCellIdsToRangeString(remaining),
    });
  }

  return next.map((r, idx) => ({ ...r, priority: idx + 1 }));
};
