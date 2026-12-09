export function adjustCommentaryFontSize(current: number | undefined, delta: number): number {
  const base = Number.isFinite(current) ? current as number : 18;
  return Math.max(10, Math.min(40, Math.round(base + delta)));
}

export function toggleCommentaryNikud(current: boolean | null, globalValue: boolean): boolean {
  return !(current ?? globalValue);
}

/**
 * הפעלה/כיבוי של מפרש (ישיר או מפרש-על) בבחירה המפורשת של כרטיסיית המפרשים.
 * [allNames] כולל גם מפרשי-על; null פירושו "הכול" (ברירת מחדל). התוצאה נשארת
 * בסדר [allNames], כך שבחירת מפרש-על נשמרת בפועל (בניגוד לסינון על רשימת
 * המפרשים הישירים בלבד), ושמות שאינם זמינים עוד מושמטים.
 */
export function toggleCommentatorInSelection(
  current: readonly string[] | null,
  name: string,
  allNames: readonly string[],
): string[] | null {
  const next = new Set(current ?? allNames);
  if (next.has(name)) next.delete(name);
  else next.add(name);
  const selected = allNames.filter((item) => next.has(item));
  return selected.length === allNames.length ? null : selected;
}
