import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReadingHistoryItem } from '../../src/types';
import { getRecentReadingBooks } from '../../src/utils/recentReadingBooks';

const item = (
  id: string,
  title: string,
  lastReadAt: string,
  extra: Partial<ReadingHistoryItem> = {},
): ReadingHistoryItem => ({
  id: `history-${id}-${lastReadAt}`,
  bookId: id,
  bookTitle: title,
  lastReadAt,
  ...extra,
});

test('recent books are newest first and deduplicated by book identity', () => {
  const result = getRecentReadingBooks([
    item('1', 'ספר א', '2026-11-01T10:00:00Z'),
    item('2', 'ספר ב', '2026-11-03T10:00:00Z'),
    item('1', 'ספר א', '2026-11-04T10:00:00Z', { lastPosition: 12 }),
  ]);
  assert.deepEqual(result.map((book) => book.bookId), ['1', '2']);
  assert.equal(result[0].lastPosition, 12);
});

test('history entries without a book identity or title are ignored', () => {
  const result = getRecentReadingBooks([
    item('', 'ללא מזהה', '2026-11-05T10:00:00Z'),
    item('3', '   ', '2026-11-04T10:00:00Z'),
    item('4', 'ספר ד', '2026-11-03T10:00:00Z'),
  ]);
  assert.deepEqual(result.map((book) => book.bookId), ['4']);
});

test('recent books respect the requested limit', () => {
  const result = getRecentReadingBooks([
    item('1', 'א', '2026-11-04T10:00:00Z'),
    item('2', 'ב', '2026-11-03T10:00:00Z'),
    item('3', 'ג', '2026-11-02T10:00:00Z'),
  ], 2);
  assert.deepEqual(result.map((book) => book.bookId), ['1', '2']);
});

test('zero or invalid limits return no history cards', () => {
  const history = [item('1', 'ספר א', '2026-11-04T10:00:00Z')];
  assert.deepEqual(getRecentReadingBooks(history, 0), []);
  assert.deepEqual(getRecentReadingBooks(history, Number.NaN), []);
});
