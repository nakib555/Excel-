import test from 'node:test';
import assert from 'node:assert/strict';
import { CellData, CellId } from '../types';
import { computeFlashFillPatches } from './flashFill';

const makeGrid = (entries: Record<string, string>): Record<CellId, CellData> => {
  const out: Record<CellId, CellData> = {};
  for (const [id, val] of Object.entries(entries)) {
    out[id] = { id, raw: val, value: val };
  }
  return out;
};

test('Flash Fill extracts first names, last names, initials, and emails cleanly', () => {
  // 1. Split first name from full name (with table header row!)
  const splitFirst = makeGrid({
    A1: 'Full Name',
    B1: 'First Name',
    A2: 'Ada Lovelace',
    B2: 'Ada',
    A3: 'Grace Hopper',
    A4: 'Alan Turing',
  });
  const res1 = computeFlashFillPatches(splitFirst, 'B3', ['B3'], { rows: 50, cols: 26 });
  assert.deepEqual(res1.patches, [
    { cellId: 'B3', value: 'Grace' },
    { cellId: 'B4', value: 'Alan' },
  ]);

  // 2. Join two columns into "Last, First"
  const joinCols = makeGrid({
    A1: 'Ada',
    B1: 'Lovelace',
    C1: 'Lovelace, Ada',
    A2: 'Grace',
    B2: 'Hopper',
    A3: 'Alan',
    B3: 'Turing',
  });
  const res2 = computeFlashFillPatches(joinCols, 'C2', ['C2'], { rows: 50, cols: 26 });
  assert.deepEqual(res2.patches, [
    { cellId: 'C2', value: 'Hopper, Grace' },
    { cellId: 'C3', value: 'Turing, Alan' },
  ]);

  // 3. Build lowercase corporate emails from First + Last name
  const emailGen = makeGrid({
    A1: 'Ada',
    B1: 'Lovelace',
    C1: 'a.lovelace@acme.com',
    A2: 'Grace',
    B2: 'Hopper',
    A3: 'Alan',
    B3: 'Turing',
  });
  const res3 = computeFlashFillPatches(emailGen, 'C2', ['C2'], { rows: 50, cols: 26 });
  assert.deepEqual(res3.patches, [
    { cellId: 'C2', value: 'g.hopper@acme.com' },
    { cellId: 'C3', value: 'a.turing@acme.com' },
  ]);
});

test('Flash Fill handles digit formatting masks, case conversions, and left-of-source columns', () => {
  // Phone mask (###) ###-####
  const phones = makeGrid({
    A1: '5551234567',
    B1: '(555) 123-4567',
    A2: '8005550199',
    A3: '2128675309',
  });
  const phoneRes = computeFlashFillPatches(phones, 'B2', ['B2'], { rows: 50, cols: 26 });
  assert.deepEqual(phoneRes.patches, [
    { cellId: 'B2', value: '(800) 555-0199' },
    { cellId: 'B3', value: '(212) 867-5309' },
  ]);

  // Extract order digits into prefixed IDs + operate to the LEFT of source column
  const leftFill = makeGrid({
    B1: 'Order #4281',
    A1: 'ORD-4281',
    B2: 'Order #9904',
    B3: 'Order #1200',
  });
  const leftRes = computeFlashFillPatches(leftFill, 'A2', ['A2'], { rows: 50, cols: 26 });
  assert.deepEqual(leftRes.patches, [
    { cellId: 'A2', value: 'ORD-9904' },
    { cellId: 'A3', value: 'ORD-1200' },
  ]);
});

test('Flash Fill returns helpful diagnostic reason when examples or adjacent data are missing', () => {
  const noExample = makeGrid({ A1: 'Hello', A2: 'World' });
  const r1 = computeFlashFillPatches(noExample, 'B1', ['B1'], { rows: 20, cols: 10 });
  assert.equal(r1.patches.length, 0);
  assert.ok(r1.reason?.includes('example'));

  const noSource = makeGrid({ E1: 'Solo' });
  const r2 = computeFlashFillPatches(noSource, 'E2', ['E2'], { rows: 20, cols: 10 });
  assert.equal(r2.patches.length, 0);
  assert.ok(r2.reason?.includes('adjacent'));
});
