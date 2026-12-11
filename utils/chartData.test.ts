import test from 'node:test';
import assert from 'node:assert/strict';
import { extractChartDataset, extractSparklineValues } from './chartData';
import { CellData } from '../types';

const makeCells = (entries: Array<[string, string]>): Record<string, CellData> => {
  const out: Record<string, CellData> = {};
  entries.forEach(([id, value]) => {
    out[id] = { id, raw: value, value };
  });
  return out;
};

test('extractChartDataset parses table headers, category labels, and multiple numeric series', () => {
  const cells = makeCells([
    ['A1', 'Quarter'],
    ['B1', 'Revenue'],
    ['C1', 'Costs'],
    ['A2', 'Q1'],
    ['B2', '$1,200'],
    ['C2', '450'],
    ['A3', 'Q2'],
    ['B3', '$1,850'],
    ['C3', '520'],
  ]);

  const parsed = extractChartDataset(cells, 'A1:C3');
  assert.deepEqual(parsed.labels, ['Q1', 'Q2']);
  assert.equal(parsed.series.length, 2);
  assert.equal(parsed.series[0].name, 'Revenue');
  assert.deepEqual(parsed.series[0].values, [1200, 1850]);
  assert.equal(parsed.series[1].name, 'Costs');
  assert.deepEqual(parsed.series[1].values, [450, 520]);
});

test('extractSparklineValues extracts row sequence numerically', () => {
  const cells = makeCells([
    ['B2', '10'],
    ['C2', '-5'],
    ['D2', '22'],
  ]);
  assert.deepEqual(extractSparklineValues(cells, 'B2:D2'), [10, -5, 22]);
});
