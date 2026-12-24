import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CF_STYLE_PRESETS,
  evaluateSheetConditionalFormats,
  clearCFRulesForScope,
} from './conditionalFormatting';
import type { CellData, CellId, ConditionalFormatRule } from '../types';

const c = (id: string, raw: string, value?: string): CellData => ({
  id,
  raw,
  value: value ?? raw,
});

test('evaluateSheetConditionalFormats handles threshold, priority stopIfTrue, dataBar, colorScale, and iconSet', () => {
  const cells: Record<CellId, CellData> = {
    A1: c('A1', '10'),
    A2: c('A2', '60'),
    A3: c('A3', '120'),
    B1: c('B1', 'Urgent Task'),
    B2: c('B2', 'Normal'),
  };

  const rules: ConditionalFormatRule[] = [
    {
      id: 'r1',
      type: 'greaterThan',
      range: 'A1:A3',
      value1: '100',
      priority: 1,
      stopIfTrue: true,
      style: CF_STYLE_PRESETS[1].style,
    },
    {
      id: 'r2',
      type: 'greaterThan',
      range: 'A1:A3',
      value1: '50',
      priority: 2,
      style: CF_STYLE_PRESETS[0].style,
    },
    {
      id: 'r3',
      type: 'databar',
      range: 'A1:A3',
      priority: 3,
      barColor: '#2563eb',
      barGradient: true,
    },
    {
      id: 'r4',
      type: 'containsText',
      range: 'B1:B2',
      value1: 'urgent',
      priority: 4,
      style: CF_STYLE_PRESETS[0].style,
    },
    {
      id: 'r5',
      type: 'iconset',
      range: 'A1:A3',
      priority: 5,
      iconStyle: 'trafficLights',
    },
  ];

  const evaluated = evaluateSheetConditionalFormats(cells, rules);
  // A3 > 100 hits r1 (sage) and stopIfTrue skips r2/r3/r5
  assert.equal(evaluated.A3?.style?.bg, CF_STYLE_PRESETS[1].style.bg);
  assert.equal(evaluated.A3?.dataBar, undefined);
  // A2 > 50 hits r2 (coral), r3 (databar), and r5 (mid/low icon)
  assert.equal(evaluated.A2?.style?.bg, CF_STYLE_PRESETS[0].style.bg);
  assert.ok(evaluated.A2?.dataBar && evaluated.A2.dataBar.ratio > 0.4);
  assert.equal(evaluated.A2?.iconSet?.style, 'trafficLights');
  assert.equal(evaluated.B1?.style?.bg, CF_STYLE_PRESETS[0].style.bg);
  assert.equal(evaluated.B2, undefined);
});

test('clearCFRulesForScope removes targeted cells or clears entire sheet', () => {
  const rules: ConditionalFormatRule[] = [
    { id: 'r1', type: 'greaterThan', range: 'A1:A3', value1: '10', priority: 1 },
  ];
  const partial = clearCFRulesForScope(rules, 'selection', ['A2']);
  assert.equal(partial.length, 1);
  assert.equal(partial[0].range, 'A1, A3');

  const emptied = clearCFRulesForScope(rules, 'sheet', []);
  assert.equal(emptied.length, 0);
});
