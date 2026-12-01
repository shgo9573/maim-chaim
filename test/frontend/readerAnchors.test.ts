import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decorateReaderLineWithAnchors,
  mergeReaderAnchorLinks,
  parseReaderAnchorHref,
  projectReaderAnchorSpans,
  resolveReaderAnchorBook,
  resolveReaderAnchorLink,
  type ReaderAnchorLink,
} from '../../src/utils/readerAnchors';
import { sanitizeReaderHref } from '../../src/utils/readerLinks';

function anchor(overrides: Partial<ReaderAnchorLink> = {}): ReaderAnchorLink {
  return {
    lineIndex: 1,
    linkId: 10,
    anchorSide: 0,
    targetBookId: 20,
    targetBookTitle: 'רש"י על בראשית',
    targetLine: 7,
    targetReference: 'רש"י על בראשית, פרק א, א',
    connectionType: 'COMMENTARY',
    anchorStart: 2,
    anchorLabel: 'א',
    anchorSpans: [{ start: 2, label: 'א' }],
    ...overrides,
  };
}

test('parses native anchor URLs and rejects malformed or unsafe targets', () => {
  assert.deepEqual(parseReaderAnchorHref('otzaria://anchor?ref=0_2'), { line: 0, index: 2, range: false });
  assert.deepEqual(parseReaderAnchorHref('otzaria://anchor?ref=4_1&range=1'), { line: 4, index: 1, range: true });
  for (const href of [
    'otzaria://anchor?ref=-1_0',
    'otzaria://anchor?ref=0_9007199254740992',
    'otzaria://user@anchor?ref=0_0',
    'otzaria://anchor:80?ref=0_0',
    'otzaria://anchor/path?ref=0_0',
    'otzaria://anchor?ref=0_0&range=2',
    'otzaria://anchor?ref=0_0&other=1',
    'otzaria://open/book/20?ref=0_0',
  ]) assert.equal(parseReaderAnchorHref(href), null);
  assert.equal(sanitizeReaderHref('otzaria://anchor?ref=0_0'), 'otzaria://anchor?ref=0_0');
  assert.equal(sanitizeReaderHref('javascript:alert(1)'), null);
});

test('resolves an anchor by the same per-line index used when markers are rendered', () => {
  const links = [anchor({ linkId: 10 }), anchor({ linkId: 11, anchorStart: 8 })];
  assert.equal(resolveReaderAnchorLink('otzaria://anchor?ref=0_1', links)?.link.linkId, 11);
  assert.equal(resolveReaderAnchorLink('otzaria://anchor?ref=1_0', links), null);
  assert.equal(resolveReaderAnchorLink('otzaria://anchor?ref=0_2', links), null);
});

test('resolves only one exact target book ID and fails closed on missing or duplicate IDs', () => {
  const link = anchor();
  assert.equal(resolveReaderAnchorBook(link, [{ id: 20 }, { id: 21 }])?.id, 20);
  assert.equal(resolveReaderAnchorBook(link, [{ id: 21 }]), null);
  assert.equal(resolveReaderAnchorBook(link, [{ id: 20 }, { id: '20' }]), null);
});

test('merges overlapping range responses without duplicating opposite link sides', () => {
  const first = anchor({ linkId: 10, anchorStart: 12 });
  const refreshed = anchor({ linkId: 10, anchorStart: 12, anchorLabel: 'ב' });
  const inverse = anchor({ linkId: 10, anchorSide: 1, anchorStart: 2 });
  const otherLine = anchor({ linkId: 12, lineIndex: 2, anchorStart: 1 });
  const merged = mergeReaderAnchorLinks([first, inverse], [refreshed, otherLine]);
  assert.equal(merged.length, 3);
  assert.equal(merged.find((item) => item.anchorSide === 0 && item.lineIndex === 1)?.anchorLabel, 'ב');
  assert.deepEqual(merged.map((item) => item.lineIndex), [1, 1, 2]);
});

test('projects anchor spans around inline database note bodies', () => {
  const notes = [{ charPos: 3, body: '<b>abcd</b>' }];
  assert.deepEqual(
    projectReaderAnchorSpans([
      { start: 1, label: 'א' },
      { start: 5, label: 'ב' },
      { start: 8, label: 'ג' },
      { start: 2, end: 9, label: 'ד' },
    ], notes),
    [
      { start: 1, label: 'א' },
      { start: 4, label: 'ג' },
      { start: 2, end: 5, label: 'ד' },
    ],
  );
  assert.deepEqual(projectReaderAnchorSpans([{ start: 1 }], [{ charPos: -1, body: 'x' }]), []);
});

test('injects point and range anchors using visible offsets across tags and entities', () => {
  const html = '<b>אב</b>&amp;גד';
  const output = decorateReaderLineWithAnchors(html, 0, [
    anchor({ anchorStart: 2, anchorLabel: 'א', anchorSpans: [{ start: 2, label: 'א' }] }),
    anchor({ linkId: 11, anchorStart: 3, anchorEnd: 5, anchorSpans: [{ start: 3, end: 5 }] }),
  ]);
  assert.match(output, /otzaria:\/\/anchor\?ref=0_0/);
  assert.match(output, /otzaria:\/\/anchor\?ref=0_1&amp;range=1/);
  assert.match(output, /<b>אב<\/b>/);
  assert.match(output, /&amp;/);
});

test('splits overlapping range and point anchors without nested links', () => {
  const output = decorateReaderLineWithAnchors('אבגד', 0, [
    anchor({ linkId: 10, anchorStart: 0, anchorEnd: 4, anchorSpans: [{ start: 0, end: 4 }] }),
    anchor({ linkId: 11, anchorStart: 2, anchorLabel: 'ב', anchorSpans: [{ start: 2, label: 'ב' }] }),
  ]);
  assert.equal((output.match(/class="reader-anchor-range/gu) ?? []).length, 2);
  assert.match(output, /href="otzaria:\/\/anchor\?ref=0_1"/);
  assert.equal((output.match(/<a\b/gu) ?? []).length, 3);
  assert.equal((output.match(/<\/a>/gu) ?? []).length, 3);
});

test('keeps existing anchors intact and skips linker ranges in heading lines', () => {
  const existing = '<a href="book://ברכות">אבגד</a> ה';
  const output = decorateReaderLineWithAnchors(existing, 0, [anchor({ anchorStart: 2, anchorLabel: 'א' })]);
  assert.equal((output.match(/<a\b/gu) ?? []).length, 1);
  const heading = decorateReaderLineWithAnchors('<h2>אבגד</h2>', 0, [
    anchor({ connectionType: 'LINKER', anchorStart: 0, anchorEnd: 2, anchorSpans: [{ start: 0, end: 2 }] }),
  ]);
  assert.equal(heading, '<h2>אבגד</h2>');
});

test('does not invent point letters when both the stored label and reference ordinal are absent', () => {
  const output = decorateReaderLineWithAnchors('שלום עולם', 0, [
    anchor({ anchorLabel: '', targetReference: 'רש"י על בראשית', anchorSpans: [{ start: 2, label: '' }] }),
  ]);
  assert.equal(output, 'שלום עולם');
});