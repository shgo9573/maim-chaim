import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampSplitRatio,
  DEFAULT_SPLIT_RATIO,
  getSplitRatioAfterDrag,
  MAX_SPLIT_RATIO,
  MIN_SPLIT_RATIO,
} from '../../src/utils/splitPaneLayout';

test('split ratio defaults to an equal division', () => {
  assert.equal(clampSplitRatio(DEFAULT_SPLIT_RATIO), 0.5);
});

test('split ratio is clamped to the minimum and maximum pane sizes', () => {
  assert.equal(clampSplitRatio(0.05), MIN_SPLIT_RATIO);
  assert.equal(clampSplitRatio(0.95), MAX_SPLIT_RATIO);
});

test('invalid split ratios fall back to an equal division', () => {
  assert.equal(clampSplitRatio(Number.NaN), DEFAULT_SPLIT_RATIO);
  assert.equal(clampSplitRatio(Number.POSITIVE_INFINITY), DEFAULT_SPLIT_RATIO);
});

test('dragging the divider left in RTL grows the right-hand pane', () => {
  assert.equal(getSplitRatioAfterDrag(0.5, -100, 1000, 'horizontal', 'rtl'), 0.6);
});

test('dragging the divider right in RTL shrinks the right-hand pane', () => {
  assert.equal(getSplitRatioAfterDrag(0.5, 100, 1000, 'horizontal', 'rtl'), 0.4);
});

test('dragging the divider right in LTR grows the first pane', () => {
  assert.equal(getSplitRatioAfterDrag(0.5, 100, 1000, 'horizontal', 'ltr'), 0.6);
});

test('vertical mobile divider drag down grows the upper pane', () => {
  assert.equal(getSplitRatioAfterDrag(0.5, 100, 1000, 'vertical', 'rtl'), 0.6);
});

test('invalid drag geometry keeps the current split ratio', () => {
  assert.equal(getSplitRatioAfterDrag(0.65, 100, 0, 'horizontal', 'rtl'), 0.65);
  assert.equal(getSplitRatioAfterDrag(0.65, Number.NaN, 100, 'vertical', 'ltr'), 0.65);
});
