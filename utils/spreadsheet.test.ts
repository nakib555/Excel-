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
  formatCellValueWithMeta,
  getFillPatternCss,
  isCellLockedOnProtectedSheet,
  isFormulaHiddenOnProtectedSheet,
  getStyleId,
  resolveMergeMasterId,
  expandBoundsWithMerges,
  getNextCellInSelection
} from './helpers';
import {
  validateFormulaFormat,
  filterLiveFormulaDiagnostics,
  shouldSuppressLiveFormulaError,
  explainFormulaError,
  getPostCommitFormulaNotice,
} from './formulaValidation';
import { toggleRefAbsolutismAtCursor } from './formulaSelection';
import { computeAutoFillPatches } from './autoFill';
import { countDiscardableMergeCells, applyMergeToSheet } from './mergeHelpers';
import { generateCsv, sanitizeCsvCell } from './csv';
import {
  isSafeObjectKey,
  sanitizePlainRecord,
  isValidCellOrRangeRef,
  sanitizeTabColor,
  formatSelectionReference,
  hasWorkbookContentChanged,
  resolveValidActiveSheetId,
  sanitizeRestoredSheets,
  isValidNamedRangeName,
  sanitizeNamedRanges,
} from './workbookHelpers';
import { computeAutoFitColumnWidth, computeAutoFitRowHeight } from './resizeHelpers';
import {
  isGridKeydownBlocked,
  computeInlineEditorBox,
  resolveFormulaBarExternalCommand,
} from './editingHelpers';
import { Sheet } from '../types';
import { validateCellValue } from './validation';
import {
  adjustFormulaReferences,
  updateCellInHF,
  getCellValueFromHF,
  getSupportedFormulaNames,
  renameSheetInHF,
  deleteSheetInHF,
  syncWorkbookToHyperFormula,
  previewFormulaInHF,
  recalculateSheetWithSpills,
  syncNamedRangesToHF,
  traceFormulaPrecedents,
  traceFormulaDependents,
  evaluateFormulaSteps,
  parseImageCellValue,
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

test('sanitizeCsvCell neutralizes formula triggers while preserving plain signed numbers and escaping CR/LF', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('@cmd'), "'@cmd");
  assert.equal(sanitizeCsvCell('\t123'), "'\t123");
  assert.equal(sanitizeCsvCell('\r=1+1'), `"'` + `\r=1+1"`);
  assert.equal(sanitizeCsvCell(' =1+1'), "' =1+1");
  assert.equal(sanitizeCsvCell('+1+1'), "'+1+1");
  assert.equal(sanitizeCsvCell('-@SUM(A1)'), "'-@SUM(A1)");
  // Plain signed numbers remain numeric
  assert.equal(sanitizeCsvCell('-42.5'), '-42.5');
  assert.equal(sanitizeCsvCell('+12'), '+12');
  // Line breaks and quotes get RFC4180 escaped
  assert.equal(sanitizeCsvCell('line1\rline2'), '"line1\rline2"');
  assert.equal(sanitizeCsvCell('=HYPERLINK("http://x","a")'), `"'=HYPERLINK(""http://x"",""a"")"`);
});

test('workbookHelpers isolate content edits from cursor moves and sanitize restored storage data', () => {
  const baseSheet: Sheet = {
    id: 'sheet_1',
    name: 'Sheet 1',
    cells: { A1: { id: 'A1', raw: '10', value: '10' } },
    styles: {},
    merges: [],
    tables: {},
    validations: {},
    dependentsMap: {},
    activeCell: 'A1',
    selectionAnchor: 'A1',
    selectionRange: ['A1'],
    columnWidths: {},
    rowHeights: {}
  };

  // Cursor-only change returns false
  const cursorMoved: Sheet = {
    ...baseSheet,
    activeCell: 'B4',
    selectionAnchor: 'B4',
    selectionRange: ['B4', 'C5']
  };
  assert.equal(hasWorkbookContentChanged([baseSheet], [cursorMoved]), false);

  // Content or sheet-level property changes return true
  const cellEdited: Sheet = {
    ...baseSheet,
    cells: { ...baseSheet.cells, B1: { id: 'B1', raw: '20', value: '20' } }
  };
  assert.equal(hasWorkbookContentChanged([baseSheet], [cellEdited]), true);
  assert.equal(hasWorkbookContentChanged([baseSheet], [{ ...baseSheet, name: 'Renamed' }]), true);

  // Sheet ID resolution clamps stale IDs after undo/redo
  assert.equal(resolveValidActiveSheetId([baseSheet], 'sheet_deleted'), 'sheet_1');
  assert.equal(resolveValidActiveSheetId([baseSheet], 'sheet_1'), 'sheet_1');

  // Prototype key guard & range parser
  assert.equal(isSafeObjectKey('__proto__'), false);
  assert.equal(isSafeObjectKey('constructor'), false);
  assert.equal(isSafeObjectKey('A1'), true);
  assert.equal(isValidCellOrRangeRef(' $a$1 : $c$10 '), 'A1:C10');
  assert.equal(isValidCellOrRangeRef('bad_ref'), null);

  // Sanitization strips dangerous keys from restored localStorage objects
  const polluted = JSON.parse('{"__proto__":{"polluted":true},"A1":{"id":"A1","raw":"1","value":"1"}}');
  const cleanRecord = sanitizePlainRecord(polluted);
  assert.equal(Object.prototype.hasOwnProperty.call(cleanRecord, '__proto__'), false);
  assert.ok(cleanRecord.A1);

  const restored = sanitizeRestoredSheets([
    {
      id: '',
      name: '__proto__',
      cells: polluted,
      activeCell: 'INVALID',
      selectionRange: ['BAD', 'C3'],
      hiddenRows: [-1, 2]
    }
  ]);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].name, 'Sheet 1');
  assert.equal(restored[0].activeCell, 'A1');
  assert.deepEqual(restored[0].selectionRange, ['C3']);
  assert.deepEqual(restored[0].hiddenRows, [2]);
});

test('paste formula delta shifts copied cell formulas by targetRow - sourceRow and targetCol - sourceCol', () => {
  // Copying A2 (=A1*2) and pasting to C5 => rowShift = 4 - 1 = 3, colShift = 2 - 0 = 2 => =C4*2
  const shifted = adjustFormulaReferences('=A1*2', 4 - 1, 2 - 0);
  assert.equal(shifted, '=C4*2');

  // Copying multi-cell selection base A1 where cell B2 (=SUM(A1:A2)) is pasted to E6 (delta +4 rows, +3 cols)
  const shiftedMulti = adjustFormulaReferences('=SUM(A1:A2)', 5 - 1, 4 - 1);
  assert.equal(shiftedMulti, '=SUM(D5:D6)');
});

test('formatSelectionReference formats rectangular ranges cleanly and falls back for non-contiguous cells', () => {
  assert.equal(formatSelectionReference(['A1', 'B1', 'C1', 'D1'], 'A1'), 'A1:D1');
  assert.equal(formatSelectionReference(['D2', 'C1', 'D1', 'C2'], 'D2'), 'C1:D2');
  assert.equal(formatSelectionReference(['B3'], 'B3'), 'B3');
  assert.equal(formatSelectionReference([], 'A1'), 'A1');
  // Non-contiguous Select Special selection (A1 and C3 without B1/A2/etc.) falls back to activeCell
  assert.equal(formatSelectionReference(['A1', 'C3'], 'C3'), 'C3');
});

test('sanitizeTabColor validates hex colors and workbookHelpers tracks & restores tabColor safely', () => {
  assert.equal(sanitizeTabColor('#2563eb'), '#2563eb');
  assert.equal(sanitizeTabColor(' #0f172a '), '#0f172a');
  assert.equal(sanitizeTabColor('red'), undefined);
  assert.equal(sanitizeTabColor('javascript:alert(1)'), undefined);

  const baseSheet: Sheet = {
    id: 'sheet_tab',
    name: 'Sheet 1',
    cells: {},
    styles: {},
    merges: [],
    tables: {},
    validations: {},
    dependentsMap: {},
    activeCell: 'A1',
    selectionAnchor: 'A1',
    selectionRange: ['A1'],
    columnWidths: {},
    rowHeights: {}
  };

  assert.equal(hasWorkbookContentChanged([baseSheet], [{ ...baseSheet, tabColor: '#16a34a' }]), true);

  const restored = sanitizeRestoredSheets([
    { ...baseSheet, tabColor: '#16a34a' },
    { ...baseSheet, id: 'sheet_2', tabColor: 'url(evil)' }
  ]);
  assert.equal(restored[0].tabColor, '#16a34a');
  assert.equal(restored[1].tabColor, undefined);
});

test('computeAutoFitColumnWidth and computeAutoFitRowHeight handle formatting, multiline wrapping, insets, merges, and empty columns', () => {
  const sheet: Sheet = {
    id: 'fit_sheet',
    name: 'AutoFit',
    cells: {
      A1: { id: 'A1', raw: '123456.78', value: '123456.78', styleId: 's_curr' },
      B1: { id: 'B1', raw: 'Status', value: 'Status', filterButton: true },
      C1: { id: 'C1', raw: 'Multi\nLine\nHeader', value: 'Multi\nLine\nHeader' },
      C2: {
        id: 'C2',
        raw: 'This is a long wrapped paragraph inside a narrow column',
        value: 'This is a long wrapped paragraph inside a narrow column',
        styleId: 's_wrap'
      },
      D1: {
        id: 'D1',
        raw: 'Very Wide Merged Banner Title Spanning Multiple Columns',
        value: 'Very Wide Merged Banner Title Spanning Multiple Columns'
      }
    },
    styles: {
      s_curr: { format: 'currency', decimalPlaces: 2, bold: true },
      s_wrap: { wrapText: true }
    },
    merges: ['D1:F1'],
    tables: {},
    validations: {},
    dependentsMap: {},
    activeCell: 'A1',
    selectionAnchor: 'A1',
    selectionRange: ['A1'],
    columnWidths: { C: 90 },
    rowHeights: {}
  };

  // Currency formatted string ($123,456.78) expands beyond default 100px
  const colA = computeAutoFitColumnWidth({ colIdx: 0, sheet, defaultColWidth: 100 });
  assert.ok(colA > 100, `Expected formatted currency colA > 100, got ${colA}`);

  // Column with filterButton reserves extra right action inset compared to plain text
  const plainSheet: Sheet = {
    ...sheet,
    cells: { B1: { id: 'B1', raw: 'Status', value: 'Status' } }
  };
  const colBWithFilter = computeAutoFitColumnWidth({ colIdx: 1, sheet, defaultColWidth: 40 });
  const colBPlain = computeAutoFitColumnWidth({ colIdx: 1, sheet: plainSheet, defaultColWidth: 40 });
  assert.ok(colBWithFilter > colBPlain, `Expected filter button inset to widen column (${colBWithFilter} vs ${colBPlain})`);

  // Empty column E preserves defaultColWidth
  const colE = computeAutoFitColumnWidth({ colIdx: 4, sheet, defaultColWidth: 100 });
  assert.equal(colE, 100);

  // Horizontal merge D1:F1 should NOT over-expand constituent column D alone
  const colD = computeAutoFitColumnWidth({ colIdx: 3, sheet, defaultColWidth: 100 });
  assert.equal(colD, 100);

  // Multiline text in Row 1 (C1) expands row height past default 28px
  const row1Height = computeAutoFitRowHeight({ rowIdx: 0, sheet, defaultRowHeight: 28 });
  assert.ok(row1Height >= 60, `Expected 3-line header row height >= 60, got ${row1Height}`);

  // Wrapped text in Row 2 (C2 inside 90px col) expands row height past default 28px
  const row2Height = computeAutoFitRowHeight({ rowIdx: 1, sheet, defaultRowHeight: 28 });
  assert.ok(row2Height >= 60, `Expected wrapped text row height >= 60, got ${row2Height}`);
});

test('validateFormulaFormat detects missing =, typos with quick fixes, arg count issues, bad refs, and unclosed quotes/parens', () => {
  const missingEq = validateFormulaFormat('SUM(A1:A5)');
  assert.equal(missingEq[0]?.code, 'missing-equals');
  assert.equal(missingEq[0]?.quickFixValue, '=SUM(A1:A5)');

  const exprMissingEq = validateFormulaFormat('A1+B1');
  assert.equal(exprMissingEq[0]?.code, 'missing-equals');
  assert.equal(exprMissingEq[0]?.quickFixValue, '=A1+B1');

  assert.equal(validateFormulaFormat('Plain Label').length, 0);

  const typoFn = validateFormulaFormat('=SUMM(A1:A5)');
  assert.equal(typoFn[0]?.code, 'unknown-function');
  assert.equal(typoFn[0]?.quickFixLabel, 'Use SUM');
  assert.equal(typoFn[0]?.quickFixValue, '=SUM(A1:A5)');

  const typoAndUnclosed = validateFormulaFormat('=SUMM(A1:A5');
  assert.equal(typoAndUnclosed[0]?.code, 'unknown-function');
  assert.equal(typoAndUnclosed[1]?.code, 'unbalanced-parens');

  const unclosedParen = validateFormulaFormat('=SUM(A1:A5');
  assert.equal(unclosedParen[0]?.code, 'unbalanced-parens');
  assert.equal(unclosedParen[0]?.quickFixValue, '=SUM(A1:A5)');

  const unclosedQuote = validateFormulaFormat('=CONCAT("hello)');
  assert.equal(unclosedQuote[0]?.code, 'unclosed-quote');

  const tooFewArgs = validateFormulaFormat('=AVERAGE()');
  assert.equal(tooFewArgs[0]?.code, 'arg-count');

  const tooManyArgs = validateFormulaFormat('=LEN(A1, B1)');
  assert.equal(tooManyArgs[0]?.code, 'arg-count');

  const badZeroRef = validateFormulaFormat('=SUM(A0)');
  assert.equal(badZeroRef[0]?.code, 'invalid-ref');

  const semicolonArg = validateFormulaFormat('=IF(A1>10; "Yes"; "No;Keep")');
  const semiDiag = semicolonArg.find((d) => d.code === 'semicolon-separator');
  assert.ok(semiDiag, 'Expected semicolon-separator diagnostic');
  assert.equal(semiDiag?.quickFixLabel, "Use ','");
  assert.equal(semiDiag?.quickFixValue, '=IF(A1>10, "Yes", "No;Keep")');

  const rangeDots = validateFormulaFormat('=SUM(A1..B5)');
  const dotsDiag = rangeDots.find((d) => d.code === 'range-dots');
  assert.ok(dotsDiag, 'Expected range-dots diagnostic');
  assert.equal(dotsDiag?.quickFixLabel, "Use ':'");
  assert.equal(dotsDiag?.quickFixValue, '=SUM(A1:B5)');

  // Quoted ';' and '..' inside string literals should NOT trigger false diagnostics
  assert.equal(
    validateFormulaFormat('=CONCAT("A1..B5", ";")').some(
      (d) => d.code === 'semicolon-separator' || d.code === 'range-dots'
    ),
    false
  );

  assert.equal(explainFormulaError('#DIV/0!')?.includes('zero'), true);
  assert.equal(explainFormulaError('42'), null);
});

test('toggleRefAbsolutismAtCursor cycles A1 -> $A$1 -> A$1 -> $A1 -> A1 and handles ranges', () => {
  const s1 = toggleRefAbsolutismAtCursor('=A1+B2', 2);
  assert.equal(s1.changed, true);
  assert.equal(s1.nextFormula, '=$A$1+B2');

  const s2 = toggleRefAbsolutismAtCursor(s1.nextFormula, 3);
  assert.equal(s2.nextFormula, '=A$1+B2');

  const s3 = toggleRefAbsolutismAtCursor(s2.nextFormula, 3);
  assert.equal(s3.nextFormula, '=$A1+B2');

  const s4 = toggleRefAbsolutismAtCursor(s3.nextFormula, 3);
  assert.equal(s4.nextFormula, '=A1+B2');

  const rng = toggleRefAbsolutismAtCursor('=SUM(A1:B5)', 7);
  assert.equal(rng.nextFormula, '=SUM($A$1:$B$5)');

  const atEnd = toggleRefAbsolutismAtCursor('=SUM(A1:B5)', '=SUM(A1:B5)'.length);
  assert.equal(atEnd.changed, true);
  assert.equal(atEnd.nextFormula, '=SUM($A$1:$B$5)');
});

test('merge helpers resolve masters, expand selection bounds around merges, and cycle inside selection', () => {
  const merges = ['F3:F12'];
  assert.equal(resolveMergeMasterId('F7', merges), 'F3');
  assert.equal(resolveMergeMasterId('E7', merges), 'E7');

  // Selecting E5:F6 overlaps F3:F12 so expanded bounds include rows 3..12 (0-based 2..11)
  const expanded = expandBoundsWithMerges(4, 5, 4, 5, merges);
  assert.deepEqual(expanded, { minCol: 4, maxCol: 5, minRow: 2, maxRow: 11 });

  // Enter cycles down columns within B2:C3; Tab cycles across rows
  const box = ['B2', 'C2', 'B3', 'C3'];
  assert.equal(getNextCellInSelection('B2', box, 'down'), 'B3');
  assert.equal(getNextCellInSelection('B3', box, 'down'), 'C2');
  assert.equal(getNextCellInSelection('C3', box, 'down'), 'B2');
  assert.equal(getNextCellInSelection('B2', box, 'right'), 'C2');
  assert.equal(getNextCellInSelection('C2', box, 'right'), 'B3');
});

test('computeAutoFillPatches handles numeric/text/month progressions, formula shifting, and fill modes', () => {
  const cells = {
    A1: { id: 'A1', raw: '1', value: '1', styleId: 's1' },
    A2: { id: 'A2', raw: '2', value: '2', styleId: 's1' },
    B1: { id: 'B1', raw: 'Item 01', value: 'Item 01' },
    B2: { id: 'B2', raw: 'Item 02', value: 'Item 02' },
    C1: { id: 'C1', raw: 'Jan', value: 'Jan' },
    D1: { id: 'D1', raw: '=A1*2', value: '2', styleId: 's1' },
    A3: { id: 'A3', raw: '', value: '', styleId: 'existing_style' },
  };

  // Numeric progression 1, 2 -> 3, 4
  const numPatches = computeAutoFillPatches(['A1', 'A2'], ['A1', 'A2', 'A3', 'A4'], cells, 'auto');
  assert.deepEqual(
    numPatches.map((p) => [p.targetId, p.nextRaw]),
    [['A3', '3'], ['A4', '4']]
  );

  // Copy mode overrides progression to repeat 1, 2
  const copyPatches = computeAutoFillPatches(['A1', 'A2'], ['A1', 'A2', 'A3', 'A4'], cells, 'copy');
  assert.deepEqual(
    copyPatches.map((p) => [p.targetId, p.nextRaw]),
    [['A3', '1'], ['A4', '2']]
  );

  // Zero-padded prefix series Item 01, Item 02 -> Item 03
  const prefixPatches = computeAutoFillPatches(['B1', 'B2'], ['B1', 'B2', 'B3'], cells, 'auto');
  assert.equal(prefixPatches[0]?.nextRaw, 'Item 03');

  // Month cycling Jan -> Feb, Mar
  const monthPatches = computeAutoFillPatches(['C1'], ['C1', 'C2', 'C3'], cells, 'auto');
  assert.deepEqual(
    monthPatches.map((p) => p.nextRaw),
    ['Feb', 'Mar']
  );

  // Formula shift & valuesOnly style preservation
  const formulaPatches = computeAutoFillPatches(['D1'], ['D1', 'D2'], cells, 'auto');
  assert.equal(formulaPatches[0]?.nextRaw, '=A2*2');

  const formatsOnly = computeAutoFillPatches(['A1'], ['A1', 'A3'], cells, 'formatsOnly');
  assert.equal(formatsOnly[0]?.preserveTargetValue, true);
  assert.equal(formatsOnly[0]?.nextStyleId, 's1');

  const valuesOnly = computeAutoFillPatches(['A1'], ['A1', 'A3'], cells, 'valuesOnly');
  assert.equal(valuesOnly[0]?.preserveTargetStyle, true);
  assert.equal(valuesOnly[0]?.nextStyleId, 'existing_style');

  // Currency progression $10, $20 -> $30, $40
  const currCells = {
    E1: { id: 'E1', raw: '$10', value: '$10' },
    E2: { id: 'E2', raw: '$20', value: '$20' },
  };
  const currPatches = computeAutoFillPatches(['E1', 'E2'], ['E1', 'E2', 'E3', 'E4'], currCells, 'auto');
  assert.deepEqual(
    currPatches.map((p) => p.nextRaw),
    ['$30', '$40']
  );

  // Dominant vertical axis preserves 1, 2 -> 3, 4 progression even with 1-col horizontal drift
  const driftPatches = computeAutoFillPatches(['A1', 'A2'], ['A1', 'B1', 'A2', 'B2', 'A3', 'B3', 'A4', 'B4'], cells, 'auto');
  const colAPatches = driftPatches.filter((p) => p.targetId.startsWith('A'));
  assert.deepEqual(
    colAPatches.map((p) => [p.targetId, p.nextRaw]),
    [['A3', '3'], ['A4', '4']]
  );
});

test('getPostCommitFormulaNotice and dangling colon detection surface errors on commit', () => {
  assert.equal(validateFormulaFormat('=SUM(A1:)')[0]?.code, 'invalid-ref');
  assert.equal(validateFormulaFormat('=SUM(A1: )')[0]?.code, 'invalid-ref');
  assert.equal(validateFormulaFormat('=SUM(:B4)')[0]?.code, 'invalid-ref');

  const divZero = getPostCommitFormulaNotice('=1/0', '#DIV/0!', 'E3');
  assert.equal(divZero?.variant, 'error');
  assert.ok(divZero?.message.includes('#DIV/0!'));

  const typoCommit = getPostCommitFormulaNotice('=SUMM(B2:B4)', '#NAME?', 'E3');
  assert.equal(typoCommit?.variant, 'error');
  assert.ok(typoCommit?.message.includes('SUM'));

  const missingEqCommit = getPostCommitFormulaNotice('SUM(B2:B4)', 'SUM(B2:B4)', 'E3');
  assert.equal(missingEqCommit?.variant, 'warning');
  assert.ok(missingEqCommit?.message.includes("leading '='"));

  assert.equal(getPostCommitFormulaNotice('=SUM(B2:B4)', '150', 'E3'), null);
  assert.equal(getPostCommitFormulaNotice('Revenue', 'Revenue', 'A1'), null);
});

test('isGridKeydownBlocked prevents Space/type-to-edit on buttons, menus, checkboxes, and overlays', () => {
  assert.equal(
    isGridKeydownBlocked({
      isEditingCell: false,
      isExternalEditBlocking: false,
      key: ' ',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      targetTagName: 'BUTTON',
    }),
    true
  );

  assert.equal(
    isGridKeydownBlocked({
      isEditingCell: false,
      isExternalEditBlocking: false,
      key: 'a',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      hasOpenOverlayPortal: true,
    }),
    true
  );

  assert.equal(
    isGridKeydownBlocked({
      isEditingCell: false,
      isExternalEditBlocking: false,
      key: ' ',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      targetTagName: 'DIV',
      activeCellIsCheckbox: true,
    }),
    true
  );

  assert.equal(
    isGridKeydownBlocked({
      isEditingCell: false,
      isExternalEditBlocking: false,
      key: 'F2',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      targetTagName: 'DIV',
      activeCellIsCheckbox: false,
    }),
    false
  );
});

test('computeInlineEditorBox handles right/center/left anchoring, viewport clamping, and mobile font floor', () => {
  const shortLeft = computeInlineEditorBox({
    text: '123',
    align: 'left',
    cellWidth: 110,
    cellHeight: 30,
    fontSize: 13,
    scale: 1,
    containerWidth: 1200,
    viewportWidth: 1440,
    cellLeftInContainer: 100,
  });
  assert.equal(shortLeft.widthPx, 110);
  assert.equal(shortLeft.anchor, 'left');

  const longRightEdge = computeInlineEditorBox({
    text: '=SUM(B2:B20)+AVERAGE(C2:C20)',
    align: 'right',
    cellWidth: 100,
    cellHeight: 30,
    fontSize: 13,
    scale: 1,
    containerWidth: 600,
    viewportWidth: 768,
    cellLeftInContainer: 480,
  });
  assert.equal(longRightEdge.anchor, 'right');
  assert.deepEqual(longRightEdge.horizontalStyles, { right: 0 });
  assert.ok(longRightEdge.widthPx <= longRightEdge.maxWidthPx);

  const multilineMobile = computeInlineEditorBox({
    text: 'Line one\nLine two\nLine three',
    align: 'center',
    cellWidth: 100,
    cellHeight: 30,
    fontSize: 12,
    scale: 1,
    containerWidth: 390,
    viewportWidth: 390,
    cellLeftInContainer: 140,
  });
  assert.equal(multilineMobile.fontSizePx, 16);
  assert.ok(multilineMobile.heightPx > 60);

  assert.equal(resolveFormulaBarExternalCommand('grid', 'commit'), 'commit-grid');
  assert.equal(resolveFormulaBarExternalCommand('grid', 'cancel'), 'cancel-grid');
  assert.equal(resolveFormulaBarExternalCommand('mobile', 'commit'), 'blocked');
  assert.equal(resolveFormulaBarExternalCommand(undefined, 'commit'), 'local');
});

test('filterLiveFormulaDiagnostics and shouldSuppressLiveFormulaError suppress mid-typing #ERROR! flashes without hiding real typos', () => {
  assert.equal(filterLiveFormulaDiagnostics('=', { isEditing: true }).length, 0);
  assert.equal(filterLiveFormulaDiagnostics('=SUM(', { isEditing: true }).length, 0);
  assert.equal(filterLiveFormulaDiagnostics('=A1+', { isEditing: true }).length, 0);
  assert.equal(filterLiveFormulaDiagnostics('=SUM(B2:B4', { isEditing: true, isPicking: true }).length, 0);

  // Genuine function typo still surfaces cleanly during editing
  const typo = filterLiveFormulaDiagnostics('=SUMM(A1)', { isEditing: true });
  assert.equal(typo[0]?.code, 'unknown-function');

  // Incomplete formulas suppress transient HF #ERROR! preview while complete formulas keep errors visible
  assert.equal(shouldSuppressLiveFormulaError('=SUM(', true, true), true);
  assert.equal(shouldSuppressLiveFormulaError('=A1+', true, true), true);
  assert.equal(shouldSuppressLiveFormulaError('=SUM(A1:A5)', true, true), false);
  assert.equal(shouldSuppressLiveFormulaError('=SUM(', false, true), false);
});

test('mergeHelpers clear discarded covered cells, preserve master formulas, join values on demand, and keep unmerge non-destructive', () => {
  const baseSheet: Sheet = {
    id: 'merge_sheet',
    name: 'MergeTest',
    cells: {
      A1: { id: 'A1', raw: '=10+20', value: '30', styleId: 's_bold' },
      B1: { id: 'B1', raw: '40', value: '40' },
      A2: { id: 'A2', raw: '50', value: '50' },
      B2: { id: 'B2', raw: '60', value: '60' },
    },
    styles: { s_bold: { bold: true } },
    merges: [],
    tables: {},
    validations: {},
    dependentsMap: {},
    activeCell: 'A1',
    selectionAnchor: 'A1',
    selectionRange: ['A1', 'B1', 'A2', 'B2'],
    columnWidths: {},
    rowHeights: {},
  };

  // Detect 3 covered non-empty cells for block merge, 2 for row-by-row Merge Across, and 0 for unmerge
  assert.equal(countDiscardableMergeCells(baseSheet, 'center').count, 3);
  assert.equal(countDiscardableMergeCells(baseSheet, 'across').count, 2);
  assert.equal(countDiscardableMergeCells(baseSheet, 'unmerge').count, 0);

  // Merge & Center without keepAllValues keeps master formula intact AND deletes covered cells so no phantom values remain
  const mergedDiscard = applyMergeToSheet(baseSheet, 'center', { align: 'center', verticalAlign: 'middle' });
  assert.deepEqual(mergedDiscard.sheet.merges, ['A1:B2']);
  assert.equal(mergedDiscard.sheet.cells.A1?.raw, '=10+20');
  assert.equal(mergedDiscard.sheet.cells.B1, undefined);
  assert.equal(mergedDiscard.sheet.cells.A2, undefined);
  assert.equal(mergedDiscard.sheet.cells.B2, undefined);
  assert.deepEqual(mergedDiscard.clearedIds.sort(), ['A2', 'B1', 'B2']);

  // Merge Across merges each row independently and clears covered right-hand cells
  const mergedAcross = applyMergeToSheet(baseSheet, 'across', { keepAllValues: true });
  assert.deepEqual(mergedAcross.sheet.merges, ['A1:B1', 'A2:B2']);
  assert.equal(mergedAcross.sheet.cells.A1?.raw, '30 40');
  assert.equal(mergedAcross.sheet.cells.A2?.raw, '50 60');
  assert.equal(mergedAcross.sheet.cells.B1, undefined);
  assert.equal(mergedAcross.sheet.cells.B2, undefined);

  // Unmerge removes merge entry without clearing master cell value/formula
  const unmerged = applyMergeToSheet(mergedDiscard.sheet, 'unmerge');
  assert.deepEqual(unmerged.sheet.merges, []);
  assert.equal(unmerged.sheet.cells.A1?.raw, '=10+20');
});

test('formatCellValueWithMeta handles negative formats, locales, empty currency, dates/times, fractions, and custom strings', () => {
  // Grouping distinction between number and comma
  assert.equal(formatCellValueWithMeta('1234.5', { format: 'number', decimalPlaces: 2 }).text, '1234.50');
  assert.equal(formatCellValueWithMeta('1234.5', { format: 'comma', decimalPlaces: 2 }).text, '1,234.50');

  // Negative number styles & red flag
  assert.deepEqual(
    formatCellValueWithMeta('-1234.5', { format: 'comma', decimalPlaces: 2, negativeFormat: 'red' }),
    { text: '1,234.50', isNegativeRed: true }
  );
  assert.deepEqual(
    formatCellValueWithMeta('-1234.5', { format: 'comma', decimalPlaces: 2, negativeFormat: 'parens' }),
    { text: '(1,234.50)', isNegativeRed: false }
  );
  assert.deepEqual(
    formatCellValueWithMeta('-1234.5', { format: 'currency', decimalPlaces: 2, negativeFormat: 'redParens' }),
    { text: '($1,234.50)', isNegativeRed: true }
  );

  // Explicit empty currency symbol omits currency prefix while keeping grouping
  assert.equal(
    formatCellValueWithMeta('1234.5', { format: 'currency', currencySymbol: '', decimalPlaces: 2 }).text,
    '1,234.50'
  );

  // Locale formatting
  const deFormatted = formatCellValueWithMeta('1234.5', { format: 'comma', decimalPlaces: 2, locale: 'de-DE' }).text;
  assert.equal(deFormatted, '1.234,50');

  // ISO date & fractional 24h time from serial 46095.5625 (2026-03-14 13:30:00)
  assert.equal(formatCellValueWithMeta('46095.5625', { format: 'isoDate' }).text, '2026-03-14');
  assert.equal(formatCellValueWithMeta('46095.5625', { format: 'time24' }).text, '13:30');

  // Fractions: fixed denominator vs max digits
  assert.equal(formatCellValueWithMeta('2.375', { format: 'fraction', fractionDigits: 8 }).text, '2 3/8');
  assert.equal(formatCellValueWithMeta('0.25', { format: 'fraction', fractionDigits: 4 }).text, '1/4');

  // Custom patterns with [Red] negative section and @ text passthrough
  assert.deepEqual(
    formatCellValueWithMeta('-42.5', { format: 'custom', formatString: '#,##0.00;[Red](#,##0.00)' }),
    { text: '(42.50)', isNegativeRed: true }
  );
  assert.deepEqual(
    formatCellValueWithMeta('Hello', { format: 'custom', formatString: '@!' }),
    { text: 'Hello!', isNegativeRed: false }
  );
});

test('getFillPatternCss and sheet/cell protection helpers work deterministically and persist isProtected', () => {
  assert.deepEqual(getFillPatternCss('none', '#ff0000'), {});
  assert.deepEqual(getFillPatternCss('solid', '#2563eb'), { backgroundColor: '#2563eb' });
  const striped = getFillPatternCss('diag_stripe', 'automatic');
  assert.ok(striped.backgroundImage?.includes('#0f172a'));

  // Protection defaults: cells are locked by default when sheet is protected unless locked === false
  assert.equal(isCellLockedOnProtectedSheet(false, undefined), false);
  assert.equal(isCellLockedOnProtectedSheet(true, undefined), true);
  assert.equal(isCellLockedOnProtectedSheet(true, { protection: { locked: true } }), true);
  assert.equal(isCellLockedOnProtectedSheet(true, { protection: { locked: false } }), false);

  assert.equal(isFormulaHiddenOnProtectedSheet(false, { protection: { hidden: true } }), false);
  assert.equal(isFormulaHiddenOnProtectedSheet(true, { protection: { hidden: true } }), true);
  assert.equal(isFormulaHiddenOnProtectedSheet(true, { protection: { hidden: false } }), false);

  const baseSheet: Sheet = {
    id: 'prot_sheet',
    name: 'Protected',
    cells: {},
    styles: {},
    merges: [],
    tables: {},
    validations: {},
    dependentsMap: {},
    activeCell: 'A1',
    selectionAnchor: 'A1',
    selectionRange: ['A1'],
    columnWidths: {},
    rowHeights: {},
    isProtected: false,
  };
  assert.equal(hasWorkbookContentChanged([baseSheet], [{ ...baseSheet, isProtected: true }]), true);

  const restored = sanitizeRestoredSheets([{ ...baseSheet, isProtected: true }]);
  assert.equal(restored[0].isProtected, true);
});

test('Modern Excel functions: LET, LAMBDA, MAP, REDUCE, SCAN, BYROW, BYCOL, MAKEARRAY, REGEX*, VDB, IMAGE, FREQUENCY, GROUPBY, PIVOTBY', () => {
  const s = 'ModernExcelSheet';
  syncWorkbookToHyperFormula(
    [
      {
        name: s,
        cells: {
          A1: { id: 'A1', raw: '10', value: '10' },
          A2: { id: 'A2', raw: '20', value: '20' },
          A3: { id: 'A3', raw: '30', value: '30' },
          B1: { id: 'B1', raw: 'North', value: 'North' },
          B2: { id: 'B2', raw: 'South', value: 'South' },
          B3: { id: 'B3', raw: 'North', value: 'North' },
          C1: { id: 'C1', raw: 'Q1', value: 'Q1' },
          C2: { id: 'C2', raw: 'Q1', value: 'Q1' },
          C3: { id: 'C3', raw: 'Q2', value: 'Q2' },
        },
      },
    ],
    { clearSheetContents: true }
  );

  // Named expressions: scalar constant + named LAMBDA
  syncNamedRangesToHF(
    [
      { name: 'TaxRate', ref: '0.1' },
      { name: 'DoubleIt', ref: '=LAMBDA(x, x*2)' },
    ],
    [{ id: 's1', name: s, cells: {} }]
  );

  updateCellInHF('D1', '=A1*TaxRate', s);
  assert.equal(getCellValueFromHF('D1', s), '1');

  updateCellInHF('D2', '=DoubleIt(15)', s);
  assert.equal(getCellValueFromHF('D2', s), '30');

  updateCellInHF('D3', '=LET(x, A1+A2, y, x*2, y+5)', s);
  assert.equal(getCellValueFromHF('D3', s), '65');

  updateCellInHF('D4', '=LAMBDA(a, b, a*a + b)(3, 4)', s);
  assert.equal(getCellValueFromHF('D4', s), '13');

  updateCellInHF('D5', '=SUM(MAP(A1:A3, LAMBDA(v, v*2)))', s);
  assert.equal(getCellValueFromHF('D5', s), '120');

  updateCellInHF('D6', '=REDUCE(100, A1:A3, LAMBDA(acc, v, acc+v))', s);
  assert.equal(getCellValueFromHF('D6', s), '160');

  updateCellInHF('D7', '=INDEX(SCAN(0, A1:A3, LAMBDA(acc, v, acc+v)), 3, 1)', s);
  assert.equal(getCellValueFromHF('D7', s), '60');

  updateCellInHF('D8', '=INDEX(BYROW(A1:A3, LAMBDA(r, SUM(r))), 2, 1)', s);
  assert.equal(getCellValueFromHF('D8', s), '20');

  updateCellInHF('D9', '=INDEX(BYCOL(A1:A3, LAMBDA(c, AVERAGE(c))), 1, 1)', s);
  assert.equal(getCellValueFromHF('D9', s), '20');

  updateCellInHF('D10', '=INDEX(MAKEARRAY(2, 3, LAMBDA(r, c, r*10+c)), 2, 3)', s);
  assert.equal(getCellValueFromHF('D10', s), '23');

  // Regex functions
  updateCellInHF('E1', '=REGEXTEST("Order #4281", "\\d{4}")', s);
  assert.equal(getCellValueFromHF('E1', s), 'TRUE');
  updateCellInHF('E2', '=REGEXEXTRACT("Order #4281", "\\d+")', s);
  assert.equal(getCellValueFromHF('E2', s), '4281');
  updateCellInHF('E3', '=REGEXREPLACE("foo-123-bar", "\\d+", "999")', s);
  assert.equal(getCellValueFromHF('E3', s), 'foo-999-bar');

  // VDB & FREQUENCY & IMAGE
  updateCellInHF('E4', '=ROUND(VDB(2400, 300, 10, 0, 1), 2)', s);
  assert.equal(getCellValueFromHF('E4', s), '480');

  updateCellInHF('E5', '=IMAGE("https://example.com/logo.png", "Logo", 1)', s);
  const imgParsed = parseImageCellValue(getCellValueFromHF('E5', s));
  assert.equal(imgParsed?.url, 'https://example.com/logo.png');
  assert.equal(imgParsed?.alt, 'Logo');
  assert.equal(imgParsed?.sizing, 1);

  updateCellInHF('F1', '15', s);
  updateCellInHF('F2', '25', s);
  updateCellInHF('E6', '=INDEX(FREQUENCY(A1:A3, F1:F2), 2, 1)', s);
  assert.equal(getCellValueFromHF('E6', s), '1');

  // GROUPBY & PIVOTBY
  updateCellInHF('E7', '=INDEX(GROUPBY(B1:B3, A1:A3, SUM), 1, 2)', s);
  assert.ok(['40', '20'].includes(getCellValueFromHF('E7', s)));

  updateCellInHF('E8', '=INDEX(PIVOTBY(B1:B3, C1:C3, A1:A3, SUM), 4, 2)', s);
  assert.equal(getCellValueFromHF('E8', s), '30');
  updateCellInHF('E9', '=INDEX(PIVOTBY(B1:B3, C1:C3, A1:A3, SUM), 2, 3)', s);
  assert.equal(getCellValueFromHF('E9', s), '30');

  // Clean up named ranges after test
  syncNamedRangesToHF([], []);
});

test('recalculateSheetWithSpills spills dynamic arrays, supports B1# operator, and raises #SPILL! on obstruction', () => {
  const s = 'SpillSheet';
  const baseCells = {
    A1: { id: 'A1', raw: '=SEQUENCE(3)', value: '' },
    C1: { id: 'C1', raw: '=SUM(A1#)', value: '' },
  };
  const spilled = recalculateSheetWithSpills(baseCells, s);
  assert.equal(spilled.A1?.value, '1');
  assert.equal(spilled.A2?.value, '2');
  assert.equal(spilled.A2?.isSpill, true);
  assert.equal(spilled.A2?.spillSource, 'A1');
  assert.equal(spilled.A3?.value, '3');
  assert.equal(spilled.A3?.isSpill, true);
  assert.equal(spilled.C1?.value, '6');

  // Block A2 with user input -> A1 should become #SPILL! and A3 spill cleared
  const blockedCells = {
    A1: { id: 'A1', raw: '=SEQUENCE(3)', value: '' },
    A2: { id: 'A2', raw: 'Blocker', value: 'Blocker' },
  };
  const blocked = recalculateSheetWithSpills(blockedCells, s);
  assert.equal(blocked.A1?.value, '#SPILL!');
  assert.equal(blocked.A2?.raw, 'Blocker');
  assert.equal(blocked.A3, undefined);
});

test('Formula auditing utilities trace precedents, dependents, and evaluation steps accurately', () => {
  const cells = {
    A1: { id: 'A1', raw: '5', value: '5' },
    A2: { id: 'A2', raw: '10', value: '10' },
    B1: { id: 'B1', raw: '2', value: '2' },
    C1: { id: 'C1', raw: '=SUM(A1:A2)*B1', value: '30' },
    D1: { id: 'D1', raw: '=C1+1', value: '31' },
  };
  syncWorkbookToHyperFormula([{ name: 'AuditSheet', cells }], { clearSheetContents: true });

  const prec = traceFormulaPrecedents(cells.C1.raw, cells);
  assert.deepEqual(prec.cells, ['B1']);
  assert.deepEqual(prec.ranges, [{ startCol: 0, startRow: 0, endCol: 0, endRow: 1 }]);

  const depsOfA2 = traceFormulaDependents('A2', cells);
  assert.deepEqual(depsOfA2, ['C1']);

  const depsOfC1 = traceFormulaDependents('C1', cells);
  assert.deepEqual(depsOfC1, ['D1']);

  const steps = evaluateFormulaSteps(cells.C1.raw, cells, 'AuditSheet');
  assert.ok(steps.length >= 2);
  assert.equal(steps[steps.length - 1]?.evaluated, '30');
});

test('NamedRange validators and freezePanes sanitization protect workbook integrity', () => {
  assert.equal(isValidNamedRangeName('Tax_Rate.2026'), true);
  assert.equal(isValidNamedRangeName('A1'), false);
  assert.equal(isValidNamedRangeName('R1C1'), false);
  assert.equal(isValidNamedRangeName('TRUE'), false);
  assert.equal(isValidNamedRangeName('__proto__'), false);

  const sanitizedNames = sanitizeNamedRanges([
    { name: 'ValidName', ref: 'A1:A5' },
    { name: 'ValidName', ref: 'B1:B5' }, // duplicate scope/name skipped
    { name: 'A1', ref: 'B1:B5' }, // invalid cell-like name skipped
    { name: 'DoubleFn', ref: '=LAMBDA(x, x*2)', sheetId: 'sheet_1' },
  ]);
  assert.equal(sanitizedNames.length, 2);
  assert.equal(sanitizedNames[0]?.name, 'ValidName');
  assert.equal(sanitizedNames[1]?.sheetId, 'sheet_1');

  const sheetA: Sheet = {
    id: 's_freeze',
    name: 'FreezeSheet',
    cells: {},
    styles: {},
    merges: [],
    tables: {},
    validations: {},
    dependentsMap: {},
    activeCell: 'A1',
    selectionAnchor: 'A1',
    selectionRange: ['A1'],
    columnWidths: {},
    rowHeights: {},
  };
  assert.equal(hasWorkbookContentChanged([sheetA], [{ ...sheetA, freezePanes: { rows: 2, cols: 1 } }]), true);

  const restored = sanitizeRestoredSheets([
    { ...sheetA, freezePanes: { rows: 3, cols: 2 } },
    { ...sheetA, id: 's_bad', freezePanes: { rows: -5, cols: 0 } },
  ]);
  assert.deepEqual(restored[0]?.freezePanes, { rows: 3, cols: 2 });
  assert.equal(restored[1]?.freezePanes, undefined);
});

test('Missing MS Excel functions: Matrix (MDETERM, MINVERSE), AREAS, ENCODEURL, BAHTTEXT, Financial Bonds/Depreciation, Statistical & Complex', () => {
  const s = 'ExcelParitySheet';
  syncWorkbookToHyperFormula(
    [
      {
        name: s,
        cells: {
          A1: { id: 'A1', raw: '4', value: '4' },
          B1: { id: 'B1', raw: '7', value: '7' },
          A2: { id: 'A2', raw: '2', value: '2' },
          B2: { id: 'B2', raw: '6', value: '6' },
        },
      },
    ],
    { clearSheetContents: true }
  );

  // Matrix determinant & dynamic inverse spill
  updateCellInHF('D1', '=MDETERM(A1:B2)', s);
  assert.equal(Number(getCellValueFromHF('D1', s)).toFixed(4), '10.0000');

  const matrixCells = {
    A1: { id: 'A1', raw: '4', value: '4' },
    B1: { id: 'B1', raw: '7', value: '7' },
    A2: { id: 'A2', raw: '2', value: '2' },
    B2: { id: 'B2', raw: '6', value: '6' },
    D2: { id: 'D2', raw: '=MINVERSE(A1:B2)', value: '' },
  };
  const spilledInv = recalculateSheetWithSpills(matrixCells, s);
  // Inverse of [[4,7],[2,6]] is [[0.6, -0.7], [-0.2, 0.4]]
  assert.equal(Number(spilledInv.D2?.value).toFixed(2), '0.60');
  assert.equal(Number(spilledInv.E2?.value).toFixed(2), '-0.70');
  assert.equal(Number(spilledInv.D3?.value).toFixed(2), '-0.20');
  assert.equal(Number(spilledInv.E3?.value).toFixed(2), '0.40');

  // AREAS single & multi-area union
  updateCellInHF('C1', '=AREAS(A1:B2)', s);
  assert.equal(getCellValueFromHF('C1', s), '1');
  updateCellInHF('C2', '=AREAS((A1:B2, D1, E1:F2))', s);
  assert.equal(getCellValueFromHF('C2', s), '3');

  // ENCODEURL & BAHTTEXT
  updateCellInHF('C3', '=ENCODEURL("hello world?x=1&y=2")', s);
  assert.equal(getCellValueFromHF('C3', s), 'hello%20world%3Fx%3D1%26y%3D2');
  updateCellInHF('C4', '=BAHTTEXT(123.45)', s);
  assert.equal(getCellValueFromHF('C4', s), 'หนึ่งร้อยยี่สิบสามบาทสี่สิบห้าสตางค์');

  // Financial Coupon & Bond pricing/yield
  updateCellInHF('F1', '=COUPNUM(DATE(2024,1,25), DATE(2025,11,15), 2, 1)', s);
  assert.equal(getCellValueFromHF('F1', s), '4');
  updateCellInHF('F2', '=COUPDAYBS(DATE(2024,1,25), DATE(2025,11,15), 2, 1)', s);
  assert.ok(Number(getCellValueFromHF('F2', s)) > 60);
  updateCellInHF('F3', '=COUPDAYSNC(DATE(2024,1,25), DATE(2025,11,15), 2, 1)', s);
  assert.ok(Number(getCellValueFromHF('F3', s)) > 100);
  updateCellInHF('F4', '=COUPPCD(DATE(2024,1,25), DATE(2025,11,15), 2, 1)', s);
  updateCellInHF('F5', '=COUPNCD(DATE(2024,1,25), DATE(2025,11,15), 2, 1)', s);
  assert.ok(Number(getCellValueFromHF('F5', s)) > Number(getCellValueFromHF('F4', s)));

  // ACCRINTM, AMORLINC, AMORDEGRC, INTRATE, RECEIVED, YIELDDISC, PRICEMAT, YIELDMAT
  updateCellInHF('G1', '=ROUND(ACCRINTM(DATE(2024,4,1), DATE(2024,6,15), 0.1, 1000, 3), 2)', s);
  assert.equal(getCellValueFromHF('G1', s), '20.55');
  updateCellInHF('G2', '=ROUND(AMORLINC(2400, DATE(2024,8,19), DATE(2024,12,31), 300, 1, 0.15, 1), 0)', s);
  assert.equal(getCellValueFromHF('G2', s), '360');
  updateCellInHF('G3', '=AMORDEGRC(2400, DATE(2024,8,19), DATE(2024,12,31), 300, 1, 0.15, 1)', s);
  assert.ok(Number(getCellValueFromHF('G3', s)) > 0);
  updateCellInHF('G4', '=ROUND(INTRATE(DATE(2024,2,15), DATE(2024,5,15), 1000000, 1014420, 2), 4)', s);
  assert.ok(Number(getCellValueFromHF('G4', s)) > 0.05);
  updateCellInHF('G5', '=ROUND(RECEIVED(DATE(2024,2,15), DATE(2024,5,15), 1000000, 0.0575, 2), 0)', s);
  assert.ok(Number(getCellValueFromHF('G5', s)) > 1000000);
  updateCellInHF('G6', '=YIELDDISC(DATE(2024,2,16), DATE(2024,3,1), 99.795, 100, 2)', s);
  assert.ok(Number(getCellValueFromHF('G6', s)) > 0.05);
  updateCellInHF('G7', '=ROUND(PRICEMAT(DATE(2024,2,15), DATE(2024,4,13), DATE(2023,11,11), 0.061, 0.061, 0), 2)', s);
  assert.equal(getCellValueFromHF('G7', s), '99.98');
  updateCellInHF('G8', '=ROUND(YIELDMAT(DATE(2024,2,15), DATE(2024,4,13), DATE(2023,11,11), 0.061, 99.98, 0), 4)', s);
  assert.ok(Math.abs(Number(getCellValueFromHF('G8', s)) - 0.061) < 0.001);

  // PRICE / YIELD round-trip & DURATION / MDURATION
  updateCellInHF('H1', '=ROUND(PRICE(DATE(2024,2,15), DATE(2032,11,15), 0.0575, 0.065, 100, 2, 0), 2)', s);
  assert.equal(getCellValueFromHF('H1', s), '95.04');
  updateCellInHF('H2', '=ROUND(YIELD(DATE(2024,2,15), DATE(2032,11,15), 0.0575, 95.04287, 100, 2, 0), 4)', s);
  assert.equal(getCellValueFromHF('H2', s), '0.065');
  updateCellInHF('H3', '=ROUND(DURATION(DATE(2024,7,1), DATE(2032,1,1), 0.08, 0.09, 2, 1), 2)', s);
  updateCellInHF('H4', '=ROUND(MDURATION(DATE(2024,7,1), DATE(2032,1,1), 0.08, 0.09, 2, 1), 2)', s);
  assert.ok(Number(getCellValueFromHF('H3', s)) > Number(getCellValueFromHF('H4', s)));

  // Statistical distributions & Complex engineering
  updateCellInHF('I1', '=ROUND(F.DIST.RT(15.2069, 6, 4), 4)', s);
  assert.equal(getCellValueFromHF('I1', s), '0.01');
  updateCellInHF('I2', '=ROUND(F.INV.RT(0.01, 6, 4), 2)', s);
  assert.equal(getCellValueFromHF('I2', s), '15.21');
  updateCellInHF('I3', '=ROUND(CHISQ.DIST.RT(18.307, 10), 2)', s);
  assert.equal(getCellValueFromHF('I3', s), '0.05');
  updateCellInHF('I4', '=ROUND(CHISQ.INV.RT(0.05, 10), 3)', s);
  assert.equal(getCellValueFromHF('I4', s), '18.307');
  updateCellInHF('I5', '=ROUND(GAMMA.DIST(10, 9, 2, TRUE), 4)', s);
  updateCellInHF('I6', '=ROUND(GAMMA.INV(0.080301, 9, 2), 2)', s);
  assert.ok(Number(getCellValueFromHF('I5', s)) > 0);
  assert.ok(Number(getCellValueFromHF('I6', s)) > 9.9);
  updateCellInHF('I7', '=ROUND(BETA.DIST(2, 8, 10, TRUE, 1, 3), 4)', s);
  updateCellInHF('I8', '=ROUND(BETA.INV(I7, 8, 10, 1, 3), 2)', s);
  assert.equal(getCellValueFromHF('I8', s), '2');
  updateCellInHF('I9', '=ROUND(WEIBULL.DIST(105, 20, 100, TRUE), 4)', s);
  assert.ok(Number(getCellValueFromHF('I9', s)) > 0.9);

  updateCellInHF('J1', '=IMCONJUGATE("3+4i")', s);
  assert.equal(getCellValueFromHF('J1', s), '3-4i');
  updateCellInHF('J2', '=IMARGUMENT("3+4i")', s);
  assert.ok(Math.abs(Number(getCellValueFromHF('J2', s)) - Math.atan2(4, 3)) < 1e-4);
  updateCellInHF('J3', '=ROUND(IMREAL(IMPOWER("1+i", 2)), 6)', s);
  assert.equal(getCellValueFromHF('J3', s), '0');
  updateCellInHF('J4', '=ROUND(IMAGINARY(IMPOWER("1+i", 2)), 6)', s);
  assert.equal(getCellValueFromHF('J4', s), '2');
  updateCellInHF('J11', '=IMSQRT("3+4i")', s);
  assert.equal(getCellValueFromHF('J11', s), '2+i');
  updateCellInHF('J5', '=IMREAL(IMCOS("1+i"))', s);
  assert.ok(Number(getCellValueFromHF('J5', s)) !== 0);
  updateCellInHF('J6', '=IMAGINARY(IMSIN("1+i"))', s);
  assert.ok(Number(getCellValueFromHF('J6', s)) !== 0);
  updateCellInHF('J7', '=IMREAL(IMEXP("0"))', s);
  assert.equal(getCellValueFromHF('J7', s), '1');
  updateCellInHF('J8', '=IMREAL(IMLN("2.718281828"))', s);
  assert.equal(Number(getCellValueFromHF('J8', s)).toFixed(2), '1.00');
  updateCellInHF('J9', '=IMREAL(IMLOG10("100"))', s);
  assert.equal(Number(getCellValueFromHF('J9', s)).toFixed(2), '2.00');
  updateCellInHF('J10', '=IMREAL(IMLOG2("8"))', s);
  assert.equal(Number(getCellValueFromHF('J10', s)).toFixed(2), '3.00');
});

test('Modern functions: TRIMRANGE spill, FORECAST.ETS, FORECAST.ETS.SEASONALITY, ODDFPRICE/YIELD, ODDLPRICE/YIELD', () => {
  const s = 'Modern2025Test';
  const baseCells: Record<string, any> = {
    // 4x4 padded matrix with empty outer border around B2:C3
    B2: { id: 'B2', raw: '10', value: '10' },
    C2: { id: 'C2', raw: '20', value: '20' },
    B3: { id: 'B3', raw: '30', value: '30' },
    C3: { id: 'C3', raw: '40', value: '40' },
    F1: { id: 'F1', raw: '=TRIMRANGE(A1:D4)', value: '' },
  };
  syncWorkbookToHyperFormula([{ name: s, cells: baseCells }], { clearRemovedSheets: true, clearSheetContents: true });
  const spilled = recalculateSheetWithSpills(baseCells, s);
  assert.equal(spilled.F1.value, '10');
  assert.equal(spilled.G1.value, '20');
  assert.equal(spilled.F2.value, '30');
  assert.equal(spilled.G2.value, '40');
  assert.equal(spilled.H1, undefined);
  assert.equal(spilled.F3, undefined);

  // Leading-only row trim (trim_rows=1, trim_cols=0) leaves trailing blank row
  const partialCells: Record<string, any> = {
    B2: { id: 'B2', raw: '99', value: '99' },
    F1: { id: 'F1', raw: '=TRIMRANGE(A1:C3, 1, 0)', value: '' },
  };
  syncWorkbookToHyperFormula([{ name: s, cells: partialCells }], { clearRemovedSheets: true, clearSheetContents: true });
  const partialSpill = recalculateSheetWithSpills(partialCells, s);
  // Row 1 dropped, Cols A..C kept -> B2 lands at G1
  assert.equal(partialSpill.G1.value, '99');

  // FORECAST.ETS & FORECAST.ETS.SEASONALITY
  const times = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const seasonalVals = [10, 20, 30, 15, 12, 22, 32, 17, 14, 24, 34, 19];
  for (let i = 0; i < times.length; i++) {
    updateCellInHF(`A${i + 10}`, String(times[i]), s);
    updateCellInHF(`B${i + 10}`, String(seasonalVals[i]), s);
  }
  updateCellInHF('D10', '=FORECAST.ETS.SEASONALITY(B10:B21, A10:A21)', s);
  assert.equal(Number(getCellValueFromHF('D10', s)), 4);

  updateCellInHF('D11', '=FORECAST.ETS(13, B10:B21, A10:A21, 1)', s);
  const f13 = Number(getCellValueFromHF('D11', s));
  assert.ok(Math.abs(f13 - 16) < 1.5, `Expected seasonal forecast ~16, got ${f13}`);

  updateCellInHF('D12', '=FORECAST.ETS(14, B10:B21, A10:A21, 4)', s);
  const f14 = Number(getCellValueFromHF('D12', s));
  assert.ok(Math.abs(f14 - 26) < 1.5, `Expected seasonal forecast ~26, got ${f14}`);

  // Linear non-seasonal ETS forecast
  const linVals = [10, 15, 20, 25, 30, 35];
  for (let i = 0; i < linVals.length; i++) {
    updateCellInHF(`C${i + 10}`, String(i + 1), s);
    updateCellInHF(`D${i + 20}`, String(linVals[i]), s);
  }
  updateCellInHF('E10', '=FORECAST.ETS(7, D20:D25, C10:C15, 0)', s);
  assert.ok(Math.abs(Number(getCellValueFromHF('E10', s)) - 40) < 0.5);

  // Odd first coupon bond: ODDFPRICE <-> ODDFYIELD round-trip inverse
  updateCellInHF('E11', '=ODDFPRICE(DATE(2024,11,11), DATE(2028,3,1), DATE(2024,10,15), DATE(2025,3,1), 0.0785, 0.0625, 100, 2, 0)', s);
  const oddfPr = Number(getCellValueFromHF('E11', s));
  assert.ok(oddfPr > 100 && oddfPr < 110, `Expected ODDFPRICE in (100,110), got ${oddfPr}`);
  updateCellInHF('E12', `=ODDFYIELD(DATE(2024,11,11), DATE(2028,3,1), DATE(2024,10,15), DATE(2025,3,1), 0.0785, ${oddfPr}, 100, 2, 0)`, s);
  const oddfYld = Number(getCellValueFromHF('E12', s));
  assert.ok(Math.abs(oddfYld - 0.0625) < 1e-4, `Expected ODDFYIELD round-trip 0.0625, got ${oddfYld}`);

  // Odd last coupon bond: ODDLPRICE <-> ODDLYIELD round-trip inverse
  updateCellInHF('E13', '=ODDLPRICE(DATE(2024,2,7), DATE(2024,6,15), DATE(2023,10,15), 0.0375, 0.0405, 100, 2, 0)', s);
  const oddlPr = Number(getCellValueFromHF('E13', s));
  assert.ok(oddlPr > 95 && oddlPr < 105, `Expected ODDLPRICE in (95,105), got ${oddlPr}`);
  updateCellInHF('E14', `=ODDLYIELD(DATE(2024,2,7), DATE(2024,6,15), DATE(2023,10,15), 0.0375, ${oddlPr}, 100, 2, 0)`, s);
  const oddlYld = Number(getCellValueFromHF('E14', s));
  assert.ok(Math.abs(oddlYld - 0.0405) < 1e-4, `Expected ODDLYIELD round-trip 0.0405, got ${oddlYld}`);

  // Invalid date ordering returns #NUM!
  updateCellInHF('E15', '=ODDFPRICE(DATE(2025,5,1), DATE(2028,3,1), DATE(2024,10,15), DATE(2025,3,1), 0.07, 0.06, 100, 2, 0)', s);
  assert.equal(getCellValueFromHF('E15', s), '#NUM!');
});


