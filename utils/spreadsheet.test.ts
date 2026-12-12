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
import {
  adjustFormulaReferences,
  updateCellInHF,
  getCellValueFromHF,
  getSupportedFormulaNames,
  renameSheetInHF,
  deleteSheetInHF,
  syncWorkbookToHyperFormula,
  previewFormulaInHF
} from './evaluator';
import { sanitizeImportedSheetName, validateXlsxImportFile } from './xlsx';
import { FUNCTION_NAMES } from '../app/constants/functionDefinitions';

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

test('Every cataloged UI Excel function is registered in HyperFormula engine', () => {
  const supported = new Set(getSupportedFormulaNames());
  // OFFSET is a protected built-in in HyperFormula even when omitted from getRegisteredFunctionNames
  const allowedBuiltins = new Set(['OFFSET']);
  const missing = FUNCTION_NAMES.filter((fn) => !supported.has(fn) && !allowedBuiltins.has(fn));
  assert.deepEqual(missing, []);
  assert.ok(supported.size >= 470, `Expected >=470 supported functions, got ${supported.size}`);
});

test('LatticeExcelPlugin evaluates lookup, array, text, stats, database, engineering, and info Excel formulas', () => {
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

  updateCellInHF('C11', '=XMATCH("Banana", A1:A3)', s);
  assert.equal(getCellValueFromHF('C11', s), '2');

  updateCellInHF('C12', '=TEXTBEFORE("hello-world-2026", "-")', s);
  assert.equal(getCellValueFromHF('C12', s), 'hello');

  updateCellInHF('C13', '=TEXTAFTER("hello-world-2026", "-", 2)', s);
  assert.equal(getCellValueFromHF('C13', s), '2026');

  updateCellInHF('C14', '=INDEX(TEXTSPLIT("a,b,c", ","), 1, 2)', s);
  assert.equal(getCellValueFromHF('C14', s), 'b');

  updateCellInHF('C15', '=AVERAGEIFS(B1:B3, A1:A3, "Apple")', s);
  assert.equal(getCellValueFromHF('C15', s), '100');

  updateCellInHF('C16', '=SUM(SEQUENCE(4))', s);
  assert.equal(getCellValueFromHF('C16', s), '10');

  updateCellInHF('C17', '=CONVERT(1000, "m", "km")', s);
  assert.equal(getCellValueFromHF('C17', s), '1');

  updateCellInHF('C18', '=TYPE("hello")', s);
  assert.equal(getCellValueFromHF('C18', s), '2');

  updateCellInHF('C19', '=ERROR.TYPE(#DIV/0!)', s);
  assert.equal(getCellValueFromHF('C19', s), '2');

  updateCellInHF('C20', '=INDIRECT("B2")', s);
  assert.equal(getCellValueFromHF('C20', s), '250');

  // Database tests
  const dbSheet = 'DBSheet';
  updateCellInHF('A1', 'Tree', dbSheet);
  updateCellInHF('B1', 'Yield', dbSheet);
  updateCellInHF('A2', 'Apple', dbSheet);
  updateCellInHF('B2', '14', dbSheet);
  updateCellInHF('A3', 'Pear', dbSheet);
  updateCellInHF('B3', '10', dbSheet);
  updateCellInHF('A4', 'Apple', dbSheet);
  updateCellInHF('B4', '10', dbSheet);
  updateCellInHF('D1', 'Tree', dbSheet);
  updateCellInHF('D2', 'Apple', dbSheet);

  updateCellInHF('E1', '=DSUM(A1:B4, "Yield", D1:D2)', dbSheet);
  assert.equal(getCellValueFromHF('E1', dbSheet), '24');

  updateCellInHF('E2', '=DAVERAGE(A1:B4, 2, D1:D2)', dbSheet);
  assert.equal(getCellValueFromHF('E2', dbSheet), '12');

  updateCellInHF('E3', '=DCOUNT(A1:B4, "Yield", D1:D2)', dbSheet);
  assert.equal(getCellValueFromHF('E3', dbSheet), '2');
});

test('adjustFormulaReferences preserves LOG10, ATAN2, DAYS360, quoted literals, and emits #REF! when shifted below A1', () => {
  assert.equal(adjustFormulaReferences('=LOG10(A1)+ATAN2(B1,C1)+DAYS360(A1,B1)', 1, 1), '=LOG10(B2)+ATAN2(C2,D2)+DAYS360(B2,C2)');
  assert.equal(adjustFormulaReferences('=IF(A1="Q1", B1, "A1")', 2, 0), '=IF(A3="Q1", B3, "A1")');
  assert.equal(adjustFormulaReferences('=A1+B1', -1, 0), '=#REF!+#REF!');
});

test('OFFSET handles range first arguments cleanly and incomplete OFFSET() returns #VALUE! without crashing', () => {
  const s = 'OffsetSheet';
  updateCellInHF('A1', '10', s);
  updateCellInHF('A2', '20', s);
  updateCellInHF('A3', '30', s);
  updateCellInHF('A4', '40', s);

  updateCellInHF('B1', '=OFFSET(A1:A4, 1, 0, 1, 1)', s);
  assert.equal(getCellValueFromHF('B1', s), '20');

  updateCellInHF('B2', '=SUM(OFFSET(A1:A4, 1, 0, 2, 1))', s);
  assert.equal(getCellValueFromHF('B2', s), '50');

  updateCellInHF('B3', '=INDEX(OFFSET(A1:A4, 1, 0, 2, 1), 2, 1)', s);
  assert.equal(getCellValueFromHF('B3', s), '30');

  updateCellInHF('B4', '=OFFSET()', s);
  assert.equal(getCellValueFromHF('B4', s), '#VALUE!');
  assert.equal(previewFormulaInHF('=OFFSET(', s), null);
});

test('LINEST and LOGEST compute slope, intercept, and regression statistics cleanly', () => {
  const s = 'RegressionSheet';
  // y = 2x + 1 for x = 1..4 -> y = 3, 5, 7, 9
  updateCellInHF('A1', '3', s);
  updateCellInHF('A2', '5', s);
  updateCellInHF('A3', '7', s);
  updateCellInHF('A4', '9', s);
  updateCellInHF('B1', '1', s);
  updateCellInHF('B2', '2', s);
  updateCellInHF('B3', '3', s);
  updateCellInHF('B4', '4', s);

  updateCellInHF('C1', '=INDEX(LINEST(A1:A4, B1:B4, TRUE, TRUE), 1, 1)', s);
  updateCellInHF('C2', '=INDEX(LINEST(A1:A4, B1:B4, TRUE, TRUE), 1, 2)', s);
  updateCellInHF('C3', '=INDEX(LINEST(A1:A4, B1:B4, TRUE, TRUE), 3, 1)', s);
  assert.equal(Number(getCellValueFromHF('C1', s)).toFixed(4), '2.0000');
  assert.equal(Number(getCellValueFromHF('C2', s)).toFixed(4), '1.0000');
  assert.equal(Number(getCellValueFromHF('C3', s)).toFixed(4), '1.0000');

  // Exponential y = 2^x (2, 4, 8, 16) -> base = 2, intercept multiplier = 1
  updateCellInHF('D1', '2', s);
  updateCellInHF('D2', '4', s);
  updateCellInHF('D3', '8', s);
  updateCellInHF('D4', '16', s);
  updateCellInHF('E1', '=INDEX(LOGEST(D1:D4, B1:B4, TRUE, FALSE), 1, 1)', s);
  assert.equal(Number(getCellValueFromHF('E1', s)).toFixed(4), '2.0000');
});

test('Boolean string inputs become true booleans and INDIRECT/XLOOKUP handle edge cases', () => {
  const s = "Q1'26";
  updateCellInHF('A1', 'TRUE', s);
  updateCellInHF('A2', 'FALSE', s);
  updateCellInHF('B1', '=TYPE(A1)', s);
  assert.equal(getCellValueFromHF('B1', s), '4');
  updateCellInHF('B2', '=AND(A1, NOT(A2))', s);
  assert.equal(getCellValueFromHF('B2', s), 'TRUE');

  updateCellInHF('C1', '10', s);
  updateCellInHF('C2', '', s);
  updateCellInHF('C3', '30', s);
  updateCellInHF('D1', 'Low', s);
  updateCellInHF('D2', 'Blank', s);
  updateCellInHF('D3', 'High', s);
  // match_mode -1 on 20 should skip blank C2 and select 10 ("Low")
  updateCellInHF('E1', '=XLOOKUP(20, C1:C3, D1:D3, "None", -1)', s);
  assert.equal(getCellValueFromHF('E1', s), 'Low');

  // INDIRECT with escaped single-quote sheet ref and R1C1 mode (a1=FALSE)
  updateCellInHF('E2', "=INDIRECT(\"'Q1''26'!C3\")", s);
  assert.equal(getCellValueFromHF('E2', s), '30');
  updateCellInHF('E3', '=INDIRECT("R3C3", FALSE)', s);
  assert.equal(getCellValueFromHF('E3', s), '30');
});

test('HyperFormula workbook sync clears stale cells and handles rename/delete cleanly', () => {
  syncWorkbookToHyperFormula(
    [
      {
        name: 'TempOld',
        cells: {
          A1: { id: 'A1', raw: '42', value: '42' },
          A2: { id: 'A2', raw: '=A1*2', value: '84' }
        }
      }
    ],
    { clearSheetContents: true }
  );
  assert.equal(getCellValueFromHF('A2', 'TempOld'), '84');
  renameSheetInHF('TempOld', 'TempNew');
  assert.equal(getCellValueFromHF('A2', 'TempNew'), '84');

  // Re-sync with A1 cleared -> formula should no longer use stale 42
  syncWorkbookToHyperFormula(
    [
      {
        name: 'TempNew',
        cells: {
          A2: { id: 'A2', raw: '=A1*2', value: '' }
        }
      }
    ],
    { clearSheetContents: true }
  );
  assert.equal(getCellValueFromHF('A2', 'TempNew'), '0');
  deleteSheetInHF('TempNew');
});

test('XLSX import validation blocks dangerous sheet names, unsupported extensions, and oversized files', () => {
  assert.equal(sanitizeImportedSheetName('__proto__'), null);
  assert.equal(sanitizeImportedSheetName('constructor'), null);
  assert.equal(sanitizeImportedSheetName('Budget 2026'), 'Budget 2026');

  assert.throws(() => validateXlsxImportFile({ name: 'bad.html', size: 100 }));
  assert.throws(() => validateXlsxImportFile({ name: 'empty.xlsx', size: 0 }));
  assert.throws(() => validateXlsxImportFile({ name: 'huge.xlsx', size: 20 * 1024 * 1024 }));
  assert.doesNotThrow(() => validateXlsxImportFile({ name: 'report.xlsx', size: 4096 }));
});



