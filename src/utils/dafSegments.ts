import { api } from '../api';
import { stripTags } from './dafHebrew';
import type { Segment } from './dafDetection';
import { hebrewToNumber } from './gematria';
import { parseDafHeading } from './talmud';

export type DafHeading = { daf: number; amud: 'a' | 'b'; index: number };
type DafCommentaryGroup = {
  layer: 'rashi' | 'tosafot';
  title: string;
  bookId: number | string | null;
  records: DafCommentaryLink[];
};
export type DafLineRange = { start: number; end: number };

export type DafCommentaryLink = {
  sourceLineIndex: number;
  targetBookId?: number | string | null;
  sourceBook: string;
  line: number;
  text: string;
};

/** Headings of a book do not change while the reader is on it, so they are read once. */
const headingCache = new Map<string, DafHeading[]>();

/**
 * `parseDafHeading` wants the word "דף". Real tables of contents also write the daf
 * as "מז." / "מז:" / "מז ע״ב", and those headings are just as usable.
 */
function parseHeadingLoose(title: string): { daf: number; amud: 'a' | 'b' } | null {
  const strict = parseDafHeading(title);
  if (strict) return strict;
  const plain = title.replace(/[\u05F3\u05F4'"\x60´]/g, '').replace(/\s+/g, ' ').trim();
  const match =
    plain.match(/^([\u05D0-\u05EA]{1,6})\s*([.:])\s*$/u) ||
    plain.match(/^([\u05D0-\u05EA]{1,6})\s+ע\s*([אב])\s*$/u);
  if (!match) return null;
  const daf = hebrewToNumber(match[1]);
  if (daf < 2 || daf > 200) return null;
  const amud: 'a' | 'b' = match[2] === ':' || match[2] === 'ב' ? 'b' : 'a';
  return { daf, amud };
}

async function readHeadings(bookId: number | string): Promise<DafHeading[]> {
  const key = String(bookId);
  const cached = headingCache.get(key);
  if (cached) return cached;
  const toc = await api.toc(bookId);
  const headings: DafHeading[] = [];
  for (const entry of toc) {
    const index = Number(entry.index);
    if (!Number.isFinite(index)) continue;
    const parsed = parseHeadingLoose(String(entry.title || ''));
    if (!parsed || !parsed.daf) continue;
    headings.push({ ...parsed, index });
  }
  headings.sort((a, b) => a.index - b.index);
  headingCache.set(key, headings);
  return headings;
}

/** Exact start/end text-line range for one daf side; TOC heading rows are excluded. */
export function resolveDafLineRange(
  headings: readonly DafHeading[],
  daf: number,
  amud: 'a' | 'b',
): DafLineRange | null {
  const current =
    headings.find((entry) => entry.daf === daf && entry.amud === amud) ||
    headings.find((entry) => entry.daf === daf);
  if (!current) return null;

  const next = headings.find((entry) => entry.index > current.index);
  const start = current.index + 1;
  const end = next ? next.index - 1 : current.index + 48;
  if (end < start) return null;
  return { start, end };
}

function compactBookTitle(value: string): string {
  return value
    .replace(/[\u05F3\u05F4'"\x60´]/g, '')
    .replace(/[^\u05D0-\u05EA]/g, '');
}

function commentaryLayer(
  sourceBook: string,
  tractate: string,
): 'rashi' | 'tosafot' | null {
  const title = compactBookTitle(sourceBook);
  const tractateKey = compactBookTitle(tractate);

  // Do not confuse titles such as "רשימות שיעורים" with Rashi.
  // The canonical commentary books begin with the commentator's exact title
  // followed by "על <tractate>" (or the tractate name directly).
  const rashiTail = title.startsWith('רשי') ? title.slice(3) : '';
  if (
    tractateKey &&
    (rashiTail.startsWith(`על${tractateKey}`) || rashiTail.startsWith(tractateKey))
  ) {
    return 'rashi';
  }

  // Do not confuse "תוספות הרא"ש" or "פסקי תוספות" with standard Tosafot.
  const tosafotTail = title.startsWith('תוספות') ? title.slice('תוספות'.length) : '';
  if (
    tractateKey &&
    (tosafotTail.startsWith(`על${tractateKey}`) || tosafotTail.startsWith(tractateKey))
  ) {
    return 'tosafot';
  }

  return null;
}

/**
 * Selects the tractate's own Rashi and Tosafot books from a batch of links.
 * A commentary segment keeps both its own line and the Gemara line that links to it.
 */
export function buildDafCommentarySegments(
  links: readonly DafCommentaryLink[],
  tractate: string,
): { rashi: Segment[]; tosafot: Segment[] } {
  const tractateKey = compactBookTitle(tractate);
  const groups = new Map<string, DafCommentaryGroup>();

  for (const link of links) {
    const layer = commentaryLayer(String(link.sourceBook || ''), tractate);
    const sourceLineIndex = Number(link.sourceLineIndex);
    const lineIndex = Number(link.line);
    if (
      !layer ||
      !Number.isSafeInteger(sourceLineIndex) || sourceLineIndex < 1 ||
      !Number.isSafeInteger(lineIndex) || lineIndex < 1 ||
      typeof link.text !== 'string' || !link.text.trim()
    ) {
      continue;
    }
    const title = String(link.sourceBook);
    const bookId = link.targetBookId ?? null;
    const key = `${layer}|${bookId ?? ''}|${compactBookTitle(title)}`;
    const group = groups.get(key) || { layer, title, bookId, records: [] };
    group.records.push({ ...link, sourceLineIndex, line: lineIndex });
    groups.set(key, group);
  }

  const chosen = new Map<'rashi' | 'tosafot', DafCommentaryGroup>();
  for (const group of groups.values()) {
    const titleKey = compactBookTitle(group.title);
    const score =
      (tractateKey && titleKey.includes(tractateKey) ? 1000 : 0) +
      (tractateKey && titleKey.includes(`על${tractateKey}`) ? 100 : 0) +
      Math.min(group.records.length, 99);
    const current = chosen.get(group.layer);
    const currentTitleKey = current ? compactBookTitle(current.title) : '';
    const currentScore = current
      ? (tractateKey && currentTitleKey.includes(tractateKey) ? 1000 : 0) +
        (tractateKey && currentTitleKey.includes(`על${tractateKey}`) ? 100 : 0) +
        Math.min(current.records.length, 99)
      : -1;
    if (!current || score > currentScore) chosen.set(group.layer, group);
  }

  const toSegments = (layer: 'rashi' | 'tosafot'): Segment[] => {
    const group = chosen.get(layer);
    if (!group) return [];
    const unique = new Map<string, DafCommentaryLink>();
    for (const link of group.records) {
      const key = `${link.targetBookId ?? group.title}|${link.line}`;
      const existing = unique.get(key);
      if (!existing || link.sourceLineIndex < existing.sourceLineIndex) unique.set(key, link);
    }
    return [...unique.values()]
      .sort((a, b) => a.line - b.line)
      .map((link) => ({
        lineIndex: link.line,
        text: link.text,
        bookId: link.targetBookId ?? group.bookId,
        sourceLineIndex: link.sourceLineIndex,
      }));
  };

  return { rashi: toSegments('rashi'), tosafot: toSegments('tosafot') };
}

/** The lines of one daf, taken from the same Otzaria book the reader uses. */
export async function loadDafSegments(
  bookId: number | string | null | undefined,
  daf: number,
  amud: 'a' | 'b',
): Promise<Segment[]> {
  if (!bookId) return [];
  const headings = await readHeadings(bookId);
  const range = resolveDafLineRange(headings, daf, amud);
  if (!range) return [];

  const content = await api.content(bookId, range.start, range.end);
  const body = (content.lines || []).filter(
    (line) => typeof line.content === 'string' && !/^\s*<h\d/i.test(line.content.trim()),
  );
  const inRange = body.filter(
    (line) => Number.isFinite(line.lineIndex) && line.lineIndex >= range.start && line.lineIndex <= range.end,
  );
  // If the book's line numbering does not agree with its table of contents, the lines
  // that were actually returned are still this daf's text.
  const chosen = inRange.length ? inRange : body;
  return chosen
    .map((line) => ({ lineIndex: Number(line.lineIndex), text: stripTags(line.content) }))
    .filter((segment) => Number.isFinite(segment.lineIndex) && segment.text.replace(/\s/g, '').length > 1);
}

/** Commentaries on the Gemara lines belonging to this daf side, fetched in one API call. */
export async function loadDafCommentarySegments(
  bookId: number | string | null | undefined,
  daf: number,
  amud: 'a' | 'b',
  tractate: string,
): Promise<{ rashi: Segment[]; tosafot: Segment[] }> {
  if (!bookId) return { rashi: [], tosafot: [] };
  const headings = await readHeadings(bookId);
  const range = resolveDafLineRange(headings, daf, amud);
  if (!range) return { rashi: [], tosafot: [] };
  const response = await api.linksRange(bookId, range.start, range.end);
  return buildDafCommentarySegments(response.links || [], tractate);
}

/** Forgets the cached tables of contents, e.g. when the library was replaced. */
export function clearDafHeadingCache() {
  headingCache.clear();
}
