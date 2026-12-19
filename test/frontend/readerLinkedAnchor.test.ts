import test from 'node:test';
import assert from 'node:assert/strict';

import { buildLinkedAnchorHighlight, visibleRangeToGraphemeRange } from '../../src/utils/readerLinkedAnchor';
import { buildDisplayText, mapGraphemeOffsetsToDisplay, splitGraphemes } from '../../src/utils/graphemeHighlight';
import type { TextOpts } from '../../src/utils/text';

// הצינור המלא בדפדפן: sanitize(linkedNotesHtml) → visibleRangeToGraphemeRange →
// mapGraphemeOffsetsToDisplay → highlightGraphemeRangeInHtml (העטיפה ב-mark נבדקת
// בדפדפן אמיתי, כי היא תלוית-DOM). כאן נבדקים החלקים הטהורים, ובכללם שהטווח
// הממופה פוגע בדיוק במובאה המצוטטת בטקסט התצוגה (buildDisplayText).

const SHOWN: TextOpts = { nikud: true, teamim: true, punctuation: true, holyName: 'יהוה' };
const NO_NIKUD: TextOpts = { ...SHOWN, nikud: false };

/** חיתוך טקסט התצוגה לפי יחידות-תצוגה (grapheme), לא לפי יחידות UTF-16 של String.slice. */
const displaySlice = (text: string, start: number, end: number) =>
  splitGraphemes(text).slice(start, end).join('');

test('buildLinkedAnchorHighlight: valid range on the linked side yields the highlight fragment', () => {
  assert.deepEqual(
    buildLinkedAnchorHighlight({ linkedAnchorStart: 20, linkedAnchorEnd: 25 }, 7),
    { line: 7, start: 20, end: 25 },
  );
});

test('buildLinkedAnchorHighlight: accepts numeric strings as stored by some db drivers', () => {
  assert.deepEqual(
    buildLinkedAnchorHighlight({ linkedAnchorStart: '2', linkedAnchorEnd: '9' }, 1),
    { line: 1, start: 2, end: 9 },
  );
});

test('buildLinkedAnchorHighlight: point anchor (no end) highlights nothing, like wrapVisibleRange in the source', () => {
  assert.equal(buildLinkedAnchorHighlight({ linkedAnchorStart: 7 }, 3), null);
  assert.equal(buildLinkedAnchorHighlight({ linkedAnchorStart: 7, linkedAnchorEnd: null }, 3), null);
});

test('buildLinkedAnchorHighlight: broken values fall back to select-line only', () => {
  assert.equal(buildLinkedAnchorHighlight({ linkedAnchorStart: -1, linkedAnchorEnd: 5 }, 1), null);
  assert.equal(buildLinkedAnchorHighlight({ linkedAnchorStart: 5, linkedAnchorEnd: 5 }, 1), null);
  assert.equal(buildLinkedAnchorHighlight({ linkedAnchorStart: 9, linkedAnchorEnd: 2 }, 1), null);
  assert.equal(buildLinkedAnchorHighlight({ linkedAnchorStart: '7.5', linkedAnchorEnd: 9 }, 1), null);
  assert.equal(buildLinkedAnchorHighlight({ linkedAnchorStart: Number.NaN, linkedAnchorEnd: 9 }, 1), null);
  assert.equal(buildLinkedAnchorHighlight({ linkedAnchorStart: 0, linkedAnchorEnd: 4 }, 0), null);
  assert.equal(buildLinkedAnchorHighlight({ linkedAnchorStart: 0, linkedAnchorEnd: 4 }, Number.NaN), null);
});

test('buildLinkedAnchorHighlight: offset 0 with positive end is a valid range', () => {
  assert.deepEqual(buildLinkedAnchorHighlight({ linkedAnchorStart: 0, linkedAnchorEnd: 4 }, 12), {
    line: 12,
    start: 0,
    end: 4,
  });
});

test('visibleRangeToGraphemeRange: plain text keeps a 1:1 identity mapping', () => {
  // עברית RTL: ההיסטים הם לוגיים (מתחילת המחרוזת), לא חזותיים — כמו במקור.
  assert.deepEqual(visibleRangeToGraphemeRange('שלום עליכם', 0, 4), { start: 0, end: 4 });
  assert.deepEqual(visibleRangeToGraphemeRange('שלום עליכם', 2, 5), { start: 2, end: 5 });
  assert.deepEqual(visibleRangeToGraphemeRange('שלום עליכם', 5, 10), { start: 5, end: 10 });
});

test('visibleRangeToGraphemeRange: offset 0 start and exclusive end cover the whole line', () => {
  assert.deepEqual(visibleRangeToGraphemeRange('בראשית ברא', 0, 10), { start: 0, end: 10 });
  assert.deepEqual(visibleRangeToGraphemeRange('בראשית ברא', 0, 11), { start: 0, end: 10 });
});

test('visibleRangeToGraphemeRange: HTML tags are not counted on either side', () => {
  assert.deepEqual(visibleRangeToGraphemeRange('א<b>מר</b> צדיק', 0, 6), { start: 0, end: 6 });
  // התג יושב בין התווים הגלויים 3–4; הטווח חוצה אותו וממשיך במקטע הטקסט הבא.
  assert.deepEqual(visibleRangeToGraphemeRange('א<b>מר</b> צדיק', 3, 7), { start: 3, end: 7 });
});

test('visibleRangeToGraphemeRange: decoded entity counts as exactly one visible char', () => {
  // הקומפוננטה מעבירה את ה-HTML לאחר sanitize (entity מפוענח), ולכן &quot;
  // מגיע לכאן כ-" — תו גלוי אחד במוסכמת link_anchor וגם grapheme אחד.
  assert.deepEqual(visibleRangeToGraphemeRange('<i>"אמר</i> רבי', 0, 5), { start: 0, end: 5 });
  assert.deepEqual(visibleRangeToGraphemeRange('<i>"אמר</i> רבי', 1, 4), { start: 1, end: 4 });
});

test('visibleRangeToGraphemeRange: nikud cluster counts as several visible chars but one grapheme', () => {
  // אַ = אלף + חטף-פתח (2 יחידות UTF-16 גלויות, grapheme אחד), ואז ב.
  assert.deepEqual(visibleRangeToGraphemeRange('אַב', 0, 1), { start: 0, end: 1 });
  // תחילה בתוך ה-cluster אינה יכולה לפצל אותו — כוללת אותו מתחילתו.
  assert.deepEqual(visibleRangeToGraphemeRange('אַב', 1, 3), { start: 0, end: 2 });
  // סיום בלעדי בתוך ה-cluster כולל את ה-cluster כולו.
  assert.deepEqual(visibleRangeToGraphemeRange('אַב', 0, 2), { start: 0, end: 1 });
  assert.deepEqual(visibleRangeToGraphemeRange('אַב', 0, 3), { start: 0, end: 2 });
});

test('visibleRangeToGraphemeRange: teamim/dagesh cluster counts per UTF-16 unit like nikud', () => {
  // בְּ = ב + שוא + דגש (3 יחידות גלויות, grapheme אחד); רֵ = 2 יחידות; א = 1.
  // [0,3) נופל בתוך בְּ → grapheme אחד; [3,6) = רֵ + א → graphemes 1–3.
  assert.deepEqual(visibleRangeToGraphemeRange('בְּרֵאשִׁית', 0, 3), { start: 0, end: 1 });
  assert.deepEqual(visibleRangeToGraphemeRange('בְּרֵאשִׁית', 3, 6), { start: 1, end: 3 });
});

test('visibleRangeToGraphemeRange: start beyond the line width returns null and end clamps to the line end', () => {
  assert.equal(visibleRangeToGraphemeRange('שלום', 4, 6), null);
  assert.equal(visibleRangeToGraphemeRange('שלום', 5, 8), null);
  assert.deepEqual(visibleRangeToGraphemeRange('שלום', 2, 99), { start: 2, end: 4 });
});

test('visibleRangeToGraphemeRange: broken input returns null without throwing', () => {
  assert.equal(visibleRangeToGraphemeRange('', 0, 2), null);
  assert.equal(visibleRangeToGraphemeRange('שלום', -1, 2), null);
  assert.equal(visibleRangeToGraphemeRange('שלום', 2, 2), null);
  assert.equal(visibleRangeToGraphemeRange('שלום', 3, 1), null);
  assert.equal(visibleRangeToGraphemeRange('שלום', Number.NaN, 2), null);
  assert.equal(visibleRangeToGraphemeRange('שלום', 1, Number.NaN), null);
});

test('end-to-end mapping: the converted range hits the exact quoted word on the target line', () => {
  // שורת רש"י אופיינית: המובאה המצוטטת «בְּרֵאשִׁית» באופסטים 0–11 במוסכמת link_anchor.
  const raw = '<b>בְּרֵאשִׁית</b> פֵּרֵשׁ רַבִּי יִצְחָק — הַתּוֹרָה שֶׁבִּכְתָב';
  const highlight = buildLinkedAnchorHighlight({ linkedAnchorStart: 0, linkedAnchorEnd: 11 }, 1);
  assert.ok(highlight);
  const graphemes = visibleRangeToGraphemeRange(raw, highlight.start, highlight.end);
  assert.deepEqual(graphemes, { start: 0, end: 6 });
  const mapped = mapGraphemeOffsetsToDisplay(raw, graphemes!.start, graphemes!.end, SHOWN);
  assert.deepEqual(mapped, { start: 0, end: 6 });
  const display = buildDisplayText(raw, SHOWN).text;
  assert.equal(displaySlice(display, mapped!.start, mapped!.end), 'בְּרֵאשִׁית');
});

test('end-to-end mapping: the quotation survives nikud removal in display settings', () => {
  const raw = 'פֵּרֵשׁ רַבִּי יִצְחָק — הַתּוֹרָה שֶׁבִּכְתָב מִתְחִלָּה';
  const highlight = buildLinkedAnchorHighlight({ linkedAnchorStart: 0, linkedAnchorEnd: 14 }, 1);
  assert.ok(highlight);
  const graphemes = visibleRangeToGraphemeRange(raw, highlight.start, highlight.end);
  assert.deepEqual(graphemes, { start: 0, end: 7 });
  const mapped = mapGraphemeOffsetsToDisplay(raw, graphemes!.start, graphemes!.end, NO_NIKUD);
  assert.deepEqual(mapped, { start: 0, end: 7 });
  const display = buildDisplayText(raw, NO_NIKUD).text;
  // «פֵּרֵשׁ רַבִּי» מוצג ללא ניקוד כ-«פרש רבי» — הציטוט כולו, בגבולות המיפוי.
  assert.equal(displaySlice(display, mapped!.start, mapped!.end), 'פרש רבי');
});

test('end-to-end mapping: decoded quotes inside the quotation stay one char on both sides', () => {
  const raw = 'אָמַר "רַבִּי" יִצְחָק — אין כאן ניקוד אחרי ה-entity';
  const highlight = buildLinkedAnchorHighlight({ linkedAnchorStart: 0, linkedAnchorEnd: 14 }, 2);
  assert.ok(highlight);
  const graphemes = visibleRangeToGraphemeRange(raw, highlight.start, highlight.end);
  assert.deepEqual(graphemes, { start: 0, end: 9 });
  const mapped = mapGraphemeOffsetsToDisplay(raw, graphemes!.start, graphemes!.end, SHOWN);
  assert.deepEqual(mapped, { start: 0, end: 9 });
  const display = buildDisplayText(raw, SHOWN).text;
  assert.equal(displaySlice(display, mapped!.start, mapped!.end), 'אָמַר "רַבִּי"');
  // ההמשך (יצחק) נשאר מחוץ לטווח המצוטט.
  assert.equal(displaySlice(display, mapped!.end, mapped!.end + 5), ' יִצְחָק');
});

test('end-to-end mapping: a mid-word quotation starts at the containing grapheme', () => {
  // הציטוט מתחיל באופסט 1 — בתוך ה-cluster של בְּ: אין פיצול cluster, הטווח
  // כולל אותו מתחילתו (כמו חוזה grapheme במקור).
  const raw = 'בְּרֵאשִׁית בָּרָא אֱלֹהִים';
  const highlight = buildLinkedAnchorHighlight({ linkedAnchorStart: 1, linkedAnchorEnd: 11 }, 4);
  assert.ok(highlight);
  const graphemes = visibleRangeToGraphemeRange(raw, highlight.start, highlight.end);
  assert.deepEqual(graphemes, { start: 0, end: 6 });
  const mapped = mapGraphemeOffsetsToDisplay(raw, graphemes!.start, graphemes!.end, SHOWN);
  assert.deepEqual(mapped, { start: 0, end: 6 });
  const display = buildDisplayText(raw, SHOWN).text;
  assert.equal(displaySlice(display, mapped!.start, mapped!.end), 'בְּרֵאשִׁית');
});
