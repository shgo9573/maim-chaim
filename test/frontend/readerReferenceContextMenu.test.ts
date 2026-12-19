import assert from 'node:assert/strict';
import test from 'node:test';
import type { CommentaryLink } from '../../src/types';
import { EXCLUDED_BOOK_NOTICE, rememberExcludedBookId } from '../../src/utils/bookFilter';
import {
  groupReaderReferenceLinks,
  isReaderDependentTextLink,
  isReaderReferenceLink,
  isReaderSourceLink,
  paragraphLinkGroupIndex,
  partitionReaderReferenceLinks,
  partitionReaderSourceLinks,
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

test('paragraphLinkGroupIndex mirrors _paragraphLinkGroup of groupParagraphLinks', () => {
  // LINKER עם עוגן בשורה המוצגת — קבוצת ההפניות המעוגנות (1):
  assert.equal(paragraphLinkGroupIndex({ category: 'LINKER', anchorStart: 4 }), 1);
  assert.equal(paragraphLinkGroupIndex({ category: 'linker', anchorSpans: [{ start: 2 }] }), 1);
  // LINKER בלי עוגן בשורה המוצגת — שאר הקישורים (2); עוגן בצד המקושר לבדו
  // (linkedAnchorStart) אינו מוכיח ציטוט כאן:
  assert.equal(paragraphLinkGroupIndex({ category: 'LINKER' }), 2);
  assert.equal(paragraphLinkGroupIndex({ category: 'LINKER', linkedAnchorStart: 3 }), 2);
  // סוג אחר עם עוגן — אינו הפניה מעוגנת:
  assert.equal(paragraphLinkGroupIndex({ category: 'REFERENCE', anchorStart: 4 }), 2);
  assert.equal(paragraphLinkGroupIndex({ category: 'ציטוט אוטומטי', anchorSpans: [{ start: 1 }] }), 2);
  // SOURCE — קבוצת המקורות (0), אלא אם declaredBase=false ואז שאר הקישורים (2):
  assert.equal(paragraphLinkGroupIndex({ category: 'SOURCE' }), 0);
  assert.equal(paragraphLinkGroupIndex({ category: 'SOURCE', declaredBase: true }), 0);
  assert.equal(paragraphLinkGroupIndex({ category: 'SOURCE', declaredBase: undefined }), 0);
  assert.equal(paragraphLinkGroupIndex({ category: 'SOURCE', declaredBase: false }), 2);
  assert.equal(paragraphLinkGroupIndex({ category: 'מקור', declaredBase: false }), 2);
});

test('partitionReaderReferenceLinks splits anchored LINKER entries and preserves order', () => {
  const anchoredA = link('בראשית', 3, 'LINKER', 'א');
  (anchoredA as CommentaryLink).anchorStart = 4;
  const other = link('שמות', 7, 'QUOTATION', 'ב');
  const anchoredB = link('ויקרא', 2, 'LINKER', 'ג');
  (anchoredB as CommentaryLink).anchorSpans = [{ start: 1 }, { start: 9, end: 12, label: 'ב' }];
  const plain = link('במדבר', 1, 'REFERENCE', 'ד');
  const parts = partitionReaderReferenceLinks([anchoredA, other, anchoredB, plain]);
  assert.deepEqual(parts.anchored, [anchoredA, anchoredB]);
  assert.deepEqual(parts.others, [other, plain]);
});

test('partitionReaderSourceLinks moves SOURCE rows outside the declared base family to the rest group', () => {
  const declared = link('בראשית', 1, 'SOURCE', 'א');
  const undeclared = link('תהילים', 9, 'SOURCE', 'ב');
  (undeclared as CommentaryLink).declaredBase = false;
  const parts = partitionReaderSourceLinks([declared, undeclared]);
  assert.deepEqual(parts.declared, [declared]);
  assert.deepEqual(parts.undeclared, [undeclared]);
  // בלי נתוני provenance — הכל בקבוצת המקורות, בדיוק כמצב קודם:
  const noProvenance: CommentaryLink = { ...undeclared, declaredBase: undefined };
  const legacy = partitionReaderSourceLinks([declared, noProvenance]);
  assert.deepEqual(legacy.declared.length, 2);
  assert.deepEqual(legacy.undeclared, []);
});

test('groupReaderReferenceLinks appends the range suffix to the reference label', () => {
  const ranged = link('רש"י על בראשית', 2, 'REFERENCE', 'קטע מקושר', 'בראשית, פרק א, ג,');
  ranged.heRefEnd = 'בראשית, פרק א, ה,';
  const [item] = groupReaderReferenceLinks([ranged]);
  assert.equal(item.reference, 'בראשית, פרק א, ג,–ה,');
  // בלי heRefEnd הכתובת נשארת מכווצת בלי סיומת:
  const plain = link('רש"י על בראשית', 2);
  const [plainItem] = groupReaderReferenceLinks([plain]);
  assert.equal(plainItem.reference, 'ברכות ב ע״א');
});

test('groupReaderReferenceLinks carries the linked-side quotation anchor for menu opening', () => {
  // קישור עם עוגן תקין בצד המקושר — הפריט נושא את הטווח להדגשה בעת הפתיחה.
  const anchored = link('רש"י על בראשית', 1, 'LINKER', 'קטע', 'רש"י על בראשית, פרק א, א,', 2);
  anchored.linkedAnchorStart = 17;
  anchored.linkedAnchorEnd = 22;
  const [item] = groupReaderReferenceLinks([anchored]);
  assert.deepEqual(item.linkedAnchor, { start: 17, end: 22 });
});

test('groupReaderReferenceLinks drops point anchors and broken ranges', () => {
  const point = link('רש"י על בראשית', 1, 'LINKER', 'קטע', 'רש"י על בראשית, פרק א, א,', 2);
  point.linkedAnchorStart = 7;
  const broken = link('ספר החינוך על התורה', 2, 'LINKER', 'קטע', 'ספר החינוך, א,', 3);
  broken.linkedAnchorStart = 9;
  broken.linkedAnchorEnd = 4;
  const [pointItem, brokenItem] = groupReaderReferenceLinks([point, broken]);
  assert.equal(pointItem.linkedAnchor, undefined);
  assert.equal(brokenItem.linkedAnchor, undefined);
});

test('groupReaderReferenceLinks dedup keeps the first item and fills its missing anchor from a later duplicate', () => {
  // שני קישורים לאותו יעד (bookId+line) מתאחדים לפריט אחד: לראשון אין עוגן
  // תקין, והשני משלים לו את הטווח — כך הפתיחה מהתפריט מדגישה את המובאה.
  const first = link('רש"י על בראשית', 1, 'LINKER', 'קטע א', 'רש"י על בראשית, פרק א, א,', 2);
  first.linkedAnchorStart = 5;
  first.linkedAnchorEnd = 3; // פגום — לא מדגיש
  const second = link('רש"י על בראשית', 1, 'LINKER', 'קטע ב', 'רש"י על בראשית, פרק א, ב,', 2);
  second.linkedAnchorStart = 13;
  second.linkedAnchorEnd = 16;
  const items = groupReaderReferenceLinks([first, second]);
  assert.equal(items.length, 1);
  assert.deepEqual(items[0].linkedAnchor, { start: 13, end: 16 });
  // וכשהראשון כבר נושא עוגן תקין — הוא גובר ואין השלמה.
  const firstValid = link('רש"י על בראשית', 1, 'LINKER', 'קטע א', 'רש"י על בראשית, פרק א, א,', 2);
  firstValid.linkedAnchorStart = 0;
  firstValid.linkedAnchorEnd = 5;
  const secondAlt = link('רש"י על בראשית', 1, 'LINKER', 'קטע ב', 'רש"י על בראשית, פרק א, ב,', 2);
  secondAlt.linkedAnchorStart = 13;
  secondAlt.linkedAnchorEnd = 16;
  const [single] = groupReaderReferenceLinks([firstValid, secondAlt]);
  assert.deepEqual(single.linkedAnchor, { start: 0, end: 5 });
});
