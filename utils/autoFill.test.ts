import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveAutoFillAxis,
  computeAutoFillTargetBounds,
} from './autoFill';

test('resolveAutoFillAxis returns null when pointer is inside source selection', () => {
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: null,
      vCells: 0,
      hCells: 0,
      vExcursionPx: 0,
      hExcursionPx: 0,
    }),
    null
  );
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: 'vertical',
      vCells: 0,
      hCells: 0,
      vExcursionPx: 0,
      hExcursionPx: 0,
    }),
    null
  );
});

test('resolveAutoFillAxis immediately chooses the only active axis', () => {
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: null,
      vCells: 3,
      hCells: 0,
      vExcursionPx: 60,
      hExcursionPx: 0,
    }),
    'vertical'
  );
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: null,
      vCells: 0,
      hCells: 2,
      vExcursionPx: 0,
      hExcursionPx: 80,
    }),
    'horizontal'
  );
});

test('resolveAutoFillAxis locks initial dominant axis by pixel excursion', () => {
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: null,
      vCells: 2,
      hCells: 1,
      vExcursionPx: 50,
      hExcursionPx: 20,
    }),
    'vertical'
  );
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: null,
      vCells: 1,
      hCells: 2,
      vExcursionPx: 18,
      hExcursionPx: 65,
    }),
    'horizontal'
  );
});

test('resolveAutoFillAxis resists diagonal finger tremor when locked vertically', () => {
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: 'vertical',
      vCells: 3,
      hCells: 2,
      vExcursionPx: 72,
      hExcursionPx: 90,
    }),
    'vertical'
  );
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: 'vertical',
      vCells: 4,
      hCells: 1,
      vExcursionPx: 100,
      hExcursionPx: 120,
    }),
    'vertical'
  );
});

test('resolveAutoFillAxis switches axis on intentional strong swipe exceeding hysteresis', () => {
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: 'vertical',
      vCells: 2,
      hCells: 3,
      vExcursionPx: 50,
      hExcursionPx: 120,
    }),
    'horizontal'
  );
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: 'horizontal',
      vCells: 4,
      hCells: 1,
      vExcursionPx: 140,
      hExcursionPx: 45,
    }),
    'vertical'
  );
});

test('resolveAutoFillAxis allows switching cleanly after returning near source selection', () => {
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: 'vertical',
      vCells: 1,
      hCells: 1,
      vExcursionPx: 4,
      hExcursionPx: 9,
    }),
    'horizontal'
  );
});

test('resolveAutoFillAxis handles NaN and negative excursions safely', () => {
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: null,
      vCells: Number.NaN,
      hCells: 2,
      vExcursionPx: -10,
      hExcursionPx: 40,
    }),
    'horizontal'
  );
  assert.equal(
    resolveAutoFillAxis({
      currentAxis: 'vertical',
      vCells: -2,
      hCells: -1,
      vExcursionPx: Number.NaN,
      hExcursionPx: Number.NaN,
    }),
    null
  );
});

test('computeAutoFillTargetBounds strictly extends along locked axis only', () => {
  const source = { minRow: 1, maxRow: 2, minCol: 1, maxCol: 2 };
  assert.deepEqual(computeAutoFillTargetBounds(source, 5, 4, 'vertical'), {
    minRow: 1,
    maxRow: 5,
    minCol: 1,
    maxCol: 2,
  });
  assert.deepEqual(computeAutoFillTargetBounds(source, 0, 4, 'vertical'), {
    minRow: 0,
    maxRow: 2,
    minCol: 1,
    maxCol: 2,
  });
  assert.deepEqual(computeAutoFillTargetBounds(source, 5, 4, 'horizontal'), {
    minRow: 1,
    maxRow: 2,
    minCol: 1,
    maxCol: 4,
  });
  assert.deepEqual(computeAutoFillTargetBounds(source, 5, 0, 'horizontal'), {
    minRow: 1,
    maxRow: 2,
    minCol: 0,
    maxCol: 2,
  });
  assert.deepEqual(computeAutoFillTargetBounds(source, 5, 4, null), source);
});
