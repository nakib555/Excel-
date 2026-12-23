import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCellRefList,
  validateScenarioValues,
  evaluateScenarioSimulation,
  buildScenarioComparisonMatrix,
} from './scenarios';
import { recalculateSheetWithSpills, syncWorkbookToHyperFormula } from './evaluator';
import { ScenarioSnapshot, Sheet } from '../types';

const makeSheet = (overrides: Partial<Sheet> = {}): Sheet => ({
  id: 's1',
  name: 'Forecast',
  cells: {
    A1: { id: 'A1', raw: 'Price', value: 'Price' },
    B1: { id: 'B1', raw: '100', value: '100' },
    A2: { id: 'A2', raw: 'Units', value: 'Units' },
    B2: { id: 'B2', raw: '5', value: '5' },
    A3: { id: 'A3', raw: 'Revenue', value: 'Revenue' },
    B3: { id: 'B3', raw: '=B1*B2', value: '500' },
  },
  styles: {},
  merges: [],
  validations: {},
  dependentsMap: {},
  tables: {},
  activeCell: 'B1',
  selectionAnchor: null,
  selectionRange: null,
  columnWidths: {},
  rowHeights: {},
  ...overrides,
});

test('parseCellRefList normalizes single cells, ranges, dollar signs, and duplicates', () => {
  const refs = parseCellRefList('$b$1, B2:B3, b1; A1');
  assert.deepEqual(refs, ['B1', 'B2', 'B3', 'A1']);
});

test('validateScenarioValues blocks empty values, locked cells on protected sheets, and spill cells', () => {
  const base = makeSheet();
  assert.match(validateScenarioValues(base, {}) || '', /at least one/i);
  assert.equal(validateScenarioValues(base, { B1: '120' }), null);

  const protectedSheet = makeSheet({ isProtected: true });
  assert.match(validateScenarioValues(protectedSheet, { B1: '120' }) || '', /locked/i);

  const spillSheet = makeSheet({
    cells: {
      ...base.cells,
      D1: { id: 'D1', raw: '9', value: '9', isSpill: true, spillSource: 'C1' },
    },
  });
  assert.match(validateScenarioValues(spillSheet, { D1: '10' }) || '', /spill/i);
});

test('evaluateScenarioSimulation evaluates non-destructively without mutating original sheet', () => {
  const sheet = makeSheet();
  syncWorkbookToHyperFormula([sheet], { clearRemovedSheets: true, clearSheetContents: true });
  sheet.cells = recalculateSheetWithSpills(sheet.cells, sheet.name);

  const sim = evaluateScenarioSimulation(sheet, {
    values: { B1: '120', B2: '10' },
    resultCells: ['B3'],
  });

  // Original sheet remains unchanged
  assert.equal(sheet.cells.B1.raw, '100');
  assert.equal(sheet.cells.B3.value, '500');

  assert.equal(sim.results.length, 1);
  assert.equal(sim.results[0].cellId, 'B3');
  assert.equal(sim.results[0].currentValue, '500');
  assert.equal(sim.results[0].scenarioValue, '1200');
  assert.equal(sim.results[0].delta, 700);
});

test('buildScenarioComparisonMatrix compares Current Sheet vs multiple scenarios with accurate deltas', () => {
  const sheet = makeSheet();
  syncWorkbookToHyperFormula([sheet], { clearRemovedSheets: true, clearSheetContents: true });
  sheet.cells = recalculateSheetWithSpills(sheet.cells, sheet.name);

  const scenarios: ScenarioSnapshot[] = [
    {
      id: 'scn_up',
      sheetId: 's1',
      name: 'Upside',
      values: { B1: '150' },
      resultCells: ['B3'],
      updatedAt: 1,
    },
    {
      id: 'scn_down',
      sheetId: 's1',
      name: 'Downside',
      values: { B1: '80' },
      resultCells: ['B3'],
      updatedAt: 2,
    },
  ];

  const matrix = buildScenarioComparisonMatrix(sheet, scenarios);
  assert.deepEqual(matrix.changingCells, ['B1']);
  assert.deepEqual(matrix.resultCells, ['B3']);
  assert.equal(matrix.columns.length, 3);
  assert.equal(matrix.columns[0].name, 'Current Sheet');
  assert.equal(matrix.columns[1].resultValues.B3, '750');
  assert.equal(matrix.columns[1].resultDeltas.B3, 250);
  assert.equal(matrix.columns[2].resultValues.B3, '400');
  assert.equal(matrix.columns[2].resultDeltas.B3, -100);
});
