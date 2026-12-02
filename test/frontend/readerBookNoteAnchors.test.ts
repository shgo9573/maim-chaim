import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReaderAnchorLink, ReaderAnchorNote, ReaderAnchorSpan } from '../../src/utils/readerAnchors';
import {
  decorateReaderLineWithAnchors,
  projectReaderAnchorSpans,
} from '../../src/utils/readerAnchors';
import {
  decorateReaderLineWithBookNoteLinks,
  extractReaderInlineBookNotes,
  resolveReaderBookNoteDatabaseIndex,
  resolveReaderBookNotePreview,
} from '../../src/utils/readerBookNotes';
import type { ContentLineNote } from '../../src/types';

function anchor(overrides: Partial<ReaderAnchorLink> = {}): ReaderAnchorLink {
  return {
    lineIndex: 4,
    linkId: 17,
    anchorSide: 0,
    targetBookId: 30,
    targetBookTitle: 'רש״י על בראשית',
    targetLine: 12,
    targetReference: 'רש״י על בראשית, בראשית א, א',
    connectionType: 'COMMENTARY',
    anchorStart: 3,
    anchorSpans: [{ start: 3, label: 'א' }],
    ...overrides,
  };
}

const notes: ReaderAnchorNote[] = [
  { charPos: 2, body: 'אבג' },
  { charPos: 8, body: 'דהו' },
];

test('projects a point anchor into only the requested database note body', () => {
  const spans: ReaderAnchorSpan[] = [
    { start: 3, label: 'א' },
    { start: 12, label: 'ב' },
  ];
  assert.deepEqual(projectReaderAnchorSpans(spans, notes, 0), [{ start: 1, label: 'א' }]);
  assert.deepEqual(projectReaderAnchorSpans(spans, notes, 1), [{ start: 1, label: 'ב' }]);
});

test('clips a range anchor to the selected note body', () => {
  const spans: ReaderAnchorSpan[] = [{ start: 1, end: 13, label: 'ציטוט' }];
  assert.deepEqual(
    projectReaderAnchorSpans(spans, notes, 0),
    [{ start: 0, end: 3, label: 'ציטוט' }],
  );
  assert.deepEqual(
    projectReaderAnchorSpans(spans, notes, 1),
    [{ start: 0, end: 2, label: 'ציטוט' }],
  );
});

test('rejects invalid note indexes and notes without source positions', () => {
  assert.deepEqual(projectReaderAnchorSpans([{ start: 3 }], notes, 2), []);
  assert.deepEqual(
    projectReaderAnchorSpans([{ start: 3 }], [{ charPos: -1, body: 'הערה' }], 0),
    [],
  );
});

test('injects a native anchor URL into the selected note body', () => {
  const html = decorateReaderLineWithAnchors(
    'XYZ',
    3,
    [anchor()],
    [{ charPos: 2, body: 'אבג' }],
    0,
  );
  assert.match(html, /href="otzaria:\/\/anchor\?ref=3_0"/u);
  assert.ok(html.indexOf('X') < html.indexOf('href='));
  assert.ok(html.indexOf('href=') < html.indexOf('YZ'));
});

test('injects a range URL for a citation that crosses the note body', () => {
  const html = decorateReaderLineWithAnchors(
    'XYZ',
    3,
    [anchor({ anchorSpans: [{ start: 3, end: 5, label: 'ציטוט' }] })],
    [{ charPos: 2, body: 'אבג' }],
    0,
  );
  assert.match(html, /href="otzaria:\/\/anchor\?ref=3_0&amp;range=1"/u);
  assert.match(html, /<a[^>]*>YZ<\/a>/u);
});

test('database note indexes follow inline HTML footnotes in the URL contract', () => {
  const line = '<sup class="footnote-marker">1</sup><i class="footnote">הערה פנימית</i>';
  const databaseNotes = [
    { noteIndex: 0, charPos: 10, hasMarker: true, body: 'הערה ממסד 1' },
    { noteIndex: 1, charPos: 20, hasMarker: true, body: 'הערה ממסד 2' },
  ] as ContentLineNote[];
  assert.equal(extractReaderInlineBookNotes(line).length, 1);
  assert.equal(
    resolveReaderBookNoteDatabaseIndex('otzaria://book-note?line=4&note=1', 4, line, databaseNotes),
    0,
  );
  assert.equal(
    resolveReaderBookNoteDatabaseIndex('otzaria://book-note?line=4&note=2', 4, line, databaseNotes),
    1,
  );
  assert.equal(
    resolveReaderBookNoteDatabaseIndex('otzaria://book-note?line=4&note=0', 4, line, databaseNotes),
    null,
  );
  assert.equal(
    resolveReaderBookNoteDatabaseIndex('otzaria://book-note?line=5&note=1', 4, line, databaseNotes),
    null,
  );
});
test('keeps the existing source-line projection safe when note positions are unordered', () => {
  const unorderedNotes: ReaderAnchorNote[] = [
    { charPos: 8, body: 'אב' },
    { charPos: 2, body: 'גדו' },
  ];
  assert.deepEqual(
    projectReaderAnchorSpans([{ start: 11, label: 'א' }], unorderedNotes),
    [{ start: 6, label: 'א' }],
  );
});
test('creates a native book-note marker and resolves its database body', () => {
  const line = '<sup class="footnote-marker">א</sup> טקסט';
  const databaseNotes = [
    { noteIndex: 0, charPos: 0, hasMarker: true, body: 'גוף הערה עם ציטוט' },
  ] as ContentLineNote[];
  const linked = decorateReaderLineWithBookNoteLinks(line, 4, databaseNotes);
  assert.match(linked, /href="otzaria:\/\/book-note\?line=4&note=0"/u);
  assert.equal(
    resolveReaderBookNotePreview('otzaria://book-note?line=4&note=0', 4, line, databaseNotes),
    'גוף הערה עם ציטוט',
  );
});
