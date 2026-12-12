import type { CommentaryLink, ID, LinksResponse } from '../types';
import { isReaderDependentTextLink } from './readerReferenceContextMenu';
import {
  composeSuperCommentaryGroups,
  dedupeSuperCommentaryLinks,
  parentLinesForCommentary,
  partitionSuperRequestOutcomes,
  type ComposedSuperCommentaryLink,
} from './superCommentaryLinks';

/**
 * זרימת טעינת מפרשי-על — הרכבה אסינכרונית טהורה של שרשרת ראשי←מפרש←מפרש-על.
 *
 * מקור: lib/text_book/view/page_shape/utils/super_commentary_links.dart ואופן
 * השימוש בו בחלונית המפרשים: שולפים קישורי שורות המפרש במקביל
 * (Promise.allSettled), מצרפים את המצליחות, מרכיבים קישורים מהורכבים וגוזרים
 * כפילויות מול קישורים ישירים. הורה שאינו ניתן ליישוב לספר יחיד בקטלוג
 * (חסר או כפול) מדולג — אין להמציא יעד. ביטול (שינוי שורה בזמן בקשות פעילות)
 * נבדק אחרי השלמת הבקשות ולפני החזרת התוצאה, כך שתשובה ישנה לא תוחל על שורה
 * חדשה; הסימון מועבר כפונקציית isCancelled כדי שאפשר יהיה לבדוק את התנהגות
 * הביטול בבדיקות טהורות.
 */

export interface SuperCommentaryFlowInput {
  /** שורת הספר הראשי שעבורה מרכיבים מפרשי-על (1-based). */
  mainLine: number;
  /** כותרת הספר הראשי — נשללת מזיהוי מפרשי-על. */
  mainBookTitle: string;
  /** קישורי השורה הראשית שכבר נטענו (ראשי←מפרש). */
  mainLinks: readonly CommentaryLink[];
  /** כותרות מפרשים ישירים של הספר הראשי — נשללות מזיהוי מפרשי-על. */
  directCommentators: readonly string[];
  /**
   * פתרון כותרת מפרש לספר יחיד בקטלוג. null = חסר או לא חד-משמעי — מדולג.
   * מקביל ל-findUniqueCommentaryBook מול הקטלוג.
   */
  resolveBook: (title: string) => { id: ID } | null;
  /** שליפת קישורי שורת מפרש אחת (מקביל ל-api.links). */
  fetchParentLinks: (bookId: ID, parentLine: number) => Promise<LinksResponse>;
  /** אמת = הבקשות התיישנו (למשל שורת הקורא השתנתה) ויש לזנוח את התוצאה. */
  isCancelled?: () => boolean;
}

export type SuperCommentaryFlowResult =
  | { status: 'cancelled' }
  | {
      status: 'completed';
      /** הקישורים המהורכבים שיוספו לרשימת המפרשים. */
      composed: ComposedSuperCommentaryLink[];
      /** מספר שליפות שורות המפרש שנכשלו. */
      failed: number;
      /** מספר שליפות שורות המפרש שנשלחו כלל. */
      requested: number;
    };

export async function runSuperCommentaryFlow(
  input: SuperCommentaryFlowInput,
): Promise<SuperCommentaryFlowResult> {
  const cancelled = () => input.isCancelled?.() === true;
  // הורי השרשרת: כל ספר מפרש ישיר בשורה שניתן ליישב לספר יחיד בקטלוג.
  const parents = new Map<string, ID>();
  for (const link of input.mainLinks) {
    if (!isReaderDependentTextLink(link.category)) continue;
    const title = link.sourceBook.trim();
    if (!title || parents.has(title)) continue;
    const book = input.resolveBook(title);
    if (!book) continue;
    parents.set(title, book.id);
  }
  const requests: Array<Promise<{ parentTitle: string; response: LinksResponse }>> = [];
  for (const [parentTitle, bookId] of parents) {
    for (const parentLine of parentLinesForCommentary(input.mainLinks, parentTitle)) {
      requests.push(
        input.fetchParentLinks(bookId, parentLine).then((response) => ({ parentTitle, response })),
      );
    }
  }
  if (requests.length === 0) {
    return { status: 'completed', composed: [], failed: 0, requested: 0 };
  }
  const settled = await Promise.allSettled(requests);
  if (cancelled()) return { status: 'cancelled' };
  // התוצאות שהצליחו נשמרות ומוצגות גם כשחלק מהבקשות נכשלות; הכשלים מדווחים
  // בהודעה אחת לכל שורה במקום השתקה שקטה.
  const { fulfilled, failed } = partitionSuperRequestOutcomes(settled);
  const responsesByParent = new Map<string, LinksResponse[]>();
  for (const { parentTitle, response } of fulfilled) {
    const list = responsesByParent.get(parentTitle) ?? [];
    list.push(response);
    responsesByParent.set(parentTitle, list);
  }
  const groups = composeSuperCommentaryGroups({
    mainLine: input.mainLine,
    mainLinks: input.mainLinks,
    responsesByParent,
    mainBookTitle: input.mainBookTitle,
    directCommentators: input.directCommentators,
  });
  const composed = dedupeSuperCommentaryLinks(
    groups.flatMap((group) => group.links),
    input.mainLinks,
  );
  if (cancelled()) return { status: 'cancelled' };
  return { status: 'completed', composed, failed, requested: requests.length };
}
