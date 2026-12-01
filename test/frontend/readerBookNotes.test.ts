import assert from 'node:assert/strict';
import test from 'node:test';
import type { ContentLineNote } from '../../src/types';
import {
  decorateReaderLineWithBookNoteLinks,
  extractReaderInlineBookNotes,
  resolveReaderBookNotePreview,
} from '../../src/utils/readerBookNotes';

function dbNote(body: string, hasMarker = true): ContentLineNote {
  return { noteIndex: 0, charPos: 0, hasMarker, body };
}

test('decorates inline footnote markers and resolves their zero-based preview index', () => {
  const html = '<sup class="footnote-marker">1</sup><i class="footnote">גוף הערה</i>';
  const decorated = decorateReaderLineWithBookNoteLinks(html, 4);

  assert.match(decorated, /href="otzaria:\/\/book-note\?line=4&note=0"/u);
  assert.match(decorated, /<sup class="footnote-marker">1<\/sup>/u);
  assert.deepEqual(extractReaderInlineBookNotes(html), ['גוף הערה']);
  assert.equal(
    resolveReaderBookNotePreview('otzaria://book-note?line=4&note=0', 4, html),
    'גוף הערה',
  );
});

test('numbers database-backed notes after inline notes and resolves the matching body', () => {
  const html = [
    '<sup class="footnote-marker">1</sup><i class="footnote">הערה inline</i>',
    '<sup class="footnote-marker">2</sup>',
  ].join(' ');
  const notes = [dbNote('<b>הערה מהמסד</b>')];
  const decorated = decorateReaderLineWithBookNoteLinks(html, 8, notes);

  assert.match(decorated, /href="otzaria:\/\/book-note\?line=8&note=0"/u);
  assert.match(decorated, /href="otzaria:\/\/book-note\?line=8&note=1"/u);
  assert.equal(
    resolveReaderBookNotePreview('otzaria://book-note?line=8&note=1', 8, html, notes),
    '<b>הערה מהמסד</b>',
  );
});

test('does not create nested anchors around markers that already belong to a link', () => {
  const html = '<a href="book://ברכות"><sup class="footnote-marker">1</sup><i class="footnote">הערה</i></a>';
  assert.equal(decorateReaderLineWithBookNoteLinks(html, 2), html);
});

test('fails closed when database marker counts do not match or the requested note is absent', () => {
  const html = '<sup class="footnote-marker">1</sup> <sup class="footnote-marker">2</sup>';
  const notes = [dbNote('הערה יחידה')];
  const decorated = decorateReaderLineWithBookNoteLinks(html, 3, notes);

  assert.equal(decorated, html);
  assert.equal(resolveReaderBookNotePreview('otzaria://book-note?line=3&note=1', 3, html, notes), null);
});

test('rejects a preview URL for a different source line or malformed note index', () => {
  const html = '<sup class="footnote-marker">1</sup><i class="footnote">הערה</i>';
  assert.equal(resolveReaderBookNotePreview('otzaria://book-note?line=5&note=0', 4, html), null);
  assert.equal(resolveReaderBookNotePreview('otzaria://book-note?line=4&note=9', 4, html), null);
  assert.equal(resolveReaderBookNotePreview('otzaria://book-note?line=-1&note=0', 4, html), null);
});
