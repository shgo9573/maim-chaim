import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canReportCommentaryBookError,
  COMMENTARY_REPORT_ERROR_SHORTCUT,
  findUniqueCommentaryBook,
  getCommentaryContextMenuActions,
  getInlineNoteContextMenuActions,
  hasNikudOrTeamim,
  matchesCommentaryReportShortcut,
  removeNikudAndTeamim,
  resolveCommentaryReportShortcutAction,
} from '../../src/utils/commentaryContextMenu';

test('תפריט מפרש משבית חיפוש והעתקה ללא בחירה, ומשאיר פעולות פסקה/פתיחה', () => {
  const actions = getCommentaryContextMenuActions({
    hasSelection: false,
    hasNikudSelection: false,
    hasParagraph: true,
    hasCommentary: true,
    canOpenInBackground: true,
  });
  const byId = Object.fromEntries(actions.map((action) => [action.id, action]));

  assert.deepEqual(actions.map((action) => action.id), [
    'search-selection',
    'copy-selection',
    'copy-paragraph',
    'open-commentary',
    'open-commentary-background',
  ]);
  assert.equal(byId['search-selection'].disabled, true);
  assert.equal(byId['copy-selection'].disabled, true);
  assert.equal(byId['copy-paragraph'].disabled, false);
  assert.equal(byId['open-commentary'].disabled, false);
  assert.equal(byId['open-commentary-background'].disabled, false);
});

test('העתקה ללא ניקוד מופיעה רק כשיש ניקוד או טעמים בבחירה', () => {
  const actions = getCommentaryContextMenuActions({
    hasSelection: true,
    hasNikudSelection: true,
    hasParagraph: true,
    hasCommentary: true,
    canOpenInBackground: true,
  });

  assert.deepEqual(actions.map((action) => action.id), [
    'search-selection',
    'copy-selection',
    'copy-selection-without-nikud',
    'copy-paragraph',
    'open-commentary',
    'open-commentary-background',
  ]);
  assert.ok(actions.every((action) => !action.disabled));
  assert.equal(hasNikudOrTeamim('בְּרֵאשִׁית'), true);
  assert.equal(hasNikudOrTeamim('בראשית'), false);
  assert.equal(removeNikudAndTeamim('בְּרֵאשִׁית'), 'בראשית');
});

test('תפריט מפרש משבית פתיחה ברקע כשאין ספר יחיד תואם', () => {
  const actions = getCommentaryContextMenuActions({
    hasSelection: true,
    hasNikudSelection: false,
    hasParagraph: true,
    hasCommentary: true,
    canOpenInBackground: false,
  });
  const background = actions.find((action) => action.id === 'open-commentary-background');

  assert.equal(background?.disabled, true);
});

test('פתיחה ברקע פותרת כותרת רק כאשר קיימת התאמה יחידה מדויקת', () => {
  const books = [
    { id: 1, title: 'רש״י על בראשית', categoryPath: 'מפרשים/רש״י' },
    { id: 2, title: 'תוספות על בראשית', categoryPath: 'מפרשים/תוספות' },
  ];

  assert.deepEqual(findUniqueCommentaryBook(books, 'רש״י על בראשית'), books[0]);
  assert.equal(findUniqueCommentaryBook(books, 'רש״י'), null);
  assert.equal(
    findUniqueCommentaryBook([...books, { id: 3, title: 'רש״י על בראשית' }], 'רש״י על בראשית'),
    null,
  );
});


test('דיווח על יעד קישור מוצג רק כשיש הקשר מקור ויעד אמין', () => {
  const base = { hasSelection: false, hasNikudSelection: false, hasParagraph: true, hasCommentary: true, canOpenInBackground: true };
  const available = getCommentaryContextMenuActions({ ...base, canReportTarget: true });
  const unavailable = getCommentaryContextMenuActions({ ...base, canReportTarget: false });
  assert.equal(available.at(-1)?.id, 'report-link-target');
  assert.equal(available.at(-1)?.disabled, false);
  assert.equal(unavailable.some((action) => action.id === 'report-link-target'), false);
});

test('דיווח טעות בספר זמין רק לספר מפרש יחיד בקטלוג', () => {
  const books = [
    { id: 1, title: 'רש״י על בראשית', categoryPath: 'מפרשים/רש״י' },
    { id: 2, title: 'תוספות על בראשית', categoryPath: 'מפרשים/תוספות' },
  ];
  assert.equal(canReportCommentaryBookError(books, 'רש״י על בראשית'), true);
  assert.equal(canReportCommentaryBookError(books, 'ספר שאינו בקטלוג'), false);
  assert.equal(canReportCommentaryBookError(books, 'רש״י'), false);
  assert.equal(canReportCommentaryBookError([...books, { id: 3, title: 'רש״י על בראשית' }], 'רש״י על בראשית'), false);
  assert.equal(canReportCommentaryBookError(null, 'רש״י על בראשית'), false);
});

test('קיצור הדיווח מחלונית המפרשים תואם לברירת המחדל של המקור ctrl+shift+r', () => {
  // מקור: lib/shortcuts/shortcut_validator.dart — reportErrorKey ברירת מחדל.
  assert.equal(COMMENTARY_REPORT_ERROR_SHORTCUT, 'ctrl+shift+r');
});

test('התאמת קיצור הדיווח: ctrl/meta + shift + r בלבד', () => {
  assert.equal(matchesCommentaryReportShortcut({ key: 'r', ctrlKey: true, metaKey: false, shiftKey: true }), true);
  assert.equal(matchesCommentaryReportShortcut({ key: 'R', ctrlKey: true, metaKey: false, shiftKey: true }), true);
  assert.equal(matchesCommentaryReportShortcut({ key: 'r', ctrlKey: false, metaKey: true, shiftKey: true }), true);
  assert.equal(matchesCommentaryReportShortcut({ key: 'r', ctrlKey: true, metaKey: false, shiftKey: false }), false);
  assert.equal(matchesCommentaryReportShortcut({ key: 'r', ctrlKey: false, metaKey: false, shiftKey: true }), false);
  assert.equal(matchesCommentaryReportShortcut({ key: 't', ctrlKey: true, metaKey: false, shiftKey: true }), false);
});

test('הכרעת קיצור הדיווח: פועל רק עם בחירה בפריט מפרש וספר קטלוג יחיד', () => {
  const books = [
    { id: 1, title: 'רש״י על בראשית', categoryPath: 'מפרשים' },
    { id: 2, title: 'תוספות על בראשית', categoryPath: 'מפרשים' },
  ];
  const base = {
    matches: true,
    inEditableTarget: false,
    dialogOpen: false,
    hasContainer: true,
    hasSelection: true,
    item: { sourceBook: 'רש״י על בראשית', line: 4 },
  };
  assert.equal(resolveCommentaryReportShortcutAction(base, books), 'report');
  // ללא בחירה — נחסם (מקביל ל-hasSelection במקור).
  assert.equal(resolveCommentaryReportShortcutAction({ ...base, hasSelection: false }, books), 'blocked');
  // אין פריט מפרש שאליו מכוונת הבחירה.
  assert.equal(resolveCommentaryReportShortcutAction({ ...base, item: null }, books), 'blocked');
  // שורה לא תקינה — נחסם.
  assert.equal(resolveCommentaryReportShortcutAction({ ...base, item: { sourceBook: 'רש״י על בראשית', line: 0 } }, books), 'blocked');
  assert.equal(resolveCommentaryReportShortcutAction({ ...base, item: { sourceBook: 'רש״י על בראשית', line: Number.NaN } }, books), 'blocked');
  // ספר שאינו בקטלוג / כפילות כותרות — נחסם (מקביל ל-isOfficialLibraryBook במקור).
  assert.equal(resolveCommentaryReportShortcutAction(base, books.slice(1)), 'blocked');
  assert.equal(resolveCommentaryReportShortcutAction({ ...base, item: { sourceBook: 'תוספות על בראשית', line: 4 } }, books), 'report');
  assert.equal(resolveCommentaryReportShortcutAction({ ...base, item: { sourceBook: 'ספר זר', line: 4 } }, books), 'blocked');
  assert.equal(resolveCommentaryReportShortcutAction(base, null), 'blocked');
  // דיאלוג פתוח או מוקד בשדה עריכה — נחסם.
  assert.equal(resolveCommentaryReportShortcutAction({ ...base, dialogOpen: true }, books), 'blocked');
  assert.equal(resolveCommentaryReportShortcutAction({ ...base, inEditableTarget: true }, books), 'blocked');
  // אין תוכן חלונית — נחסם.
  assert.equal(resolveCommentaryReportShortcutAction({ ...base, hasContainer: false }, books), 'blocked');
  // אירוע שאינו תואם לקיצור — נחסם.
  assert.equal(resolveCommentaryReportShortcutAction({ ...base, matches: false }, books), 'blocked');
});

// ── תפריט המפרש הווירטואלי «הערות» (מקור: _NotesCommentaryWidget ב-commentary_list_base) ──

test('תפריט הערה inline בלי בחירה: העתקה ודיווח מושבתים ואין «בלי ניקוד»', () => {
  const actions = getInlineNoteContextMenuActions({ hasSelection: false, hasNikudSelection: false });
  assert.deepEqual(actions.map((action) => [action.id, action.disabled]), [
    ['copy-selection', true],
    ['report-book-error', true],
  ]);
});

test('תפריט הערה inline עם בחירה מנוקדת: הכל מופעל ובסדר המקור', () => {
  const actions = getInlineNoteContextMenuActions({ hasSelection: true, hasNikudSelection: true });
  assert.deepEqual(actions.map((action) => [action.id, action.disabled]), [
    ['copy-selection', false],
    ['copy-selection-without-nikud', false],
    ['report-book-error', false],
  ]);
});

test('תפריט הערה inline עם בחירה חשוכת ניקוד: «בלי ניקוד» אינו מוצג', () => {
  const actions = getInlineNoteContextMenuActions({ hasSelection: true, hasNikudSelection: false });
  assert.deepEqual(actions.map((action) => [action.id, action.disabled]), [
    ['copy-selection', false],
    ['report-book-error', false],
  ]);
});
