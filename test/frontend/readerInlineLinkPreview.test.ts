import assert from 'node:assert/strict';
import test from 'node:test';
import type { BookItem } from '../../src/types';
import {
  formatReaderInlineLinkPreviewText,
  isReaderInlinePreviewHoverPointer,
  resolveReaderInlineLinkPreviewTarget,
} from '../../src/utils/readerInlineLinkPreview';

function book(id: number | string, title: string, categoryPath = 'תנ"ך/תורה'): BookItem {
  return { id, title, categoryPath } as BookItem;
}

const LIBRARY = [
  book(1, 'בראשית'),
  book(2, 'ספר החינוך'),
];

test('inline-link preview resolves the exact target book, one-based line and reference', () => {
  const href = 'otzaria://inline-link?path=%2Flib%2F%D7%A1%D7%A4%D7%A8%20%D7%94%D7%97%D7%99%D7%A0%D7%95%D7%9A.txt&index=7&ref=%D7%A9%D7%A2%D7%A8%201';
  const target = resolveReaderInlineLinkPreviewTarget(href, LIBRARY);

  assert.ok(target);
  assert.equal(target.book.id, 2);
  assert.equal(target.book.title, 'ספר החינוך');
  assert.equal(target.line, 7);
  assert.equal(target.reference, 'שער 1');
});

test('ordinary book, anchor and external links do not open inline-link previews', () => {
  assert.equal(resolveReaderInlineLinkPreviewTarget('book://בראשית', LIBRARY), null);
  assert.equal(resolveReaderInlineLinkPreviewTarget('#פרק%20א', LIBRARY), null);
  assert.equal(resolveReaderInlineLinkPreviewTarget('https://example.org', LIBRARY), null);
});

test('missing, ambiguous and malformed inline-link targets fail closed', () => {
  const href = 'otzaria://inline-link?path=%2Flib%2F%D7%A1%D7%A4%D7%A8%20%D7%94%D7%97%D7%99%D7%A0%D7%95%D7%9A.txt&index=7';
  assert.equal(resolveReaderInlineLinkPreviewTarget(href, [book(1, 'בראשית')]), null);
  assert.equal(resolveReaderInlineLinkPreviewTarget(href, [book(2, 'ספר החינוך'), book(3, 'ספר החינוך')]), null);
  assert.equal(resolveReaderInlineLinkPreviewTarget('otzaria://inline-link?path=x&index=0', LIBRARY), null);
  assert.equal(resolveReaderInlineLinkPreviewTarget(href, null), null);
});

test('HTML preview text is plain, whitespace-normalized and bounded', () => {
  assert.equal(formatReaderInlineLinkPreviewText('<b>שלום</b>&nbsp; עולם'), 'שלום עולם');
  assert.equal(formatReaderInlineLinkPreviewText('abcdefg', 6), 'abcde…');
  assert.equal(formatReaderInlineLinkPreviewText('<i></i>'), '');
});


test('touch preview is tap-driven while mouse and pen use hover', () => {
  assert.equal(isReaderInlinePreviewHoverPointer('touch'), false);
  assert.equal(isReaderInlinePreviewHoverPointer('mouse'), true);
  assert.equal(isReaderInlinePreviewHoverPointer('pen'), true);
});
