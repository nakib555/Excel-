import { CellData, CellId } from '../types';
import { getCellId, parseCellId } from './helpers';

export type TextSplitMode = 'delimited' | 'fixedWidth';

export interface TextToColumnsConfig {
  mode: TextSplitMode;
  delimiters: string[];
  treatConsecutiveAsOne: boolean;
  textQualifier: '"' | "'" | 'none';
  trimWhitespace: boolean;
  fixedBreakOffsets: number[];
  destinationCellId?: string;
}

export const splitTextLine = (line: string, config: TextToColumnsConfig): string[] => {
  if (config.mode === 'fixedWidth') {
    const breaks = Array.from(
      new Set(
        config.fixedBreakOffsets
          .filter((n) => Number.isInteger(n) && n > 0 && n < line.length)
      )
    ).sort((a, b) => a - b);

    const out: string[] = [];
    let prev = 0;
    for (const brk of breaks) {
      const part = line.slice(prev, brk);
      out.push(config.trimWhitespace ? part.trim() : part);
      prev = brk;
    }
    const tail = line.slice(prev);
    out.push(config.trimWhitespace ? tail.trim() : tail);
    return out;
  }

  const delims = new Set(config.delimiters.filter((d) => d.length > 0));
  if (delims.size === 0) {
    return [config.trimWhitespace ? line.trim() : line];
  }

  const qualifier = config.textQualifier === 'none' ? null : config.textQualifier;
  const parts: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (qualifier && ch === qualifier) {
      if (inQuotes && line[i + 1] === qualifier) {
        current += qualifier;
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes && delims.has(ch)) {
      parts.push(config.trimWhitespace ? current.trim() : current);
      current = '';
      if (config.treatConsecutiveAsOne) {
        while (i + 1 < line.length && delims.has(line[i + 1])) {
          i++;
        }
      }
      continue;
    }

    current += ch;
  }

  parts.push(config.trimWhitespace ? current.trim() : current);
  return parts;
};

export const buildTextToColumnsPreview = (
  lines: string[],
  config: TextToColumnsConfig
): { rows: string[][]; maxCols: number } => {
  const rows = lines.map((line) => splitTextLine(line, config));
  const maxCols = rows.reduce((max, row) => Math.max(max, row.length), 0);
  return { rows, maxCols };
};

export const computeTextToColumnsPatches = (
  cells: Record<CellId, CellData>,
  sourceCellIds: CellId[],
  config: TextToColumnsConfig,
  maxGridCols: number
): {
  patches: Array<{ cellId: CellId; value: string }>;
  splitRowCount: number;
  maxOutputCols: number;
} => {
  const ordered = sourceCellIds
    .map((id) => ({ id, coords: parseCellId(id) }))
    .filter((x): x is { id: CellId; coords: { col: number; row: number } } => Boolean(x.coords))
    .sort((a, b) => (a.coords.row !== b.coords.row ? a.coords.row - b.coords.row : a.coords.col - b.coords.col));

  if (ordered.length === 0) {
    return { patches: [], splitRowCount: 0, maxOutputCols: 0 };
  }

  const destCoords = config.destinationCellId ? parseCellId(config.destinationCellId) : null;
  const originCol = destCoords ? destCoords.col : ordered[0].coords.col;
  const originRow = destCoords ? destCoords.row : ordered[0].coords.row;
  const baseSourceRow = ordered[0].coords.row;

  const patches: Array<{ cellId: CellId; value: string }> = [];
  let splitRowCount = 0;
  let maxOutputCols = 0;

  for (const item of ordered) {
    const cell = cells[item.id];
    const text = cell ? String(cell.value ?? cell.raw ?? '') : '';
    if (text.trim() === '') continue;

    const parts = splitTextLine(text, config);
    if (parts.length === 0) continue;

    splitRowCount++;
    maxOutputCols = Math.max(maxOutputCols, parts.length);

    const targetRow = destCoords
      ? originRow + (item.coords.row - baseSourceRow)
      : item.coords.row;
    const targetStartCol = destCoords ? originCol : item.coords.col;

    for (let offset = 0; offset < parts.length; offset++) {
      const targetCol = targetStartCol + offset;
      if (targetCol >= maxGridCols) break;
      patches.push({
        cellId: getCellId(targetCol, targetRow),
        value: parts[offset],
      });
    }
  }

  return { patches, splitRowCount, maxOutputCols };
};
