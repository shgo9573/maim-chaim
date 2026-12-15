/**
 * הערות inline (footnotes) — מקבילת Web למפרש הווירטואלי «הערות» של התוכנה.
 *
 * מקור: lib/text_book/utils/inline_notes_utils.dart (notesForLines, hasInlineNotes),
 * lib/text_book/models/commentator_group.dart (kNotesCommentatorTitle = 'הערות') ו-
 * lib/text_book/view/commentary_list_base.dart (_NotesCommentaryWidget — כותרת
 * «הערות», רשימת גופי ההערות של השורה הנוכחית, ותפריט הקשר: העתק, העתק בלי ניקוד
 * ודיווח על טעות בספר).
 *
 * כל ערך ברשימה הוא מחרוזת HTML של גוף הערה. להערת HTML inline מצמידים — כמו
 * במקור — את ה-<sup> הצמוד לפניה כאשר בין ה-<sup> לגוף יש רווח לבן בלבד;
 * בלי <sup> צמוד מוחזר גוף ההערה בלבד.
 *
 * באתר האינדקס המאוחד של הערות השורה הוא: הערות HTML inline קודם, ואחר כך
 * הערות מסד (ContentLineNote) — בהתאם ל-convention שקבוע ב-readerBookNotes.ts
 * («Inline HTML footnotes precede database-backed notes»). לכן רשימת הכניסות
 * כאן ממזגת את שני הסוגים באותו סדר. בתוכנה כל ההערות הן inline בגוף הספר,
 * וזהו ההבדל המודע היחיד מול המקור.
 */
import type { ContentLineNote } from '../types';
import { stripTags } from './text';

/** כותרת המפרש הווירטואלי — זהה ל-kNotesCommentatorTitle במקור. */
export const INLINE_NOTES_COMMENTATOR_TITLE = 'הערות';

const FOOTNOTE_BODY = /<i\b[^>]*\bclass\s*=\s*["'][^"']*\bfootnote\b[^"']*["'][^>]*>([\s\S]*?)<\/i>/giu;
const SUP_OPEN = '<sup';
const SUP_CLOSE = '</sup>';

/**
 * בודק אם לפחות שורה אחת בתוכן מכילה גוף הערת inline.
 * מקביל ל-hasInlineNotes במקור — סריקה מוקדמת זולה לפני חילוץ מלא.
 */
export function hasInlineNotes(content: readonly string[]): boolean {
  for (const line of content) {
    if (!line || !line.includes('footnote')) continue;
    FOOTNOTE_BODY.lastIndex = 0;
    if (FOOTNOTE_BODY.test(line)) return true;
  }
  return false;
}

/**
 * מחלץ את גופי ההערות ה-inline מסט שורות לפי אינדקסים (0-based).
 * מקביל ל-notesForLines במקור: לכל הערה מצמידים אך ורק את ה-<sup> שמופיע
 * מיד לפניה (רווח לבן בלבד ביניהם), כדי שהכניסה תציג גם את אות ההפניה.
 * אינדקסים פגומים או מחוץ לטווח נדלגים בשקט.
 */
export function extractInlineNotesForLines(content: readonly string[], indexes: readonly number[]): string[] {
  const results: string[] = [];
  for (const idx of indexes) {
    if (!Number.isInteger(idx) || (idx as number) < 0 || (idx as number) >= content.length) continue;
    const line = content[idx as number];
    if (!line || !line.includes('footnote')) continue;
    FOOTNOTE_BODY.lastIndex = 0;
    for (const match of line.matchAll(FOOTNOTE_BODY)) {
      const body = match[1] ?? '';
      const before = line.slice(0, match.index ?? 0);
      const closeIdx = before.lastIndexOf(SUP_CLOSE);
      if (closeIdx >= 0) {
        const tail = before.slice(closeIdx + SUP_CLOSE.length);
        if (!tail.trim()) {
          const openIdx = before.lastIndexOf(SUP_OPEN, closeIdx);
          if (openIdx >= 0) {
            const supTag = before.slice(openIdx, closeIdx + SUP_CLOSE.length);
            results.push(`${supTag} ${body}`);
            continue;
          }
        }
      }
      results.push(body);
    }
  }
  return results;
}

/**
 * בונה את כניסות המפרש הווירטואלי «הערות» לשורה אחת: הערות HTML inline
 * (עם ה-<sup> הצמוד) ואחריהן גופי הערות המסד שאינם ריקים.
 */
export function collectInlineNoteEntries(lineHtml: string, databaseNotes: readonly ContentLineNote[] = []): string[] {
  const inline = extractInlineNotesForLines([lineHtml], [0]);
  const database = databaseNotes
    .map((note) => note?.body ?? '')
    .filter((body) => stripTags(body).trim().length > 0);
  return [...inline, ...database];
}

/**
 * החלטת הצגה של מקטע «הערות» ברשימת המפרשים.
 * מקביל ל-commentary_list_base: פעיל כשההערות נבחרו (או שאין בחירה מפורשת),
 * ולא מוצע כלל בצורת הדף (page_shape_screen מנער את kNotesCommentatorTitle
 * מהמפרשים הזמינים — «מפרש וירטואלי בלי קישורים»).
 */
export function shouldShowInlineNotesSection(params: {
  isTzuratHadaf: boolean;
  noteCount: number;
  allowed: boolean;
  hiddenByPreference: boolean;
}): boolean {
  if (params.isTzuratHadaf) return false;
  if (params.noteCount <= 0) return false;
  if (params.hiddenByPreference) return false;
  return params.allowed;
}
