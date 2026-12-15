export type CommentaryContextMenuActionId =
  | 'search-selection'
  | 'copy-selection'
  | 'copy-selection-without-nikud'
  | 'copy-paragraph'
  | 'open-commentary'
  | 'open-commentary-background'
  | 'report-book-error'
  | 'report-link-target';

export interface CommentaryContextMenuAction {
  id: CommentaryContextMenuActionId;
  label: string;
  disabled: boolean;
}

export interface CommentaryContextMenuAvailability {
  hasSelection: boolean;
  hasNikudSelection: boolean;
  hasParagraph: boolean;
  hasCommentary: boolean;
  canOpenInBackground: boolean;
  canReportBookError?: boolean;
  canReportTarget?: boolean;
}

export interface CommentaryBookRef {
  id: string | number;
  title: string;
  categoryPath?: string;
}

/** A title-only commentary link is safe to open only when the catalogue has one exact match. */
export function findUniqueCommentaryBook<T extends CommentaryBookRef>(
  books: readonly T[],
  title: string,
): T | null {
  const matches = books.filter((book) => book.title === title);
  return matches.length === 1 ? matches[0] : null;
}

const NIKUD_OR_TEAMIM_RE = /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/u;

/** Matches the source application's "hasNikud" check (vowels or cantillation). */
export function hasNikudOrTeamim(text: string): boolean {
  return NIKUD_OR_TEAMIM_RE.test(text);
}

/** Mirrors Otzaria's removeVolwels behavior for copied commentary text. */
export function removeNikudAndTeamim(text: string): string {
  return text.replace(/[\u0591-\u05C7]/gu, '').replace(/\|/gu, ' ');
}

export function getCommentaryContextMenuActions(
  availability: CommentaryContextMenuAvailability,
): CommentaryContextMenuAction[] {
  const actions: CommentaryContextMenuAction[] = [
    {
      id: 'search-selection',
      label: 'חפש את הטקסט המסומן',
      disabled: !availability.hasSelection,
    },
    {
      id: 'copy-selection',
      label: 'העתק טקסט מסומן',
      disabled: !availability.hasSelection,
    },
  ];

  if (availability.hasNikudSelection) {
    actions.push({
      id: 'copy-selection-without-nikud',
      label: 'העתק בלי ניקוד',
      disabled: !availability.hasSelection,
    });
  }

  actions.push(
    {
      id: 'copy-paragraph',
      label: 'העתק את כל הפסקה',
      disabled: !availability.hasParagraph,
    },
    {
      id: 'open-commentary',
      label: 'פתח את ספר המפרש',
      disabled: !availability.hasCommentary,
    },
    {
      id: 'open-commentary-background',
      label: 'פתח בכרטיסייה חדשה',
      disabled: !availability.canOpenInBackground,
    },
  );

  if (availability.canReportBookError) {
    // מקור: lib/text_book/view/commentary_list_base.dart — הפעולה זמינה רק כאשר
    // יש טקסט מסומן שעליו מדווחים.
    actions.push({
      id: 'report-book-error',
      label: 'דווח על טעות בספר',
      disabled: !availability.hasSelection,
    });
  }

  if (availability.canReportTarget) {
    actions.push({ id: 'report-link-target', label: 'דווח על יעד הקישור', disabled: false });
  }

  return actions;
}

/** דיווח על טעות בספר מותר רק לספר קטלוג יחיד ומזוהה; כותרת עמומה או חסרה אינה יעד אמין. */
export function canReportCommentaryBookError<T extends CommentaryBookRef>(
  books: readonly T[] | null | undefined,
  title: string,
): boolean {
  return Boolean(books && findUniqueCommentaryBook(books, title));
}

/**
 * קיצור המקשים לדיווח על טעות בספר מחלונית המפרשים.
 * מקור: lib/shortcuts/shortcut_validator.dart — reportErrorKey ברירת מחדל
 * 'ctrl+shift+r' (ובמק מקביל עם meta).
 */
export const COMMENTARY_REPORT_ERROR_SHORTCUT = 'ctrl+shift+r';

/**
 * פריטי תפריט ההקשר של המפרש הווירטואלי «הערות».
 * מקור: lib/text_book/view/commentary_list_base.dart (_NotesCommentaryWidget) —
 * «העתק» מוצג תמיד ומופעל רק עם בחירה; «העתק בלי ניקוד» מוצג רק כשהבחירה
 * מכילה ניקוד/טעמים (showCopyWithoutNikud); מפריד; ו«דווח על טעות בספר»
 * מופעל רק עם בחירה (במקור: ספר רשמי בלבד; באתר כל הספרים מהמקור הרשמי).
 */
export type InlineNoteContextMenuActionId = 'copy-selection' | 'copy-selection-without-nikud' | 'report-book-error';

export function getInlineNoteContextMenuActions(availability: {
  hasSelection: boolean;
  hasNikudSelection: boolean;
}): CommentaryContextMenuAction[] {
  const actions: CommentaryContextMenuAction[] = [
    { id: 'copy-selection', label: 'העתק', disabled: !availability.hasSelection },
  ];
  if (availability.hasNikudSelection) {
    actions.push({ id: 'copy-selection-without-nikud', label: 'העתק בלי ניקוד', disabled: !availability.hasSelection });
  }
  actions.push({ id: 'report-book-error', label: 'דווח על טעות בספר', disabled: !availability.hasSelection });
  return actions;
}

/** פריט מפרש שממנו ייפתח דיווח בקיצור המקשים. */
export interface CommentaryReportItem {
  sourceBook: string;
  line: number;
}

export interface CommentaryReportShortcutEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

/** התאמת קיצור הדיווח: ctrl/meta + shift + r (מקביל ל-ShortcutHelper.matchesShortcut). */
export function matchesCommentaryReportShortcut(event: CommentaryReportShortcutEvent): boolean {
  if (!event.shiftKey) return false;
  if (!(event.ctrlKey || event.metaKey)) return false;
  return event.key.toLowerCase() === 'r';
}

export interface CommentaryReportShortcutContext {
  /** האירוע מתאים לקיצור הדיווח. */
  matches: boolean;
  /** המוקד בשדה קלט/עריכה — שם הקיצור אינו פועל. */
  inEditableTarget: boolean;
  /** תפריט הקשר, דיאלוג דיווח או דיאלוג אחר פתוחים כרגע. */
  dialogOpen: boolean;
  /** קיים תוכן חלונית לחיפוש בו בחירה. */
  hasContainer: boolean;
  /** קיים טקסט מסומן לא ריק. */
  hasSelection: boolean;
  /** פריט המפרש שאליו מכוונת הבחירה, אם זוהה. */
  item: CommentaryReportItem | null;
}

export type CommentaryReportShortcutAction = 'report' | 'blocked';

/**
 * הכרעת קיצור הדיווח מחלונית המפרשים.
 * מקור: lib/text_book/view/page_shape/simple_text_viewer.dart (_handleCommentaryKeyEvent →
 * CommentaryKeyAction.reportError) — הפעולה פועלת רק כשיש טקסט מסומן בחלונית
 * הפעילה והספר המדווח רשמי; כשהדיווח אינו זמין הקיצור אינו פועל.
 */
export function resolveCommentaryReportShortcutAction(
  context: CommentaryReportShortcutContext,
  books: readonly CommentaryBookRef[] | null | undefined,
): CommentaryReportShortcutAction {
  if (!context.matches || context.dialogOpen || context.inEditableTarget) return 'blocked';
  if (!context.hasContainer || !context.hasSelection) return 'blocked';
  const item = context.item;
  if (!item) return 'blocked';
  const sourceBook = item.sourceBook.trim();
  if (!sourceBook) return 'blocked';
  if (!Number.isSafeInteger(item.line) || item.line <= 0) return 'blocked';
  if (!canReportCommentaryBookError(books, sourceBook)) return 'blocked';
  return 'report';
}
