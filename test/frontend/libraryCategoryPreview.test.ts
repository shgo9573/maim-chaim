import assert from 'node:assert/strict';
import test from 'node:test';
import { formatLibraryCategoryCounts, getLibraryCategoryParentPath } from '../../src/utils/libraryCategoryPreview';

test('root category has no parent path', () => {
  assert.equal(getLibraryCategoryParentPath('תנך'), '');
});

test('nested category displays its ancestors without the current category', () => {
  assert.equal(getLibraryCategoryParentPath('תנך/נביאים/יהושע'), 'תנך / נביאים');
});

test('empty category omits the counts line', () => {
  assert.equal(formatLibraryCategoryCounts(0, 0), null);
});

test('singular category and book counts use Hebrew singular forms', () => {
  assert.equal(formatLibraryCategoryCounts(1, 1), 'תיקייה אחת · ספר אחד');
});

test('plural category and book counts use Hebrew plural forms', () => {
  assert.equal(formatLibraryCategoryCounts(3, 12), '3 תיקיות · 12 ספרים');
});
