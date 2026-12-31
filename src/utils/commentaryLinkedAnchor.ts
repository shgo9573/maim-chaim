import {
  projectReaderAnchorSpans,
  visibleOffsetToRawIndex,
  type ReaderAnchorNote,
} from './readerAnchors';

/**
 * עוגן הציטוט בתוך קטע המפרש בפאנל המפרשים — מקביל ל-highlight של
 * linkedAnchorSpan/wrapVisibleRange במקור (panel_anchor_links של אוצריא).
 *
 * לקישור מפרש שנטען לשורת הטקסט, השדות linkedAnchorStart/End מגיעים מצד
 * המקושר של link_anchor (צד 1-מוצג) — כלומר הם נמדדים על שורת ה-HTML
 * הגולמית של המפרש עצמו, בדיוק התוכן שהפאנל מציג. החוזה זהה לצינור העוגנים
 * הקיים: אופסטים של *תווים גלויים* (תגי HTML אינם נספרים, entity נספר
 * כתו אחד, מוסכמת line.charCount), סוף בלעדי, והטווח נמדד על השורה *עם
 * גופי הערות המסד שזורים במקומם* — ולכן לפני העטיפה מקרינים את הטווח
 * דרך projectReaderAnchorSpans (אותה הקרנה של סמני העוגנים הקיימים).
 *
 * עטיפת הטווח ב-HTML מקבילה ל-wrapHtmlRanges במקור: העטיפה נסגרת
 * ונפתחת מחדש סביב תגיות לא-מאוזנות כדי שלא ייווצר HTML מוצלח. התוצאה
 * היא span לא-אינטראקטיבי (בניגוד לציטוטי העוגנים של הקורא, שהם <a>),
 * בצבע הנושא ובלי קו תחתון — כמו class="link-anchor-range" במקור.
 */

/** טווח ציטוט תווים-גלויים ([start, end), סוף בלעדי) בשורת המפרש. */
export interface CommentaryLinkedAnchorSpan {
  start: number;
  end: number;
}

/**
 * חילוץ טווח הציטוט המקושר מתוך קישור. מחזיר null כשאין טווח תקין —
 * עוגן-נקודה (end חסר או קטן/שווה ל-start), ערכים לא-שלמים או שליליים.
 * מקביל ל-linkedAnchorSpan במקור שדורש end > start.
 */
export function buildCommentaryLinkedAnchorSpan(link: {
  linkedAnchorStart?: number | string | null;
  linkedAnchorEnd?: number | string | null;
}): CommentaryLinkedAnchorSpan | null {
  const rawStart = link.linkedAnchorStart;
  const rawEnd = link.linkedAnchorEnd;
  if (rawStart == null || rawEnd == null) return null;
  const start = Number(rawStart);
  const end = Number(rawEnd);
  if (!Number.isSafeInteger(start) || start < 0) return null;
  if (!Number.isSafeInteger(end) || end <= start) return null;
  return { start, end };
}

/**
 * הקרנת טווח הציטוט על השורה השמורה (בלי גופי הערות) — מקביל לקריאה ל-
 * projectAnchorSpans עם note: null במקור. כשהטווח שוכן כולו בתוך גוף הערה
 * או קורס אחרי ההקרנה — null.
 */
export function commentaryLinkedAnchorStoredSpan(
  span: CommentaryLinkedAnchorSpan,
  notes: readonly ReaderAnchorNote[],
): CommentaryLinkedAnchorSpan | null {
  const [first] = projectReaderAnchorSpans([{ start: span.start, end: span.end }], notes);
  return first && typeof first.end === 'number' && first.end > first.start
    ? { start: first.start, end: first.end }
    : null;
}

/**
 * הקרנת טווח הציטוט לתוך גוף הערה [noteIndex] — מקביל ל-«אז גם בהערה» במקור:
 * החלק של הציטוט שנופל בתוך גוף ההערה מוחזר בקואורדינטות גוף ההערה עצמו.
 */
export function commentaryLinkedAnchorNoteSpan(
  span: CommentaryLinkedAnchorSpan,
  notes: readonly ReaderAnchorNote[],
  noteIndex: number,
): CommentaryLinkedAnchorSpan | null {
  if (!Number.isSafeInteger(noteIndex) || noteIndex < 0) return null;
  const [first] = projectReaderAnchorSpans(
    [{ start: span.start, end: span.end }],
    notes,
    noteIndex,
  );
  return first && typeof first.end === 'number' && first.end > first.start
    ? { start: first.start, end: first.end }
    : null;
}

/** תג הפתיחה של הדגשת הציטוט — span לא-אינטראקטיבי בצבע הנושא. */
const LINKED_ANCHOR_OPEN_TAG = '<span class="link-anchor-range" style="color:var(--c-primary)">';
const LINKED_ANCHOR_CLOSE_TAG = '</span>';

/**
 * עטיפת טווח תווים-גלויים ב-HTML עם שמירת קינון תקין — העברה נאמנה של
 * wrapHtmlRanges/_appendWrapped מהמקור: תגיות מאוזנות בתוך הטווח נשארות
 * בתוך העטיפה, ותגיות לא-מאוזנות (נפתחות בטווח ונסגרות אחריו, או ההפך)
 * סוגרות ופותחות מחדש את העטיפה כדי למנוע HTML מוצלח.
 */
function appendWrapped(text: string, openTag: string, closeTag: string): string {
  const end = text.length;
  // שלב 1: איתור אינדקסי ה-'<' של תגיות לא-מאוזנות בטווח.
  const boundaries = new Set<number>();
  const openStack: number[] = [];
  let i = text.indexOf('<');
  while (i >= 0 && i < end) {
    const gt = text.indexOf('>', i);
    const tagEnd = (gt < 0 || gt >= end) ? end - 1 : gt;
    const isClose = i + 1 < end && text[i + 1] === '/';
    const isSelfClose = tagEnd > i && text[tagEnd - 1] === '/';
    if (isClose) {
      if (openStack.length) openStack.pop();
      else boundaries.add(i);
    } else if (!isSelfClose) {
      openStack.push(i);
    }
    i = text.indexOf('<', tagEnd + 1);
  }
  for (const boundary of openStack) boundaries.add(boundary);

  // שלב 2: בנייה — עוטפים רצפי טקסט, סוגרים/פותחים סביב תגיות-הגבול.
  let out = '';
  let wrapOpen = false;
  i = 0;
  while (i < end) {
    if (text[i] === '<') {
      const gt = text.indexOf('>', i);
      const tagEnd = (gt < 0 || gt >= end) ? end - 1 : gt;
      const isBoundary = boundaries.has(i);
      const isOpening = i + 1 < end && text[i + 1] !== '/' && text[tagEnd - 1] !== '/';
      if (isBoundary && wrapOpen) {
        out += closeTag;
        wrapOpen = false;
      } else if (!isBoundary && isOpening && !wrapOpen) {
        // תגית מאוזנת נפתחת בתוך העטיפה — אחרת `<b><span>…</b>…</span>`.
        out += openTag;
        wrapOpen = true;
      }
      out += text.slice(i, tagEnd + 1);
      i = tagEnd + 1;
    } else {
      if (!wrapOpen) {
        out += openTag;
        wrapOpen = true;
      }
      const lt = text.indexOf('<', i);
      const runEnd = (lt < 0 || lt > end) ? end : lt;
      out += text.slice(i, runEnd);
      i = runEnd;
    }
  }
  if (wrapOpen) out += closeTag;
  return out;
}

/**
 * עטיפת טווח תווים-גלויים [start, end) של שורת HTML בתגי פתיחה/סגירה,
 * בתרגום האופסטים הגלויים לגולמיים (מקביל wrapVisibleRange במקור).
 * טווח פגום/ריק או שאינו מכסה תווים גלויים — השורה חוזרת ללא שינוי.
 */
export function wrapCommentaryLinkedAnchorHtml(
  html: string,
  start: number,
  end: number,
): string {
  if (!html || start < 0 || end <= start) return html;
  const rawStart = visibleOffsetToRawIndex(html, start);
  const rawEnd = visibleOffsetToRawIndex(html, end);
  if (rawStart >= rawEnd) return html;
  return html.slice(0, rawStart)
    + appendWrapped(html.slice(rawStart, rawEnd), LINKED_ANCHOR_OPEN_TAG, LINKED_ANCHOR_CLOSE_TAG)
    + html.slice(rawEnd);
}

/**
 * עטיפת הציטוט המקושר על שורת המפרש כפי שהיא מוצגת: הטווח מוקרן דרך
 * הערות המסד של השורה ואז נעטף ב-HTML. בלי טווח תקין או בלי חלק בשורה
 * השמורה — השורה חוזרת ללא שינוי.
 */
export function applyCommentaryLinkedAnchorHtml(
  html: string,
  span: CommentaryLinkedAnchorSpan | null | undefined,
  notes: readonly ReaderAnchorNote[],
): string {
  if (!span || !html) return html;
  const stored = commentaryLinkedAnchorStoredSpan(span, notes);
  if (!stored) return html;
  return wrapCommentaryLinkedAnchorHtml(html, stored.start, stored.end);
}
