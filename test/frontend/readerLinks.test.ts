import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNativeTextMarkLink,
  findReaderLinkTocLine,
  isReaderExternalWebHref,
  isSafeReaderAnchorId,
  parseReaderLinkTarget,
  parseReaderNoteMarkerHref,
  parseReaderBookNoteHref,
  readerAnchorMatches,
  readerLinkCanOpenInBackground,
  readerLinkUsesBackgroundTabGesture,
  sanitizeReaderHref,
} from '../../src/utils/readerLinks';

test('parses a book link with a hierarchical table-of-contents target', () => {
  assert.deepEqual(
    parseReaderLinkTarget('book://ברכות#דף ב#עמוד א'),
    { kind: 'book', title: 'ברכות', headings: ['דף ב', 'עמוד א'] },
  );
});

test('recognizes book and Otzaria URI schemes and native action paths case-insensitively', () => {
  assert.deepEqual(parseReaderLinkTarget('BOOK://ברכות#דף ב'), {
    kind: 'book',
    title: 'ברכות',
    headings: ['דף ב'],
  });
  assert.deepEqual(parseReaderLinkTarget('OTZARIA://OPEN/BOOK/8154?index=0'), {
    kind: 'book-id',
    id: '8154',
    line: 1,
  });
  assert.deepEqual(
    parseReaderLinkTarget('OTZARIA://INLINE-LINK?path=%2Fbooks%2F%D7%91%D7%A8%D7%9B%D7%95%D7%AA.txt&index=42&ref=%D7%91%D7%A8%D7%9B%D7%95%D7%AA'),
    { kind: 'inline-book', title: 'ברכות', line: 42, reference: 'ברכות' },
  );
});

test('decodes encoded book titles and headings without splitting encoded separators', () => {
  assert.deepEqual(
    parseReaderLinkTarget('book://%D7%91%D7%A8%D7%9B%D7%95%D7%AA#%D7%93%D7%A3%20%D7%91'),
    { kind: 'book', title: 'ברכות', headings: ['דף ב'] },
  );
});

test('parses character-based inline links using their one-based source line', () => {
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://inline-link?path=%2Fbooks%2F%D7%91%D7%A8%D7%9B%D7%95%D7%AA.txt&index=42&ref=%D7%91%D7%A8%D7%9B%D7%95%D7%AA%20%D7%91'),
    { kind: 'inline-book', title: 'ברכות', line: 42, reference: 'ברכות ב' },
  );
});

test('parses direct book IDs but deliberately rejects direct PDF links', () => {
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?line=17'),
    { kind: 'book-id', id: '8154', line: 17 },
  );
  assert.equal(parseReaderLinkTarget('otzaria://open/pdf/8154'), null);
  assert.equal(parseReaderLinkTarget('otzaria://user@open:8080/book/8154'), null);
});

test('keeps local anchors and classifies them as in-page navigation', () => {
  assert.deepEqual(parseReaderLinkTarget('#footnote-12'), {
    kind: 'anchor',
    anchor: 'footnote-12',
    headings: ['footnote-12'],
  });
  assert.deepEqual(parseReaderLinkTarget('#פרק א#משנה ב'), {
    kind: 'anchor',
    anchor: 'פרק א',
    headings: ['פרק א', 'משנה ב'],
  });
  assert.deepEqual(parseReaderLinkTarget('#פרק%20א%23משנה%20ב'), {
    kind: 'anchor',
    anchor: 'פרק א#משנה ב',
    headings: ['פרק א#משנה ב'],
  });
  assert.equal(readerLinkCanOpenInBackground(parseReaderLinkTarget('#footnote-12')), false);
});

test('resolves hierarchical TOC paths inside the selected parent subtree', () => {
  const toc = [
    { title: 'פרק א', index: 1, level: 1 },
    { title: 'משנה א', index: 2, level: 2 },
    { title: 'פרק ב', index: 10, level: 1 },
    { title: 'משנה א', index: 11, level: 2 },
  ];
  assert.equal(findReaderLinkTocLine(toc, ['פרק ב', 'משנה א']), 11);
  assert.equal(findReaderLinkTocLine(toc, ['פרק ב', 'משנה חסרה']), 10);
});

test('supports legacy joined two-level headings in a flat TOC', () => {
  assert.equal(
    findReaderLinkTocLine([{ title: 'דף ב עמוד א', index: 12 }], ['דף ב', 'עמוד א']),
    12,
  );
});

test('matches safe HTML id and name anchors without accepting unsafe identifiers', () => {
  assert.equal(readerAnchorMatches('footnote-12', null, 'footnote-12'), true);
  assert.equal(readerAnchorMatches(null, 'footnote-12', 'footnote-12'), true);
  assert.equal(readerAnchorMatches(null, 'bad id', 'bad id'), false);
});

test('allows only safe external browser schemes', () => {
  assert.equal(parseReaderLinkTarget('https://example.org/path')?.kind, 'external');
  assert.equal(isReaderExternalWebHref('https://example.org/path'), true);
  assert.equal(parseReaderLinkTarget('mailto:help@example.org')?.kind, 'external');
  assert.equal(parseReaderLinkTarget('tel:+972501234567'), null);
  assert.equal(parseReaderLinkTarget('javascript:alert(1)'), null);
  assert.equal(parseReaderLinkTarget('data:text/html,hello'), null);
  assert.equal(parseReaderLinkTarget('file:///etc/passwd'), null);
  assert.equal(parseReaderLinkTarget('otzaria://open/pdf/8154'), null);
});

test('parses and preserves native numbered-note marker links', () => {
  assert.deepEqual(
    parseReaderNoteMarkerHref('OTZARIA://NOTE-MARKER?line=0&num=%D7%90'),
    { line: 0, marker: 'א' },
  );
  assert.deepEqual(
    parseReaderNoteMarkerHref('otzaria://note-marker?line=12&num=9'),
    { line: 12, marker: '9' },
  );
  assert.equal(parseReaderNoteMarkerHref('otzaria://note-marker?line=-1&num=9'), null);
  assert.equal(parseReaderNoteMarkerHref('otzaria://note-marker?line=1&num=bad%20marker'), null);
});

test('parses native book-note preview links with zero-based line and note indexes', () => {
  assert.deepEqual(
    parseReaderBookNoteHref('OTZARIA://BOOK-NOTE?line=3&note=2'),
    { line: 3, note: 2 },
  );
  assert.equal(parseReaderBookNoteHref('otzaria://book-note?line=-1&note=0'), null);
  assert.equal(parseReaderBookNoteHref('otzaria://book-note?line=1&note=NaN'), null);
});

test('sanitizer preserves supported links and removes unsupported schemes', () => {
  assert.equal(sanitizeReaderHref('book://ברכות'), 'book://ברכות');
  assert.equal(sanitizeReaderHref('#footnote-1'), '#footnote-1');
  assert.equal(sanitizeReaderHref('https://example.org'), 'https://example.org');
  assert.equal(sanitizeReaderHref('otzaria://note-marker?line=0&num=9'), 'otzaria://note-marker?line=0&num=9');
  assert.equal(sanitizeReaderHref('otzaria://book-note?line=0&note=0'), 'otzaria://book-note?line=0&note=0');
  assert.equal(sanitizeReaderHref('javascript:alert(1)'), null);
  assert.equal(sanitizeReaderHref('otzaria://open/pdf/8154'), null);
});

test('all cross-book target formats can be opened in the background', () => {
  assert.equal(readerLinkCanOpenInBackground(parseReaderLinkTarget('book://ברכות')), true);
  assert.equal(readerLinkCanOpenInBackground(parseReaderLinkTarget('otzaria://inline-link?path=%2Fbooks%2F%D7%91%D7%A8%D7%9B%D7%95%D7%AA.txt&index=4')), true);
  assert.equal(readerLinkCanOpenInBackground(parseReaderLinkTarget('otzaria://open/book/8154')), true);
  assert.equal(readerLinkCanOpenInBackground(parseReaderLinkTarget('otzaria://open/book/8154?index=17&select')), true);
  assert.equal(readerLinkCanOpenInBackground(parseReaderLinkTarget('https://example.org')), false);
  assert.equal(readerLinkCanOpenInBackground(null), false);
});

test('accepts inert HTML anchor IDs and rejects IDs with whitespace or control characters', () => {
  assert.equal(isSafeReaderAnchorId('footnote-12'), true);
  assert.equal(isSafeReaderAnchorId('פרק_א.1'), true);
  assert.equal(isSafeReaderAnchorId('bad id'), false);
  assert.equal(isSafeReaderAnchorId('bad\n id'), false);
});


test('maps native zero-based index to the web reader one-based line', () => {
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?index=0'),
    { kind: 'book-id', id: '8154', line: 1 },
  );
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?index=17'),
    { kind: 'book-id', id: '8154', line: 18 },
  );
});

test('parses native direct-link highlights with m over mark over q precedence', () => {
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?index=8&mark'),
    { kind: 'book-id', id: '8154', line: 9, wholeLine: true },
  );
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?index=8&mark&m=%D7%91%D7%A8%D7%90%D7%A9%D7%99%D7%AA&q=%D7%A9%D7%9E%D7%95%D7%AA'),
    { kind: 'book-id', id: '8154', line: 9, highlightText: 'בראשית' },
  );
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?index=8&q=%D7%A9%D7%9E%D7%95%D7%AA'),
    { kind: 'book-id', id: '8154', line: 9, highlightText: 'שמות' },
  );
});

test('select flag applies only with a valid native index', () => {
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?index=3&select'),
    { kind: 'book-id', id: '8154', line: 4, selectLine: true },
  );
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?index=-1&select'),
    { kind: 'book-id', id: '8154' },
  );
});

test('preserves non-official source markers so the resolver can fail closed', () => {
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?source=user'),
    { kind: 'book-id', id: '8154', source: 'user' },
  );
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?source=db%3Amy-library'),
    { kind: 'book-id', id: '8154', source: 'db:my-library' },
  );
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?source=official'),
    { kind: 'book-id', id: '8154' },
  );
});


test('maps Ctrl/Cmd-click gestures to background-tab navigation', () => {
  assert.equal(readerLinkUsesBackgroundTabGesture({ ctrlKey: true, metaKey: false }), true);
  assert.equal(readerLinkUsesBackgroundTabGesture({ ctrlKey: false, metaKey: true }), true);
  assert.equal(readerLinkUsesBackgroundTabGesture({ ctrlKey: false, metaKey: false }), false);
});


test('preserves valid native grapheme ranges for direct text-mark links', () => {
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?index=8&m=%D7%91%D7%A8%D7%90%D7%A9%D7%99%D7%AA&endIndex=10&startOffset=2&endOffset=7'),
    {
      kind: 'book-id', id: '8154', line: 9, highlightText: 'בראשית',
      graphemeRange: { startLine: 8, endLine: 10, startOffset: 2, endOffset: 7 },
    },
  );
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?index=8&m=%D7%91%D7%A8%D7%90%D7%A9%D7%99%D7%AA&endIndex=8&startOffset=2&endOffset=7')?.kind,
    'book-id',
  );
  // Multi-line range may end before its start offset in grapheme terms —
  // the source TextHighlightRange accepts any positive endOffset there.
  assert.deepEqual(
    parseReaderLinkTarget('otzaria://open/book/8154?index=8&m=x&endIndex=10&startOffset=7&endOffset=2'),
    {
      kind: 'book-id', id: '8154', line: 9, highlightText: 'x',
      graphemeRange: { startLine: 8, endLine: 10, startOffset: 7, endOffset: 2 },
    },
  );
});

test('fails closed on partial or invalid native grapheme ranges while retaining the text link', () => {
  for (const query of [
    'endIndex=10&startOffset=2',
    'endIndex=7&startOffset=2&endOffset=7',
    'endIndex=10&startOffset=-1&endOffset=7',
    'endIndex=10&startOffset=2&endOffset=0',
    'endIndex=not-a-line&startOffset=2&endOffset=7',
  ]) {
    const target = parseReaderLinkTarget(
      `otzaria://open/book/8154?index=8&m=hello&${query}`,
    );
    assert.equal(target?.kind, 'book-id');
    if (target?.kind === 'book-id') assert.equal(target.graphemeRange, undefined);
  }
});

test('buildNativeTextMarkLink mirrors the native buildTextMarkLink contract', () => {
  assert.equal(
    buildNativeTextMarkLink({
      bookId: '8154',
      text: '  ברא  ',
      range: { startLine: 0, endLine: 0, startOffset: 7, endOffset: 10 },
    }),
    'otzaria://open/book/8154?index=0&m=%D7%91%D7%A8%D7%90&endIndex=0&startOffset=7&endOffset=10',
  );
  // Multi-line range keeps its start line as index and raw offsets.
  assert.equal(
    buildNativeTextMarkLink({
      bookId: '8154',
      text: 'בראשית',
      range: { startLine: 8, endLine: 10, startOffset: 7, endOffset: 2 },
    }),
    'otzaria://open/book/8154?index=8&m=%D7%91%D7%A8%D7%90%D7%A9%D7%99%D7%AA&endIndex=10&startOffset=7&endOffset=2',
  );
});

test('buildNativeTextMarkLink rejects invalid input instead of building a wrong link', () => {
  assert.equal(
    buildNativeTextMarkLink({
      bookId: '8154',
      text: '   ',
      range: { startLine: 0, endLine: 0, startOffset: 0, endOffset: 3 },
    }),
    null,
  );
  assert.equal(
    buildNativeTextMarkLink({
      bookId: 'not-a-number',
      text: 'ברא',
      range: { startLine: 0, endLine: 0, startOffset: 0, endOffset: 3 },
    }),
    null,
  );
  assert.equal(
    buildNativeTextMarkLink({
      bookId: '8154',
      text: 'ברא',
      range: { startLine: 0, endLine: 0, startOffset: 5, endOffset: 3 },
    }),
    null,
  );
  assert.equal(
    buildNativeTextMarkLink({
      bookId: '8154',
      text: 'ברא',
      range: { startLine: 0, endLine: 0, startOffset: 0, endOffset: 0 },
    }),
    null,
  );
  assert.equal(
    buildNativeTextMarkLink({
      bookId: '8154',
      text: 'ברא',
      range: { startLine: 4, endLine: 2, startOffset: 1, endOffset: 3 },
    }),
    null,
  );
});

test('built native exact links round-trip through the site parser', () => {
  const range = { startLine: 3, endLine: 3, startOffset: 7, endOffset: 10 };
  const href = buildNativeTextMarkLink({ bookId: '8154', text: 'ברא', range });
  assert.ok(href);
  const parsed = parseReaderLinkTarget(href);
  assert.deepEqual(parsed, {
    kind: 'book-id',
    id: '8154',
    line: 4,
    highlightText: 'ברא',
    graphemeRange: range,
  });
});
