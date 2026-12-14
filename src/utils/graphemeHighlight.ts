import { NIKUD_RE, TEAMIM_RE, type TextOpts } from './text';

/**
 * רינדור מדויק של טווחי קישור native (otzaria://open/book — endIndex/startOffset/endOffset).
 *
 * חוזה המקור (Otzaria, TextHighlightRange): ההיסטים הם גבולות grapheme בטקסט המקור
 * של השורה, אפס-בסיסיים, והסוף בלעדי; startLine/endLine הם מספרי שורות אפס-בסיסיים.
 *
 * שכבת התצוגה באתר עשויה להסיר ניקוד/טעמים/פיסוק או להחליף שמות קודש — לכן ההיסטים
 * מתורגמים מטקסט המקור אל טקסט התצוגה לפי אותן טרנספורמציות בדיוק (ראו processHtml),
 * ורק אז נעטפת תת-המחרוזת המדויקת בתג <mark>.
 */

/** אותו חוזה כמו TextHighlightRange של המקור. */
export interface ReaderGraphemeHighlightRange {
  startLine: number;
  endLine: number;
  startOffset: number;
  endOffset: number;
}

export interface LineGraphemeSlice {
  start: number;
  end: number;
}

export interface MappedGraphemeOffsets {
  start: number;
  end: number;
}

const HOLY_SOURCE_RE = /י[\u0591-\u05C7]*ה[\u0591-\u05C7]*ו[\u0591-\u05C7]*ה[\u0591-\u05C7]*/g;
const PUNCT_ONLY_RE = /^[.,:;!?]+$/u;

const segmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('und', { granularity: 'grapheme' })
    : null;

/** חלוקה למקטעי grapheme; בהיעדר Intl.Segmenter — לפי נקודות קוד. */
export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  if (segmenter) {
    const out: string[] = [];
    for (const item of segmenter.segment(text)) out.push(item.segment);
    return out;
  }
  return Array.from(text);
}

interface DisplayCluster {
  segment: string;
  /** מה שנשאר מהמקטע אחרי הסרת ניקוד/טעמים לפי ההגדרות. */
  kept: string;
  /** המקטע כולו נעלם בתצוגה (פיסוק מוסתר או שריד ריק). */
  dropped: boolean;
  /** מזהה רצף שם-קודש שהמקטע שייך לו; -1 אם אינו חלק משם קודש. */
  holy: number;
}

function isNikudChar(ch: string): boolean {
  NIKUD_RE.lastIndex = 0;
  return NIKUD_RE.test(ch);
}

function isTeamimChar(ch: string): boolean {
  TEAMIM_RE.lastIndex = 0;
  return TEAMIM_RE.test(ch);
}

function clustersOf(text: string): DisplayCluster[] {
  const out: DisplayCluster[] = [];
  for (const segment of splitGraphemes(text)) {
    out.push({ segment, kept: segment, dropped: false, holy: -1 });
  }
  return out;
}

/** מספר מקטעי ה-grapheme של טקסט המקור בשורה (צובר רק צמתי טקסט, כמו processHtml). */
export function lineGraphemeCount(sanitizedHtml: string): number {
  const parts = sanitizedHtml.split(/(<[^>]*>)/);
  let total = 0;
  for (let i = 0; i < parts.length; i += 2) {
    if (parts[i]) total += splitGraphemes(parts[i]).length;
  }
  return total;
}

/**
 * איזה חלק של השורה (בהיסטי grapheme של המקור) נמצא בטווח עבור שורה אחת:
 * שורת התחלה — מ-startOffset עד סוף השורה; שורות אמצעיות — השורה כולה;
 * שורת סיום — מ-0 עד endOffset. מחזיר null כשאין מה להדגיש בשורה זו.
 */
export function resolveLineGraphemeSlice(
  range: ReaderGraphemeHighlightRange,
  zeroBasedLine: number,
  lineGraphemeTotal: number,
): LineGraphemeSlice | null {
  if (
    !Number.isSafeInteger(range.startLine) ||
    !Number.isSafeInteger(range.endLine) ||
    !Number.isSafeInteger(range.startOffset) ||
    !Number.isSafeInteger(range.endOffset)
  ) {
    return null;
  }
  if (
    range.startLine < 0 ||
    range.endLine < range.startLine ||
    range.startOffset < 0 ||
    range.endOffset <= 0 ||
    (range.endLine === range.startLine && range.endOffset <= range.startOffset)
  ) {
    return null;
  }
  if (!Number.isSafeInteger(zeroBasedLine) || zeroBasedLine < range.startLine || zeroBasedLine > range.endLine) {
    return null;
  }
  if (!Number.isSafeInteger(lineGraphemeTotal) || lineGraphemeTotal <= 0) return null;

  const start = zeroBasedLine === range.startLine ? range.startOffset : 0;
  const end = Math.min(zeroBasedLine === range.endLine ? range.endOffset : lineGraphemeTotal, lineGraphemeTotal);
  if (start >= end) return null;
  return { start, end };
}

/**
 * חישוב גבולות התצוגה של חלק טקסט אחד — מראה את processHtml במדויק:
 * הסרת טעמים → הסרת ניקוד → החלפת שמות קודש → הסרת פיסוק.
 * text הוא טקסט התצוגה שנבנה בדיוק לפי אותם גבולות (יחידת תצוגה = מקטע grapheme).
 */
function partDisplayBoundaries(
  text: string,
  o: TextOpts,
): { startB: number[]; endB: number[]; displayCount: number; text: string } {
  const clusters = clustersOf(text);
  if (!clusters.length) return { startB: [], endB: [], displayCount: 0, text: '' };

  // שלב 1: הסרת טעמים/ניקוד בתוך כל מקטע, ובניית הטקסט החשוף לאיתור שמות קודש.
  let stripped = '';
  const keptRanges: Array<{ begin: number; end: number }> = [];
  for (const cluster of clusters) {
    let kept = '';
    for (const ch of Array.from(cluster.segment)) {
      if (!o.teamim && isTeamimChar(ch)) continue;
      if (!o.nikud && isNikudChar(ch)) continue;
      kept += ch;
    }
    cluster.kept = kept;
    keptRanges.push({ begin: stripped.length, end: stripped.length + kept.length });
    stripped += kept;
  }

  // שלב 2: זיהוי שמות קודש על הטקסט החשוף — אותו ביטוי ואותו סדר כמו processHtml.
  if (o.holyName !== 'יהוה') {
    for (const match of stripped.matchAll(HOLY_SOURCE_RE)) {
      const id = keptRanges.length; // מזהה ייחודי לכל התאמה
      const begin = match.index ?? 0;
      const end = begin + match[0].length;
      for (let i = 0; i < clusters.length; i++) {
        if (keptRanges[i].begin < end && keptRanges[i].end > begin) clusters[i].holy = id;
      }
    }
  }

  // שלב 3: פיסוק — מקטע שכולו פיסוק נעלם כשהפיסוק מוסתר.
  if (!o.punctuation) {
    for (const cluster of clusters) {
      if (cluster.holy < 0 && cluster.kept && PUNCT_ONLY_RE.test(cluster.kept)) cluster.dropped = true;
    }
  }

  // שלב 4: גבולות תצוגה. שם קודש מוחלף כולו בנוסח המועדף.
  const replacementClusters = o.holyName !== 'יהוה' ? Math.max(1, splitGraphemes(o.holyName).length) : 0;
  const startB: number[] = new Array(clusters.length);
  const endB: number[] = new Array(clusters.length);
  const displayTextParts: string[] = [];
  let cur = 0;
  let i = 0;
  while (i < clusters.length) {
    if (clusters[i].holy >= 0) {
      const id = clusters[i].holy;
      const unitStart = cur;
      const unitEnd = cur + replacementClusters;
      let j = i;
      while (j < clusters.length && clusters[j].holy === id) {
        startB[j] = unitStart;
        endB[j] = unitEnd;
        j++;
      }
      displayTextParts.push(o.holyName);
      cur = unitEnd;
      i = j;
      continue;
    }
    const dropped = clusters[i].dropped || !clusters[i].kept;
    startB[i] = cur;
    endB[i] = dropped ? cur : cur + 1;
    if (!dropped) displayTextParts.push(clusters[i].kept);
    else displayTextParts.push('');
    if (!dropped) cur += 1;
    i++;
  }
  return { startB, endB, displayCount: cur, text: displayTextParts.join('') };
}

/**
 * תרגום היסטי grapheme מטקסט המקור של השורה אל היסטים בטקסט התצוגה,
 * תוך שיקוף מדויק של טרנספורמציות processHtml על אותו HTML חשוף.
 * מחזיר null כשהמיפוי לא ישים (היסטים מחוץ לטווח או בחירה שנעלמה כולה).
 */
export function mapGraphemeOffsetsToDisplay(
  sanitizedHtml: string,
  startOffset: number,
  endOffset: number,
  o: TextOpts,
): MappedGraphemeOffsets | null {
  if (
    !Number.isSafeInteger(startOffset) ||
    !Number.isSafeInteger(endOffset) ||
    startOffset < 0 ||
    endOffset <= startOffset
  ) {
    return null;
  }

  const parts = sanitizedHtml.split(/(<[^>]*>)/);
  const partResults: Array<{ startB: number[]; endB: number[]; displayCount: number }> = [];
  let totalSource = 0;
  for (let i = 0; i < parts.length; i += 2) {
    const result = parts[i] ? partDisplayBoundaries(parts[i], o) : { startB: [], endB: [], displayCount: 0 };
    partResults.push(result);
    totalSource += result.startB.length;
  }
  if (totalSource === 0 || startOffset >= totalSource) return null;
  const clampedEnd = Math.min(endOffset, totalSource);
  if (clampedEnd <= startOffset) return null;

  let sourceCursor = 0;
  let displayCursor = 0;
  let mappedStart = -1;
  let mappedEnd = -1;
  for (const result of partResults) {
    for (let k = 0; k < result.startB.length; k++) {
      const global = sourceCursor + k;
      if (global === startOffset) mappedStart = displayCursor + result.startB[k];
      if (global === clampedEnd - 1) mappedEnd = displayCursor + result.endB[k];
    }
    sourceCursor += result.startB.length;
    displayCursor += result.displayCount;
  }
  if (mappedStart < 0 || mappedEnd < 0 || mappedEnd <= mappedStart) return null;
  return { start: mappedStart, end: mappedEnd };
}

/**
 * טקסט התצוגה של השורה ומספר מקטעי ה-grapheme שלו — נבנה עם אותן טרנספורמציות
 * ובאותם גבולות בדיוק כמו mapGraphemeOffsetsToDisplay, כך שהיסט בטקסט זה מתלכד
 * עם טבלת הגבולות של המיפוי ההפוך (locateDisplayOffsetsInSource).
 */
export function buildDisplayText(
  sanitizedHtml: string,
  o: TextOpts,
): { text: string; count: number } {
  const parts = sanitizedHtml.split(/(<[^>]*>)/);
  let text = '';
  let count = 0;
  for (let i = 0; i < parts.length; i += 2) {
    if (!parts[i]) continue;
    const result = partDisplayBoundaries(parts[i], o);
    text += result.text;
    count += result.displayCount;
  }
  return { text, count };
}

/**
 * המיפוי ההפוך של mapGraphemeOffsetsToDisplay: תרגום היסטי grapheme מטקסט התצוגה
 * אל היסטים בטקסט המקור של השורה — לבניית קישור native מדויק מהבחירה בצד השולח.
 * גבול שנופל בתוך שם קודש מוחלף מתרחב לכל השם (אי אפשר לפצל שם קודש במקור),
 * ומקטעי פיסוק שנעלמו אינם נכללים בטווח. מחזיר null כשהמיפוי לא ישים.
 */
export function locateDisplayOffsetsInSource(
  sanitizedHtml: string,
  displayStart: number,
  displayEnd: number,
  o: TextOpts,
): MappedGraphemeOffsets | null {
  if (
    !Number.isSafeInteger(displayStart) ||
    !Number.isSafeInteger(displayEnd) ||
    displayStart < 0 ||
    displayEnd <= displayStart
  ) {
    return null;
  }

  const parts = sanitizedHtml.split(/(<[^>]*>)/);
  let sourceCursor = 0;
  let displayCursor = 0;
  let sourceStart = -1;
  let sourceEnd = -1;
  for (let i = 0; i < parts.length; i += 2) {
    if (!parts[i]) continue;
    const result = partDisplayBoundaries(parts[i], o);
    for (let k = 0; k < result.startB.length; k++) {
      const globalSource = sourceCursor + k;
      const startB = displayCursor + result.startB[k];
      const endB = displayCursor + result.endB[k];
      const empty = endB <= startB;
      // גבול ההתחלה: המקטע הראשון שתצוגתו נמשכת מעבר ל-displayStart.
      if (sourceStart < 0 && !empty && endB > displayStart) sourceStart = globalSource;
      // גבול הסיום (בלעדי): המקטע האחרון שמוצג לפני displayEnd.
      if (!empty && startB < displayEnd) sourceEnd = globalSource + 1;
    }
    sourceCursor += result.startB.length;
    displayCursor += result.displayCount;
  }
  if (sourceStart < 0 || sourceEnd < 0 || sourceEnd <= sourceStart) return null;
  return { start: sourceStart, end: sourceEnd };
}

/**
 * עטיפת מקטעי ה-grapheme [startOffset, endOffset) של טקסט התצוגה ב-<mark class="hl">,
 * באותו אופן כמו highlightWords — על צמתי טקסט בלבד, בלי לשנות תוכן.
 */
export function highlightGraphemeRangeInHtml(html: string, startOffset: number, endOffset: number): string {
  if (
    !html ||
    !Number.isSafeInteger(startOffset) ||
    !Number.isSafeInteger(endOffset) ||
    endOffset <= startOffset
  ) {
    return html;
  }
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);

  let base = 0;
  for (const node of nodes) {
    const clusters = splitGraphemes(node.data);
    const first = base;
    const last = base + clusters.length;
    base = last;
    if (last <= startOffset) continue;
    if (first >= endOffset) break;

    const fragment = doc.createDocumentFragment();
    let plain = '';
    let marked = '';
    for (let i = 0; i < clusters.length; i++) {
      const global = first + i;
      if (global >= startOffset && global < endOffset) {
        if (plain) {
          fragment.append(doc.createTextNode(plain));
          plain = '';
        }
        marked += clusters[i];
      } else {
        if (marked) {
          const mark = doc.createElement('mark');
          mark.className = 'hl';
          mark.textContent = marked;
          fragment.append(mark);
          marked = '';
        }
        plain += clusters[i];
      }
    }
    if (plain) fragment.append(doc.createTextNode(plain));
    if (marked) {
      const mark = doc.createElement('mark');
      mark.className = 'hl';
      mark.textContent = marked;
      fragment.append(mark);
    }
    node.replaceWith(fragment);
  }
  return doc.body.innerHTML;
}
