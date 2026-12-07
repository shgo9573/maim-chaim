import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampSplitRatio,
  DEFAULT_SPLIT_RATIO,
  getSplitDropOrderAt,
  getSplitRatioAfterDrag,
  swapSplitPaneOrder,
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


test('dropping on the right half in RTL places the dragged tab on the right', () => {
  assert.deepEqual(getSplitDropOrderAt('dragged', 'target', 80, 0, 100, 'rtl'), {
    firstId: 'dragged',
    secondId: 'target',
  });
});

test('dropping on the left half in RTL places the target tab on the right', () => {
  assert.deepEqual(getSplitDropOrderAt('dragged', 'target', 20, 0, 100, 'rtl'), {
    firstId: 'target',
    secondId: 'dragged',
  });
});

test('dropping on the left half in LTR places the dragged tab first', () => {
  assert.deepEqual(getSplitDropOrderAt('dragged', 'target', 20, 0, 100, 'ltr'), {
    firstId: 'dragged',
    secondId: 'target',
  });
});

test('dropping on the right half in LTR places the target tab first', () => {
  assert.deepEqual(getSplitDropOrderAt('dragged', 'target', 80, 0, 100, 'ltr'), {
    firstId: 'target',
    secondId: 'dragged',
  });
});

test('dropping on the upper half of a mobile pane places the dragged tab first', () => {
  assert.deepEqual(getSplitDropOrderAt('dragged', 'target', 20, 0, 100, 'rtl', 'vertical'), {
    firstId: 'dragged',
    secondId: 'target',
  });
});

test('dropping on the lower half of a mobile pane places the target tab first', () => {
  assert.deepEqual(getSplitDropOrderAt('dragged', 'target', 80, 0, 100, 'rtl', 'vertical'), {
    firstId: 'target',
    secondId: 'dragged',
  });
});

test('dropping a tab onto itself is rejected', () => {
  assert.equal(getSplitDropOrderAt('same', 'same', 50, 0, 100, 'rtl'), null);
});

test('invalid drop geometry is rejected without changing pane order', () => {
  assert.equal(getSplitDropOrderAt('dragged', 'target', Number.NaN, 0, 100, 'ltr'), null);
  assert.equal(getSplitDropOrderAt('dragged', 'target', 50, 0, 0, 'ltr'), null);
});


test('swapping split panes reverses order and mirrors the ratio', () => {
  assert.deepEqual(swapSplitPaneOrder({ firstId: 'right', secondId: 'left', ratio: 0.65 }), {
    firstId: 'left', secondId: 'right', ratio: 0.35,
  });
});

test('swapping split panes keeps the ratio inside supported bounds', () => {
  assert.deepEqual(swapSplitPaneOrder({ firstId: 'a', secondId: 'b', ratio: 0.2 }), {
    firstId: 'b', secondId: 'a', ratio: 0.8,
  });
});


test('swapping twice restores the original split layout and metadata', () => {
  const original = { firstId: 'pane-a', secondId: 'pane-b', ratio: 0.37, axis: 'vertical' as const };
  assert.deepEqual(swapSplitPaneOrder(swapSplitPaneOrder(original)), original);
});

test('swapping clamps malformed ratios and preserves additional layout fields', () => {
  assert.deepEqual(swapSplitPaneOrder({
    firstId: 'pane-a',
    secondId: 'pane-b',
    ratio: Number.NaN,
    axis: 'horizontal' as const,
  }), {
    firstId: 'pane-b',
    secondId: 'pane-a',
    ratio: 0.5,
    axis: 'horizontal',
  });
});
