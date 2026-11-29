import assert from 'node:assert/strict';
import test from 'node:test';
import { computeReadingTabWidths } from '../../src/utils/readerTabWidths';

test('caps each tab at 140px when there is ample space', () => {
  assert.deepEqual(computeReadingTabWidths(900, 4, 1), [140, 140, 140, 140]);
});

test('divides a normal strip evenly when each tab can remain at least 60px', () => {
  assert.deepEqual(computeReadingTabWidths(500, 5, 2), [100, 100, 100, 100, 100]);
});

test('preserves the active tab target and shares the remainder when crowded', () => {
  const widths = computeReadingTabWidths(300, 10, 3);
  assert.equal(widths[3], 60);
  assert.ok(widths.every((width) => width >= 0));
  assert.ok(Math.abs(widths.reduce((sum, width) => sum + width, 0) - 300) < 0.001);
});

test('does not exceed half of a very narrow strip for the active tab', () => {
  assert.deepEqual(computeReadingTabWidths(100, 2, 1), [50, 50]);
});

test('uses the first tab when the active index is invalid', () => {
  assert.deepEqual(computeReadingTabWidths(80, 2, -1), [40, 40]);
});

test('handles empty, zero-width and invalid measurements safely', () => {
  assert.deepEqual(computeReadingTabWidths(300, 0, 0), []);
  assert.deepEqual(computeReadingTabWidths(0, 3, 1), [0, 0, 0]);
  assert.deepEqual(computeReadingTabWidths(Number.NaN, 2, 1), [0, 0]);
});
