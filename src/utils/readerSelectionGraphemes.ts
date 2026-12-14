import { splitGraphemes } from './graphemeHighlight';

/**
 * מדידת היסטי grapheme של גבולות בחירה בטקסט התצוגה של שורה בקורא.
 *
 * ה-DOM של השורה כולל קישוטים; היחידים שמוסיפים טקסט שאינו קיים במקור הם
 * סמני העוגנים הנקודתיים (a.reader-anchor.link-anchor — אות עילית שנוספה בתצוגה),
 * ולכן הם נמדדים מחוץ לחישוב. כל שאר הקישוטים (הדגשות, עיגול טווחים, הערות)
 * עוטפים טקסט קיים ואינם משפיעים על הספירה.
 */

const POINT_MARKER_SELECTOR = 'a.reader-anchor.link-anchor';

function isInsidePointMarker(node: Node): boolean {
  const parent = node.parentElement;
  return parent != null && parent.closest(POINT_MARKER_SELECTOR) != null;
}

function fragmentDisplayText(fragment: DocumentFragment): string {
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
  let out = '';
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (isInsidePointMarker(node)) continue;
    out += node.data;
  }
  return out;
}

/**
 * מספר מקטעי ה-grapheme של טקסט התצוגה בשורה מתחילת השורה ועד לגבול (container, offset).
 * מחזיר null כשהגבול אינו בתוך השורה או שמדידת הטווח נכשלה.
 */
export function getReaderDisplayGraphemeOffset(
  lineNode: HTMLElement,
  container: Node,
  offset: number,
): number | null {
  if (!container || !lineNode.contains(container)) return null;
  const doc = lineNode.ownerDocument ?? document;
  const prefix = doc.createRange();
  try {
    prefix.selectNodeContents(lineNode);
    prefix.setEnd(container, offset);
  } catch {
    return null;
  }
  const text = fragmentDisplayText(prefix.cloneContents());
  return splitGraphemes(text).length;
}
