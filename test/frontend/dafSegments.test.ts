import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildDafCommentarySegments,
  resolveDafLineRange,
} from '../../src/utils/dafSegments';

test('resolves each amud to its own text-line range without including its TOC row', () => {
  const headings = [
    { daf: 2, amud: 'a' as const, index: 2 },
    { daf: 2, amud: 'b' as const, index: 17 },
    { daf: 3, amud: 'a' as const, index: 37 },
  ];

  assert.deepEqual(resolveDafLineRange(headings, 2, 'a'), { start: 3, end: 16 });
  assert.deepEqual(resolveDafLineRange(headings, 2, 'b'), { start: 18, end: 36 });
  assert.equal(resolveDafLineRange(headings, 9, 'a'), null);
});

test('builds separate Rashi and Tosafot segments linked to their Gemara source lines', () => {
  const result = buildDafCommentarySegments([
    {
      sourceLineIndex: 3,
      targetBookId: 501,
      sourceBook: 'רש"י על ברכות',
      line: 4,
      text: '<b>מאימתי קורין</b> פירוש רש"י על המשנה',
    },
    {
      sourceLineIndex: 4,
      targetBookId: 501,
      sourceBook: 'רש"י על ברכות',
      line: 5,
      text: 'ביאור נוסף על אותה סוגיא',
    },
    {
      sourceLineIndex: 3,
      targetBookId: 502,
      sourceBook: 'תוספות על ברכות',
      line: 7,
      text: 'תוספות מקשים על פירוש רש"י',
    },
    {
      sourceLineIndex: 3,
      targetBookId: 503,
      sourceBook: 'חברותא על ברכות',
      line: 2,
      text: 'ביאור חברותא שאינו אחת משתי שכבות הדף',
    },
  ], 'ברכות');

  assert.equal(result.rashi.length, 2);
  assert.deepEqual(result.rashi[0], {
    lineIndex: 4,
    text: '<b>מאימתי קורין</b> פירוש רש"י על המשנה',
    bookId: 501,
    sourceLineIndex: 3,
  });
  assert.equal(result.rashi[1].sourceLineIndex, 4);

  assert.equal(result.tosafot.length, 1);
  assert.deepEqual(result.tosafot[0], {
    lineIndex: 7,
    text: 'תוספות מקשים על פירוש רש"י',
    bookId: 502,
    sourceLineIndex: 3,
  });
});

test('does not mistake shiurim, Tosafot HaRosh or Piskei Tosafot for the standard Vilna columns', () => {
  const result = buildDafCommentarySegments([
    {
      sourceLineIndex: 3,
      targetBookId: 801,
      sourceBook: 'רשימות שיעורים על ברכות',
      line: 4,
      text: 'שיעור על הסוגיא',
    },
    {
      sourceLineIndex: 3,
      targetBookId: 802,
      sourceBook: 'תוספות הרא"ש על ברכות',
      line: 4,
      text: 'ביאור תוספות הרא"ש',
    },
    {
      sourceLineIndex: 3,
      targetBookId: 803,
      sourceBook: 'פסקי תוספות על ברכות',
      line: 4,
      text: 'פסק תוספות',
    },
  ], 'ברכות');

  assert.deepEqual(result, { rashi: [], tosafot: [] });
});

test('deduplicates a printed commentary line and keeps the first Gemara source line', () => {
  const result = buildDafCommentarySegments([
    {
      sourceLineIndex: 5,
      targetBookId: 601,
      sourceBook: 'רש"י על נדה',
      line: 9,
      text: 'אותו פירוש',
    },
    {
      sourceLineIndex: 6,
      targetBookId: 601,
      sourceBook: 'רש"י על נדה',
      line: 9,
      text: 'אותו פירוש',
    },
  ], 'נדה');

  assert.equal(result.rashi.length, 1);
  assert.equal(result.rashi[0].lineIndex, 9);
  assert.equal(result.rashi[0].sourceLineIndex, 5);
});

test('prefers the commentary book for the current tractate', () => {
  const result = buildDafCommentarySegments([
    {
      sourceLineIndex: 3,
      targetBookId: 701,
      sourceBook: 'רש"י על שבת',
      line: 11,
      text: 'פירוש ממסכת אחרת',
    },
    {
      sourceLineIndex: 3,
      targetBookId: 702,
      sourceBook: 'רש"י על ברכות',
      line: 12,
      text: 'פירוש ברכות',
    },
  ], 'ברכות');

  assert.deepEqual(result.rashi.map(segment => segment.bookId), [702]);
});
