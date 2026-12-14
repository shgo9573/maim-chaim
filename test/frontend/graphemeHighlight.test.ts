import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildDisplayText,
  lineGraphemeCount,
  locateDisplayOffsetsInSource,
  mapGraphemeOffsetsToDisplay,
  resolveLineGraphemeSlice,
  splitGraphemes,
} from '../../src/utils/graphemeHighlight';
import type { TextOpts } from '../../src/utils/text';

const SHOWN: TextOpts = { nikud: true, teamim: true, punctuation: true, holyName: 'יהוה' };
const NO_NIKUD: TextOpts = { ...SHOWN, nikud: false };
const NO_TEAMIM: TextOpts = { ...SHOWN, teamim: false };
const NO_PUNCT: TextOpts = { ...SHOWN, punctuation: false };
const HOLY_HASHem: TextOpts = { ...SHOWN, holyName: 'השם' };

const BERESHIT_RANGE_HTML = 'בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ';

test('splitGraphemes keeps nikud/teamim inside their base letter cluster', () => {
  assert.deepEqual(splitGraphemes('בְּרֵאשִׁית'), ['בְּ', 'רֵ', 'א', 'שִׁ', 'י', 'ת']);
  assert.deepEqual(splitGraphemes(''), []);
});

test('lineGraphemeCount counts clusters of text nodes only', () => {
  assert.equal(lineGraphemeCount('בְּרֵאשִׁית'), 6);
  assert.equal(lineGraphemeCount('א<b>מר</b>'), 3);
  assert.equal(lineGraphemeCount('<br/><span>  </span>'), 2);
  assert.equal(lineGraphemeCount(''), 0);
});

test('resolveLineGraphemeSlice: single-line range yields the exact offsets', () => {
  assert.deepEqual(
    resolveLineGraphemeSlice({ startLine: 0, endLine: 0, startOffset: 2, endOffset: 5 }, 0, 10),
    { start: 2, end: 5 },
  );
});

test('resolveLineGraphemeSlice: multi-line range spans start, middle and end lines', () => {
  const range = { startLine: 2, endLine: 4, startOffset: 3, endOffset: 5 };
  assert.deepEqual(resolveLineGraphemeSlice(range, 2, 8), { start: 3, end: 8 });
  assert.deepEqual(resolveLineGraphemeSlice(range, 3, 8), { start: 0, end: 8 });
  assert.deepEqual(resolveLineGraphemeSlice(range, 4, 6), { start: 0, end: 5 });
});

test('resolveLineGraphemeSlice rejects lines outside the range and degenerate input', () => {
  const range = { startLine: 2, endLine: 4, startOffset: 3, endOffset: 5 };
  assert.equal(resolveLineGraphemeSlice(range, 1, 8), null);
  assert.equal(resolveLineGraphemeSlice(range, 5, 8), null);
  assert.equal(resolveLineGraphemeSlice(range, 2, 0), null);
  assert.equal(resolveLineGraphemeSlice(range, 2, -3), null);
  // startOffset beyond the line length leaves nothing to highlight
  assert.equal(resolveLineGraphemeSlice({ startLine: 0, endLine: 0, startOffset: 12, endOffset: 15 }, 0, 10), null);
  // endOffset beyond the line length is clamped to the line end
  assert.deepEqual(
    resolveLineGraphemeSlice({ startLine: 0, endLine: 0, startOffset: 1, endOffset: 9 }, 0, 5),
    { start: 1, end: 5 },
  );
  assert.equal(
    resolveLineGraphemeSlice({ startLine: 4, endLine: 2, startOffset: 1, endOffset: 3 }, 3, 10),
    null,
  );
  assert.equal(
    resolveLineGraphemeSlice({ startLine: 0, endLine: 0, startOffset: 2, endOffset: 2 }, 0, 10),
    null,
  );
  assert.equal(
    resolveLineGraphemeSlice({ startLine: 0, endLine: 0, startOffset: -1, endOffset: 3 }, 0, 10),
    null,
  );
});

test('mapGraphemeOffsetsToDisplay is identity when display settings keep the source text', () => {
  assert.deepEqual(mapGraphemeOffsetsToDisplay('בְּרֵאשִׁית ברא', 0, 6, SHOWN), { start: 0, end: 6 });
  assert.deepEqual(mapGraphemeOffsetsToDisplay('בְּרֵאשִׁית ברא', 2, 5, SHOWN), { start: 2, end: 5 });
});

test('mapGraphemeOffsetsToDisplay keeps cluster boundaries across inline tags', () => {
  assert.deepEqual(mapGraphemeOffsetsToDisplay('א<b>מר</b>', 0, 3, SHOWN), { start: 0, end: 3 });
  assert.deepEqual(mapGraphemeOffsetsToDisplay('א<b>מר</b>', 1, 3, SHOWN), { start: 1, end: 3 });
});

test('mapGraphemeOffsetsToDisplay preserves boundaries when nikud/teamim are hidden', () => {
  // הסרת ניקוד וטעמים מסירה סימנים משלבים בתוך אותו מקטע grapheme — מספר המקטעים נשמר.
  assert.deepEqual(mapGraphemeOffsetsToDisplay('בְּרֵאשִׁית', 2, 5, NO_NIKUD), { start: 2, end: 5 });
  assert.deepEqual(mapGraphemeOffsetsToDisplay('בְּרֵאשִׁית', 0, 6, NO_TEAMIM), { start: 0, end: 6 });
});

test('mapGraphemeOffsetsToDisplay shifts boundaries when hidden punctuation is dropped', () => {
  // 'אמר, ויאמר' — מקטעי המקור: א מר , רווח ו י א מ ר (10); הפסיק נעלם בתצוגה.
  assert.deepEqual(mapGraphemeOffsetsToDisplay('אמר, ויאמר', 0, 3, NO_PUNCT), { start: 0, end: 3 });
  assert.deepEqual(mapGraphemeOffsetsToDisplay('אמר, ויאמר', 3, 5, NO_PUNCT), { start: 3, end: 4 });
  assert.deepEqual(mapGraphemeOffsetsToDisplay('אמר, ויאמר', 4, 10, NO_PUNCT), { start: 3, end: 9 });
  // בחירה שכולה פיסוק מוסתר נעלמת לגמרי — אין מה להדגיש.
  assert.equal(mapGraphemeOffsetsToDisplay('א.,', 1, 3, NO_PUNCT), null);
});

test('mapGraphemeOffsetsToDisplay maps holy-name replacements as a single unit', () => {
  // 'לְיהוה': מקטעי מקור — לְ(0) י(1) ה(2) ו(3) ה(4); 'השם' = 3 מקטעי תצוגה.
  assert.deepEqual(mapGraphemeOffsetsToDisplay('לְיהוה', 0, 1, HOLY_HASHem), { start: 0, end: 1 });
  assert.deepEqual(mapGraphemeOffsetsToDisplay('לְיהוה', 1, 5, HOLY_HASHem), { start: 1, end: 4 });
  // גבולות בתוך שם הקודש ממופים אל כל יחידת ההחלפה.
  assert.deepEqual(mapGraphemeOffsetsToDisplay('לְיהוה', 2, 3, HOLY_HASHem), { start: 1, end: 4 });
  // נוסח באורך זהה (4 מקטעים) שומר על מספר המקטעים.
  assert.deepEqual(mapGraphemeOffsetsToDisplay('לְיהוה', 1, 5, { ...SHOWN, holyName: 'יקוק' }), { start: 1, end: 5 });
});

test('mapGraphemeOffsetsToDisplay combines tags, punctuation and holy names consistently', () => {
  // מקור: 'א, ' + 'מר.' — מקטעים: א , רווח מ ר . (6); מוסתרים: פיסוק.
  assert.deepEqual(mapGraphemeOffsetsToDisplay('א, <b>מר.</b>', 0, 6, NO_PUNCT), { start: 0, end: 4 });
  assert.deepEqual(mapGraphemeOffsetsToDisplay('א, <b>מר.</b>', 1, 3, NO_PUNCT), { start: 1, end: 2 });
  // שם קודש החוצה תגיות בחלק טקסט אחד.
  assert.deepEqual(mapGraphemeOffsetsToDisplay('לְ<b>יהוה</b> אמר', 1, 5, HOLY_HASHem), { start: 1, end: 4 });
});

test('mapGraphemeOffsetsToDisplay fails closed on out-of-range or vanished selections', () => {
  assert.deepEqual(mapGraphemeOffsetsToDisplay('אמר', 1, 99, SHOWN), { start: 1, end: 3 });
  assert.equal(mapGraphemeOffsetsToDisplay('אמר', 3, 5, SHOWN), null);
  assert.equal(mapGraphemeOffsetsToDisplay('אמר', 0, 0, SHOWN), null);
  assert.equal(mapGraphemeOffsetsToDisplay('', 0, 1, SHOWN), null);
  assert.equal(mapGraphemeOffsetsToDisplay('<b></b>', 0, 1, SHOWN), null);
  assert.equal(mapGraphemeOffsetsToDisplay('אמר', -1, 2, SHOWN), null);
});

test('buildDisplayText mirrors the display transformations and its count matches the boundaries', () => {
  const shown = buildDisplayText('בְּרֵאשִׁית <b>בָּרָא</b>', SHOWN);
  assert.equal(shown.text, 'בְּרֵאשִׁית בָּרָא');
  assert.equal(shown.count, splitGraphemes(shown.text).length);
  const noNikud = buildDisplayText('בְּרֵאשִׁית בָּרָא', NO_NIKUD);
  assert.equal(noNikud.text, 'בראשית ברא');
  assert.equal(noNikud.count, 10);
  const noPunct = buildDisplayText('אמר, ויאמר', NO_PUNCT);
  assert.equal(noPunct.text, 'אמר ויאמר');
  assert.equal(noPunct.count, 9);
  const holy = buildDisplayText('וַיֹּאמֶר יְהוָה', HOLY_HASHem);
  assert.equal(holy.text, 'וַיֹּאמֶר השם');
});

test('locateDisplayOffsetsInSource is the exact inverse of mapGraphemeOffsetsToDisplay', () => {
  for (const opts of [SHOWN, NO_NIKUD, NO_TEAMIM, NO_PUNCT, HOLY_HASHem]) {
    const { count } = buildDisplayText(BERESHIT_RANGE_HTML, opts);
    // Sample all adjacent boundary pairs across the line.
    for (let start = 0; start < count; start += 3) {
      for (let end = start + 1; end <= Math.min(count, start + 6); end++) {
        const forward = mapGraphemeOffsetsToDisplay(BERESHIT_RANGE_HTML, start, end, opts);
        if (!forward) continue;
        const back = locateDisplayOffsetsInSource(BERESHIT_RANGE_HTML, forward.start, forward.end, opts);
        assert.deepEqual(back, { start, end }, `round-trip failed for opts=${JSON.stringify(opts)} src=[${start},${end})`);
      }
    }
  }
});

test('locateDisplayOffsetsInSource resolves display boundaries back to source offsets', () => {
  // With everything shown, display offsets equal source offsets.
  assert.deepEqual(locateDisplayOffsetsInSource(BERESHIT_RANGE_HTML, 0, 6, SHOWN), { start: 0, end: 6 });
  const noNikud = buildDisplayText(BERESHIT_RANGE_HTML, NO_NIKUD);
  const start = splitGraphemes(noNikud.text).length >= 10 ? 7 : 0;
  assert.deepEqual(locateDisplayOffsetsInSource(BERESHIT_RANGE_HTML, start, start + 3, NO_NIKUD), { start: 7, end: 10 });
});

test('locateDisplayOffsetsInSource expands boundaries that cut through a replaced holy name', () => {
  const line = 'וַיֹּאמֶר יְהוָה אֵת';
  const { text, count } = buildDisplayText(line, HOLY_HASHem);
  assert.equal(text, 'וַיֹּאמֶר השם אֵת');
  const holyDisplayStart = splitGraphemes(text).indexOf('ה');
  // Start inside the replacement name (mid-name) — the whole source name is covered.
  const back = locateDisplayOffsetsInSource(line, holyDisplayStart + 1, count, HOLY_HASHem);
  assert.ok(back);
  const clusters = splitGraphemes(line);
  const holySourceStart = clusters.findIndex((c) => c.startsWith('י') && c.includes('ְ'));
  assert.deepEqual(back, { start: holySourceStart, end: clusters.length });
});

test('locateDisplayOffsetsInSource fails closed on invalid or empty input', () => {
  assert.equal(locateDisplayOffsetsInSource('', 0, 2, SHOWN), null);
  assert.equal(locateDisplayOffsetsInSource(BERESHIT_RANGE_HTML, -1, 3, SHOWN), null);
  assert.equal(locateDisplayOffsetsInSource(BERESHIT_RANGE_HTML, 3, 3, SHOWN), null);
  assert.equal(locateDisplayOffsetsInSource(BERESHIT_RANGE_HTML, 5, 2, SHOWN), null);
  const { count } = buildDisplayText(BERESHIT_RANGE_HTML, SHOWN);
  assert.equal(locateDisplayOffsetsInSource(BERESHIT_RANGE_HTML, count, count + 1, SHOWN), null);
});
