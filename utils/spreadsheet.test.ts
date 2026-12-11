import test from 'node:test';
import assert from 'node:assert/strict';
import {
  numToChar,
  charToNum,
  parseCellId,
  getCellId,
  getRange,
  getNextCellId,
  formatCellValue,
  getStyleId
} from './helpers';
import { generateCsv } from './csv';
import { validateCellValue } from './validation';
import { adjustFormulaReferences, updateCellInHF, getCellValueFromHF } from './evaluator';

test('column letter and coordinate conversions round-trip cleanly', () => {
  assert.equal(numToChar(0), 'A');
  assert.equal(numToChar(25), 'Z');
  assert.equal(numToChar(26), 'AA');
  assert.equal(charToNum('A'), 0);
  assert.equal(charToNum('Z'), 25);
  assert.equal(charToNum('AA'), 26);
  assert.deepEqual(parseCellId('C12'), { col: 2, row: 11 });
  assert.equal(parseCellId('invalid'), null);
  assert.equal(getCellId(2, 11), 'C12');
});

test('getRange and getNextCellId respect grid bounds', () => {
  assert.deepEqual(getRange('B2', 'A1'), ['A1', 'B1', 'A2', 'B2']);
  assert.equal(getNextCellId('A1', -1, -1, 10, 10), 'A1');
  assert.equal(getNextCellId('A1', 2, 3, 10, 10), 'D3');
});

test('formatCellValue formats currency, percent, and numbers reliably', () => {
  assert.equal(formatCellValue('1234.5', { format: 'currency', decimalPlaces: 2 }), '$1,234.50');
  assert.equal(formatCellValue('0.256', { format: 'percent', decimalPlaces: 1 }), '25.6%');
  assert.equal(formatCellValue('1000', { format: 'comma', decimalPlaces: 0 }), '1,000');
  assert.equal(formatCellValue('Lattice', { format: 'currency' }), 'Lattice');
});

test('getStyleId deduplicates equivalent styles', () => {
  const first = getStyleId({}, { bold: true, color: '#2563eb' });
  const second = getStyleId(first.registry, { color: '#2563eb', bold: true });
  assert.equal(first.id, second.id);
  assert.equal(Object.keys(second.registry).length, 1);
});

test('generateCsv properly quotes commas and double-quotes', () => {
  const csv = generateCsv({
    A1: { id: 'A1', raw: 'Item', value: 'Item' },
    B1: { id: 'B1', raw: 'Notes', value: 'Q1, "Final"' },
    A2: { id: 'A2', raw: '42', value: '42' }
  });
  assert.equal(csv, 'Item,"Q1, ""Final"""\n42,\n');
});

test('validateCellValue enforces list, whole, and decimal constraints', () => {
  assert.equal(validateCellValue('Open', { type: 'list', value1: 'Open, Closed' }), true);
  assert.equal(validateCellValue('Archived', { type: 'list', value1: 'Open, Closed' }), false);
  assert.equal(
    validateCellValue('15', { type: 'whole', operator: 'between', value1: '10', value2: '20' }),
    true
  );
  assert.equal(
    validateCellValue('15.5', { type: 'whole', operator: 'between', value1: '10', value2: '20' }),
    false
  );
  assert.equal(
    validateCellValue('15.5', { type: 'decimal', operator: 'greaterThan', value1: '15' }),
    true
  );
});

test('adjustFormulaReferences shifts relative refs and preserves locked $ refs', () => {
  assert.equal(adjustFormulaReferences('=SUM(A1:$B$2)', 2, 1), '=SUM(B3:$B$2)');
  assert.equal(adjustFormulaReferences('plain text', 2, 1), 'plain text');
});

test('HyperFormula evaluates formulas accurately across cells', () => {
  updateCellInHF('A1', '10', 'TestSheet');
  updateCellInHF('A2', '25', 'TestSheet');
  updateCellInHF('A3', '=SUM(A1:A2)', 'TestSheet');
  assert.equal(getCellValueFromHF('A3', 'TestSheet'), '35');
});

test('LatticeExcelPlugin evaluates XLOOKUP, CONCAT, TEXTJOIN, VALUE, RANK, MODE, UNIQUE, SORT, FILTER', () => {
  const s = 'PluginSheet';
  updateCellInHF('A1', 'Apple', s);
  updateCellInHF('A2', 'Banana', s);
  updateCellInHF('A3', 'Apple', s);
  updateCellInHF('B1', '100', s);
  updateCellInHF('B2', '250', s);
  updateCellInHF('B3', '100', s);

  updateCellInHF('C1', '=XLOOKUP("Banana", A1:A3, B1:B3, 0)', s);
  assert.equal(getCellValueFromHF('C1', s), '250');

  updateCellInHF('C2', '=XLOOKUP("Mango", A1:A3, B1:B3, "Missing")', s);
  assert.equal(getCellValueFromHF('C2', s), 'Missing');

  updateCellInHF('C3', '=CONCAT(A1, "-", B1)', s);
  assert.equal(getCellValueFromHF('C3', s), 'Apple-100');

  updateCellInHF('C4', '=TEXTJOIN(", ", TRUE, A1:A3)', s);
  assert.equal(getCellValueFromHF('C4', s), 'Apple, Banana, Apple');

  updateCellInHF('C5', '=VALUE("$1,250.50")', s);
  assert.equal(getCellValueFromHF('C5', s), '1250.5');

  updateCellInHF('C6', '=RANK(250, B1:B3)', s);
  assert.equal(getCellValueFromHF('C6', s), '1');

  updateCellInHF('C7', '=MODE(B1:B3)', s);
  assert.equal(getCellValueFromHF('C7', s), '100');

  updateCellInHF('C8', '=COUNTA(UNIQUE(A1:A3))', s);
  assert.equal(getCellValueFromHF('C8', s), '2');

  updateCellInHF('C9', '=INDEX(SORT(B1:B3, 1, -1), 1, 1)', s);
  assert.equal(getCellValueFromHF('C9', s), '250');

  updateCellInHF('C10', '=SUM(FILTER(B1:B3, B1:B3>120))', s);
  assert.equal(getCellValueFromHF('C10', s), '250');
});

