import test from 'node:test';
import assert from 'node:assert/strict';
import {
  syncWorkbookToHyperFormula,
  recalculateSheetWithSpills,
  getCellValueFromHF,
  setSheetContextForEvaluator,
} from './evaluator';
import { validateFormulaFormat } from './formulaValidation';
import type { CellData, CellId, PivotSummaryMeta } from '../types';

const c = (id: string, raw: string, value?: string): CellData => ({
  id,
  raw,
  value: value ?? raw,
});

test('SUBTOTAL excludes nested SUBTOTAL formulas and hidden rows for 101-111 codes', () => {
  const cells: Record<CellId, CellData> = {
    B1: c('B1', '10'),
    B2: c('B2', '20'),
    B3: c('B3', '=SUBTOTAL(9, B1:B2)'),
    B4: c('B4', '30'),
    B5: c('B5', '40'),
    B6: c('B6', '=SUBTOTAL(9, B4:B5)'),
    B7: c('B7', '=SUBTOTAL(9, B1:B6)'),
    B8: c('B8', '=SUBTOTAL(109, B1:B6)'),
  };

  syncWorkbookToHyperFormula(
    [{ name: 'SubtotalTest', cells, hiddenRows: [3] }], // row 3 (0-indexed) = row 4 (B4 = 30)
    { clearRemovedSheets: true, clearSheetContents: true }
  );

  const resolved = recalculateSheetWithSpills(cells, 'SubtotalTest');
  assert.equal(resolved.B3.value, '30');
  assert.equal(resolved.B6.value, '70');
  // B7 (code 9) sums visible + hidden data rows ONLY (10+20+30+40 = 100), excluding nested subtotals B3 and B6
  assert.equal(resolved.B7.value, '100');
  // B8 (code 109) skips hidden row 3 (B4=30) AND nested subtotals -> 10+20+40 = 70
  assert.equal(resolved.B8.value, '70');
});

test('FORECAST.ETS.CONFINT and FORECAST.ETS.STAT compute valid statistics and confidence intervals', () => {
  const cells: Record<CellId, CellData> = {
    A1: c('A1', '1'),
    A2: c('A2', '2'),
    A3: c('A3', '3'),
    A4: c('A4', '4'),
    A5: c('A5', '5'),
    A6: c('A6', '6'),
    B1: c('B1', '10'),
    B2: c('B2', '12'),
    B3: c('B3', '15'),
    B4: c('B4', '14'),
    B5: c('B5', '18'),
    B6: c('B6', '21'),
    C1: c('C1', '=FORECAST.ETS.CONFINT(7, B1:B6, A1:A6, 0.95, 1)'),
    C2: c('C2', '=FORECAST.ETS.STAT(B1:B6, A1:A6, 7)'), // RMSE
    C3: c('C3', '=FORECAST.ETS.STAT(B1:B6, A1:A6, 8)'), // Step size = 1
    C4: c('C4', '=FORECAST.ETS.STAT(B1:B6, A1:A6, 9)'), // Invalid stat type -> #NUM!
  };

  syncWorkbookToHyperFormula([{ name: 'EtsTest', cells }], {
    clearRemovedSheets: true,
    clearSheetContents: true,
  });

  const ci = Number(getCellValueFromHF('C1', 'EtsTest'));
  const rmse = Number(getCellValueFromHF('C2', 'EtsTest'));
  const step = Number(getCellValueFromHF('C3', 'EtsTest'));
  const err = getCellValueFromHF('C4', 'EtsTest');

  assert.ok(Number.isFinite(ci) && ci > 0, `Expected positive CONFINT, got ${ci}`);
  assert.ok(Number.isFinite(rmse) && rmse >= 0, `Expected non-negative RMSE, got ${rmse}`);
  assert.equal(step, 1);
  assert.equal(err, '#NUM!');
});

test('GETPIVOTDATA extracts registered pivot cross-tab summary cells and grand totals', () => {
  const cells: Record<CellId, CellData> = {
    A1: c('A1', 'Region'),
    B1: c('B1', 'Q1'),
    C1: c('C1', 'Q2'),
    D1: c('D1', 'Grand Total'),
    A2: c('A2', 'East'),
    B2: c('B2', '120'),
    C2: c('C2', '180'),
    D2: c('D2', '300'),
    A3: c('A3', 'West'),
    B3: c('B3', '90'),
    C3: c('C3', '110'),
    D3: c('D3', '200'),
    A4: c('A4', 'Grand Total'),
    B4: c('B4', '210'),
    C4: c('C4', '290'),
    D4: c('D4', '500'),
    F1: c('F1', '=GETPIVOTDATA("Sales", A1, "Region", "East", "Quarter", "Q2")'),
    F2: c('F2', '=GETPIVOTDATA("SUM of Sales", A1, "Region", "West")'),
    F3: c('F3', '=GETPIVOTDATA("Sales", A1)'),
    F4: c('F4', '=GETPIVOTDATA("Sales", A1, "Region", "North")'),
  };

  const pivotMeta: PivotSummaryMeta[] = [
    {
      id: 'pv-1',
      title: 'Sales Pivot Summary',
      sourceSheetName: 'Data',
      sourceRange: 'A1:C10',
      targetRange: 'A1:D4',
      rowFields: ['Region'],
      colField: 'Quarter',
      valueField: 'Sales',
      aggregation: 'SUM',
      rowKeys: ['East', 'West'],
      colKeys: ['Q1', 'Q2'],
      grandTotalRowLabel: 'Grand Total',
      grandTotalColLabel: 'Grand Total',
      cornerHeader: 'Region / Quarter',
    },
  ];

  setSheetContextForEvaluator('PivotSheet', { cells, pivotMeta });
  syncWorkbookToHyperFormula([{ name: 'PivotSheet', cells, pivotMeta }], {
    clearRemovedSheets: true,
    clearSheetContents: true,
  });

  assert.equal(getCellValueFromHF('F1', 'PivotSheet'), '180');
  assert.equal(getCellValueFromHF('F2', 'PivotSheet'), '200');
  assert.equal(getCellValueFromHF('F3', 'PivotSheet'), '500');
  assert.equal(getCellValueFromHF('F4', 'PivotSheet'), '#REF!');
});

test('FORECAST.ETS safely skips empty cells without Symbol conversion errors', () => {
  const cells: Record<CellId, CellData> = {
    A1: c('A1', '1'),
    A2: c('A2', '2'),
    A4: c('A4', '4'),
    B1: c('B1', '100'),
    B2: c('B2', '200'),
    B4: c('B4', '400'),
    D1: c('D1', '=FORECAST.ETS(5, B1:B4, A1:A4)'),
    D2: c('D2', '=FORECAST.ETS.CONFINT(5, B1:B4, A1:A4)'),
  };

  setSheetContextForEvaluator('EtsSheet', { cells });
  syncWorkbookToHyperFormula([{ name: 'EtsSheet', cells }], {
    clearRemovedSheets: true,
    clearSheetContents: true,
  });

  const forecast = Number(getCellValueFromHF('D1', 'EtsSheet'));
  const confint = Number(getCellValueFromHF('D2', 'EtsSheet'));
  assert.ok(Number.isFinite(forecast) && forecast > 200, `Expected numeric forecast > 200, got ${getCellValueFromHF('D1', 'EtsSheet')}`);
  assert.ok(Number.isFinite(confint) && confint >= 0, `Expected numeric confint >= 0, got ${getCellValueFromHF('D2', 'EtsSheet')}`);
});

test('validateFormulaFormat permits variadic GETPIVOTDATA, LAMBDA, and MAP signatures', () => {
  assert.equal(
    validateFormulaFormat('=GETPIVOTDATA("Sales", A1, "Region", "North", "Category", "Cloud")').length,
    0
  );
  assert.equal(validateFormulaFormat('=LAMBDA(x, y, x + y)').length, 0);
  assert.equal(validateFormulaFormat('=MAP(A1:A3, B1:B3, LAMBDA(a, b, a + b))').length, 0);
});

