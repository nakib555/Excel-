import { CellData, CellId, ScenarioSnapshot, Sheet } from '../types';
import { parseCellId, isCellLockedOnProtectedSheet } from './helpers';
import { recalculateSheetWithSpills } from './evaluator';

export const SCENARIOS_STORAGE_KEY = 'lattice_scenarios_v1';

/**
 * Parse a comma- or semicolon-separated list of cell references (e.g. "B2, C2:C3").
 * Normalizes to uppercase deduplicated CellIds.
 */
export const parseCellRefList = (input: string): CellId[] => {
  const tokens = input
    .split(/[,;\s]+/)
    .map((t) => t.replace(/\$/g, '').trim().toUpperCase())
    .filter(Boolean);

  const out: CellId[] = [];
  const seen = new Set<CellId>();

  const pushUnique = (id: CellId) => {
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  };

  for (const token of tokens) {
    if (token.includes(':')) {
      const [startStr, endStr] = token.split(':');
      const s = parseCellId(startStr);
      const e = parseCellId(endStr);
      if (!s || !e) continue;
      const minC = Math.min(s.col, e.col);
      const maxC = Math.max(s.col, e.col);
      const minR = Math.min(s.row, e.row);
      const maxR = Math.max(s.row, e.row);
      // Cap accidental huge ranges so dialogs stay snappy
      if ((maxC - minC + 1) * (maxR - minR + 1) > 100) continue;
      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          let colName = '';
          let n = c;
          while (n >= 0) {
            colName = String.fromCharCode((n % 26) + 65) + colName;
            n = Math.floor(n / 26) - 1;
          }
          pushUnique(`${colName}${r + 1}`);
        }
      }
      continue;
    }

    if (parseCellId(token)) {
      pushUnique(token);
    }
  }

  return out;
};

/**
 * Validate scenario values against sheet protection and formula safety rules.
 */
export const validateScenarioValues = (
  sheet: Sheet,
  values: Record<CellId, string>
): string | null => {
  const entries = Object.entries(values);
  if (entries.length === 0) {
    return 'Specify at least one valid changing cell.';
  }
  for (const [cellId] of entries) {
    if (!parseCellId(cellId)) {
      return `Invalid cell reference: ${cellId}`;
    }
    const existing = sheet.cells[cellId];
    const cellStyle = existing?.styleId ? sheet.styles?.[existing.styleId] : undefined;
    if (isCellLockedOnProtectedSheet(sheet.isProtected, cellStyle)) {
      return `Cell ${cellId} is locked on protected sheet "${sheet.name}".`;
    }
    if (existing?.isSpill) {
      return `Cell ${cellId} is part of a dynamic spill range and cannot be modified.`;
    }
  }
  return null;
};

/**
 * Non-destructively simulate a scenario snapshot on a cloned cell map
 * and return evaluated result cells without mutating the active sheet.
 */
export const evaluateScenarioSimulation = (
  sheet: Sheet,
  scenario: Pick<ScenarioSnapshot, 'values' | 'resultCells'>
): {
  simulatedCells: Record<CellId, CellData>;
  results: Array<{ cellId: CellId; currentValue: string; scenarioValue: string; delta: number | null }>;
} => {
  const working: Record<CellId, CellData> = { ...sheet.cells };
  for (const [cellId, raw] of Object.entries(scenario.values)) {
    const prev = working[cellId];
    working[cellId] = {
      id: cellId,
      raw,
      value: raw,
      styleId: prev?.styleId,
      comment: prev?.comment,
      link: prev?.link,
    };
  }

  const simulatedCells = recalculateSheetWithSpills(
    working,
    sheet.name,
    { rows: 1000, cols: 100 },
    sheet.merges || []
  );

  const results = scenario.resultCells.map((cellId) => {
    const curRaw = sheet.cells[cellId]?.value ?? sheet.cells[cellId]?.raw ?? '';
    const simRaw = simulatedCells[cellId]?.value ?? simulatedCells[cellId]?.raw ?? '';
    const curNum = Number(curRaw);
    const simNum = Number(simRaw);
    const delta =
      curRaw !== '' && simRaw !== '' && Number.isFinite(curNum) && Number.isFinite(simNum)
        ? simNum - curNum
        : null;
    return {
      cellId,
      currentValue: String(curRaw),
      scenarioValue: String(simRaw),
      delta,
    };
  });

  return { simulatedCells, results };
};

export interface ScenarioComparisonColumn {
  id: string;
  name: string;
  note?: string;
  isCurrent?: boolean;
  changingValues: Record<CellId, string>;
  resultValues: Record<CellId, string>;
  resultDeltas: Record<CellId, number | null>;
}

export interface ScenarioComparisonMatrix {
  changingCells: CellId[];
  resultCells: CellId[];
  columns: ScenarioComparisonColumn[];
}

/**
 * Build a live side-by-side comparison matrix across all snapshots on a sheet.
 */
export const buildScenarioComparisonMatrix = (
  sheet: Sheet,
  scenarios: ScenarioSnapshot[],
  extraResultCells: CellId[] = []
): ScenarioComparisonMatrix => {
  const changingSet = new Set<CellId>();
  const resultSet = new Set<CellId>(extraResultCells);

  for (const s of scenarios) {
    Object.keys(s.values).forEach((id) => changingSet.add(id));
    s.resultCells.forEach((id) => resultSet.add(id));
  }

  const changingCells = Array.from(changingSet);
  const resultCells = Array.from(resultSet);

  const currentColumn: ScenarioComparisonColumn = {
    id: '__current__',
    name: 'Current Sheet',
    isCurrent: true,
    changingValues: Object.fromEntries(
      changingCells.map((id) => [id, String(sheet.cells[id]?.raw ?? '')])
    ),
    resultValues: Object.fromEntries(
      resultCells.map((id) => [id, String(sheet.cells[id]?.value ?? sheet.cells[id]?.raw ?? '')])
    ),
    resultDeltas: Object.fromEntries(resultCells.map((id) => [id, 0])),
  };

  const scenarioCols: ScenarioComparisonColumn[] = scenarios.map((s) => {
    const sim = evaluateScenarioSimulation(sheet, {
      values: s.values,
      resultCells,
    });
    return {
      id: s.id,
      name: s.name,
      note: s.note,
      changingValues: Object.fromEntries(
        changingCells.map((id) => [
          id,
          id in s.values ? s.values[id] : String(sheet.cells[id]?.raw ?? ''),
        ])
      ),
      resultValues: Object.fromEntries(
        sim.results.map((r) => [r.cellId, r.scenarioValue])
      ),
      resultDeltas: Object.fromEntries(
        sim.results.map((r) => [r.cellId, r.delta])
      ),
    };
  });

  return {
    changingCells,
    resultCells,
    columns: [currentColumn, ...scenarioCols],
  };
};

export const loadStoredScenarios = (): ScenarioSnapshot[] => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(SCENARIOS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ScenarioSnapshot =>
        item &&
        typeof item.id === 'string' &&
        typeof item.sheetId === 'string' &&
        typeof item.name === 'string' &&
        item.values &&
        typeof item.values === 'object' &&
        Array.isArray(item.resultCells)
    );
  } catch {
    return [];
  }
};

export const saveStoredScenarios = (scenarios: ScenarioSnapshot[]): void => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SCENARIOS_STORAGE_KEY, JSON.stringify(scenarios));
  } catch {
    // Ignore storage quota errors cleanly
  }
};
