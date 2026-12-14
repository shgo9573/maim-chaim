import { buildDisplayText, locateDisplayOffsetsInSource, splitGraphemes } from './graphemeHighlight';
import { isValidGraphemeRange, type ReaderGraphemeRange } from './readerLinks';
import type { TextOpts } from './text';

/**
 * חישוב טווח grapheme מדויק מתוך בחירת משתמש — הצד השולח של הקישור המדויק.
 *
 * הבחירה ב-DOM נמדדת בטקסט התצוגה (אחרי הסרת ניקוד/טעמים/פיסוק והחלפת שמות קודש
 * לפי ההגדרות), ולכן ההיסטים שנמדדו מה-DOM מאומתים מול טקסט התצוגה המחושב מהמקור,
 * ורק אז מתורגמים בחזרה להיסטים בטקסט המקור של השורה — החוזה של TextHighlightRange
 * במקור (Otzaria) ושל ה-parser באתר. כל חוסר התאמה מחזיר null (fail-closed):
 * עדיף שהפריט יהיה כבוי מאשר קישור שמדגיש טווח שגוי.
 */
export interface ReaderExactLinkInput {
  /** מספר שורה מבוסס-אחד של תחילת הבחירה. */
  startLine: number;
  /** מספר שורה מבוסס-אחד של סוף הבחירה (שווה ל-startLine בבחירה חד-שורתית). */
  endLine: number;
  /** ה-HTML המנוטרל של שורת ההתחלה (אותו מקור כמו שכבת ההדגשה המדויקת). */
  sanitizedStartHtml: string;
  /** ה-HTML המנוטרל של שורת הסיום — חובה בבחירה רב-שורתית. */
  sanitizedEndHtml?: string;
  /** מחרוזת הבחירה הקפואה (טקסט תצוגה). */
  selectedText: string;
  /** היסט grapheme בטקסט התצוגה של שורת ההתחלה עד לגבול הבחירה (מה-DOM). */
  displayStartHint?: number | null;
  /** היסט grapheme בטקסט התצוגה של שורת הסיום עד לגבול הבחירה (מה-DOM). */
  displayEndHint?: number | null;
  opts: TextOpts;
}

/** השוואה סלחנית לרווחים בלבד — גבולות הבחירה עשויים לכלול רווחים בקצוות. */
function normalizeForCompare(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}

export function computeReaderExactLinkRange(input: ReaderExactLinkInput): ReaderGraphemeRange | null {
  if (!Number.isSafeInteger(input.startLine) || input.startLine < 1) return null;
  if (!Number.isSafeInteger(input.endLine) || input.endLine < input.startLine) return null;
  const selected = input.selectedText.trim();
  if (!selected) return null;
  if (!input.sanitizedStartHtml) return null;

  // בלי היסטי DOM תקינים אין דרך למקם את הבחירה — fail-closed.
  if (!Number.isSafeInteger(input.displayStartHint) || input.displayStartHint! < 0) return null;
  if (!Number.isSafeInteger(input.displayEndHint) || input.displayEndHint! <= 0) return null;
  const displayStart = input.displayStartHint as number;
  const displayEnd = input.displayEndHint as number;

  if (input.endLine === input.startLine) {
    const { text, count } = buildDisplayText(input.sanitizedStartHtml, input.opts);
    if (displayStart >= count || displayEnd > count || displayStart >= displayEnd) return null;
    const expected = splitGraphemes(text).slice(displayStart, displayEnd).join('');
    if (normalizeForCompare(expected) !== normalizeForCompare(selected)) return null;
    const mapped = locateDisplayOffsetsInSource(input.sanitizedStartHtml, displayStart, displayEnd, input.opts);
    if (!mapped) return null;
    const range: ReaderGraphemeRange = {
      startLine: input.startLine - 1,
      endLine: input.startLine - 1,
      startOffset: mapped.start,
      endOffset: mapped.end,
    };
    return isValidGraphemeRange(range) ? range : null;
  }

  // בחירה רב-שורתית: בשורת ההתחלה הבחירה נמשכת עד סוף השורה, ובשורת הסיום מתחילת השורה.
  if (!input.sanitizedEndHtml) return null;
  const startDisplay = buildDisplayText(input.sanitizedStartHtml, input.opts);
  const endDisplay = buildDisplayText(input.sanitizedEndHtml, input.opts);
  if (displayStart >= startDisplay.count || displayEnd > endDisplay.count) return null;

  const firstPart = splitGraphemes(startDisplay.text).slice(displayStart).join('');
  const lastPart = splitGraphemes(endDisplay.text).slice(0, displayEnd).join('');
  if (!firstPart.trim() || !lastPart.trim()) return null;

  // אימות עקביות: הבחירה הקפואה צריכה להיפתח בחלק של שורת ההתחלה ולהיסגר בחלק של שורת הסיום.
  const normSelected = normalizeForCompare(selected);
  const normFirst = normalizeForCompare(firstPart);
  const normLast = normalizeForCompare(lastPart);
  if (
    !normSelected.startsWith(normFirst) ||
    !normSelected.endsWith(normLast) ||
    normSelected.length < normFirst.length + normLast.length
  ) {
    return null;
  }

  const startMapped = locateDisplayOffsetsInSource(input.sanitizedStartHtml, displayStart, startDisplay.count, input.opts);
  const endMapped = locateDisplayOffsetsInSource(input.sanitizedEndHtml, 0, displayEnd, input.opts);
  if (!startMapped || !endMapped) return null;
  const range: ReaderGraphemeRange = {
    startLine: input.startLine - 1,
    endLine: input.endLine - 1,
    startOffset: startMapped.start,
    endOffset: endMapped.end,
  };
  return isValidGraphemeRange(range) ? range : null;
}
