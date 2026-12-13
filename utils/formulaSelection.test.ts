import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCellRangeRef,
  isFormulaPointContext,
  applyPointedRangeToFormula,
  extractFormulaReferences,
  getReferenceTargetAtCursor,
  setRefAbsolutismModeAtCursor,
  setRefAbsolutismModeAtSpan,
  setAllRefsAbsolutismMode,
  removeFormulaReferenceSpan,
  getActiveFunctionContext,
  getFunctionAutocompleteToken,
  autoCloseFormulaParens,
} from './formulaSelection';

test('formatCellRangeRef normalizes reversed coordinates and single cells', () => {
  assert.equal(formatCellRangeRef('B2', 'B2'), 'B2');
  assert.equal(formatCellRangeRef('D5', 'B2'), 'B2:D5');
  assert.equal(formatCellRangeRef('b4', 'c2'), 'B2:C4');
});

test('isFormulaPointContext detects insert, replace, and multi-pick append contexts accurately', () => {
  // Non-formula is never pointable
  assert.equal(isFormulaPointContext('SUM(', 4).canPoint, false);

  // Immediately after '='
  const eqCtx = isFormulaPointContext('=', 1);
  assert.equal(eqCtx.canPoint, true);
  assert.equal(eqCtx.mode, 'insert');

  // Inside function argument after '('
  const fnCtx = isFormulaPointContext('=SUM(', 5);
  assert.equal(fnCtx.canPoint, true);
  assert.equal(fnCtx.mode, 'insert');

  // Inside closing paren '=SUM()' with cursor at index 5
  const insideParen = isFormulaPointContext('=SUM()', 5);
  assert.equal(insideParen.canPoint, true);
  assert.equal(insideParen.mode, 'insert');
  assert.equal(insideParen.replaceStart, 5);
  assert.equal(insideParen.replaceEnd, 5);

  // After comma or operator
  assert.equal(isFormulaPointContext('=SUM(A1, ', 9).canPoint, true);
  assert.equal(isFormulaPointContext('=A1+', 4).canPoint, true);

  // Replacing an existing active ref right after pointing
  const replaceCtx = isFormulaPointContext('=SUM(B2:B4)', 10);
  assert.equal(replaceCtx.canPoint, true);
  assert.equal(replaceCtx.mode, 'replace');
  assert.equal(replaceCtx.replaceStart, 5);
  assert.equal(replaceCtx.replaceEnd, 10);

  // Multi-pick mode on existing ref appends comma before new ref instead of overwriting
  const multiCtx = isFormulaPointContext('=SUM(B2)', 7, 'multi');
  assert.equal(multiCtx.canPoint, true);
  assert.equal(multiCtx.mode, 'append-multi');
  assert.equal(multiCtx.replaceStart, 7);
  assert.equal(multiCtx.replaceEnd, 7);
  assert.equal(multiCtx.prefixText, ',');

  const multiAppended = applyPointedRangeToFormula(
    '=SUM(B2)',
    multiCtx.replaceStart,
    multiCtx.replaceEnd,
    'D4',
    multiCtx.prefixText
  );
  assert.equal(multiAppended.nextFormula, '=SUM(B2,D4)');
  assert.equal(multiAppended.tokenStart, 8);
  assert.equal(multiAppended.tokenEnd, 10);

  // Dragging after multi-pick replaces ONLY the newly appended D4 span -> D4:E6
  const multiDragged = applyPointedRangeToFormula(
    multiAppended.nextFormula,
    multiAppended.tokenStart,
    multiAppended.tokenEnd,
    'D4:E6'
  );
  assert.equal(multiDragged.nextFormula, '=SUM(B2,D4:E6)');

  // Inside quotes should NOT trigger pointing
  assert.equal(isFormulaPointContext('=IF(A1="B2', 10).canPoint, false);
});

test('applyPointedRangeToFormula inserts and replaces cleanly while preserving surrounding parens', () => {
  const inserted = applyPointedRangeToFormula('=SUM()', 5, 5, 'B2:B4');
  assert.equal(inserted.nextFormula, '=SUM(B2:B4)');
  assert.equal(inserted.nextCursor, 10);

  const replaced = applyPointedRangeToFormula(inserted.nextFormula, inserted.tokenStart, inserted.tokenEnd, 'C2:C5');
  assert.equal(replaced.nextFormula, '=SUM(C2:C5)');
  assert.equal(replaced.nextCursor, 10);

  // Editing an earlier picked cell inside multi-arg formula targets ONLY that span
  const multiFormula = '=SUM(B2, D4, F2)';
  const firstRefTarget = getReferenceTargetAtCursor(multiFormula, 7);
  assert.equal(firstRefTarget?.ref, 'B2');
  const firstCtx = isFormulaPointContext(multiFormula, 7, 'replace');
  assert.equal(firstCtx.mode, 'replace');
  const editedFirst = applyPointedRangeToFormula(multiFormula, firstCtx.replaceStart, firstCtx.replaceEnd, 'C3:C5');
  assert.equal(editedFirst.nextFormula, '=SUM(C3:C5, D4, F2)');
});

test('extractFormulaReferences finds colored cell/range highlights including sheet-qualified refs', () => {
  const refs = extractFormulaReferences('=SUM(B2:D4)+AVERAGE($E$1,F3)-IF(A1="G9",0,1)');
  assert.equal(refs.length, 4);
  assert.deepEqual(
    refs.map((r) => r.ref),
    ['B2:D4', 'E1', 'F3', 'A1']
  );
  assert.equal(refs[1].rawRef, '$E$1');
  assert.equal(refs[1].lockMode, 'absolute');
  assert.equal(refs[0].minCol, 1);
  assert.equal(refs[0].maxCol, 3);
  assert.equal(refs[0].minRow, 1);
  assert.equal(refs[0].maxRow, 3);

  const sheetRefs = extractFormulaReferences("=SUM(Sheet2!$A$1,'Q1 Sales'!B2:D4)");
  assert.equal(sheetRefs.length, 2);
  assert.equal(sheetRefs[0].sheetName, 'Sheet2');
  assert.equal(sheetRefs[0].rawRef, 'Sheet2!$A$1');
  assert.equal(sheetRefs[1].sheetName, 'Q1 Sales');
  assert.equal(sheetRefs[1].ref, "'Q1 Sales'!B2:D4");
});

test('absolute reference helpers set explicit lock modes, span locks, all refs, and sheet-qualified refs', () => {
  const f = '=SUM(B2, D4:E5)';
  const targetSecond = getReferenceTargetAtCursor(f, 11);
  assert.equal(targetSecond?.index, 1);
  assert.equal(targetSecond?.ref, 'D4:E5');

  const rowLock = setRefAbsolutismModeAtCursor(f, 11, 'rowAbsolute');
  assert.equal(rowLock.changed, true);
  assert.equal(rowLock.nextFormula, '=SUM(B2, D$4:E$5)');

  const colLockSpan = setRefAbsolutismModeAtSpan(rowLock.nextFormula, 0, 'colAbsolute');
  assert.equal(colLockSpan.nextFormula, '=SUM($B2, D$4:E$5)');

  const allLocked = setAllRefsAbsolutismMode(colLockSpan.nextFormula, 'absolute');
  assert.equal(allLocked.nextFormula, '=SUM($B$2, $D$4:$E$5)');

  const sheetLock = setRefAbsolutismModeAtCursor("='Q1 Sales'!A1+B2", 14, 'absolute');
  assert.equal(sheetLock.nextFormula, "='Q1 Sales'!$A$1+B2");
});

test('removeFormulaReferenceSpan tidies commas and operators across all positions', () => {
  assert.equal(removeFormulaReferenceSpan('=SUM(B2, D4, F2)', 0).nextFormula, '=SUM(D4, F2)');
  assert.equal(removeFormulaReferenceSpan('=SUM(B2, D4, F2)', 1).nextFormula, '=SUM(B2, F2)');
  assert.equal(removeFormulaReferenceSpan('=SUM(B2, D4, F2)', 2).nextFormula, '=SUM(B2, D4)');
  assert.equal(removeFormulaReferenceSpan('=SUM(B2)', 0).nextFormula, '=SUM()');
  assert.equal(removeFormulaReferenceSpan('=A1+B2', 1).nextFormula, '=A1');
  assert.equal(removeFormulaReferenceSpan('=A1+B2', 0).nextFormula, '=B2');
});

test('getActiveFunctionContext tracks active function parameter index', () => {
  const ctx = getActiveFunctionContext('=IF(B2>10, SUM(C2:C4), ', 23);
  assert.ok(ctx);
  assert.equal(ctx?.name, 'IF');
  assert.equal(ctx?.activeParamIndex, 2);
});

test('autoCloseFormulaParens balances unclosed parens outside quotes', () => {
  assert.equal(autoCloseFormulaParens('=SUM(B2:D4'), '=SUM(B2:D4)');
  assert.equal(autoCloseFormulaParens('=IF(A1="(test", SUM(B2:B4'), '=IF(A1="(test", SUM(B2:B4))');
  assert.equal(autoCloseFormulaParens('=SUM(B2:D4)'), '=SUM(B2:D4)');
});

test('getFunctionAutocompleteToken supports dotted/numbered functions and ignores string literals', () => {
  const dotted = getFunctionAutocompleteToken('=STDEV.S', 8);
  assert.ok(dotted);
  assert.equal(dotted?.start, 1);
  assert.equal(dotted?.end, 8);
  assert.equal(dotted?.token, 'STDEV.S');
  assert.ok(dotted?.matches.includes('STDEV.S'));

  const log10 = getFunctionAutocompleteToken('=SUM(LOG10', 10);
  assert.ok(log10);
  assert.equal(log10?.start, 5);
  assert.equal(log10?.end, 10);
  assert.equal(log10?.token, 'LOG10');
  assert.ok(log10?.matches.includes('LOG10'));

  assert.equal(getFunctionAutocompleteToken('=IF(A1="SUM', 11), null);
});

test('getActiveFunctionContext ignores commas inside quoted strings and tracks dotted names', () => {
  const expr = '=TEXTSPLIT("a,b,c", ",") + STDEV.S(B2, ';
  const ctx = getActiveFunctionContext(expr, expr.length);
  assert.ok(ctx);
  assert.equal(ctx?.name, 'STDEV.S');
  assert.equal(ctx?.activeParamIndex, 1);

  const quotedComma = getActiveFunctionContext('=IF(A1="a,b,c"', 14);
  assert.ok(quotedComma);
  assert.equal(quotedComma?.name, 'IF');
  assert.equal(quotedComma?.activeParamIndex, 0);
});



