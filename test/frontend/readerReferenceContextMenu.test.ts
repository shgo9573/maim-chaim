import assert from 'node:assert/strict';
import test from 'node:test';
import type { CommentaryLink } from '../../src/types';
import { EXCLUDED_BOOK_NOTICE, rememberExcludedBookId } from '../../src/utils/bookFilter';
import {
  groupReaderReferenceLinks,
  isReaderDependentTextLink,
  isReaderReferenceLink,
  isReaderSourceLink,
  selectReaderDirectSourceItem,
  visibleSourceMenuItems,
  readerConnectionTypeLabel,
  readerMenuTargetUnavailableReason,
  resolveReaderMenuTargetBook,
} from '../../src/utils/readerReferenceContextMenu';

const link = (
  sourceBook: string,
  line: number,
  category = 'REFERENCE',
  text = '<b>מראה מקום</b> וקטע מקושר',
  dibburHamatchil = 'ברכות ב ע״א',
  targetBookId?: number | string,
): CommentaryLink => ({
  ...(targetBookId == null ? {} : { targetBookId }),
  sourceBook,
  line,
  category,
  text,
  dibburHamatchil,
});

const sourceItem = (title: string, line: number, key: string, bookId: number) => ({
  key,
  bookId,
  title,
  categoryLabel: 'מקור',
  line,
  reference: '',
  preview: '',
});

test('reference classification matches Otzaria dependent-text and virtual-source rules', () => {
  for (const type of [
    'COMMENTARY',
    'SUPER_COMMENTARY',
    'SUPERCOMMENTARY',
    'TARGUM',
    'MIDRASH',
    'PARSHANUT',
    'DIBUR_HAMATCHIL',
    'ELUCIDATION',
    'EXPLICATION',
    'FOOTNOTES',
    'מפרש',
    'פירוש',
    'תרגום',
    'מדרש',
  ]) {
    assert.equal(isReaderReferenceLink(type), false, type);
  }

  assert.equal(isReaderDependentTextLink('SUPER_COMMENTARY'), true);
  assert.equal(isReaderDependentTextLink('MIDRASH'), true);
  assert.equal(isReaderDependentTextLink('REFERENCE'), false);
  assert.equal(isReaderReferenceLink('SOURCE'), false);
  assert.equal(isReaderReferenceLink('מקור'), false);
  assert.equal(isReaderReferenceLink('הפניה'), true);
  assert.equal(isReaderReferenceLink('אחר'), true);
  assert.equal(isReaderReferenceLink('FOOTNOTE'), false);
  assert.equal(isReaderReferenceLink('ELLUCIDATION'), false);
  assert.equal(isReaderReferenceLink('REFERENCE'), true);
  assert.equal(isReaderReferenceLink('QUOTATION'), true);
  assert.equal(isReaderReferenceLink('MESORAT_HASHAS'), true);
  assert.equal(isReaderReferenceLink('EIN_MISHPAT'), true);
  assert.equal(isReaderReferenceLink('CUSTOM_REFERENCE_TYPE'), true);
  assert.equal(isReaderReferenceLink(undefined), true);
});

test('inline link ranges are not repeated as context-menu reference entries', () => {
  assert.equal(isReaderReferenceLink('REFERENCE', 0, null), false);
  assert.equal(isReaderReferenceLink('REFERENCE', null, 4), false);
  assert.equal(isReaderReferenceLink('REFERENCE', null, null), true);
});

test('reference labels use the Hebrew names from Otzaria link types', () => {
  assert.equal(readerConnectionTypeLabel('MESORAT_HASHAS'), 'מסורת הש״ס');
  assert.equal(readerConnectionTypeLabel('EIN_MISHPAT'), 'עין משפט');
  assert.equal(readerConnectionTypeLabel('REFERENCE'), 'עיון');
  assert.equal(readerConnectionTypeLabel('קישור אישי'), 'קישור אישי');
  assert.equal(readerConnectionTypeLabel('הפניה'), 'עיון');
  assert.equal(readerConnectionTypeLabel('NONE'), 'לא מסווג');
  assert.equal(readerConnectionTypeLabel('EIN_MISHPAT_/_NER_MITSVAH'), 'עין משפט');
});

test('same-title references remain distinct when the database supplies different target IDs', () => {
  const items = groupReaderReferenceLinks([
    link('ספר זהה', 12, 'REFERENCE', 'יעד א', '', 101),
    link('ספר זהה', 12, 'REFERENCE', 'יעד ב', '', 202),
  ]);

  assert.equal(items.length, 2);
  assert.deepEqual(items.map((item) => item.bookId), [101, 202]);
});

test('reference menu keeps first-seen target, filters invalid lines, and includes a safe text preview', () => {
  const items = groupReaderReferenceLinks([
    link('ירושלמי ברכות', 14, 'REFERENCE', '<b>הפניה</b> למסכת'),
    link('ירושלמי ברכות', 14, 'QUOTATION', 'כפילות לאותה שורה'),
    link('מדרש רבה', 21, 'MESORAT_HASHAS', 'מדרש מקושר', ''),
    link(' ', 3),
    link('יעד חסר', 0),
  ]);

  assert.deepEqual(items, [
    {
      key: 'ירושלמי ברכות\u000014',
      title: 'ירושלמי ברכות',
      categoryLabel: 'עיון',
      line: 14,
      reference: 'ברכות ב ע״א',
      preview: 'הפניה למסכת',
    },
    {
      key: 'מדרש רבה\u000021',
      title: 'מדרש רבה',
      categoryLabel: 'מסורת הש״ס',
      line: 21,
      reference: '',
      preview: 'מדרש מקושר',
    },
  ]);
});

test('resolveReaderMenuTargetBook prefers the item bookId and falls back to a unique title', () => {
  const books = [
    { id: 7, title: 'רש״י על התורה' },
    { id: '11', title: 'מצודת דוד' },
    { id: 12, title: 'מטה משה' },
  ];

  // ID resolution wins even when the title differs.
  assert.equal(resolveReaderMenuTargetBook(books, { bookId: '7', title: 'שם שאינו בקטלוג' }), books[0]);
  assert.equal(resolveReaderMenuTargetBook(books, { bookId: 11, title: 'מצודת דוד' }), books[1]);
  // A bookId with no catalogue match is not a title lookup.
  assert.equal(resolveReaderMenuTargetBook(books, { bookId: 99, title: 'מצודת דוד' }), null);
  // Title resolution only when exactly one match.
  assert.equal(resolveReaderMenuTargetBook(books, { title: 'מטה משה' }), books[2]);
  assert.equal(resolveReaderMenuTargetBook(books, { title: '  מטה משה  ' }), books[2]);
  assert.equal(resolveReaderMenuTargetBook(books, { title: 'ספר חסר' }), null);
  const duplicated = [...books, { id: 20, title: 'מטה משה' }];
  assert.equal(resolveReaderMenuTargetBook(duplicated, { title: 'מטה משה' }), null);
});

test('readerMenuTargetUnavailableReason reports loading, ambiguity, exclusion and availability', () => {
  const available = { id: 1, title: 'רש״י', categoryPath: 'מפרשים' };

  assert.equal(readerMenuTargetUnavailableReason(available, true), 'טוען את פרטי הספרייה');
  assert.equal(
    readerMenuTargetUnavailableReason(null, false),
    'לא ניתן לפתוח: שם הספר אינו ייחודי בקטלוג או שהספר אינו זמין',
  );
  assert.equal(
    readerMenuTargetUnavailableReason(null, false, 'לא ניתן לפתוח: שם הספר אינו ייחודי בקטלוג'),
    'לא ניתן לפתוח: שם הספר אינו ייחודי בקטלוג',
  );
  // Exclusion follows the shared bookFilter rules: an ID remembered as blocked.
  rememberExcludedBookId('blocked-id-1');
  assert.equal(
    readerMenuTargetUnavailableReason({ id: 'blocked-id-1', title: 'ספר רגיל' }, false),
    EXCLUDED_BOOK_NOTICE,
  );
  // ...and a title on the fixed blocklist.
  assert.equal(
    readerMenuTargetUnavailableReason({ id: 3, title: 'שמירת שבת כהלכתה' }, false),
    EXCLUDED_BOOK_NOTICE,
  );
  assert.equal(readerMenuTargetUnavailableReason(available, false), '');
});

test('isReaderSourceLink mirrors virtual-source rules: paragraph-level SOURCE only', () => {
  // Paragraph-level SOURCE — the commentary→base jump.
  assert.equal(isReaderSourceLink('SOURCE'), true);
  assert.equal(isReaderSourceLink('source'), true);
  assert.equal(isReaderSourceLink('מקור'), true);
  assert.equal(isReaderSourceLink(' source '), true);
  // Inline ranges are anchors inside the text body, not menu entries.
  assert.equal(isReaderSourceLink('SOURCE', 3, undefined), false);
  assert.equal(isReaderSourceLink('SOURCE', undefined, 7), false);
  assert.equal(isReaderSourceLink('SOURCE', 3, 7), false);
  // Other connection types are never sources.
  for (const type of ['COMMENTARY', 'REFERENCE', 'QUOTATION', 'LINKER', 'מפרש', 'עיון', '', undefined]) {
    assert.equal(isReaderSourceLink(type), false, String(type));
  }
});

test('selectReaderDirectSourceItem picks the first valid source row, like _preferredSource without provenance', () => {
  const first = sourceItem('בראשית', 1, 'key-a', 1);
  const second = sourceItem('בראשית', 2, 'key-b', 1);
  assert.equal(selectReaderDirectSourceItem([first, second]), first);
  assert.equal(selectReaderDirectSourceItem([]), null);
  // Invalid rows (no title or bad line) are skipped.
  const invalid = { ...sourceItem('', 1, 'key-x', 1) };
  const invalidLine = { ...sourceItem('בראשית', 0, 'key-y', 1) };
  assert.equal(selectReaderDirectSourceItem([invalid as never, invalidLine as never, second]), second);
});

test('visibleSourceMenuItems drops the direct-source identity but keeps the rest', () => {
  const direct = sourceItem('בראשית', 1, 'key-a', 1);
  const other = sourceItem('בראשית', 2, 'key-b', 1);
  const third = sourceItem('שמות', 1, 'key-c', 2);
  assert.deepEqual(visibleSourceMenuItems([direct, other, third], 'key-a'), [other, third]);
  assert.deepEqual(visibleSourceMenuItems([direct, other, third], 'missing-key'), [direct, other, third]);
  assert.deepEqual(visibleSourceMenuItems([direct, other], undefined), [direct, other]);
  assert.deepEqual(visibleSourceMenuItems([direct], 'key-a'), []);
});

test('groupReaderReferenceLinks labels source rows with the SOURCE category and keeps order', () => {
  const items = groupReaderReferenceLinks([
    link('בראשית', 1, 'SOURCE', '<i>בראשית פרק א</i> — טקסט המקור', 'בראשית, פרק א, א', 1),
    link('בראשית', 1, 'SOURCE', '', 'בראשית, פרק א, א', 1), // duplicate target — deduped
    link('בראשית', 5, 'SOURCE', 'ג', 'בראשית, פרק א, ה', 1),
  ]);
  assert.equal(items.length, 2);
  assert.equal(items[0].title, 'בראשית');
  assert.equal(items[0].categoryLabel, 'מקור');
  assert.equal(items[0].reference, 'בראשית, פרק א, א');
  assert.equal(items[0].preview, 'בראשית פרק א — טקסט המקור');
  assert.equal(items[1].line, 5);
});
