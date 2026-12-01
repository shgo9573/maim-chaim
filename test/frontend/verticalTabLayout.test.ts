import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampVerticalTabWidth,
  COLLAPSED_VERTICAL_TAB_WIDTH,
  DEFAULT_VERTICAL_TAB_WIDTH,
  getVerticalTabAutoScrollDelta,
  VERTICAL_TAB_HOVER_DELAY_MS,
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


test('vertical tab drag auto-scrolls toward the top edge', () => {
  assert.ok(getVerticalTabAutoScrollDelta(4, 0, 200) < 0);
});

test('vertical tab drag auto-scrolls toward the bottom edge', () => {
  assert.ok(getVerticalTabAutoScrollDelta(196, 0, 200) > 0);
});

test('vertical tab drag does not auto-scroll in the middle of the list', () => {
  assert.equal(getVerticalTabAutoScrollDelta(100, 0, 200), 0);
});

test('pointer outside the top edge requests the maximum upward scroll', () => {
  assert.equal(getVerticalTabAutoScrollDelta(-20, 0, 200), -14);
});

test('pointer outside the bottom edge requests the maximum downward scroll', () => {
  assert.equal(getVerticalTabAutoScrollDelta(220, 0, 200), 14);
});

test('auto-scroll scales as the pointer enters the edge zone', () => {
  assert.ok(getVerticalTabAutoScrollDelta(18, 0, 200) < 0);
  assert.ok(getVerticalTabAutoScrollDelta(18, 0, 200) > -14);
});

test('custom edge and speed values are respected', () => {
  assert.equal(getVerticalTabAutoScrollDelta(2, 0, 200, 20, 8), -8);
});

test('invalid auto-scroll geometry produces no movement', () => {
  assert.equal(getVerticalTabAutoScrollDelta(Number.NaN, 0, 200), 0);
  assert.equal(getVerticalTabAutoScrollDelta(10, 0, 0), 0);
});

test('collapsed vertical tab column waits for the source hover expansion delay', () => {
  assert.equal(VERTICAL_TAB_HOVER_DELAY_MS, 200);
});
