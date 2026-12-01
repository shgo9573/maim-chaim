import assert from 'node:assert/strict';
import test from 'node:test';
import type { BookItem, CommentaryLink } from '../../src/types';
import {
  resolveReaderCommentaryAnchorSourceBook,
  resolveReaderCommentaryAnchorTarget,
} from '../../src/utils/readerCommentaryAnchors';
import type { ReaderAnchorLink } from '../../src/utils/readerAnchors';

function book(id: number, title: string): BookItem {
  return {
    id,
    title,
    categoryPath: 'תנ״ך',
    fileType: 'text',
  };
}

function commentary(overrides: Partial<CommentaryLink> = {}): CommentaryLink {
  return {
    targetBookId: 20,
    sourceBook: 'רש״י על בראשית',
    category: 'COMMENTARY',
    line: 9,
    text: 'פירוש',
    ...overrides,
  };
}

function anchor(overrides: Partial<ReaderAnchorLink> = {}): ReaderAnchorLink {
  return {
    lineIndex: 4,
    linkId: 17,
    anchorSide: 0,
    targetBookId: 30,
    targetBookTitle: 'תוספות על ברכות',
    targetLine: 12,
    targetReference: 'תוספות על ברכות, דף ב, א',
    connectionType: 'COMMENTARY',
    anchorStart: 2,
    anchorSpans: [{ start: 2, label: 'א' }],
    ...overrides,
  };
}

test('resolves a commentary source book by its exact ID', () => {
  const first = book(20, 'רש״י על בראשית');
  const second = book(21, 'רש״י על בראשית');
  assert.equal(resolveReaderCommentaryAnchorSourceBook(commentary(), [first, second]), first);
});

test('uses a unique exact title only for legacy commentary links without an ID', () => {
  const only = book(20, 'רש״י על בראשית');
  assert.equal(
    resolveReaderCommentaryAnchorSourceBook(commentary({ targetBookId: undefined }), [only]),
    only,
  );
  assert.equal(
    resolveReaderCommentaryAnchorSourceBook(
      commentary({ targetBookId: undefined }),
      [only, book(21, 'רש״י על בראשית')],
    ),
    null,
  );
});

test('does not fall back to a title when an explicit source book ID is missing', () => {
  assert.equal(
    resolveReaderCommentaryAnchorSourceBook(commentary({ targetBookId: 99 }), [book(20, 'רש״י על בראשית')]),
    null,
  );
});

test('resolves a commentary anchor to its exact target book, line and reference', () => {
  const targetBook = book(30, 'תוספות על ברכות');
  const result = resolveReaderCommentaryAnchorTarget(
    'otzaria://anchor?ref=3_0',
    [anchor()],
    [targetBook],
  );
  assert.equal(result.status, 'resolved');
  if (result.status === 'resolved') {
    assert.equal(result.book, targetBook);
    assert.equal(result.line, 12);
    assert.equal(result.reference, 'תוספות על ברכות, דף ב, א');
  }
});

test('fails closed for malformed anchors and missing target books', () => {
  assert.deepEqual(
    resolveReaderCommentaryAnchorTarget('otzaria://anchor?ref=3_x', [anchor()], [book(30, 'תוספות על ברכות')]),
    { status: 'invalid' },
  );
  assert.deepEqual(
    resolveReaderCommentaryAnchorTarget('otzaria://anchor?ref=3_0', [anchor()], []),
    { status: 'missing-book', title: 'תוספות על ברכות' },
  );
});
