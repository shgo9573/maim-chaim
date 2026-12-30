import assert from 'node:assert/strict';
import test from 'node:test';
import {
  commentaryRangeCacheKey,
  filterCommentaryRangeLines,
  hasCommentaryTargetRange,
  missingCommentaryRangeRows,
  toCommentaryRangeRowLink,
} from '../../src/utils/commentaryRangeContent';
import type { ContentLine } from '../../src/types';
import type { CommentaryLink } from '../../src/types/otzaria';

const row = (lineIndex: number, content = `תוכן ${lineIndex}`): ContentLine => ({
  lineIndex,
  content,
});

test('hasCommentaryTargetRange: only a real multi-row range counts', () => {
  assert.equal(hasCommentaryTargetRange({ line: 5, lineEnd: 7 }), true);
  assert.equal(hasCommentaryTargetRange({ line: 5, lineEnd: 6 }), true);
  assert.equal(hasCommentaryTargetRange({ line: 5 }), false);
  assert.equal(hasCommentaryTargetRange({ line: 5, lineEnd: undefined }), false);
  assert.equal(hasCommentaryTargetRange({ line: 5, lineEnd: null as unknown as number }), false);
  assert.equal(hasCommentaryTargetRange({ line: 5, lineEnd: 5 }), false);
  assert.equal(hasCommentaryTargetRange({ line: 5, lineEnd: 4 }), false);
  assert.equal(hasCommentaryTargetRange({ line: 5, lineEnd: 0 }), false);
  assert.equal(hasCommentaryTargetRange({ line: 5, lineEnd: 6.5 }), false);
  assert.equal(hasCommentaryTargetRange({ line: 5.5, lineEnd: 7 }), false);
});

test('commentaryRangeCacheKey is stable per (book, line, lineEnd) across id types', () => {
  assert.equal(commentaryRangeCacheKey(12, 5, 7), '12:5:7');
  assert.equal(commentaryRangeCacheKey('12', 5, 7), '12:5:7');
  assert.equal(commentaryRangeCacheKey(undefined, 5, 7), ':5:7');
});

test('filterCommentaryRangeLines keeps the inclusive range, dedupes and sorts ascending', () => {
  const lines = [row(9), row(6), row(4), row(6, 'כפילות'), row(5), row(7), row(3), row(8)];
  assert.deepEqual(
    filterCommentaryRangeLines(lines, 5, 7).map((l) => l.lineIndex),
    [5, 6, 7],
  );
  assert.equal(filterCommentaryRangeLines(lines, 5, 7)[0].content, 'תוכן 5');
  // הקצה הכולל נכלל בדיוק (בניגוד לסינון אקסקלוסיבי של טעות Number(null)=0 שתועדה פעם)
  assert.deepEqual(
    filterCommentaryRangeLines([row(4), row(5)], 5, 5).map((l) => l.lineIndex),
    [5],
  );
  assert.deepEqual(filterCommentaryRangeLines(undefined, 5, 7), []);
  assert.deepEqual(filterCommentaryRangeLines([], 5, 7), []);
});

test('missingCommentaryRangeRows reports exactly the expected-but-absent indices', () => {
  const kept = [row(5), row(7)];
  assert.deepEqual(missingCommentaryRangeRows(kept, 5, 7), [6]);
  assert.deepEqual(missingCommentaryRangeRows([row(5), row(6), row(7)], 5, 7), []);
  assert.deepEqual(missingCommentaryRangeRows([], 3, 5), [3, 4, 5]);
});

test('toCommentaryRangeRowLink overrides line/text and preserves the rest of the link', () => {
  const link: CommentaryLink = {
    targetBookId: 77,
    sourceBook: 'רש״י על בראשית',
    category: 'מפרש',
    line: 5,
    text: 'שורה ראשונה',
    dibburHamatchil: 'רש״י על בראשית, פרק א, ה,',
    isLineMatch: true,
    heRefEnd: 'רש״י על בראשית, פרק א, ז,',
    lineEnd: 7,
    anchorSpans: [{ start: 1, end: 4, label: 'אמר' }],
  };
  const rowLink = toCommentaryRangeRowLink(link, row(6, 'שורת המשך'));
  assert.equal(rowLink.line, 6);
  assert.equal(rowLink.text, 'שורת המשך');
  assert.equal(rowLink.sourceBook, 'רש״י על בראשית');
  assert.equal(rowLink.targetBookId, 77);
  assert.equal(rowLink.heRefEnd, 'רש״י על בראשית, פרק א, ז,');
  assert.equal(rowLink.lineEnd, 7);
  assert.deepEqual(rowLink.anchorSpans, [{ start: 1, end: 4, label: 'אמר' }]);
  // הקישור המקורי אינו מוטה
  assert.equal(link.line, 5);
  assert.equal(link.text, 'שורה ראשונה');
});
