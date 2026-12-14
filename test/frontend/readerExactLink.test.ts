import test from 'node:test';
import assert from 'node:assert/strict';

import { buildDisplayText, mapGraphemeOffsetsToDisplay, splitGraphemes } from '../../src/utils/graphemeHighlight';
import { computeReaderExactLinkRange } from '../../src/utils/readerExactLink';
import type { TextOpts } from '../../src/utils/text';

const SHOWN: TextOpts = { nikud: true, teamim: true, punctuation: true, holyName: 'יהוה' };
const NO_NIKUD: TextOpts = { ...SHOWN, nikud: false };
const NO_PUNCT: TextOpts = { ...SHOWN, punctuation: false };
const HOLY_HASHem: TextOpts = { ...SHOWN, holyName: 'השם' };

const BERESHIT_HTML = 'בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ';

/** מיקום מחרוזת בטקסט התצוגה ביחידות grapheme — מדמה את מדידת ה-DOM בזמן הלכידה. */
function displayOffsetOf(displayText: string, needle: string): number {
  const clusters = splitGraphemes(displayText);
  const needleClusters = splitGraphemes(needle);
  for (let i = 0; i + needleClusters.length <= clusters.length; i++) {
    let match = true;
    for (let k = 0; k < needleClusters.length; k++) {
      if (clusters[i + k] !== needleClusters[k]) { match = false; break; }
    }
    if (match) return i;
  }
  return -1;
}

test('single-line selection maps back to identical source offsets when everything is shown', () => {
  const needle = 'בָּרָא';
  const { text } = buildDisplayText(BERESHIT_HTML, SHOWN);
  const start = displayOffsetOf(text, needle);
  assert.ok(start >= 0);
  const range = computeReaderExactLinkRange({
    startLine: 1,
    endLine: 1,
    sanitizedStartHtml: BERESHIT_HTML,
    selectedText: needle,
    displayStartHint: start,
    displayEndHint: start + splitGraphemes(needle).length,
    opts: SHOWN,
  });
  assert.deepEqual(range, { startLine: 0, endLine: 0, startOffset: start, endOffset: start + splitGraphemes(needle).length });
});

test('selection in stripped display text maps to nikud-bearing source offsets', () => {
  const needle = 'ברא';
  const { text } = buildDisplayText(BERESHIT_HTML, NO_NIKUD);
  const start = displayOffsetOf(text, needle);
  assert.ok(start >= 0);
  const range = computeReaderExactLinkRange({
    startLine: 1,
    endLine: 1,
    sanitizedStartHtml: BERESHIT_HTML,
    selectedText: needle,
    displayStartHint: start,
    displayEndHint: start + splitGraphemes(needle).length,
    opts: NO_NIKUD,
  });
  assert.ok(range);
  assert.deepEqual({ startLine: range.startLine, endLine: range.endLine }, { startLine: 0, endLine: 0 });
  // The source offsets reproduce exactly the selected display substring through the forward mapping.
  const mapped = mapGraphemeOffsetsToDisplay(BERESHIT_HTML, range.startOffset, range.endOffset, NO_NIKUD);
  assert.deepEqual(mapped, { start, end: start + splitGraphemes(needle).length });
});

test('mid-word selection maps precisely on both boundaries', () => {
  const needle = 'שמים';
  const { text } = buildDisplayText(BERESHIT_HTML, NO_NIKUD);
  const start = displayOffsetOf(text, needle);
  assert.ok(start >= 0);
  const range = computeReaderExactLinkRange({
    startLine: 1,
    endLine: 1,
    sanitizedStartHtml: BERESHIT_HTML,
    selectedText: needle,
    displayStartHint: start,
    displayEndHint: start + splitGraphemes(needle).length,
    opts: NO_NIKUD,
  });
  assert.ok(range);
  const mapped = mapGraphemeOffsetsToDisplay(BERESHIT_HTML, range.startOffset, range.endOffset, NO_NIKUD);
  assert.deepEqual(mapped, { start, end: start + splitGraphemes(needle).length });
});

test('multi-line selection produces a spanning native range', () => {
  const lineA = 'בְּרֵאשִׁית בָּרָא אֱלֹהִים';
  const lineB = 'אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ';
  const { text: textA } = buildDisplayText(lineA, SHOWN);
  const { text: textB } = buildDisplayText(lineB, SHOWN);
  const startHint = displayOffsetOf(textA, 'בָּרָא');
  assert.ok(startHint >= 0);
  const firstPart = splitGraphemes(textA).slice(startHint).join('');
  const endHint = displayOffsetOf(textB, 'הַשָּׁמַיִם');
  assert.ok(endHint >= 0);
  const lastPart = splitGraphemes(textB).slice(0, endHint).join('');
  const selected = firstPart + lastPart;
  const range = computeReaderExactLinkRange({
    startLine: 5,
    endLine: 6,
    sanitizedStartHtml: lineA,
    sanitizedEndHtml: lineB,
    selectedText: selected,
    displayStartHint: startHint,
    displayEndHint: endHint,
    opts: SHOWN,
  });
  assert.ok(range);
  assert.deepEqual({ startLine: range.startLine, endLine: range.endLine }, { startLine: 4, endLine: 5 });
  assert.equal(range.startOffset, startHint);
  assert.equal(range.endOffset, endHint);
});

test('selection that cuts through a replaced holy name expands to the whole source name', () => {
  const line = 'בְּרֵאשִׁית בָּרָא יְהוָה אֵת';
  const { text } = buildDisplayText(line, HOLY_HASHem);
  const start = displayOffsetOf(text, 'השם');
  assert.ok(start >= 0);
  const range = computeReaderExactLinkRange({
    startLine: 2,
    endLine: 2,
    sanitizedStartHtml: line,
    selectedText: 'השם',
    displayStartHint: start,
    displayEndHint: start + splitGraphemes('השם').length,
    opts: HOLY_HASHem,
  });
  assert.ok(range);
  const sourceClusters = splitGraphemes(line);
  const holyStart = sourceClusters.findIndex((c) => c.startsWith('י') && c.includes('ְ'));
  assert.equal(range.startOffset, holyStart);
  assert.equal(range.endOffset, holyStart + 4); // יְהוָה spans four source clusters
});

test('hidden punctuation clusters are skipped by the exact range', () => {
  const line = 'אמר, ויאמר';
  const { text, count } = buildDisplayText(line, NO_PUNCT);
  assert.equal(text, 'אמר ויאמר');
  const start = displayOffsetOf(text, 'ויאמר');
  assert.equal(start, 4);
  const range = computeReaderExactLinkRange({
    startLine: 1,
    endLine: 1,
    sanitizedStartHtml: line,
    selectedText: 'ויאמר',
    displayStartHint: start,
    displayEndHint: count,
    opts: NO_PUNCT,
  });
  assert.ok(range);
  // Source: א מ ר , ␣ ו י א מ ר → ויאמר starts at source offset 5 (the comma is skipped).
  assert.deepEqual({ startOffset: range.startOffset, endOffset: range.endOffset }, { startOffset: 5, endOffset: 10 });
});

test('trailing whitespace in the selection boundaries does not break the mapping', () => {
  const { text } = buildDisplayText(BERESHIT_HTML, SHOWN);
  const start = displayOffsetOf(text, 'בָּרָא');
  assert.ok(start >= 0);
  const range = computeReaderExactLinkRange({
    startLine: 1,
    endLine: 1,
    sanitizedStartHtml: BERESHIT_HTML,
    selectedText: 'בָּרָא',
    displayStartHint: start,
    displayEndHint: start + splitGraphemes('בָּרָא ').length, // boundary one cluster past the word (the space)
    opts: SHOWN,
  });
  assert.ok(range);
  assert.equal(range.startOffset, start);
});

test('fails closed on mismatched selection text, missing hints or empty input', () => {
  const base = {
    startLine: 1,
    endLine: 1,
    sanitizedStartHtml: BERESHIT_HTML,
    selectedText: 'בָּרָא',
    displayStartHint: 7,
    displayEndHint: 10,
    opts: SHOWN,
  };
  // Selected text does not match what the hints describe.
  assert.equal(computeReaderExactLinkRange({ ...base, selectedText: 'שמים' }), null);
  // Missing or out-of-range hints.
  assert.equal(computeReaderExactLinkRange({ ...base, displayStartHint: null }), null);
  assert.equal(computeReaderExactLinkRange({ ...base, displayEndHint: null }), null);
  assert.equal(computeReaderExactLinkRange({ ...base, displayStartHint: -1 }), null);
  assert.equal(computeReaderExactLinkRange({ ...base, displayEndHint: 9999 }), null);
  assert.equal(computeReaderExactLinkRange({ ...base, displayStartHint: 9999 }), null);
  // Empty selection or empty source.
  assert.equal(computeReaderExactLinkRange({ ...base, selectedText: '  ' }), null);
  assert.equal(computeReaderExactLinkRange({ ...base, sanitizedStartHtml: '' }), null);
  // Invalid line numbers.
  assert.equal(computeReaderExactLinkRange({ ...base, startLine: 0 }), null);
  assert.equal(computeReaderExactLinkRange({ ...base, endLine: 0 }), null);
  // Multi-line without an end line source fails closed.
  assert.equal(
    computeReaderExactLinkRange({
      ...base,
      endLine: 2,
      sanitizedEndHtml: undefined,
      selectedText: 'בָּרָא',
    }),
    null,
  );
});
