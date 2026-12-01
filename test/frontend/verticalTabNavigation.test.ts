import assert from 'node:assert/strict';
import test from 'node:test';
import { getVerticalTabKeyboardTargetIndex } from '../../src/utils/verticalTabNavigation';

test('ArrowDown advances one vertical tab', () => {
  assert.equal(getVerticalTabKeyboardTargetIndex(4, 1, 'ArrowDown'), 2);
});

test('ArrowUp moves to the previous vertical tab', () => {
  assert.equal(getVerticalTabKeyboardTargetIndex(4, 2, 'ArrowUp'), 1);
});

test('Home focuses the first tab', () => {
  assert.equal(getVerticalTabKeyboardTargetIndex(4, 2, 'Home'), 0);
});

test('End focuses the last tab', () => {
  assert.equal(getVerticalTabKeyboardTargetIndex(4, 0, 'End'), 3);
});

test('vertical navigation remains inside the tab list at both ends', () => {
  assert.equal(getVerticalTabKeyboardTargetIndex(4, 3, 'ArrowDown'), 3);
  assert.equal(getVerticalTabKeyboardTargetIndex(4, 0, 'ArrowUp'), 0);
});

test('empty tab lists have no keyboard destination', () => {
  assert.equal(getVerticalTabKeyboardTargetIndex(0, 0, 'ArrowDown'), null);
});

test('non-finite and negative tab counts are rejected', () => {
  assert.equal(getVerticalTabKeyboardTargetIndex(Number.NaN, 0, 'Home'), null);
  assert.equal(getVerticalTabKeyboardTargetIndex(-2, 0, 'End'), null);
});

test('unsupported keys do not move the tab focus', () => {
  assert.equal(getVerticalTabKeyboardTargetIndex(4, 1, 'ArrowLeft'), null);
  assert.equal(getVerticalTabKeyboardTargetIndex(4, 1, 'Escape'), null);
});
