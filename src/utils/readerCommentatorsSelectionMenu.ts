import type { CommentaryLink } from '../types';

/**
 * פקדי בחירת המפרשים בתפריט ההקשר של הקורא — מקביל ל-`buildCommentatorsContextMenuChildren`
 * במקור אוצריא (lib/text_book/utils/commentators_context_menu.dart), מותאם למודל
 * הסינון של האתר: לכל ספר נשמרת רשימת מפרשים מוסתרים (`hidden`), וברירת המחדל
 * היא הצגת הכול. לכן הטוגל כאן פועל על גלוי/מוסתר (הוספה/הסרה מההסתרה) במקום
 * על בחירה מפורשת כמו במקור — התוצאה למשתמש זהה: סימון = המפרש מוצג.
 */

/** קבוצת מפרשים של שורה אחת: קטגוריית הקישור והמפרשים שבה לפי סדר הופעה. */
export interface ReaderCommentatorGroup {
  category: string;
  commentators: string[];
}

/**
 * מפרשי השורה הנוכחית מקובצים לפי קטגוריית הקישור — מקביל לקבוצות הדורות
 * של המקור (commentatorGroups): כל מפרש משויך לקטגוריה הראשונה שבה הופיע
 * (הראשון זוכה), וסדר הקבוצות והמפרשים נשמר לפי סדר ההופעה בשורה.
 */
export function paragraphCommentatorGroups(
  links: readonly CommentaryLink[],
): ReaderCommentatorGroup[] {
  const byCategory = new Map<string, string[]>();
  const owner = new Map<string, string>();
  for (const link of links) {
    const title = link.sourceBook.trim();
    if (!title || owner.has(title)) continue;
    const category = (link.category ?? '').trim() || 'מפרש';
    owner.set(title, category);
    const list = byCategory.get(category);
    if (list) list.push(title);
    else byCategory.set(category, [title]);
  }
  return Array.from(byCategory, ([category, commentators]) => ({ category, commentators }));
}

/** כל המפרשים של השורה, לפי סדר הקבוצות וסדר ההופעה בתוכן. */
export function paragraphCommentatorNames(
  groups: readonly ReaderCommentatorGroup[],
): string[] {
  return groups.flatMap((group) => group.commentators);
}

/**
 * האם כל המפרשים הנתונים גלויים — אינם נכללים ברשימת ההסתרה של הספר.
 * רשימת שמות ריקה נחשבת גלויה (אין מה להסתיר).
 */
export function allCommentatorsVisible(
  names: readonly string[],
  hidden: readonly string[],
): boolean {
  const hiddenSet = new Set(hidden);
  return names.every((name) => !hiddenSet.has(name));
}

/**
 * החלת גלוי/מוסתר על קבוצת מפרשים מול רשימת ההסתרה הנשמרת לכל ספר:
 * הצגה = הסרת השמות מההסתרה; הסתרה = הוספתם אליה. מחזיר רשימה חדשה
 * ללא שינוי הקלט, נטולת כפילויות, תוך שימור סדר השמות הקיימים.
 */
export function setCommentatorsVisibility(
  hidden: readonly string[],
  names: readonly string[],
  visible: boolean,
): string[] {
  if (visible) return hidden.filter((name) => !names.includes(name));
  const merged: string[] = [];
  const seen = new Set<string>();
  for (const name of hidden) {
    if (seen.has(name)) continue;
    seen.add(name);
    merged.push(name);
  }
  for (const name of names) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    merged.push(name);
  }
  return merged;
}
