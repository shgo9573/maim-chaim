/**
 * קישורי כיסוי (link_coverage) — שורות הביניים של קישורי טווח רב-שורתיים.
 *
 * במקור (Otzaria/otzaria:dev, קריאה בלבד) שאילתות הקישורים בונות CTE
 * `anchors(linkId, anchorLineId)` שכולל זרוע כיסוי מלבד זרוע ה-anchor הישירה:
 *   - בצד המקור השמור (שאילתה קדמית): `SELECT lc.linkId, lc.lineId FROM
 *     link_coverage lc JOIN link cl ON cl.id = lc.linkId WHERE lc.side = 0
 *     AND cl.sourceBookId = ?` — כך קישור שהמקור שלו משתרע על כמה שורות
 *     מופיע בכל שורה שהוא מכסה.
 *   - בצד היעד (שאילתה הפוכה): `... WHERE lc.side = 1 AND cl.targetBookId = ?`
 *     — כך קישור שהצד התלוי שלו משתרע על כמה שורות מופיע בכל שורה בטווח.
 * כאן נמצאים שני עזרים טהורים: מיפוי הצד לפי הכיוון המוצג, ו-dedup יציב של
 * שורות מאוחדות (זרוע ישירה + זרוע כיסוי, וכן כיוונים חופפים בספר-עצמו —
 * מקביל ל-hasNonOverlappingSameBookTarget במקור: שורה המכוסה בשני הצדדים
 * של קישור ספר-עצמי מוצגת פעם אחת, מהכיוון היוצא).
 */

export type ReaderLinkDirection = 'outgoing' | 'incoming';

/**
 * צד ה-coverage של השורה המוצגה לפי הכיוון: outgoing → 0 (השורה המוצגת היא
 * צד המקור השמור של הקישור, כמו הזרוע הקדמית במקור), incoming → 1 (השורה
 * המוצגת היא צד היעד, כמו הזרוע ההפוכה במקור).
 * שימו לב: זהו ההופך של readerLinkRangeEndSide — קצה-הטווח נמדד בצד
 * המקושר, ואילו הכיסוי נמדד בצד המוצג.
 */
export function readerLinkCoverageSide(direction: ReaderLinkDirection): 0 | 1 {
  return direction === 'outgoing' ? 0 : 1;
}

function linkRowKey(id: unknown, direction: ReaderLinkDirection): string | null {
  if (id == null || id === '') return null;
  return String(id) + '|' + direction;
}

/**
 * dedup יציב לשורות קישורים של שורה אחת לאחר איחוד זרועות:
 * 1. זהות (id, direction): הראשון גובר — הזרוע הישירה באה לפני זרוע הכיסוי
 *    ב-UNION ALL, כך ששורת ה-anchor הישירה נשמרת (מקביל ל-mergeLinksByIdentity
 *    במקור שממזג קישורים כפולים לפי זהות קישור ולא לפי שורת כיסוי).
 * 2. כיוונים חופפים: אם אותו קישור מופיע גם יוצא וגם נכנס באותה שורה
 *    (טווחי מקור/יעד חופפים בקישור ספר-עצמו), נשמר היוצא בלבד — מקביל
 *    ל-hasNonOverlappingSameBookTarget במקור, ששולל את ההצגה ההפוכה כששורת
 *    היעד עצמה מכוסה בצד המקור.
 * שורות בלי id שמיש אינן מתדדפות (מזהה חסר אינו מעיד על כפילות). הסדר
 * המקורי נשמר במלואו (מיון orderIndex של השאילתה).
 */
export function dedupeReaderLinkRows<
  T extends { id: unknown; direction: ReaderLinkDirection },
>(rows: readonly T[]): T[] {
  const outgoingIds = new Set<string>();
  for (const row of rows) {
    if (row.direction !== 'outgoing') continue;
    if (row.id == null || row.id === '') continue;
    outgoingIds.add(String(row.id));
  }
  const seen = new Set<string>();
  const result: T[] = [];
  for (const row of rows) {
    if (
      row.direction === 'incoming' &&
      row.id != null &&
      row.id !== '' &&
      outgoingIds.has(String(row.id))
    ) {
      continue;
    }
    const key = linkRowKey(row.id, row.direction);
    if (key != null) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    result.push(row);
  }
  return result;
}
