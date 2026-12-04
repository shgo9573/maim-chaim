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


import { groupBookmarksForDisplay } from '../../src/utils/bookmarkManagement';

test('קיבוץ קטגוריות מציג ספר יחיד תחת הקטגוריה', () => {
  const groups = groupBookmarksForDisplay(items);
  assert.deepEqual(groups.map((group) => group.title), ['הלכה', 'תורה']);
  assert.deepEqual(groups[1].items.map((item) => item.id), ['a', 'b']);
});

test('ספר עם כמה סימניות מקבל קבוצה ייעודית לפי מזהה ספר', () => {
  const repeated = [items[0], { ...items[0], id: 'b2', lineIndex: 9 }];
  const groups = groupBookmarksForDisplay(repeated);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].key, 'book:2');
  assert.equal(groups[0].items.length, 2);
});

test('שני ספרים מאותה קטגוריה מקובצים יחד כאשר לכל אחד סימניה אחת', () => {
  const groups = groupBookmarksForDisplay([items[0], items[2]]);
  assert.equal(groups.length, 2);
  assert.ok(groups.some((group) => group.title === 'תורה'));
  assert.ok(groups.some((group) => group.title === 'הלכה'));
});

test('מיון תאריך מחלק סימניות להיום, אתמול, שבוע וקודמות', () => {
  const now = new Date('2026-12-04T12:00:00').getTime();
  const dated = [
    { ...items[0], createdAt: '2026-12-04T09:00:00' },
    { ...items[1], createdAt: '2026-12-03T09:00:00' },
    { ...items[2], createdAt: '2026-12-01T09:00:00' },
    { ...items[2], id: 'old', createdAt: '2026-11-20T09:00:00' },
  ];
  assert.deepEqual(groupBookmarksForDisplay(dated, 'dateAdded', now).map((group) => group.key), ['today', 'yesterday', 'week', 'older']);
});

test('סימניה ללא תאריך נכנסת לקבוצה ייעודית בסוף', () => {
  const groups = groupBookmarksForDisplay([{ ...items[0], createdAt: 'invalid' }], 'dateAdded', Date.now());
  assert.equal(groups[0].key, 'unknown');
  assert.equal(groups[0].title, 'ללא תאריך');
});

test('קיבוץ תאריכים אינו מאבד פריטים ושומר את סדרם בתוך כל קבוצה', () => {
  const now = new Date('2026-12-04T12:00:00').getTime();
  const dated = [items[0], { ...items[0], id: 'b2', createdAt: items[0].createdAt }];
  const groups = groupBookmarksForDisplay(dated, 'dateAdded', now);
  assert.equal(groups.reduce((sum, group) => sum + group.items.length, 0), 2);
  assert.deepEqual(groups[0].items.map((item) => item.id), ['b', 'b2']);
});

test('קיבוץ סימניות אינו משנה את מערך המקור', () => {
  const original = items.map((item) => item.id);
  groupBookmarksForDisplay(items);
  assert.deepEqual(items.map((item) => item.id), original);
});

test('מזהי פריטים נשמרים גם כשכמה ספרים חולקים שם קטגוריה', () => {
  const source = [items[0], { ...items[1], category: items[0].category }];
  const groups = groupBookmarksForDisplay(source);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].items.map((item) => item.id), ['b', 'a']);
});
