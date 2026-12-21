
import { useMemo } from 'react';
import { CellId, CellData } from '../../types';

const parseStrictNumeric = (rawVal: string): number | null => {
  const trimmed = rawVal.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  const upper = trimmed.toUpperCase();
  if (upper === 'TRUE' || upper === 'FALSE') return null;

  let normalized = trimmed.replace(/[$,\s]/g, '');
  let isPercent = false;
  if (normalized.endsWith('%')) {
    isPercent = true;
    normalized = normalized.slice(0, -1);
  }
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) {
    return null;
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  return isPercent ? num / 100 : num;
};

export const useSelectionStats = (selectionRange: CellId[] | null, cells: Record<CellId, CellData>) => {
  return useMemo(() => {
    if (!selectionRange || selectionRange.length <= 1) return null;
    let sum = 0;
    let count = 0;
    let numericCount = 0;
    let min = Infinity;
    let max = -Infinity;

    for (const id of selectionRange) {
      const cell = cells[id];
      if (!cell || cell.value === undefined || cell.value === '') continue;
      count++;
      const num = parseStrictNumeric(cell.value);
      if (num !== null) {
        sum += num;
        numericCount++;
        if (num < min) min = num;
        if (num > max) max = num;
      }
    }

    return {
      sum,
      count,
      numericCount,
      average: numericCount > 0 ? sum / numericCount : 0,
      min: numericCount > 0 ? min : 0,
      max: numericCount > 0 ? max : 0,
      hasNumeric: numericCount > 0
    };
  }, [selectionRange, cells]);
};
