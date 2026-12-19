import { splitGraphemes } from './graphemeHighlight';

/**
 * עוגן הציטוט בצד המקושר (link_anchor בצד 1-מוצג — linkedAnchorStart/End).
 *
 * חוזה המקור (Otzaria, lib/models/links.dart): האופסטים הם *תווים גלויים*
 * על שורת ה-HTML הגולמית של השורה המקושרת — תגי HTML אינם נספרים, entity
 * (`&...;`) נספר כתו אחד (מוסכמת line.charCount), והסוף בלעדי. עוגן-נקודה
 * (charEnd חסר) אינו מדגיש כלום, כמו wrapVisibleRange במקור שדורש end > start.
 *
 * בעת פתיחת הפניה מעוגנת הטווח מתורגם אל מקטעי grapheme של טקסט המקור
 * (על בסיס ה-HTML המטוהר, כמו קישורי native) ואז אל טקסט התצוגה דרך
 * mapGraphemeOffsetsToDisplay — כך הסרת ניקוד/טעמים/פיסוק והחלפת שמות קודש
 * נשמרות מדויקות. הערה: כמו בצינור ה-native, הבסיס הוא הטקסט המטוהר, ולכן
 * entity מרובה-יחידות (מעל BMP) נספר לפי יחידות ה-UTF-16 שלו לאחר הפענוח.
 */

/** טווח הציטוט כפי שיישמר ב-Highlight של הכרטיסייה הנפתחת. */
export interface LinkedAnchorHighlight {
  /** שורת היעד (1-based, כמו Highlight.line). */
  line: number;
  start: number;
  end: number;
}

/** טווח grapheme בטקסט המקור של השורה (אפס-בסיסי, סוף בלעדי). */
export interface LinkedAnchorGraphemeRange {
  start: number;
  end: number;
}

/**
 * בניית הדגשת העוגן-המקושר מתוך קישור מעוגן שנפתח. מחזיר null כשאין טווח
 * תקין להדגשה (עוגן-נקודה, ערכים חסרים/פגומים/שליליים) — הפתיחה עצמה
 * ממשיכה כרגיל עם selectLine בלבד.
 */
export function buildLinkedAnchorHighlight(
  link: { linkedAnchorStart?: number | string | null; linkedAnchorEnd?: number | string | null },
  targetLine: number,
): LinkedAnchorHighlight | null {
  if (!Number.isSafeInteger(targetLine) || targetLine < 1) return null;
  const start = Number(link.linkedAnchorStart);
  const end = Number(link.linkedAnchorEnd);
  if (!Number.isSafeInteger(start) || start < 0) return null;
  if (!Number.isSafeInteger(end) || end <= start) return null;
  return { line: targetLine, start, end };
}

/**
 * תרגום טווח תווים-גלויים ([start, end), מוסכמת link_anchor) אל מקטעי grapheme
 * בטקסט המקור של השורה — על אותו בסיס של mapGraphemeOffsetsToDisplay: צמתי
 * טקסט בלבד (תגים מדולגים), חלוקה ל-grapheme, רוחב cluster = יחידות UTF-16
 * שלו (entity מפוענח). גבול שנופל בתוך cluster אינו יכול לפצל אותו: תחילה
 * נכללת מתחילת ה-cluster, וסיום בלעדי כולל את ה-cluster כולו. היסט מעבר
 * לסוף השורה מוצמד לסופה; תחילה מעבר לסוף מחזיר null.
 */
export function visibleRangeToGraphemeRange(
  sanitizedHtml: string,
  start: number,
  end: number,
): LinkedAnchorGraphemeRange | null {
  if (
    !sanitizedHtml ||
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end <= start
  ) {
    return null;
  }
  const parts = sanitizedHtml.split(/(<[^>]*>)/);
  let visibleCursor = 0;
  let graphemeIndex = 0;
  let graphemeStart = -1;
  let graphemeEnd = -1;
  let totalGraphemes = 0;
  for (let p = 0; p < parts.length; p += 2) {
    if (!parts[p]) continue;
    for (const cluster of splitGraphemes(parts[p])) {
      const after = visibleCursor + cluster.length;
      if (graphemeStart < 0 && after > start) graphemeStart = graphemeIndex;
      if (graphemeEnd < 0 && after >= end) graphemeEnd = graphemeIndex + 1;
      visibleCursor = after;
      graphemeIndex++;
    }
    totalGraphemes = graphemeIndex;
  }
  if (graphemeStart < 0) return null;
  if (graphemeEnd < 0) graphemeEnd = totalGraphemes;
  if (graphemeEnd <= graphemeStart) return null;
  return { start: graphemeStart, end: graphemeEnd };
}
