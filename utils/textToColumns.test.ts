import test from 'node:test';
import assert from 'node:assert/strict';
import {
  splitTextLine,
  buildTextToColumnsPreview,
  computeTextToColumnsPatches,
  TextToColumnsConfig,
} from './textToColumns';

test('textToColumns splits delimited lines with quotes and consecutive delimiters, and fixed width', () => {
  const delimCfg: TextToColumnsConfig = {
    mode: 'delimited',
    delimiters: [','],
    treatConsecutiveAsOne: false,
    textQualifier: '"',
    trimWhitespace: true,
    fixedBreakOffsets: [],
  };

  assert.deepEqual(splitTextLine('"Doe, Jane", Engineering , 100', delimCfg), [
    'Doe, Jane',
    'Engineering',
    '100',
  ]);

  const fixedCfg: TextToColumnsConfig = {
    mode: 'fixedWidth',
    delimiters: [],
    treatConsecutiveAsOne: false,
    textQualifier: 'none',
    trimWhitespace: true,
    fixedBreakOffsets: [4, 10],
  };
  assert.deepEqual(splitTextLine('ID01RegionNorth', fixedCfg), ['ID01', 'Region', 'North']);

  const preview = buildTextToColumnsPreview(['A,B', 'C,D,E'], delimCfg);
  assert.equal(preview.maxCols, 3);

  const res = computeTextToColumnsPatches(
    {
      A1: { id: 'A1', raw: 'Ada,Lovelace', value: 'Ada,Lovelace' },
      A2: { id: 'A2', raw: 'Alan,Turing', value: 'Alan,Turing' },
    },
    ['A1', 'A2'],
    { ...delimCfg, destinationCellId: 'C1' },
    50
  );
  assert.equal(res.splitRowCount, 2);
  assert.equal(res.maxOutputCols, 2);
  assert.deepEqual(res.patches, [
    { cellId: 'C1', value: 'Ada' },
    { cellId: 'D1', value: 'Lovelace' },
    { cellId: 'C2', value: 'Alan' },
    { cellId: 'D2', value: 'Turing' },
  ]);
});
