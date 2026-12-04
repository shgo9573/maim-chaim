import test from 'node:test';
import assert from 'node:assert/strict';
import { filterAndSortBookmarks } from '../../src/utils/bookmarkManagement';
import type { BookmarkItem } from '../../src/types';

const items: BookmarkItem[] = [
  { id: 'b', bookId: 2, bookTitle: 'שמות', category: 'תנ״ך/תורה', lineIndex: 8, textSnippet: 'ויאמר משה', createdAt: '2026-12-02T10:00:00Z' },
  { id: 'a', bookId: 1, bookTitle: 'בראשית', category: 'תנ״ך/תורה', lineIndex: 3, textSnippet: 'בראשית ברא', createdAt: '2026-12-03T10:00:00Z' },
  { id: 'c', bookId: 3, bookTitle: 'משנה ברורה', category: 'הלכה', lineIndex: 1, description: 'הלכות שבת', textSnippet: 'סימן רמב', createdAt: '2026-12-01T10:00:00Z' },
];

test('חיפוש סימניות כולל שם ספר, קטגוריה, מראה מקום, תיאור וטקסט', () => {
  assert.deepEqual(filterAndSortBookmarks(items, 'הלכות שבת').map((item) => item.id), ['c']);
  assert.deepEqual(filterAndSortBookmarks(items, 'ויאמר').map((item) => item.id), ['b']);
  assert.deepEqual(filterAndSortBookmarks(items, 'תנ״ך').map((item) => item.id), ['a', 'b']);
});

test('מיון לפי קטגוריה, ספר ומיקום הוא דטרמיניסטי ואינו משנה את הקלט', () => {
  const sorted = filterAndSortBookmarks(items);
  assert.deepEqual(sorted.map((item) => item.id), ['c', 'a', 'b']);
  assert.deepEqual(items.map((item) => item.id), ['b', 'a', 'c']);
});

test('מיון לפי תאריך מציב חדשות בראש וערכים חסרי תאריך בתחתית', () => {
  assert.deepEqual(filterAndSortBookmarks(items, '', 'dateAdded').map((item) => item.id), ['a', 'b', 'c']);
});

test('חיפוש ריק מחזיר את כל הסימניות גם עם רווחים מסביב', () => {
  assert.equal(filterAndSortBookmarks(items, '   ').length, 3);
});
