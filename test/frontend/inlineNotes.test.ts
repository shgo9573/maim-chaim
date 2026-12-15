import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectInlineNoteEntries,
  extractInlineNotesForLines,
  hasInlineNotes,
  INLINE_NOTES_COMMENTATOR_TITLE,
  shouldShowInlineNotesSection,
} from '../../src/utils/inlineNotes';
import type { ContentLineNote } from '../../src/types';

const markerSup = '<sup class="footnote-marker">א</sup>';
const lineWithMarker = `<p>בראשית ברא${markerSup}<i class="footnote">בראשית — דיון בסדר הבריאה</i> אלהים</p>`;

test('כותרת המפרש הווירטואלי זהה למקור (kNotesCommentatorTitle)', () => {
  assert.equal(INLINE_NOTES_COMMENTATOR_TITLE, 'הערות');
});

test('חילוץ הערת inline עם סימן צמוד מצמיד את ה-<sup> לפני הגוף', () => {
  const notes = extractInlineNotesForLines([lineWithMarker], [0]);
  assert.deepEqual(notes, [`${markerSup} בראשית — דיון בסדר הבריאה`]);
});

test('סימן שאינו צמוד (טקסט בין ה-<sup> לגוף) אינו מוצמד', () => {
  const html = `<p>א׳ ${markerSup} ביניים <i class="footnote">גוף בלבד</i></p>`;
  assert.deepEqual(extractInlineNotesForLines([html], [0]), ['גוף בלבד']);
});

test('רווח לבן בין ה-<sup> לגוף עדיין נחשב צמוד (כמו notesForLines במקור)', () => {
  const html = `<p>א׳ ${markerSup} <i class="footnote">גוף עם רווח</i></p>`;
  assert.deepEqual(extractInlineNotesForLines([html], [0]), [`${markerSup} גוף עם רווח`]);
});

test('הערה בלי <sup> כלל מחזירה את הגוף בלבד', () => {
  const html = '<p>פסקה <i class="footnote">הערה ללא סימן</i></p>';
  assert.deepEqual(extractInlineNotesForLines([html], [0]), ['הערה ללא סימן']);
});

test('מספר הערות באותה שורה מוחזרות בסדר המופע', () => {
  const html = `<p>א${markerSup}<i class="footnote">הראשונה</i> ו${markerSup}<i class="footnote">השנייה</i></p>`;
  assert.deepEqual(extractInlineNotesForLines([html], [0]), [`${markerSup} הראשונה`, `${markerSup} השנייה`]);
});

test('הערות נחלצות לפי האינדקסים ואינדקסים פגומים נדלגים', () => {
  const first = `<p>שורה ראשונה <i class="footnote">מהשורה הראשונה</i></p>`;
  const second = `<p>שורה שנייה <i class="footnote">מהשורה השנייה</i></p>`;
  assert.deepEqual(extractInlineNotesForLines([first, second], [0, 1]), ['מהשורה הראשונה', 'מהשורה השנייה']);
  assert.deepEqual(extractInlineNotesForLines([first], [-1, 1, 0.5]), []);
});

test('שורות בלי footnote מדולגות', () => {
  assert.deepEqual(extractInlineNotesForLines(['<p>טקסט רגיל</p>', ''], [0, 1]), []);
});

test('hasInlineNotes מזהה נוכחות והיעדר הערות', () => {
  assert.equal(hasInlineNotes([lineWithMarker, '<p>רגיל</p>']), true);
  assert.equal(hasInlineNotes(['<p>רגיל</p>', '']), false);
  assert.equal(hasInlineNotes([]), false);
});

test('collectInlineNoteEntries ממזג הערות HTML קודם והערות מסד אחר כך', () => {
  const databaseNotes: ContentLineNote[] = [
    { noteIndex: 0, charPos: 3, hasMarker: true, body: 'הערת מסד ראשונה' },
    { noteIndex: 1, charPos: 9, hasMarker: false, body: '   ' },
  ];
  const entries = collectInlineNoteEntries(lineWithMarker, databaseNotes);
  assert.deepEqual(entries, [`${markerSup} בראשית — דיון בסדר הבריאה`, 'הערת מסד ראשונה']);
});

test('collectInlineNoteEntries עם תוכן ריק מחזיר רק הערות מסד לא ריקות', () => {
  const databaseNotes: ContentLineNote[] = [
    { noteIndex: 0, charPos: 0, hasMarker: false, body: '<b>גוף מסד</b>' },
  ];
  assert.deepEqual(collectInlineNoteEntries('', databaseNotes), ['<b>גוף מסד</b>']);
  assert.deepEqual(collectInlineNoteEntries('', []), []);
});

test('shouldShowInlineNotesSection: צורת הדף אינה מציעה «הערות» בכלל', () => {
  assert.equal(shouldShowInlineNotesSection({ isTzuratHadaf: true, noteCount: 3, allowed: true, hiddenByPreference: false }), false);
});

test('shouldShowInlineNotesSection: אין מקטע בלי הערות או כשהוא מוסתר בהעדפה', () => {
  assert.equal(shouldShowInlineNotesSection({ isTzuratHadaf: false, noteCount: 0, allowed: true, hiddenByPreference: false }), false);
  assert.equal(shouldShowInlineNotesSection({ isTzuratHadaf: false, noteCount: 2, allowed: true, hiddenByPreference: true }), false);
});

test('shouldShowInlineNotesSection: מוצג בבחירה מפורשת שכוללת «הערות» ובברירת מחדל', () => {
  assert.equal(shouldShowInlineNotesSection({ isTzuratHadaf: false, noteCount: 2, allowed: true, hiddenByPreference: false }), true);
  assert.equal(shouldShowInlineNotesSection({ isTzuratHadaf: false, noteCount: 2, allowed: false, hiddenByPreference: false }), false);
});
