import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_OPTIONS,
  parseStoredTheme,
  isDarkSurfaceTheme,
  getThemeOption,
  getNextTheme,
  getContrastTextForHex,
} from './themeConfig';

test('parseStoredTheme accepts valid themes and falls back to light', () => {
  assert.equal(parseStoredTheme('light'), 'light');
  assert.equal(parseStoredTheme('dark'), 'dark');
  assert.equal(parseStoredTheme('halloween'), 'halloween');
  assert.equal(parseStoredTheme('sepia'), 'light');
  assert.equal(parseStoredTheme(null), 'light');
  assert.equal(parseStoredTheme(undefined), 'light');
});

test('isDarkSurfaceTheme distinguishes dark/halloween from light', () => {
  assert.equal(isDarkSurfaceTheme('light'), false);
  assert.equal(isDarkSurfaceTheme('dark'), true);
  assert.equal(isDarkSurfaceTheme('halloween'), true);
});

test('getThemeOption returns matching metadata and preview swatch', () => {
  const light = getThemeOption('light');
  const dark = getThemeOption('dark');
  const halloween = getThemeOption('halloween');
  assert.equal(light.id, 'light');
  assert.equal(dark.shortLabel, 'Dark');
  assert.equal(halloween.shortLabel, 'Halloween');
  assert.equal(THEME_OPTIONS.length, 3);
  assert.ok(halloween.preview.accent.startsWith('#'));
  assert.notEqual(halloween.preview.canvas, dark.preview.canvas);
  assert.notEqual(halloween.preview.surface, dark.preview.surface);
  assert.notEqual(halloween.preview.accent, dark.preview.accent);
});

test('getNextTheme cycles deterministically light -> dark -> halloween -> light', () => {
  assert.equal(getNextTheme('light'), 'dark');
  assert.equal(getNextTheme('dark'), 'halloween');
  assert.equal(getNextTheme('halloween'), 'light');
});

test('getContrastTextForHex picks dark ink on light fills and light ink on dark fills', () => {
  assert.equal(getContrastTextForHex('#ffffff'), '#0f172a');
  assert.equal(getContrastTextForHex('#fff'), '#0f172a');
  assert.equal(getContrastTextForHex('#c6efce'), '#0f172a');
  assert.equal(getContrastTextForHex('#ffeb9c'), '#0f172a');
  assert.equal(getContrastTextForHex('#000000'), '#f8fafc');
  assert.equal(getContrastTextForHex('#0f172a'), '#f8fafc');
  assert.equal(getContrastTextForHex('#107c41'), '#f8fafc');
  assert.equal(getContrastTextForHex('invalid'), '#0f172a');
});
