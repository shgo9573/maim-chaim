import type { CommentaryLink } from '../types';
import { EXCLUDED_BOOK_NOTICE, isExcludedBook } from './bookFilter';
import { findUniqueReaderCommentaryBook } from './readerCommentaryContextMenu';
import { appendHeRefRangeSuffix } from './readerLinkRange';
import { buildLinkedAnchorHighlight } from './readerLinkedAnchor';

export interface ReaderReferenceMenuItem {
  key: string;
  bookId?: number | string;
  title: string;
  categoryLabel: string;
  line: number;
  reference: string;
  preview: string;
  /** עוגן הציטוט בצד המקושר (link_anchor בצד היעד): אופסטים גלויים, סוף בלעדי — להדגשה בעת פתיחה מהתפריט. */
  linkedAnchor?: { start: number; end: number };
}

const DEPENDENT_TEXT_TYPES = new Set([
  'COMMENTARY',
  'SUPER_COMMENTARY',
  'TARGUM',
  'MIDRASH',
  'PARSHANUT',
  'DIBUR_HAMATCHIL',
  'ELUCIDATION',
  'EXPLICATION',
  'FOOTNOTES',
]);

const HEBREW_DEPENDENT_TYPES = new Set([
  'מפרש',
  'פירוש',
  'תרגום',
  'מדרש',
  'פרשנות',
  'דיבור המתחיל',
  'ביאור',
  'הערות שוליים',
]);

const HEBREW_TYPE_ALIASES: Record<string, string> = {
  'פירוש': 'COMMENTARY',
  'תרגום': 'TARGUM',
  'הפניה': 'REFERENCE',
  'מקור': 'SOURCE',
  'אחר': 'OTHER',
};

const TYPE_ALIASES: Record<string, string> = {
  SUPERCOMMENTARY: 'SUPER_COMMENTARY',
  MISHNAHINTALMUD: 'MISHNAH_IN_TALMUD',
  RELATEDPASSAGE: 'RELATED_PASSAGE',
  QUOTATIONAUTO: 'QUOTATION_AUTO',
  QUOTATIONAUTOTANAKH: 'QUOTATION_AUTO_TANAKH',
  SIFREIMITZVOT: 'SIFREI_MITZVOT',
  SIFREI_MITSVOT: 'SIFREI_MITZVOT',
  ELLUCIDATION: 'ELUCIDATION',
  FOOTNOTE: 'FOOTNOTES',
  NONE: 'OTHER',
  'EIN_MISHPAT_/_NER_MITSVAH': 'EIN_MISHPAT',
  'EIN_MISHPAT_/_NER_MITZVAH': 'EIN_MISHPAT',
};

const TYPE_LABELS: Record<string, string> = {
  COMMENTARY: 'פירוש',
  SUPER_COMMENTARY: 'פירוש על פירוש',
  TARGUM: 'תרגום',
  MIDRASH: 'מדרש',
  PARSHANUT: 'פרשנות',
  DIBUR_HAMATCHIL: 'דיבור המתחיל',
  ELUCIDATION: 'ביאור',
  EXPLICATION: 'ביאור',
  FOOTNOTES: 'הערות שוליים',
  SOURCE: 'מקור',
  REFERENCE: 'עיון',
  QUOTATION: 'ציטוט',
  MESORAT_HASHAS: 'מסורת הש״ס',
  EIN_MISHPAT: 'עין משפט',
  MISHNAH_IN_TALMUD: 'משנה בתלמוד',
  RELATED: 'נושא קרוב',
  RELATED_PASSAGE: 'קטע קשור',
  OTHER: 'לא מסווג',
  NONE: 'לא מסווג',
  SIFREI_MITZVOT: 'ספרי מצוות',
  ESSAY: 'מאמר',
  ALLUSION: 'אזכור',
  LAW: 'פסיקת הלכה',
  LITURGY: 'תפילה',
  LINKER: 'אוטומטי',
  SUMMARY: 'סיכום',
  QUOTATION_AUTO: 'ציטוט אוטומטי',
  QUOTATION_AUTO_TANAKH: 'ציטוט אוטומטי מהתנ״ך',
};

function normalizeConnectionType(category: string | undefined): string {
  const raw = (category ?? '').trim();
  if (!raw) return 'OTHER';
  const normalized = HEBREW_TYPE_ALIASES[raw] ?? raw.toUpperCase().replace(/[\s-]+/gu, '_');
  return TYPE_ALIASES[normalized] ?? normalized;
}

/** Mirrors Otzaria LinkTypes.isDependentTextLink. */
export function isReaderDependentTextLink(category: string | undefined): boolean {
  const raw = (category ?? '').trim();
  return HEBREW_DEPENDENT_TYPES.has(raw) || DEPENDENT_TEXT_TYPES.has(normalizeConnectionType(raw));
}

/** Mirrors TargetLineLinksService._partition: virtual SOURCE and inline ranges
 * are not reference-menu entries; all other non-dependent links are references. */
export function isReaderReferenceLink(
  category: string | undefined,
  start?: unknown,
  end?: unknown,
): boolean {
  if (start != null || end != null) return false;
  const type = normalizeConnectionType(category);
  return type !== 'SOURCE' && !isReaderDependentTextLink(category);
}

/** Mirrors LinkTypes.isVirtualSource: a paragraph-level SOURCE link — the jump
 * from a dependent-text line back to its base text. Inline ranges (linkStart/
 * linkEnd) are anchors inside the text body, not menu entries, exactly like
 * isReaderReferenceLink excludes them. */
export function isReaderSourceLink(
  category: string | undefined,
  start?: unknown,
  end?: unknown,
): boolean {
  if (start != null || end != null) return false;
  return normalizeConnectionType(category) === 'SOURCE';
}

/** Mirrors _paragraphLinkGroup (reader_menu_entries.dart groupParagraphLinks):
 * 0 = sources group, 1 = anchored references (LINKER citing the displayed line
 * via anchorStart/anchorSpans), 2 = rest. A SOURCE whose target is outside the
 * declared base family (declaredBase === false) falls to the rest group; with
 * no provenance data (undefined) it stays a source, like the source's null. */
export function paragraphLinkGroupIndex(
  link: Pick<CommentaryLink, 'category' | 'anchorStart' | 'anchorSpans' | 'declaredBase'>,
): 0 | 1 | 2 {
  const type = normalizeConnectionType(link.category);
  if (type === 'SOURCE') return link.declaredBase === false ? 2 : 0;
  // עוגן בצד המקושר לבדו אינו מוכיח שהפסקה הנוכחית מצטטת את היעד.
  const citesHere = type === 'LINKER' &&
    (link.anchorStart != null || (link.anchorSpans?.length ?? 0) > 0);
  return citesHere ? 1 : 2;
}

/** Splits the references array into anchored LINKER entries (group 1) and the
 * rest (group 2), preserving the original order inside each group. */
export function partitionReaderReferenceLinks(
  links: readonly CommentaryLink[],
): {
  anchored: CommentaryLink[];
  others: CommentaryLink[];
} {
  const anchored: CommentaryLink[] = [];
  const others: CommentaryLink[] = [];
  for (const link of links) {
    (paragraphLinkGroupIndex(link) === 1 ? anchored : others).push(link);
  }
  return { anchored, others };
}

/** Splits the sources array: SOURCE rows whose target is outside the declared
 * base family (declaredBase === false) belong to the rest group of the links
 * submenu instead of the sources group. */
export function partitionReaderSourceLinks(
  links: readonly CommentaryLink[],
): {
  declared: CommentaryLink[];
  undeclared: CommentaryLink[];
} {
  const declared: CommentaryLink[] = [];
  const undeclared: CommentaryLink[] = [];
  for (const link of links) {
    (paragraphLinkGroupIndex(link) === 0 ? declared : undeclared).push(link);
  }
  return { declared, undeclared };
}

export function readerConnectionTypeLabel(category: string | undefined): string {
  const raw = (category ?? '').trim();
  const normalized = normalizeConnectionType(raw);
  return TYPE_LABELS[normalized] ?? (raw || 'לא מסווג');
}

/** Mirrors _preferredSource: picks the direct source entry of the line. The
 * site's link table carries no baseProvenance/declaredBase, so the first
 * paragraph-level SOURCE row (stable DB order) wins; a single candidate is
 * chosen rather than opening an arbitrary target. */
export function selectReaderDirectSourceItem(
  items: readonly ReaderReferenceMenuItem[],
): ReaderReferenceMenuItem | null {
  return items.find((item) => item.title && Number.isInteger(item.line) && item.line > 0) ?? null;
}

/** Mirrors paragraphLinksMenuVisibleLinks: the sources group inside the
 * "קישורים" submenu omits the identity already shown by the direct source row
 * (target book + line), so the same destination is not listed twice. */
export function visibleSourceMenuItems(
  items: readonly ReaderReferenceMenuItem[],
  directSourceKey?: string,
): ReaderReferenceMenuItem[] {
  if (!directSourceKey) return [...items];
  return items.filter((item) => item.key !== directSourceKey);
}

function plainPreview(value: string): string {
  const plain = (value || '')
    .replace(/<[^>]*>/gu, ' ')
    .replace(/&nbsp;|&#160;/giu, ' ')
    .replace(/&amp;/giu, '&')
    .replace(/&quot;/giu, '"')
    .replace(/&#39;|&apos;/giu, "'")
    .replace(/&lt;/giu, '<')
    .replace(/&gt;/giu, '>')
    .replace(/\s+/gu, ' ')
    .trim();
  return plain.length > 160 ? plain.slice(0, 157).trimEnd() + '…' : plain;
}

/** Deduplicates by exact target ID when available, otherwise title and line. */
export function groupReaderReferenceLinks(
  links: readonly CommentaryLink[],
): ReaderReferenceMenuItem[] {
  const seen = new Set<string>();
  const items: ReaderReferenceMenuItem[] = [];

  for (const link of links) {
    const title = link.sourceBook.trim();
    if (!title || !Number.isInteger(link.line) || link.line < 1) continue;
    const bookId = link.targetBookId;
    const key = (bookId == null ? title : String(bookId)) + '\u0000' + link.line;
    // עוגן הציטוט בצד המקושר — הראשון שבקישורים המתאחדים לאותו פריט שיש לו טווח תקין.
    const linkedAnchor = buildLinkedAnchorHighlight(link, link.line);
    if (seen.has(key)) {
      const existing = items.find((item) => item.key === key);
      if (existing && !existing.linkedAnchor && linkedAnchor) {
        existing.linkedAnchor = { start: linkedAnchor.start, end: linkedAnchor.end };
      }
      continue;
    }
    seen.add(key);
    items.push({
      key,
      ...(bookId == null ? {} : { bookId }),
      title,
      categoryLabel: readerConnectionTypeLabel(link.category),
      line: link.line,
      // כתובת היעד עם סיומת טווח (link_range → heRefEnd), כמו _rangeDisplaySuffix במקור.
      reference: appendHeRefRangeSuffix(link.dibburHamatchil, link.heRefEnd),
      preview: plainPreview(link.text),
      ...(linkedAnchor ? { linkedAnchor: { start: linkedAnchor.start, end: linkedAnchor.end } } : {}),
    });
  }

  return items;
}

export const READER_MENU_LIBRARY_LOADING_REASON = 'טוען את פרטי הספרייה';
export const READER_MENU_DEFAULT_UNRESOLVABLE_REASON =
  'לא ניתן לפתוח: שם הספר אינו ייחודי בקטלוג או שהספר אינו זמין';

/** Resolves a links-submenu item to a catalogue book: by ID when present, otherwise by unique exact title. */
export function resolveReaderMenuTargetBook<T extends { id: string | number; title: string }>(
  books: readonly T[],
  item: { bookId?: number | string; title: string },
): T | null {
  if (item.bookId != null) {
    return books.find((book) => String(book.id) === String(item.bookId)) ?? null;
  }
  return findUniqueReaderCommentaryBook(books, item.title);
}

/** Availability notice for a resolved links-submenu item; empty string when it can open. */
export function readerMenuTargetUnavailableReason(
  targetBook: unknown,
  libraryLoading: boolean,
  unresolvableReason: string = READER_MENU_DEFAULT_UNRESOLVABLE_REASON,
): string {
  if (libraryLoading) return READER_MENU_LIBRARY_LOADING_REASON;
  if (!targetBook) return unresolvableReason;
  return isExcludedBook(targetBook) ? EXCLUDED_BOOK_NOTICE : '';
}
