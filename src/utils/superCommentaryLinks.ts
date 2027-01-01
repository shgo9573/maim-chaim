import type { CommentaryLink, LinksResponse } from '../types';
import { isReaderDependentTextLink } from './readerReferenceContextMenu';
import { hasCommentaryTargetRange } from './commentaryRangeContent';

/**
 * מפרש-על (למשל «שער הציון» על «רש״י») אינו מקושר לספר הראשי ישירות; השרשרת
 * עוברת דרך שורות המפרש. מקביל ל-`super_commentary_links.dart` של Otzaria
 * (lib/text_book/view/page_shape/utils), מותאם למודל CommentaryLink של האתר:
 * טווח היעד של המפרש (lineEnd מתוך link_range) משתתף בהרכבה — המקור מרכיב
 * דרך כל שורה מ-index2 ועד index2End ומעתיק את index2End/heRefEnd של הקישור
 * המהורכב. קצה-הטווח בצד המוצג (index1End) אינו נדרש כאן: האתר שולף קישורים
 * לכל שורה בנפרד ו-link_coverage מחזיר את הקישור על כל שורה שהוא מכסה.
 */

/**
 * גבול הגנה להרחבת טווח שורות-הורה לקישור אחד — גודל חלון הטעינה של
 * SuperCommentaryLinkLoader במקור (150 שורות). טווח עצום מעבר לכך לא מרחיב
 * את הבקשות, כדי שנתון פגום לא יצוף את ה-API בבקשות לכל שורה.
 */
const MAX_PARENT_RANGE_EXPANSION = 150;

export interface ComposedSuperCommentaryLink extends CommentaryLink {
  /** מזהה קבוע: הקישור הורכב משתי שכבות ולא נשלף ישירות. */
  composed: true;
  /** שורת הספר הראשי שהקישור המהורכב מתחבר אליה. */
  mainLine: number;
  /** ספר המפרש שדרכו עוברת השרשרת. */
  parentBook: string;
  /** שורת המפרש שדרכה נמצא הקישור אל המפרש-על. */
  parentLine: number;
}

/** קבוצת מפרש-על אחת לשורה הראשית: כותרת הספר והקישורים המהורכבים שלו. */
export interface SuperCommentaryGroup {
  sourceBook: string;
  links: ComposedSuperCommentaryLink[];
}

/** זיהוי קישור שהורכב משתי שכבות (ראשי←מפרש←מפרש-על). */
export function isComposedSuperCommentaryLink(
  link: CommentaryLink,
): link is ComposedSuperCommentaryLink {
  return (link as Partial<ComposedSuperCommentaryLink>).composed === true;
}

/**
 * שורות המפרש (עולות) שאליהן מכוונים הקישורים התלויים-בטקסט מהשורה הראשית
 * אל ספר המפרש הנתון, כולל כל שורות טווח היעד (line..lineEnd). מקביל
 * לאיטרציה `mainLink.index2..(index2End ?? index2)` של mainToParent במקור:
 * מפרש-על שתלוי בשורת המשך של מפרש בטווח מרונדר גם הוא מורכב.
 */
export function parentLinesForCommentary(
  links: readonly CommentaryLink[],
  parentTitle: string,
): number[] {
  const seen = new Set<number>();
  for (const link of links) {
    if (link.sourceBook !== parentTitle) continue;
    if (!isReaderDependentTextLink(link.category)) continue;
    if (!Number.isSafeInteger(link.line)) continue;
    seen.add(link.line);
    if (!hasCommentaryTargetRange(link)) continue;
    // היצרות טיפוס בלבד — hasCommentaryTargetRange כבר אימת את הטווח.
    const rangeEnd = link.lineEnd;
    if (rangeEnd == null) continue;
    // מקביל ל-`for (var line = mainLink.index2; line <= last; line++)` —
    // עם גבול ההגנה של חלון המקור כדי שטווח עצום לא יצוף בקשות.
    const last = Math.min(rangeEnd, link.line + MAX_PARENT_RANGE_EXPANSION);
    for (let line = link.line + 1; line <= last; line++) seen.add(line);
  }
  return Array.from(seen).sort((a, b) => a - b);
}

/**
 * כותרות מפרשי-העל מתוך תשובות קישורי שורת המפרש: יעדים תלויי-טקסט שאינם
 * הספר הראשי, אינם המפרש עצמו ואינם מפרשים ישירים של הספר הראשי. מקביל
 * ל-`superCommentatorTitles` במקור; ההבדל — באתר גם כותרת המפרש עצמו נשללת,
 * כי תשובת ה-API מערבבת שני כיווני קישור ואין למקור חשש כזה.
 */
export function superCommentatorTitlesFromParentResponses(
  parentResponses: readonly LinksResponse[],
  mainBookTitle: string,
  parentTitle: string,
  directCommentators: readonly string[],
): string[] {
  const mainTitle = mainBookTitle.trim();
  const parentName = parentTitle.trim();
  const direct = new Set(directCommentators.map((title) => title.trim()));
  const titles = new Set<string>();
  for (const response of parentResponses) {
    for (const link of response.links ?? []) {
      const title = link.sourceBook.trim();
      if (!title || title === mainTitle || title === parentName) continue;
      if (direct.has(title)) continue;
      if (!isReaderDependentTextLink(link.category)) continue;
      titles.add(title);
    }
  }
  return Array.from(titles).sort((a, b) => a.localeCompare(b, 'he'));
}

/**
 * מרכיב קישורי ראשי←מפרש-על דרך שורות המפרש: לכל קישור תלוי מהשורה הראשית
 * אל שורת המפרש p, כל קישור תלוי מתשובות שורת p אל ספר המפרש-על בשורה s
 * מתורגם לקישור ראשי←מפרש-על. ממוין לפי שורת המפרש-על וללא כפילויות לפי
 * (שורת ראשי, ספר מפרש-על, שורת מפרש-על). מקביל ל-`composeSuperCommentaryLinks`.
 */
export function composeSuperCommentaryLinks({
  mainLine,
  mainLinks,
  parentResponses,
  parentTitle,
  superTitle,
}: {
  mainLine: number;
  mainLinks: readonly CommentaryLink[];
  parentResponses: readonly LinksResponse[];
  parentTitle: string;
  superTitle: string;
}): ComposedSuperCommentaryLink[] {
  const parentLines = new Set(parentLinesForCommentary(mainLinks, parentTitle));
  const seen = new Set<string>();
  const composed: ComposedSuperCommentaryLink[] = [];
  for (const response of parentResponses) {
    for (const link of response.links ?? []) {
      if (link.sourceBook !== superTitle) continue;
      if (!isReaderDependentTextLink(link.category)) continue;
      // הקישור תקף רק אם שורת המפרש שאליה מכוון הראשי היא זו שנשלפה.
      if (!parentLines.has(response.line)) continue;
      if (!Number.isSafeInteger(link.line)) continue;
      // מקביל ל-`seen` של המקור: הראשון שנתקל זוכה.
      const key = `${mainLine}\u0000${superTitle}\u0000${link.line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // מקביל להעתקת `index2End: superLink.index2End, heRefEnd:
      // superLink.heRefEnd` במקור: טווח היעד של קישור המפרש-על נשמר
      // בקישור המהורכב, כדי שתצוגה רב-שורתית (CommentaryRangeText)
      // וסיומות הטווח בכתובות יעבדו גם לו. עוגני-המילה לא מועתקים —
      // גם במקור ה-Link המהורכב נבנה בלהם (ברירות מחדל) והעיטורים נטענים
      // באתר לפי (ספר יעד, שורה) ולא מהקישור.
      composed.push({
        composed: true,
        targetBookId: link.targetBookId,
        sourceBook: superTitle,
        category: link.category,
        line: link.line,
        text: link.text,
        dibburHamatchil: link.dibburHamatchil,
        isLineMatch: true,
        ...(link.heRefEnd != null ? { heRefEnd: link.heRefEnd } : {}),
        ...(link.lineEnd != null ? { lineEnd: link.lineEnd } : {}),
        mainLine,
        parentBook: parentTitle,
        parentLine: response.line,
      });
    }
  }
  composed.sort(
    (a, b) => a.line - b.line || a.parentLine - b.parentLine,
  );
  return composed;
}

/**
 * מרכיב את כל קבוצות מפרשי-העל של שורה ראשית אחת מתוך תשובות קישורי שורות
 * המפרש, מקובצות לפי כותרת ספר המפרש-על. בניגוד למקור, שמשייך כל מפרש-על
 * למפרש הראשון שבו הוא נתגלה (לצורך טורי תצוגה), כאן ההרכבה נעשית דרך כל
 * המפרשים שנשלפו והכפילויות נגוזות גלובלית — שקול נתונית לשורה אחת.
 */
export function composeSuperCommentaryGroups({
  mainLine,
  mainLinks,
  responsesByParent,
  mainBookTitle,
  directCommentators,
}: {
  mainLine: number;
  mainLinks: readonly CommentaryLink[];
  responsesByParent: ReadonlyMap<string, readonly LinksResponse[]>;
  mainBookTitle: string;
  directCommentators: readonly string[];
}): SuperCommentaryGroup[] {
  const linksBySuper = new Map<string, ComposedSuperCommentaryLink[]>();
  for (const [parentTitle, responses] of responsesByParent) {
    if (responses.length === 0) continue;
    const superTitles = superCommentatorTitlesFromParentResponses(
      responses,
      mainBookTitle,
      parentTitle,
      directCommentators,
    );
    for (const superTitle of superTitles) {
      const links = composeSuperCommentaryLinks({
        mainLine,
        mainLinks,
        parentResponses: responses,
        parentTitle,
        superTitle,
      });
      if (links.length === 0) continue;
      const merged = linksBySuper.get(superTitle) ?? [];
      merged.push(...links);
      linksBySuper.set(superTitle, merged);
    }
  }
  // אותו מפרש-על דרך כמה מפרשים מתמזג לקבוצה אחת: גזירת כפילויות גלובלית
  // (שורת מפרש-על זהה דרך שני מפרשים — הראשון זוכה) ומיון לפי שורת המפרש-על.
  const groups: SuperCommentaryGroup[] = [];
  for (const [sourceBook, links] of linksBySuper) {
    const unique = dedupeSuperCommentaryLinks(links, []);
    unique.sort((a, b) => a.line - b.line || a.parentLine - b.parentLine);
    groups.push({ sourceBook, links: unique });
  }
  return groups;
}

/**
 * גוזר כפילויות בין קישורים מהורכבים לקישורים ישירים קיימים ובין עצמם:
 * זוג (ספר, שורה) שכבר מופיע ישירות בשורה הראשית אינו מתווסף שוב.
 */
export function dedupeSuperCommentaryLinks(
  superLinks: readonly ComposedSuperCommentaryLink[],
  directLinks: readonly CommentaryLink[],
): ComposedSuperCommentaryLink[] {
  const directKeys = new Set(
    directLinks.map((link) => `${link.sourceBook}\u0000${link.line}`),
  );
  const seen = new Set<string>();
  const result: ComposedSuperCommentaryLink[] = [];
  for (const link of superLinks) {
    const key = `${link.sourceBook}\u0000${link.line}`;
    if (directKeys.has(key) || seen.has(key)) continue;
    seen.add(key);
    result.push(link);
  }
  return result;
}

/** מפרש-על אחד עם שיוך ההורה שדרכו נתגלה. */
export interface SuperCommentatorInfo {
  title: string;
  parent: string;
}

/**
 * שיוך מפרש-על ← המפרש שעליו הוא מפרש, לפי סדר הופעת הקישורים המהורכבים:
 * מפרש-על של כמה מפרשים משויך לראשון שבהם — מקביל ל-`superCommentatorParents`
 * במקור (super_commentary_links.dart). הסדר שומר על סדר ההופעה הראשונה.
 */
export function superCommentatorParentsFromLinks(
  superLinks: readonly ComposedSuperCommentaryLink[],
): SuperCommentatorInfo[] {
  const seen = new Map<string, string>();
  for (const link of superLinks) {
    const title = link.sourceBook.trim();
    const parent = link.parentBook.trim();
    if (!title || !parent) continue;
    if (!seen.has(title)) seen.set(title, parent);
  }
  return Array.from(seen, ([title, parent]) => ({ title, parent }));
}

/** תוצאה של אצוות בקשות טעינת מפרשי-על: התשובות שהצליחו ומספר הכשלים. */
export interface SuperRequestOutcomes {
  fulfilled: Array<{ parentTitle: string; response: LinksResponse }>;
  failed: number;
}

/**
 * חלוקת תוצאות Promise.allSettled של שליפות שורות מפרש: המצליחות נשמרות
 * בסדרן והכשלים נמנים, כדי שהתוצאות החלקיות יוצגו והודעה אחת תדווח על
 * הכשלים במקום השתקה שקטה.
 */
export function partitionSuperRequestOutcomes(
  outcomes: ReadonlyArray<PromiseSettledResult<{ parentTitle: string; response: LinksResponse }>>,
): SuperRequestOutcomes {
  const fulfilled: Array<{ parentTitle: string; response: LinksResponse }> = [];
  let failed = 0;
  for (const outcome of outcomes) {
    if (outcome.status === 'fulfilled') fulfilled.push(outcome.value);
    else failed += 1;
  }
  return { fulfilled, failed };
}
