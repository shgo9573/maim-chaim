import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOOK_ERROR_REPORT_DESCRIPTION_LIMIT,
  BOOK_ERROR_REPORT_FIELD_LIMIT,
  BOOK_ERROR_REPORT_MESSAGE_LIMIT,
  BOOK_ERROR_REPORT_QUOTE_LIMIT,
  buildBookErrorReportMessage,
  truncateBookErrorReportQuote,
  validateBookErrorReportDescription,
  type BookErrorReportContext,
} from '../../src/utils/errorReport';
import { getCommentaryContextMenuActions } from '../../src/utils/commentaryContextMenu';

const BASE_CONTEXT: BookErrorReportContext = {
  bookTitle: 'בראשית רבה',
  line: 7,
  heRef: 'בראשית רבה א:ז',
  selectedText: 'אמר רבי יוחנן',
};

test('בניית הודעת דיווח כוללת ספר, מיקום עם מראה מקום, קטע מצוטט ותיאור', () => {
  const message = buildBookErrorReportMessage(BASE_CONTEXT, '  שם הפרשה חסר בשורה  ');
  const lines = message.split('\n');

  assert.equal(lines[0], 'דיווח על טעות בספר');
  assert.ok(lines.includes('ספר: בראשית רבה'));
  assert.ok(lines.includes('מיקום: בראשית רבה א:ז (שורה 7)'));
  assert.ok(lines.includes('קטע מצוטט: אמר רבי יוחנן'));
  assert.ok(lines.includes('תיאור הטעות:'));
  assert.equal(lines[lines.length - 1], 'שם הפרשה חסר בשורה');
});

test('בלי מראה מקום ובלי קטע מצוטט ההודעה מציגה רק ספר ושורה', () => {
  const message = buildBookErrorReportMessage({ bookTitle: 'רש״י על בראשית', line: 3 }, 'הטעות כאן');
  const lines = message.split('\n');

  assert.ok(lines.includes('ספר: רש״י על בראשית'));
  assert.ok(lines.includes('מיקום: שורה 3'));
  assert.ok(!lines.some((line) => line.startsWith('קטע מצוטט')));
});

test('שורה לא תקינה מתוקנת למינימום 1', () => {
  const zero = buildBookErrorReportMessage({ bookTitle: 'ספר', line: 0 }, 'תיאור');
  assert.ok(zero.includes('מיקום: שורה 1'));

  const negative = buildBookErrorReportMessage({ bookTitle: 'ספר', line: -5 }, 'תיאור');
  assert.ok(negative.includes('מיקום: שורה 1'));

  const fraction = buildBookErrorReportMessage({ bookTitle: 'ספר', line: 4.6 }, 'תיאור');
  assert.ok(fraction.includes('מיקום: שורה 5'));

  const nonFinite = buildBookErrorReportMessage({ bookTitle: 'ספר', line: Number.NaN }, 'תיאור');
  assert.ok(nonFinite.includes('מיקום: שורה 1'));
});

test('קטע מצוטט ארוך מקוצר לגבול עם סימון קיצוץ', () => {
  const longQuote = 'א'.repeat(BOOK_ERROR_REPORT_QUOTE_LIMIT + 30);
  const truncated = truncateBookErrorReportQuote(longQuote);

  assert.equal(truncated.length, BOOK_ERROR_REPORT_QUOTE_LIMIT);
  assert.ok(truncated.endsWith('…'));

  const message = buildBookErrorReportMessage(
    { bookTitle: 'ספר', line: 1, selectedText: longQuote },
    'תיאור',
  );
  const quoteLine = message.split('\n').find((line) => line.startsWith('קטע מצוטט'));
  assert.ok(quoteLine);
  assert.ok(quoteLine.length <= BOOK_ERROR_REPORT_QUOTE_LIMIT + 'קטע מצוטט: '.length);
});

test('תיאור ריק או רווחי נפסל עם הודעה בעברית', () => {
  const empty = validateBookErrorReportDescription('   ');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.error, 'נא לכתוב תיאור הטעות.');

  assert.throws(() => buildBookErrorReportMessage(BASE_CONTEXT, '   '), /נא לכתוב תיאור הטעות/);
});

test('תיאור ארוך מדי נפסל, ותיאור בגבול מתקבל לאחר חיתוך רווחים', () => {
  const tooLong = validateBookErrorReportDescription('ת'.repeat(BOOK_ERROR_REPORT_DESCRIPTION_LIMIT + 1));
  assert.equal(tooLong.ok, false);

  const atLimit = validateBookErrorReportDescription(`  ${'ת'.repeat(BOOK_ERROR_REPORT_DESCRIPTION_LIMIT)}  `);
  assert.equal(atLimit.ok, true);
  if (atLimit.ok) assert.equal(atLimit.description.length, BOOK_ERROR_REPORT_DESCRIPTION_LIMIT);
});

test('במקרה הגרוע ההודעה המורכבת אינה חורגת ממגבלת השרת', () => {
  const worstCase = buildBookErrorReportMessage(
    {
      bookTitle: 'ס'.repeat(BOOK_ERROR_REPORT_FIELD_LIMIT + 50),
      line: 999999,
      heRef: 'ה'.repeat(BOOK_ERROR_REPORT_FIELD_LIMIT + 50),
      selectedText: 'ק'.repeat(4000),
    },
    'ת'.repeat(BOOK_ERROR_REPORT_DESCRIPTION_LIMIT),
  );

  assert.ok(worstCase.length <= BOOK_ERROR_REPORT_MESSAGE_LIMIT);
});

test('פעולת דיווח טעות בספר מופיעה בתפריט מפרש רק כשהיא זמינה, ומושבתת בלי בחירה', () => {
  const without = getCommentaryContextMenuActions({
    hasSelection: true,
    hasNikudSelection: false,
    hasParagraph: true,
    hasCommentary: true,
    canOpenInBackground: true,
  });
  assert.ok(!without.some((action) => action.id === 'report-book-error'));

  const disabledNoSelection = getCommentaryContextMenuActions({
    hasSelection: false,
    hasNikudSelection: false,
    hasParagraph: true,
    hasCommentary: true,
    canOpenInBackground: true,
    canReportBookError: true,
    canReportTarget: true,
  });
  const bookError = disabledNoSelection.find((action) => action.id === 'report-book-error');
  assert.ok(bookError);
  assert.equal(bookError.disabled, true);

  const enabled = getCommentaryContextMenuActions({
    hasSelection: true,
    hasNikudSelection: false,
    hasParagraph: true,
    hasCommentary: true,
    canOpenInBackground: true,
    canReportBookError: true,
    canReportTarget: true,
  });
  assert.deepEqual(enabled.map((action) => action.id), [
    'search-selection',
    'copy-selection',
    'copy-paragraph',
    'open-commentary',
    'open-commentary-background',
    'report-book-error',
    'report-link-target',
  ]);
  assert.equal(enabled.find((action) => action.id === 'report-book-error')?.label, 'דווח על טעות בספר');
  assert.equal(enabled.find((action) => action.id === 'report-book-error')?.disabled, false);
});
