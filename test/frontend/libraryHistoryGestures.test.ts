import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveLibraryHistorySwipe } from '../../src/utils/libraryHistoryGestures';

test('a rightward horizontal swipe requests library back', () => {
  assert.equal(resolveLibraryHistorySwipe(100, 10), 'back');
});

test('a leftward horizontal swipe requests library forward', () => {
  assert.equal(resolveLibraryHistorySwipe(-120, 20), 'forward');
});

test('short horizontal movement is ignored', () => {
  assert.equal(resolveLibraryHistorySwipe(79, 0), null);
});

test('vertical scrolling is not mistaken for history navigation', () => {
  assert.equal(resolveLibraryHistorySwipe(100, 60), null);
});

test('a gesture exactly twice as horizontal as vertical is accepted', () => {
  assert.equal(resolveLibraryHistorySwipe(100, 50), 'back');
});

test('non-finite pointer deltas are ignored', () => {
  assert.equal(resolveLibraryHistorySwipe(Number.NaN, 0), null);
  assert.equal(resolveLibraryHistorySwipe(100, Number.POSITIVE_INFINITY), null);
});
