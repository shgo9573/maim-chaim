import type { CommentaryLink } from '../types/otzaria.js';
import type { ContentLine } from '../types.js';

/**
 * האם לקישור המפרש יש טווח יעד רב-שורות — מקביל לבדיקת index2 > index2End
 * במקור (panel_anchor_links). lineEnd חסר, לא-שלם, או קטן/שווה ל-line
 * אינו טווח: הפריט מוצג כשורה יחידה בדיוק כקודם.
 */
export function hasCommentaryTargetRange(link: { line: number; lineEnd?: number }): boolean {
  const lineEnd = link.lineEnd;
  if (lineEnd == null) return false;
  if (!Number.isSafeInteger(link.line) || !Number.isSafeInteger(lineEnd)) return false;
  return lineEnd > link.line;
}

/** מפתח מטמון יציב ל-(ספר, שורה, קצה-טווח) — מקביל למפתח המטמון של contentLines במקור. */
export function commentaryRangeCacheKey(
  bookId: number | string | undefined,
  line: number,
  lineEnd: number,
): string {
  return `${String(bookId ?? '')}:${line}:${lineEnd}`;
}

/**
 * סינון טווח כולל: מחזיק רק שורות ש-lineIndex שלהן ב-[line, lineEnd].
 * מקביל לסינון index1 >= index2 && index1 <= index2End במקור — ה-API
 * עשוי להחזיר גם שורות מחוץ לטווח (גבולות שונים), ולכן הסינון מפורש.
 * כפילויות לפי lineIndex מתמזגות (הראשונה גוברת) והסדר עולה יציב.
 */
export function filterCommentaryRangeLines(
  lines: readonly ContentLine[] | undefined,
  line: number,
  lineEnd: number,
): ContentLine[] {
  if (!lines?.length) return [];
  const seen = new Set<number>();
  const kept: ContentLine[] = [];
  for (const row of lines) {
    if (!Number.isSafeInteger(row.lineIndex)) continue;
    if (row.lineIndex < line || row.lineIndex > lineEnd) continue;
    if (seen.has(row.lineIndex)) continue;
    seen.add(row.lineIndex);
    kept.push(row);
  }
  kept.sort((a, b) => a.lineIndex - b.lineIndex);
  return kept;
}

/**
 * אינדקסים צפויים בטווח שחסרים מהתוצאה — לאימות "שלא חסרה שורה"
 * (המקור טוען מ-index2 עד index2End כולל ומציג את מה שקיבל).
 */
export function missingCommentaryRangeRows(
  kept: readonly ContentLine[],
  line: number,
  lineEnd: number,
): number[] {
  const present = new Set(kept.map((row) => row.lineIndex));
  const missing: number[] = [];
  for (let index = line; index <= lineEnd; index++) {
    if (!present.has(index)) missing.push(index);
  }
  return missing;
}

/**
 * קישור-שורה לתצוגה: אותו מפרש, אותם מטא-נתונים, אבל השורה והטקסט
 * הם של שורת היעד המדויקת בטווח — כך CommentaryAnchorText טוען עוגנים
 * והערות לשורה הזו עצמה (מקביל ל-contentLines עם lineIndex במקור).
 */
export function toCommentaryRangeRowLink(link: CommentaryLink, row: ContentLine): CommentaryLink {
  return { ...link, line: row.lineIndex, text: row.content };
}
