import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustCommentaryFontSize, toggleCommentaryNikud } from '../../src/utils/commentatorsTabActions';

test('commentary font size uses the default when the stored value is missing', () => {
  assert.equal(adjustCommentaryFontSize(undefined, 1), 19);
});

test('commentary font size changes in one-pixel steps', () => {
  assert.equal(adjustCommentaryFontSize(18, 1), 19);
  assert.equal(adjustCommentaryFontSize(18, -1), 17);
});

test('commentary font size never exceeds the source minimum and maximum', () => {
  assert.equal(adjustCommentaryFontSize(10, -1), 10);
  assert.equal(adjustCommentaryFontSize(40, 1), 40);
});

test('commentary nikud toggle reverses the local or inherited setting', () => {
  assert.equal(toggleCommentaryNikud(null, true), false);
  assert.equal(toggleCommentaryNikud(null, false), true);
  assert.equal(toggleCommentaryNikud(true, false), false);
});
