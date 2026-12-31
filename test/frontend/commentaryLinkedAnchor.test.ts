import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCommentaryLinkedAnchorHtml,
  buildCommentaryLinkedAnchorSpan,
  commentaryLinkedAnchorNoteSpan,
  commentaryLinkedAnchorStoredSpan,
  wrapCommentaryLinkedAnchorHtml,
} from '../../src/utils/commentaryLinkedAnchor';

const OPEN = '<span class="link-anchor-range" style="color:var(--c-primary)">';
const CLOSE = '</span>';

test('buildCommentaryLinkedAnchorSpan accepts a valid visible range', () => {
  assert.deepEqual(buildCommentaryLinkedAnchorSpan({ linkedAnchorStart: 2, linkedAnchorEnd: 7 }), { start: 2, end: 7 });
  assert.deepEqual(buildCommentaryLinkedAnchorSpan({ linkedAnchorStart: 0, linkedAnchorEnd: 1 }), { start: 0, end: 1 });
});

test('buildCommentaryLinkedAnchorSpan coerces numeric strings from API payloads', () => {
  assert.deepEqual(
    buildCommentaryLinkedAnchorSpan({ linkedAnchorStart: '2', linkedAnchorEnd: '7' }),
    { start: 2, end: 7 },
  );
});

test('buildCommentaryLinkedAnchorSpan rejects point anchors and damaged values', () => {
  assert.equal(buildCommentaryLinkedAnchorSpan({}), null);
  assert.equal(buildCommentaryLinkedAnchorSpan({ linkedAnchorStart: 2 }), null);
  assert.equal(buildCommentaryLinkedAnchorSpan({ linkedAnchorStart: null, linkedAnchorEnd: 7 }), null);
  assert.equal(buildCommentaryLinkedAnchorSpan({ linkedAnchorStart: 2, linkedAnchorEnd: null }), null);
  assert.equal(buildCommentaryLinkedAnchorSpan({ linkedAnchorStart: 2, linkedAnchorEnd: 2 }), null);
  assert.equal(buildCommentaryLinkedAnchorSpan({ linkedAnchorStart: 7, linkedAnchorEnd: 2 }), null);
  assert.equal(buildCommentaryLinkedAnchorSpan({ linkedAnchorStart: -1, linkedAnchorEnd: 4 }), null);
  assert.equal(buildCommentaryLinkedAnchorSpan({ linkedAnchorStart: 1.5, linkedAnchorEnd: 4 }), null);
  assert.equal(buildCommentaryLinkedAnchorSpan({ linkedAnchorStart: 'א', linkedAnchorEnd: 4 }), null);
});

test('commentaryLinkedAnchorStoredSpan is identity without notes', () => {
  assert.deepEqual(commentaryLinkedAnchorStoredSpan({ start: 3, end: 9 }, []), { start: 3, end: 9 });
});

test('commentaryLinkedAnchorStoredSpan shifts by inline note bodies (measurement with bodies woven in)', () => {
  // שורה שמורה: "אאא בבב"; גוף הערה "XXXX" ב-charPos 4 — מרחב המדידה:
  // א0 א1 א2 ' '3 X4 X5 X6 X7 ב8 ב9 ב10.
  const notes = [{ charPos: 4, body: 'XXXX' }];
  // ציטוט אחרי גוף ההערה במרחב המדידה [8,11) = "בבב" — חוזר לשורה השמורה [4,7).
  assert.deepEqual(commentaryLinkedAnchorStoredSpan({ start: 8, end: 11 }, notes), { start: 4, end: 7 });
  // ציטוט לפני גוף ההערה אינו זז.
  assert.deepEqual(commentaryLinkedAnchorStoredSpan({ start: 0, end: 3 }, notes), { start: 0, end: 3 });
});

test('commentaryLinkedAnchorStoredSpan returns null for a citation that lives only inside a note body', () => {
  const notes = [{ charPos: 4, body: 'XXXX' }];
  assert.equal(commentaryLinkedAnchorStoredSpan({ start: 5, end: 7 }, notes), null);
});

test('commentaryLinkedAnchorStoredSpan rejects invalid charPos data like the shared projection', () => {
  assert.equal(commentaryLinkedAnchorStoredSpan({ start: 0, end: 3 }, [{ charPos: -1, body: 'x' }]), null);
});

test('commentaryLinkedAnchorNoteSpan projects the citation part inside the note body', () => {
  const notes = [{ charPos: 4, body: 'XXXX' }];
  // הציטוט [5,8) שוכן בתוך גוף ההערה [4,8) — מוקרן ל-[1,4) של גוף ההערה.
  assert.deepEqual(commentaryLinkedAnchorNoteSpan({ start: 5, end: 8 }, notes, 0), { start: 1, end: 4 });
  // ציטוט שאינו נוגע בגוף ההערה — null.
  assert.equal(commentaryLinkedAnchorNoteSpan({ start: 0, end: 3 }, notes, 0), null);
  assert.equal(commentaryLinkedAnchorNoteSpan({ start: 8, end: 11 }, notes, 0), null);
  assert.equal(commentaryLinkedAnchorNoteSpan({ start: 5, end: 8 }, notes, 3), null);
  assert.equal(commentaryLinkedAnchorNoteSpan({ start: 5, end: 8 }, [], 0), null);
});

test('wrapCommentaryLinkedAnchorHtml wraps plain text by visible offsets', () => {
  // א0 א1 א2 ' '3 ב4 ב5 ב6 — הטווח [4,7) = "בבב".
  assert.equal(wrapCommentaryLinkedAnchorHtml('אאא בבב', 4, 7), `אאא ${OPEN}בבב${CLOSE}`);
});

test('wrapCommentaryLinkedAnchorHtml skips HTML tags when counting visible characters', () => {
  const html = 'אא<b>בב</b>גג';
  // א0 א1 ב2 ב3 ג4 ג5 — הטווח [2,4) נופל בתוך <b>.
  assert.equal(wrapCommentaryLinkedAnchorHtml(html, 2, 4), `אא<b>${OPEN}בב${CLOSE}</b>גג`);
  // הטווח [1,5) חוצה את התגית המאוזנת — היא נשארת בתוך העטיפה.
  assert.equal(wrapCommentaryLinkedAnchorHtml(html, 1, 5), `א${OPEN}א<b>בב</b>ג${CLOSE}ג`);
});

test('wrapCommentaryLinkedAnchorHtml counts an entity as one visible character', () => {
  // א0 &(entity)=1 ב2 — הטווח [1,2) עוטף את ה-entity.
  assert.equal(wrapCommentaryLinkedAnchorHtml('א&amp;ב', 1, 2), `א${OPEN}&amp;${CLOSE}ב`);
});

test('wrapCommentaryLinkedAnchorHtml keeps nesting valid around unbalanced tags', () => {
  // הטווח [3,6) = שלוש ה-ב האחרונות (הב הראשון ב-visible 2 נשאר בחוץ);
  // העטיפה נסגרת לפני ה-</b> שנסגר אחרי הטווח — קינון תקין.
  assert.equal(
    wrapCommentaryLinkedAnchorHtml('אא<b>בבבב</b>גג', 3, 6),
    `אא<b>ב${OPEN}בבב${CLOSE}</b>גג`,
  );
});

test('wrapCommentaryLinkedAnchorHtml clamps a range that runs past the end of the line', () => {
  assert.equal(wrapCommentaryLinkedAnchorHtml('אא', 1, 5), `א${OPEN}א${CLOSE}`);
  assert.equal(wrapCommentaryLinkedAnchorHtml('אא', 0, 2), `${OPEN}אא${CLOSE}`);
});

test('wrapCommentaryLinkedAnchorHtml leaves damaged or empty ranges untouched', () => {
  assert.equal(wrapCommentaryLinkedAnchorHtml('אאא', 2, 2), 'אאא');
  assert.equal(wrapCommentaryLinkedAnchorHtml('אאא', 5, 2), 'אאא');
  assert.equal(wrapCommentaryLinkedAnchorHtml('אאא', -1, 2), 'אאא');
  assert.equal(wrapCommentaryLinkedAnchorHtml('', 0, 2), '');
});

test('applyCommentaryLinkedAnchorHtml projects through note bodies and wraps the stored part', () => {
  const notes = [{ charPos: 4, body: 'XXXX' }];
  // ציטוט אחרי גוף ההערה במרחב המדידה — נעטף על השורה השמורה במקום הנכון.
  assert.equal(
    applyCommentaryLinkedAnchorHtml('אאא בבב', { start: 8, end: 11 }, notes),
    `אאא ${OPEN}בבב${CLOSE}`,
  );
  // ציטוט לפני גוף ההערה — נעטף ישירות.
  assert.equal(
    applyCommentaryLinkedAnchorHtml('אאא בבב', { start: 0, end: 3 }, notes),
    `${OPEN}אאא${CLOSE} בבב`,
  );
});

test('applyCommentaryLinkedAnchorHtml leaves the line untouched without a usable stored part', () => {
  const notes = [{ charPos: 4, body: 'XXXX' }];
  // ציטוט שכולו בתוך גוף ההערה — אין חלק בשורה השמורה.
  assert.equal(applyCommentaryLinkedAnchorHtml('אאא בבב', { start: 5, end: 7 }, notes), 'אאא בבב');
  assert.equal(applyCommentaryLinkedAnchorHtml('אאא בבב', null, notes), 'אאא בבב');
  assert.equal(applyCommentaryLinkedAnchorHtml('', { start: 0, end: 3 }, []), '');
});

test('applyCommentaryLinkedAnchorHtml wraps correctly when the line has no notes at all', () => {
  assert.equal(
    applyCommentaryLinkedAnchorHtml('אאא בבב', { start: 4, end: 7 }, []),
    `אאא ${OPEN}בבב${CLOSE}`,
  );
});
