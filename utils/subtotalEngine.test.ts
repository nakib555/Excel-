import test from 'node:test';
import assert from 'node:assert/strict';
import { extractSourceDataset } from './pivotEngine';
import { buildSubtotalPlan, buildRemoveSubtotalsPlan } from './subtotalEngine';
import type { CellData, CellId } from '../types';

const c = (id: string, raw: string, value?: string): CellData => ({
  id,
  raw,
  value: value ?? raw,
});

test('buildSubtotalPlan inserts group SUBTOTAL rows + Grand Total and buildRemoveSubtotalsPlan restores original rows', () => {
  const cells: Record<CellId, CellData> = {
    A1: c('A1', 'Team'),
    B1: c('B1', 'Amount'),
    A2: c('A2', 'Alpha'),
    B2: c('B2', '50'),
    A3: c('A3', 'Alpha'),
    B3: c('B3', '75'),
    A4: c('A4', 'Beta'),
    B4: c('B4', '40'),
  };

  const ds = extractSourceDataset(cells, 'A1:B4', null, null);
  assert.ok(ds);

  const plan = buildSubtotalPlan({
    cells,
    dataset: ds,
    groupByHeader: 'Team',
    functionCode: 9,
    subtotalHeaders: ['Amount'],
    replaceExisting: true,
    summaryBelowData: true,
  });

  assert.ok(plan);
  assert.equal(plan.groupCount, 2);

  const b4Patch = plan.patches.find((p) => p.cellId === 'B4');
  const b6Patch = plan.patches.find((p) => p.cellId === 'B6');
  const b7Patch = plan.patches.find((p) => p.cellId === 'B7');
  assert.equal(b4Patch?.raw, '=SUBTOTAL(9, B2:B3)');
  assert.equal(b6Patch?.raw, '=SUBTOTAL(9, B5:B5)');
  assert.equal(b7Patch?.raw, '=SUBTOTAL(9, B2:B6)');

  // Materialize cells and verify Remove Subtotals
  const nextCells: Record<CellId, CellData> = { ...cells };
  for (const cid of plan.clearedCellIds) delete nextCells[cid];
  for (const p of plan.patches) {
    if (p.raw) nextCells[p.cellId] = { id: p.cellId, raw: p.raw, value: p.value };
  }

  const dsWithSubtotals = extractSourceDataset(nextCells, 'A1:B7', null, null);
  assert.ok(dsWithSubtotals);
  const removePlan = buildRemoveSubtotalsPlan(nextCells, dsWithSubtotals);
  assert.ok(removePlan);
  assert.equal(removePlan.removedRowsCount, 3);
  assert.equal(removePlan.patches.find((p) => p.cellId === 'A4')?.sourceCell.raw, 'Beta');
});
