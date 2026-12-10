import assert from 'node:assert/strict';
import test from 'node:test';
import type { CommentaryLink } from '../../src/types';
import {
  allCommentatorsVisible,
  paragraphCommentatorGroups,
  paragraphCommentatorNames,
  setCommentatorsVisibility,
} from '../../src/utils/readerCommentatorsSelectionMenu';

const link = (sourceBook: string, line: number, category = 'COMMENTARY'): CommentaryLink => ({
  sourceBook,
  category,
  line,
  text: 'טקסט מפרש',
});

test('groups the line commentators by category in first-seen order', () => {
  assert.deepEqual(
    paragraphCommentatorGroups([
      link('רש"י', 18),
      link('אבן עזרא', 19, 'OTHER'),
      link('רמב"ן', 20),
      link('רש"י', 21),
    ]),
    [
      { category: 'COMMENTARY', commentators: ['רש"י', 'רמב"ן'] },
      { category: 'OTHER', commentators: ['אבן עזרא'] },
    ],
  );
});

test('keeps the first category for a commentator that appears under several categories', () => {
  assert.deepEqual(
    paragraphCommentatorGroups([
      link('רש"י', 18, 'COMMENTARY'),
      link('רש"י', 19, 'OTHER'),
    ]),
    [{ category: 'COMMENTARY', commentators: ['רש"י'] }],
  );
});

test('ignores blank titles and falls back to the default category', () => {
  assert.deepEqual(
    paragraphCommentatorGroups([
      link('  ', 2),
      link('מפרש ללא קטגוריה', 3, ''),
      link('מפרש נוסף', 4, '   '),
    ]),
    [{ category: 'מפרש', commentators: ['מפרש ללא קטגוריה', 'מפרש נוסף'] }],
  );
});

test('returns no groups for an empty response', () => {
  assert.deepEqual(paragraphCommentatorGroups([]), []);
});

test('flattens paragraph commentator names in group order', () => {
  const groups = paragraphCommentatorGroups([
    link('רש"י', 18),
    link('אבן עזרא', 19, 'OTHER'),
    link('רמב"ן', 20),
  ]);
  assert.deepEqual(paragraphCommentatorNames(groups), ['רש"י', 'רמב"ן', 'אבן עזרא']);
});

test('allCommentatorsVisible reports visibility against the hidden list', () => {
  assert.equal(allCommentatorsVisible(['רש"י', 'רמב"ן'], []), true);
  assert.equal(allCommentatorsVisible(['רש"י', 'רמב"ן'], ['רמב"ן']), false);
  assert.equal(allCommentatorsVisible([], ['רש"י']), true);
});

test('hiding adds all names to the hidden list without duplicates and preserves order', () => {
  assert.deepEqual(setCommentatorsVisibility(['רש"י'], ['רמב"ן', 'רש"י', 'רמב"ן'], false), [
    'רש"י',
    'רמב"ן',
  ]);
});

test('showing removes the names and keeps the rest', () => {
  assert.deepEqual(setCommentatorsVisibility(['רש"י', 'רמב"ן', 'אבן עזרא'], ['רמב"ן'], true), [
    'רש"י',
    'אבן עזרא',
  ]);
});

test('hiding ignores blank names', () => {
  assert.deepEqual(setCommentatorsVisibility([], ['', 'רש"י'], false), ['רש"י']);
});

test('visibility toggle round-trip restores the original hidden list', () => {
  const hidden: string[] = [];
  const afterHide = setCommentatorsVisibility(hidden, ['רש"י', 'רמב"ן'], false);
  assert.deepEqual(afterHide, ['רש"י', 'רמב"ן']);
  assert.deepEqual(setCommentatorsVisibility(afterHide, ['רש"י', 'רמב"ן'], true), hidden);
});

test('setCommentatorsVisibility does not mutate its inputs', () => {
  const hidden = ['רש"י'];
  const names = ['רמב"ן'];
  setCommentatorsVisibility(hidden, names, false);
  assert.deepEqual(hidden, ['רש"י']);
  assert.deepEqual(names, ['רמב"ן']);
});
