import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMergeMap, computeFilteredHiddenRows, extractUniqueColumnValues } from './gridFilter';
import { CellData } from '../types';

const makeCells = (entries: Array<[string, string, boolean?]>): Record<string, CellData> => {
  const out: Record<string, CellData> = {};
  entries.forEach(([id, value, filterButton]) => {
    out[id] = { id, raw: value, value, filterButton };
  });
  return out;
};

test('buildMergeMap resolves master span and covered slave cells', () => {
  const map = buildMergeMap(['B2:D3']);
  assert.deepEqual(map.masters['B2'], {
    colSpan: 3,
    rowSpan: 2,
    minCol: 1,
    minRow: 1,
    maxCol: 3,
    maxRow: 2,
  });
  assert.equal(map.coveredBy['C2'], 'B2');
  assert.equal(map.coveredBy['D3'], 'B2');
  assert.equal(map.coveredBy['B2'], undefined);
});

test('extractUniqueColumnValues collects unique sorted values and (Blanks)', () => {
  const cells = makeCells([
    ['A1', 'Region', true],
    ['A2', 'West'],
    ['A3', 'East'],
    ['A4', 'West'],
    ['A5', ''],
    ['B5', '100'],
  ]);
  const vals = extractUniqueColumnValues(cells, 0, 0);
  assert.deepEqual(vals, ['East', 'West', '(Blanks)']);
});

test('computeFilteredHiddenRows hides rows not matching selected values or numeric condition', () => {
  const cells = makeCells([
    ['A1', 'Region', true],
    ['B1', 'Sales', true],
    ['A2', 'West'],
    ['B2', '120'],
    ['A3', 'East'],
    ['B3', '45'],
    ['A4', 'West'],
    ['B4', '300'],
  ]);

  const hidden = computeFilteredHiddenRows(
    cells,
    {
      0: { selectedValues: ['West'] },
      1: { selectedValues: null, condition: { operator: 'greaterThan', value: '150' } },
    },
    100
  );

  // Row index 1 (A2: West, 120) fails >150; Row index 2 (A3: East, 45) fails West; Row index 3 (A4: West, 300) passes
  assert.deepEqual(hidden, [1, 2]);
});
