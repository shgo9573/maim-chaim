import assert from 'node:assert/strict';
import test from 'node:test';
import type { TocEntry } from '../../src/types';
import { buildCommentatorsTocRows, resolveCommentatorsNavigation } from '../../src/utils/commentatorsNavigation';

const toc: TocEntry[] = [
  { title: 'בראשית', index: 1, level: 0 },
  { title: 'א', index: 2, level: 1 },
  { title: 'ב', index: 3, level: 1 },
  { title: 'נח', index: 10, level: 0 },
  { title: 'א', index: 11, level: 1 },
];

test('major navigation uses top-level chapters, not nested entries', () => {
  const navigation = resolveCommentatorsNavigation(toc, 3);
  assert.equal(navigation.activeEntry?.title, 'ב');
  assert.equal(navigation.currentMajor?.title, 'בראשית');
  assert.equal(navigation.previousMajor, undefined);
  assert.equal(navigation.nextMajor, 10);
});

test('major navigation crosses to the previous and next chapter boundaries', () => {
  const navigation = resolveCommentatorsNavigation(toc, 11);
  assert.equal(navigation.currentMajor?.title, 'נח');
  assert.equal(navigation.previousMajor, 1);
  assert.equal(navigation.nextMajor, undefined);
});

test('collapsed chapters hide descendants but keep the chapter row', () => {
  const rows = buildCommentatorsTocRows(toc, '', new Set([1]));
  assert.deepEqual(rows.map((row) => row.title), ['בראשית', 'נח', 'א']);
  assert.equal(rows[0].hasChildren, true);
  assert.equal(rows[0].expanded, false);
});

test('search reveals matching descendants and their chapter ancestors', () => {
  const rows = buildCommentatorsTocRows(toc, 'ב', new Set([1]));
  assert.deepEqual(rows.map((row) => row.title), ['בראשית', 'ב']);
  assert.equal(rows[0].expanded, true);
  assert.equal(rows[1].depth, 1);
});

test('flat TOCs remain fully visible and navigable', () => {
  const flat: TocEntry[] = [
    { title: 'א', index: 1 },
    { title: 'ב', index: 2 },
  ];
  assert.equal(resolveCommentatorsNavigation(flat, 2).previousMajor, 1);
  assert.deepEqual(buildCommentatorsTocRows(flat, '').map((row) => row.title), ['א', 'ב']);
});
