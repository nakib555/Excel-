import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHex,
  hexToRgb,
  rgbToHex,
  rgbToHsl,
  hslToHex,
  hexToHsv,
  hsvToHex,
  getContrastRatio,
  getWcagBadge,
  adjustColorToAA,
  getColorName,
  getLighterToDarkerSteps,
  getColorSchemes,
  buildSpectralHoneycomb,
  THEME_COLOR_ROWS,
  STANDARD_COLORS_10,
  GRAYSCALE_16_STEPS,
  DOCUMENT_READY_PRESETS,
} from './colorUtils';

test('normalizeHex normalizes short, full, 8-digit, and rgb strings', () => {
  assert.equal(normalizeHex('#fff'), '#FFFFFF');
  assert.equal(normalizeHex('3b82f6'), '#3B82F6');
  assert.equal(normalizeHex('#ff6b1aff'), '#FF6B1A');
  assert.equal(normalizeHex('rgb(16, 124, 65)'), '#107C41');
  assert.equal(normalizeHex('transparent'), null);
  assert.equal(normalizeHex('automatic'), null);
  assert.equal(normalizeHex('not-a-color'), null);
});

test('RGB / HSL / HSV conversions round-trip reliably', () => {
  const { r, g, b } = hexToRgb('#2563EB');
  assert.equal(rgbToHex(r, g, b), '#2563EB');

  const hsl = rgbToHsl(r, g, b);
  const backFromHsl = hslToHex(hsl.h, hsl.s, hsl.l);
  assert.ok(backFromHsl.startsWith('#') && backFromHsl.length === 7);

  const hsv = hexToHsv('#FF6B1A');
  const backFromHsv = hsvToHex(hsv.h, hsv.s, hsv.v);
  const backRgb = hexToRgb(backFromHsv);
  assert.ok(Math.abs(backRgb.r - 255) <= 3);
  assert.ok(Math.abs(backRgb.g - 107) <= 3);
});

test('WCAG contrast calculation and adjustColorToAA meet 4.5:1 threshold', () => {
  const ratioBW = getContrastRatio('#000000', '#FFFFFF');
  assert.ok(ratioBW > 20.9);
  assert.equal(getWcagBadge(ratioBW).level, 'AAA');

  const lowHex = '#93C5FD';
  const beforeRatio = getContrastRatio(lowHex, '#FFFFFF');
  assert.ok(beforeRatio < 4.5);
  assert.equal(getWcagBadge(beforeRatio).level, 'Low Contrast');

  const adjusted = adjustColorToAA(lowHex, '#FFFFFF', 4.5);
  const afterRatio = getContrastRatio(adjusted, '#FFFFFF');
  assert.ok(afterRatio >= 4.5, `Expected adjusted ratio >= 4.5, got ${afterRatio}`);
  assert.notEqual(getWcagBadge(afterRatio).level, 'Low Contrast');

  // Adjusting dark text against dark surface lightens it cleanly to >= 4.5:1
  const adjustedOnDark = adjustColorToAA('#1E293B', '#0F172A', 4.5);
  assert.ok(getContrastRatio(adjustedOnDark, '#0F172A') >= 4.5);
});

test('Palette constants, spectral honeycomb, color schemes, and lighter-darker steps match structure', () => {
  assert.equal(THEME_COLOR_ROWS.length, 6);
  assert.equal(THEME_COLOR_ROWS[0].length, 10);
  assert.equal(STANDARD_COLORS_10.length, 10);
  assert.equal(GRAYSCALE_16_STEPS.length, 16);
  assert.equal(DOCUMENT_READY_PRESETS.length, 6);

  assert.equal(getColorName('#BFBFBF'), 'Silver Gray');
  assert.equal(getColorName(null), 'Automatic');

  const steps = getLighterToDarkerSteps('#2563EB', 9);
  assert.equal(steps.length, 9);

  const schemes = getColorSchemes('#2563EB');
  assert.equal(schemes.complementary.length, 2);
  assert.equal(schemes.analogous.length, 3);
  assert.equal(schemes.triadic.length, 3);
  assert.equal(schemes.splitComplementary.length, 3);

  const honeycomb = buildSpectralHoneycomb(5, 11.5);
  assert.equal(honeycomb.length, 91);
  assert.equal(honeycomb.find((c) => c.cx === 0 && c.cy === 0)?.hex, '#FFFFFF');
});
