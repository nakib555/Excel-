import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePosition, calculatePointPosition } from './smartPosition';

test('calculatePosition clamps fixedWidth dropdowns inside narrow mobile viewports', () => {
  const trigger = { top: 48, bottom: 80, left: 260, right: 360, width: 100, height: 32 };
  const content = { width: 420, height: 300 };

  const pos = calculatePosition(trigger, content, 390, 844, 4, 'vertical', { fixedWidth: 420 });

  assert.ok(Number(pos.width) <= 390 - 16, `expected width <= 374, got ${pos.width}`);
  assert.ok((pos.left ?? 0) >= 8, 'left must respect 8px viewport padding');
  assert.ok((pos.left ?? 0) + Number(pos.width) <= 390 - 8, 'right edge must stay inside viewport');
});

test('calculatePosition flips dropdown upward when near bottom edge', () => {
  const trigger = { top: 760, bottom: 792, left: 40, right: 180, width: 140, height: 32 };
  const content = { width: 240, height: 280 };

  const pos = calculatePosition(trigger, content, 1440, 844, 4, 'vertical');

  assert.equal(pos.placement, 'top');
  assert.ok((pos.top ?? 0) >= 8);
  assert.ok((pos.top ?? 0) + 280 <= trigger.top - 4 + 1);
});

test('calculatePosition keeps dropdown inside short landscape screens without overflowing bottom', () => {
  const trigger = { top: 260, bottom: 292, left: 20, right: 120, width: 100, height: 32 };
  const content = { width: 320, height: 420 };

  const pos = calculatePosition(trigger, content, 844, 390, 4, 'vertical');

  assert.ok((pos.top ?? 0) >= 8);
  assert.ok((pos.top ?? 0) + pos.maxHeight <= 390 - 8, `top(${pos.top})+maxHeight(${pos.maxHeight}) exceeds 382`);
});

test('calculatePosition converts horizontal submenu to vertical below mobile breakpoint and flips left on desktop right edge', () => {
  const desktopTrigger = { top: 120, bottom: 152, left: 1260, right: 1410, width: 150, height: 32 };
  const content = { width: 220, height: 240 };

  const desktopPos = calculatePosition(desktopTrigger, content, 1440, 900, -1, 'horizontal');
  assert.equal(desktopPos.placement, 'left');
  assert.ok((desktopPos.left ?? 0) + Number(desktopPos.width) <= desktopTrigger.left + 2);

  const mobileTrigger = { top: 120, bottom: 152, left: 100, right: 320, width: 220, height: 32 };
  const mobilePos = calculatePosition(mobileTrigger, content, 390, 844, -1, 'horizontal');
  assert.equal(mobilePos.placement, 'bottom');
  assert.ok((mobilePos.top ?? 0) >= mobileTrigger.bottom + 4);
});

test('calculatePointPosition clamps context menu near bottom-right corner', () => {
  const pos = calculatePointPosition({ x: 375, y: 825 }, { width: 220, height: 320 }, 390, 844);

  assert.ok((pos.left ?? 0) >= 8);
  assert.ok((pos.left ?? 0) + Number(pos.width) <= 390 - 8);
  assert.ok((pos.top ?? 0) >= 8);
  assert.ok((pos.top ?? 0) + pos.maxHeight <= 844 - 8);
});

test('calculatePosition preserves full availableAbove maxHeight for tall upward popovers instead of clamping to initial height', () => {
  const trigger = { top: 780, bottom: 816, left: 600, right: 720, width: 120, height: 36 };
  const initialCompactContent = { width: 320, height: 220 };

  const pos = calculatePosition(trigger, initialCompactContent, 1440, 900, 8, 'vertical', {
    fixedWidth: 320,
    maxHeightCap: 760,
  });

  assert.equal(pos.placement, 'top');
  assert.equal(pos.bottom, 900 - 780 + 8);
  assert.ok(pos.maxHeight >= 760, `Expected maxHeight >= 760 so tall popover opens completely, got ${pos.maxHeight}`);
});

