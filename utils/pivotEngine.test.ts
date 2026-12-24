import test from 'node:test';
import assert from 'node:assert/strict';
import { extractSourceDataset, buildCrossTabPivot } from './pivotEngine';
import type { CellData, CellId } from '../types';

const c = (id: string, raw: string, value?: string): CellData => ({
  id,
  raw,
  value: value ?? raw,
});

test('extractSourceDataset and buildCrossTabPivot summarize 2D cross-tab with totals and meta', () => {
  const cells: Record<CellId, CellData> = {
    A1: c('A1', 'Region'),
    B1: c('B1', 'Quarter'),
    C1: c('C1', 'Sales'),
    A2: c('A2', 'East'),
    B2: c('B2', 'Q1'),
    C2: c('C2', '120'),
    A3: c('A3', 'East'),
    B3: c('B3', 'Q2'),
    C3: c('C3', '180'),
    A4: c('A4', 'West'),
    B4: c('B4', 'Q1'),
    C4: c('C4', '90'),
    A5: c('A5', 'West'),
    B5: c('B5', 'Q2'),
    C5: c('C5', '110'),
  };

  const dataset = extractSourceDataset(cells, null, null, 'B3');
  assert.ok(dataset);
  assert.equal(dataset.rangeRef, 'A1:C5');
  assert.deepEqual(dataset.headers, ['Region', 'Quarter', 'Sales']);
  assert.deepEqual(dataset.numericHeaders, ['Sales']);

  const built = buildCrossTabPivot({
    dataset,
    sourceSheetName: 'Sheet1',
    rowFields: ['Region'],
    colField: 'Quarter',
    valueField: 'Sales',
    aggregation: 'SUM',
    sortBy: 'keyAsc',
    showRowGrandTotals: true,
    showColGrandTotals: true,
    targetStartCellId: 'E1',
    useDynamicFormula: false,
  });

  assert.ok(built);
  assert.equal(built.tableRange, 'E1:H4');
  assert.deepEqual(built.matrix[0], ['Region / Quarter', 'Q1', 'Q2', 'Grand Total']);
  assert.deepEqual(built.matrix[1], ['East', 120, 180, 300]);
  assert.deepEqual(built.matrix[2], ['West', 90, 110, 200]);
  assert.deepEqual(built.matrix[3], ['Grand Total', 210, 290, 500]);
  assert.equal(built.meta.targetRange, 'E1:H4');
});
