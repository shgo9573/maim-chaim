import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampVerticalTabWidth,
  COLLAPSED_VERTICAL_TAB_WIDTH,
  DEFAULT_VERTICAL_TAB_WIDTH,
  getVerticalTabDropPositionAt,
  MAX_VERTICAL_TAB_WIDTH,
  MIN_VERTICAL_TAB_WIDTH,
  resolveVerticalTabPanelLayout,
} from '../../src/utils/verticalTabLayout';

test('vertical tab column uses the source default width', () => {
  assert.equal(clampVerticalTabWidth(DEFAULT_VERTICAL_TAB_WIDTH), 220);
});

test('vertical tab column clamps to the source minimum and maximum widths', () => {
  assert.equal(clampVerticalTabWidth(80), MIN_VERTICAL_TAB_WIDTH);
  assert.equal(clampVerticalTabWidth(900), MAX_VERTICAL_TAB_WIDTH);
});

test('invalid width falls back to the default instead of collapsing the panel', () => {
  assert.equal(clampVerticalTabWidth(Number.NaN), DEFAULT_VERTICAL_TAB_WIDTH);
  assert.equal(clampVerticalTabWidth(Number.POSITIVE_INFINITY), DEFAULT_VERTICAL_TAB_WIDTH);
});

test('expanded panel reserves its complete width', () => {
  const layout = resolveVerticalTabPanelLayout(260, false, false);
  assert.equal(layout.reservedWidth, 260);
  assert.equal(layout.visibleWidth, 260);
  assert.equal(layout.isFloating, false);
});

test('collapsed panel reserves only the 48px icon rail', () => {
  const layout = resolveVerticalTabPanelLayout(260, true, false);
  assert.equal(layout.reservedWidth, COLLAPSED_VERTICAL_TAB_WIDTH);
  assert.equal(layout.visibleWidth, COLLAPSED_VERTICAL_TAB_WIDTH);
  assert.equal(layout.isFloating, false);
});

test('hover temporarily expands a collapsed panel without moving the reader', () => {
  const layout = resolveVerticalTabPanelLayout(260, true, true);
  assert.equal(layout.reservedWidth, COLLAPSED_VERTICAL_TAB_WIDTH);
  assert.equal(layout.visibleWidth, 260);
  assert.equal(layout.isFloating, true);
});

test('vertical drag inserts before or after the midpoint independently of RTL', () => {
  assert.equal(getVerticalTabDropPositionAt(10, 0, 40), 'before');
  assert.equal(getVerticalTabDropPositionAt(30, 0, 40), 'after');
});

test('invalid vertical drag geometry is ignored safely', () => {
  assert.equal(getVerticalTabDropPositionAt(Number.NaN, 0, 40), 'after');
  assert.equal(getVerticalTabDropPositionAt(20, 0, 0), 'after');
});
