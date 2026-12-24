import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampZoom,
  stepZoom,
  formatZoomPercent,
  getScaledGridMetrics,
  BASE_HEADER_ROW_HEIGHT,
  BASE_ROW_HEADER_WIDTH,
} from './zoomHelpers';

test('clampZoom eliminates floating-point drift and enforces [0.25, 4]', () => {
  assert.equal(clampZoom(0.7999999999999999), 0.8);
  assert.equal(clampZoom(1.2000000000000002), 1.2);
  assert.equal(clampZoom(0.1), 0.25);
  assert.equal(clampZoom(9.5), 4);
  assert.equal(clampZoom(Number.NaN), 1);
  assert.equal(clampZoom(Number.POSITIVE_INFINITY), 1);
});

test('stepZoom increments and decrements cleanly without float artifacts', () => {
  assert.equal(stepZoom(0.7, 10), 0.8);
  assert.equal(stepZoom(1.1, 10), 1.2);
  assert.equal(stepZoom(0.3, -10), 0.25);
  assert.equal(stepZoom(3.95, 10), 4);
  assert.equal(formatZoomPercent(1.7000000000000002), 170);
});

test('getScaledGridMetrics produces integer-snapped, monotonically increasing sizes with no 60% font cliff', () => {
  const m25 = getScaledGridMetrics(0.25, 28);
  const m59 = getScaledGridMetrics(0.59, 28);
  const m60 = getScaledGridMetrics(0.6, 28);
  const m100 = getScaledGridMetrics(1, 28);
  const m170 = getScaledGridMetrics(1.7, 28);
  const m400 = getScaledGridMetrics(4, 28);

  // Integer-snapped headers & rows
  assert.equal(m100.headerRowHeightPx, BASE_HEADER_ROW_HEIGHT);
  assert.equal(m100.rowHeaderWidthPx, BASE_ROW_HEADER_WIDTH);
  assert.equal(m170.headerRowHeightPx, 54);
  assert.equal(m170.rowHeaderWidthPx, 78);
  assert.equal(m170.defaultRowHeightPx, 48);

  // Smooth font scaling across 59% -> 60% (no jump from 7px to 10px!)
  assert.ok(m60.getCellFontSizePx(13) - m59.getCellFontSizePx(13) <= 1);
  assert.ok(m25.getCellFontSizePx(13) <= m25.defaultRowHeightPx);

  // Controls & low-zoom legible minimums at 25% zoom
  assert.ok(m25.rowHeaderWidthPx >= 24);
  assert.ok(m25.headerRowHeightPx >= 12);
  assert.ok(m25.defaultRowHeightPx >= 9);
  assert.ok(m25.colHeaderFontSizePx >= 8);
  assert.ok(m25.rowHeaderFontSizePx >= 7);
  assert.ok(m25.getCellFontSizePx(13) >= 6);
  assert.ok(m25.actionBtnSizePx <= m25.defaultRowHeightPx);
  assert.ok(m25.checkboxSizePx <= m25.defaultRowHeightPx);
  assert.ok(m25.errorTrianglePx <= m25.defaultRowHeightPx);
  assert.ok(m25.commentTrianglePx <= m25.defaultRowHeightPx);

  // Right inset always exceeds action button width when active
  assert.ok(m25.getRightActionInsetPx(true) > m25.actionBtnSizePx);
  assert.ok(m170.getRightActionInsetPx(true) > m170.actionBtnSizePx);
  assert.equal(m170.getRightActionInsetPx(false), 0);

  // Monotonic progression up to 400%
  assert.ok(m25.headerRowHeightPx < m100.headerRowHeightPx);
  assert.ok(m100.headerRowHeightPx < m170.headerRowHeightPx);
  assert.ok(m170.headerRowHeightPx < m400.headerRowHeightPx);
  assert.ok(m400.errorTrianglePx <= 14);
  assert.ok(m400.commentTrianglePx <= 12);
});
