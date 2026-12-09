import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustCommentaryFontSize, toggleCommentaryNikud, toggleCommentatorInSelection } from '../../src/utils/commentatorsTabActions';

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

test('toggling a commentator from the default view excludes only that name', () => {
  const allNames = ['רש״י', 'תוספות', 'שער הציון על רש״י'];
  assert.deepEqual(toggleCommentatorInSelection(null, 'תוספות', allNames), ['רש״י', 'שער הציון על רש״י']);
});

test('toggling keeps the order of allNames and includes super commentators', () => {
  const allNames = ['רש״י', 'תוספות', 'שער הציון על רש״י'];
  // מפרש-על שנבחר נשמר בפועל בבחירה המפורשת (בניגוד לסינון על הישירים בלבד).
  assert.deepEqual(toggleCommentatorInSelection(['רש״י'], 'שער הציון על רש״י', allNames), ['רש״י', 'שער הציון על רש״י']);
});

test('re-selecting every available name returns to the default all view', () => {
  const allNames = ['רש״י', 'תוספות', 'שער הציון על רש״י'];
  assert.deepEqual(toggleCommentatorInSelection(['רש״י', 'תוספות'], 'שער הציון על רש״י', allNames), null);
});

test('stale names that are no longer available are dropped from the selection', () => {
  const allNames = ['רש״י', 'תוספות'];
  // אחרי השמטת השם המיושן כל השמות הזמינים נבחרים — חוזרת תצוגת "הכול".
  assert.deepEqual(toggleCommentatorInSelection(['רש״י', 'שער הציון על רש״י (לא זמין)'], 'תוספות', allNames), null);
});

test('toggling from an empty selection selects only the chosen name', () => {
  const allNames = ['רש״י', 'שער הציון על רש״י'];
  assert.deepEqual(toggleCommentatorInSelection([], 'שער הציון על רש״י', allNames), ['שער הציון על רש״י']);
});
