/**
 * דיווח על טעות בספר — מקבילת Web לפעולה בתוכנת אוצריא.
 *
 * מקור: lib/utils/ui/context_menu_utils.dart — הפעולה «דווח על טעות בספר»
 * (פלואנט error_circle_24_regular) נפתחת אחרי מפריד בסוף תפריט ההקשר, כאשר
 * הספר המדווח הוא מקור רשמי, ופותחת דיאלוג דיווח עם הקשר קפוא: ספר המקור,
 * שורת הדיווח והטקסט המסומן (ErrorReportHelper.showErrorReportDialog).
 * באתר כל הספרים מוגשים ממאגר המקור הרשמי, ולכן הפעולה זמינה תמיד שיש הקשר.
 *
 * שליחת הדיווח מתבצעת דרך נקודת המשוב הקיימת של האתר (POST /api/feedback
 * דרך api.submitFeedback) — ללא שינוי חוזה API או נקודת קצה.
 * המגבלה של השרת היא 5,000 תווים להודעה אחת; הלוגיקה כאן מבטיחה שההודעה
 * המורכבת לא תחרוג ממנה גם במקרה הגרוע.
 */

/** המגבלה בשרת להודעת משוב בודדת. */
export const BOOK_ERROR_REPORT_MESSAGE_LIMIT = 5000;
/** אורך מרבי של הקטע המצוטט בהודעת הדיווח. */
export const BOOK_ERROR_REPORT_QUOTE_LIMIT = 200;
/** אורך מרבי לשדות ההקשר הקפוא (שם ספר ומראה מקום). */
export const BOOK_ERROR_REPORT_FIELD_LIMIT = 200;
/**
 * אורך מרבי לתיאור הטעות שהמשתמש כותב.
 * נקבע כך שבמקרה הגרוע (כל שדות ההקשר באורך מרבי) ההודעה המורכבת כולה
 * לא תחרוג ממגבלת השרת של 5,000 תווים.
 */
export const BOOK_ERROR_REPORT_DESCRIPTION_LIMIT = 4200;

/** הקשר דיווח קפוא: נאסף בזמן פתיחת התפריט ואינו תלוי בניווט מאוחר יותר. */
export interface BookErrorReportContext {
  /** שם הספר שעליו מדווחים (הספר הראשי או ספר המפרש). */
  bookTitle: string;
  /** שורת הדיווח — 1-based כמו במקור. */
  line: number;
  /** מראה מקום של השורה, אם ידוע. */
  heRef?: string;
  /** הטקסט המסומן בזמן פתיחת התפריט, אם קיים. */
  selectedText?: string;
}

export type BookErrorReportValidation =
  | { ok: true; description: string }
  | { ok: false; error: string };

/** מקצר שדה הקשר קפוא לגבול המותר, עם סימון קיצוץ. */
function truncateContextField(value: string, limit: number = BOOK_ERROR_REPORT_FIELD_LIMIT): string {
  const trimmed = (value || '').trim();
  if (trimmed.length <= limit) return trimmed;
  if (limit <= 1) return trimmed.slice(0, Math.max(0, limit));
  return trimmed.slice(0, limit - 1).trimEnd() + '…';
}

function normalizeContext(context: BookErrorReportContext): Required<Pick<BookErrorReportContext, 'bookTitle' | 'line'>> & { heRef: string; selectedText: string } {
  const bookTitle = truncateContextField(context.bookTitle || '');
  const lineRaw = Number(context.line);
  const line = Number.isFinite(lineRaw) ? Math.max(1, Math.round(lineRaw)) : 1;
  return {
    bookTitle,
    line,
    heRef: truncateContextField(context.heRef || ''),
    selectedText: (context.selectedText || '').trim(),
  };
}

/** מקצר קטע מצוטט לגבול המותר, עם סימון קיצוץ. */
export function truncateBookErrorReportQuote(text: string, limit: number = BOOK_ERROR_REPORT_QUOTE_LIMIT): string {
  const trimmed = (text || '').trim();
  if (trimmed.length <= limit) return trimmed;
  if (limit <= 1) return trimmed.slice(0, Math.max(0, limit));
  return trimmed.slice(0, limit - 1).trimEnd() + '…';
}

/**
 * בודק את תיאור הטעות שהמשתמש כתב לפני השליחה.
 * מחזיר טקסט מנוקה בהצלחה, או הודעת שגיאה בעברית.
 */
export function validateBookErrorReportDescription(description: string): BookErrorReportValidation {
  const trimmed = (description || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'נא לכתוב תיאור הטעות.' };
  }
  if (trimmed.length > BOOK_ERROR_REPORT_DESCRIPTION_LIMIT) {
    return {
      ok: false,
      error: `תיאור הטעות ארוך מדי (מותר עד ${BOOK_ERROR_REPORT_DESCRIPTION_LIMIT.toLocaleString('he-IL')} תווים).`,
    };
  }
  return { ok: true, description: trimmed };
}

/**
 * בונה את הודעת הדיווח המובנית שנשלחת דרך נקודת המשוב הקיימת.
 * הפורמט קבוע כדי שהדיווח יהיה ניתן לזיהוי ולמיון במערכת הניהול,
 * בדומה להקשר הקפוא של דיאלוג הדיווח במקור.
 */
export function buildBookErrorReportMessage(
  context: BookErrorReportContext,
  description: string,
): string {
  const { bookTitle, line, heRef, selectedText } = normalizeContext(context);
  const valid = validateBookErrorReportDescription(description);
  if (!valid.ok) {
    throw new Error(valid.error);
  }

  const lines: string[] = ['דיווח על טעות בספר'];
  if (bookTitle) {
    lines.push(`ספר: ${bookTitle}`);
  }
  const location = heRef ? `${heRef} (שורה ${line})` : `שורה ${line}`;
  lines.push(`מיקום: ${location}`);
  const quote = truncateBookErrorReportQuote(selectedText);
  if (quote) {
    lines.push(`קטע מצוטט: ${quote}`);
  }
  lines.push('תיאור הטעות:');
  lines.push(valid.description);
  return lines.join('\n');
}
