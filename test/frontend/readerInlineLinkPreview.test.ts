import assert from 'node:assert/strict';
import test from 'node:test';
import type { BookItem, CommentaryLink } from '../../src/types';
import {
  formatReaderInlineLinkPreviewText,
  isReaderInlinePreviewHoverPointer,
  resolveReaderInlineLinkPreviewTarget,
  resolveReaderNumberedNotePreviewTarget,
  resolveReaderCommentaryNumberedNotePreviewTarget,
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

test('numbered-note marker resolves the matching FOOTNOTES link and exact target line', () => {
  const links: CommentaryLink[] = [
    {
      targetBookId: 3,
      sourceBook: 'הערות על בראשית',
      category: 'FOOTNOTES',
      line: 14,
      text: '<sup>(9)</sup> תוכן ההערה המקושרת',
      dibburHamatchil: 'בראשית א, א',
    },
    {
      targetBookId: 2,
      sourceBook: 'ספר החינוך',
      category: 'COMMENTARY',
      line: 4,
      text: '(9) הערה שאינה מסוג הערות שוליים',
    },
  ];
  const target = resolveReaderNumberedNotePreviewTarget(
    'otzaria://note-marker?line=5&num=9',
    links,
    [...LIBRARY, book(3, 'הערות על בראשית')],
  );

  assert.ok(target);
  assert.equal(target.book.id, 3);
  assert.equal(target.line, 14);
  assert.equal(target.reference, 'בראשית א, א');
  assert.equal(target.preview, '(9) תוכן ההערה המקושרת');
  assert.equal(target.openHref, 'otzaria://open/book/3?index=13');
});

test('numbered-note preview fails closed for missing markers and ambiguous target books', () => {
  const link: CommentaryLink = {
    sourceBook: 'הערות על בראשית',
    category: 'FOOTNOTES',
    line: 14,
    text: '(א) תוכן ההערה',
  };
  assert.equal(
    resolveReaderNumberedNotePreviewTarget('otzaria://note-marker?line=0&num=9', [link], [...LIBRARY, book(3, 'הערות על בראשית')]),
    null,
  );
  assert.equal(
    resolveReaderNumberedNotePreviewTarget('otzaria://note-marker?line=0&num=%D7%90', [link], [...LIBRARY, book(3, 'הערות על בראשית'), book(4, 'הערות על בראשית')]),
    null,
  );
});

test('commentary numbered-note preview is restricted to the source line carrying the marker', () => {
  const links: CommentaryLink[] = [{
    targetBookId: 3,
    sourceBook: 'הערות על בראשית',
    category: 'FOOTNOTES',
    line: 14,
    text: '(9) תוכן ההערה',
  }];
  const books = [...LIBRARY, book(3, 'הערות על בראשית')];
  assert.equal(
    resolveReaderCommentaryNumberedNotePreviewTarget(
      'otzaria://note-marker?line=5&num=9', 5, links, books,
    )?.line,
    14,
  );
  assert.equal(
    resolveReaderCommentaryNumberedNotePreviewTarget(
      'otzaria://note-marker?line=5&num=9', 6, links, books,
    ),
    null,
  );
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
