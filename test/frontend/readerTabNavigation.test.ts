import assert from 'node:assert/strict';
import test from 'node:test';
import { getNextReadingTabId } from '../../src/utils/readerTabNavigation';

const tabs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

test('left and right arrows follow Hebrew RTL order', () => {
  assert.equal(getNextReadingTabId(tabs, 'b', 'ArrowLeft', 'he'), 'c');
  assert.equal(getNextReadingTabId(tabs, 'b', 'ArrowRight', 'he'), 'a');
});

test('left and right arrows follow English LTR order', () => {
  assert.equal(getNextReadingTabId(tabs, 'b', 'ArrowRight', 'en'), 'c');
  assert.equal(getNextReadingTabId(tabs, 'b', 'ArrowLeft', 'en'), 'a');
});

test('Home and End select the first and last tabs', () => {
  assert.equal(getNextReadingTabId(tabs, 'b', 'Home', 'he'), 'a');
  assert.equal(getNextReadingTabId(tabs, 'b', 'End', 'he'), 'c');
});

test('arrow navigation wraps around the tab strip', () => {
  assert.equal(getNextReadingTabId(tabs, 'c', 'ArrowLeft', 'he'), 'a');
  assert.equal(getNextReadingTabId(tabs, 'a', 'ArrowRight', 'en'), 'b');
});

test('empty tabs return no destination', () => {
  assert.equal(getNextReadingTabId([], 'a', 'ArrowLeft', 'he'), null);
});
