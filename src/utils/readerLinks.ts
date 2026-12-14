import { parseReaderAnchorHref } from './readerAnchors';

export type ReaderLinkTarget =
  | { kind: 'book'; title: string; headings: string[] }
  | { kind: 'inline-book'; title: string; line: number; reference: string }
  | { kind: 'book-id'; id: string; line?: number; source?: string; highlightText?: string; wholeLine?: boolean; selectLine?: boolean; graphemeRange?: ReaderGraphemeRange }
  | { kind: 'anchor'; anchor: string; headings: string[] }
  | { kind: 'external'; href: string };

export interface ReaderGraphemeRange {
  /** Zero-based source line indexes; endLine is inclusive. */
  startLine: number;
  endLine: number;
  /** Zero-based Unicode grapheme offsets; endOffset is exclusive. */
  startOffset: number;
  endOffset: number;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function titleFromPath(path: string): string {
  const filename = path.replace(/\\/gu, '/').split('/').pop() ?? '';
  return filename.replace(/\.(?:txt|text)$/iu, '').trim();
}

/** Parses only the internal and external link schemes supported by the web reader. */
export function parseReaderLinkTarget(value: string): ReaderLinkTarget | null {
  const href = value.trim();
  const normalizedPrefix = href.toLowerCase();
  if (!href || /[\u0000-\u001f\u007f]/u.test(href)) return null;

  if (href.startsWith('#')) {
    // Split the raw fragment first: encoded %23 belongs to the heading text,
    // while a literal # separates hierarchical heading levels.
    const headings = href.slice(1).split('#').map((part) => safeDecode(part).trim()).filter(Boolean);
    const anchor = headings[0];
    return anchor ? { kind: 'anchor', anchor, headings } : null;
  }

  if (normalizedPrefix.startsWith('book://')) {
    const parts = href.slice('book://'.length).split('#');
    const title = safeDecode(parts.shift() ?? '').trim();
    if (!title) return null;
    const headings = parts.map((part) => safeDecode(part).trim()).filter(Boolean);
    return { kind: 'book', title, headings };
  }

  if (normalizedPrefix.startsWith('otzaria://')) {
    let url: URL;
    try {
      url = new URL(href);
    } catch {
      return null;
    }

    if (url.protocol !== 'otzaria:' || url.username || url.password || url.port) return null;

    if (url.hostname.toLowerCase() === 'inline-link') {
      const path = url.searchParams.get('path') ?? '';
      const line = Number(url.searchParams.get('index'));
      const title = titleFromPath(path);
      if (!title || !Number.isInteger(line) || line < 1) return null;
      return {
        kind: 'inline-book',
        title,
        line,
        reference: (url.searchParams.get('ref') ?? '').trim(),
      };
    }

    if (url.hostname.toLowerCase() === 'open') {
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length !== 2 || parts[0].toLowerCase() !== 'book' || !parts[1]) return null;
      const id = safeDecode(parts[1]).trim();
      if (!/^\d+$/u.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) <= 0) return null;

      // Native Otzaria links use a zero-based index; the web reader uses one-based lines.
      // Keep the older web-specific line parameter as a one-based compatibility alias.
      const rawLine = url.searchParams.get('line');
      const rawIndex = url.searchParams.get('index');
      let line: number | undefined;
      let validIndex = false;
      if (rawLine !== null) {
        const parsedLine = Number(rawLine);
        if (!Number.isSafeInteger(parsedLine) || parsedLine < 1) return null;
        line = parsedLine;
      } else if (rawIndex !== null) {
        const indexText = rawIndex.trim();
        const parsedIndex = indexText ? Number(indexText) : Number.NaN;
        if (Number.isSafeInteger(parsedIndex) && parsedIndex >= 0 && parsedIndex < Number.MAX_SAFE_INTEGER) {
          line = parsedIndex + 1;
          validIndex = true;
        }
      }

      // Native text-mark links may carry an exact grapheme range spanning lines.
      // Treat it as optional metadata: malformed/partial ranges fall back to the
      // native text marker instead of making an otherwise valid link unusable.
      // Validation mirrors the source TextHighlightRange.isValid: endOffset only
      // needs to exceed startOffset on a single-line range; on a multi-line range
      // any positive endOffset is valid.
      let graphemeRange: ReaderGraphemeRange | undefined;
      const rawEndIndex = url.searchParams.get('endIndex');
      const rawStartOffset = url.searchParams.get('startOffset');
      const rawEndOffset = url.searchParams.get('endOffset');
      if (validIndex && rawEndIndex !== null && rawStartOffset !== null && rawEndOffset !== null) {
        const endLine = Number(rawEndIndex);
        const startOffset = Number(rawStartOffset);
        const endOffset = Number(rawEndOffset);
        if (
          Number.isSafeInteger(endLine) && endLine >= Number(rawIndex) &&
          Number.isSafeInteger(startOffset) && startOffset >= 0 &&
          Number.isSafeInteger(endOffset) && endOffset > 0 &&
          (endLine > Number(rawIndex) || endOffset > startOffset)
        ) {
          graphemeRange = { startLine: Number(rawIndex), endLine, startOffset, endOffset };
        }
      }

      const rawSource = url.searchParams.get('source');
      const source = rawSource === null ? undefined : rawSource.trim().toLowerCase();
      const markText = (url.searchParams.get('m') ?? '').trim();
      const markSection = url.searchParams.has('mark');
      const queryText = (url.searchParams.get('q') ?? '').trim();
      const highlightText = markText || (!markSection ? queryText : '');

      return {
        kind: 'book-id',
        id,
        ...(line === undefined ? {} : { line }),
        ...(source === undefined || source === 'official' ? {} : { source }),
        ...(highlightText ? { highlightText } : {}),
        ...(!markText && markSection ? { wholeLine: true } : {}),
        ...(validIndex && url.searchParams.has('select') ? { selectLine: true } : {}),
        ...(graphemeRange ? { graphemeRange } : {}),
      };
    }

    return null;
  }

  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }

  const scheme = url.protocol.toLowerCase();
  if (scheme === 'http:' || scheme === 'https:') {
    if (!url.hostname) return null;
    return { kind: 'external', href: url.toString() };
  }
  if (scheme === 'mailto:') {
    if (!url.pathname.trim()) return null;
    return { kind: 'external', href: url.toString() };
  }

  return null;
}

export interface ReaderNoteMarkerTarget {
  /** Zero-based source line index used by the native reader. */
  line: number;
  marker: string;
}

/**
 * אימות טווח grapheme לפי החוזה של TextHighlightRange במקור:
 * שורות אפס-בסיסיות (endLine >= startLine), היסטים אפס-בסיסיים, הסוף בלעדי,
 * ובטווח חד-שורתי נדרש endOffset > startOffset (ברב-שורתי מספיק endOffset > 0).
 * אותו חוזה משמש את ה-parser לעיל ואת בניית הקישורים בצד השולח.
 */
export function isValidGraphemeRange(range: ReaderGraphemeRange): boolean {
  if (
    !Number.isSafeInteger(range.startLine) ||
    !Number.isSafeInteger(range.endLine) ||
    !Number.isSafeInteger(range.startOffset) ||
    !Number.isSafeInteger(range.endOffset)
  ) {
    return false;
  }
  if (range.startLine < 0 || range.endLine < range.startLine) return false;
  if (range.startOffset < 0 || range.endOffset <= 0) return false;
  if (range.endLine === range.startLine && range.endOffset <= range.startOffset) return false;
  return true;
}

/**
 * בניית קישור native מדויק עם טווח grapheme — מקבילה ל-buildTextMarkLink של המקור
 * (lib/utils/book_link_builder.dart): otzaria://open/book/{id}?index={startLine}&m={text}
 * &endIndex={endLine}&startOffset={startOffset}&endOffset={endOffset}.
 * קישור כזה נפתח בדיוק באותו מקום הן בתוכנת אוצריא והן באתר.
 */
export function buildNativeTextMarkLink(input: {
  bookId: string;
  text: string;
  range: ReaderGraphemeRange;
}): string | null {
  const bookId = input.bookId.trim();
  if (!/^\d+$/u.test(bookId) || Number(bookId) <= 0) return null;
  const trimmed = input.text.trim();
  if (!trimmed) return null;
  if (!isValidGraphemeRange(input.range)) return null;
  const bounds =
    `&endIndex=${input.range.endLine}` +
    `&startOffset=${input.range.startOffset}` +
    `&endOffset=${input.range.endOffset}`;
  return `otzaria://open/book/${bookId}?index=${input.range.startLine}&m=${encodeURIComponent(trimmed)}${bounds}`;
}

/** Parses native numbered-note markers without treating them as book-opening links. */
export function parseReaderNoteMarkerHref(value: string): ReaderNoteMarkerTarget | null {
  const href = value.trim();
  if (!href || /[\u0000-\u001f\u007f]/u.test(href)) return null;
  try {
    const url = new URL(href);
    if (
      url.protocol !== 'otzaria:' ||
      url.hostname.toLowerCase() !== 'note-marker' ||
      url.username ||
      url.password ||
      url.port
    ) return null;
    const rawLine = url.searchParams.get('line');
    const marker = (url.searchParams.get('num') ?? '').trim();
    if (rawLine === null || !/^\d+$/u.test(rawLine)) return null;
    const line = Number(rawLine);
    if (!Number.isSafeInteger(line) || line < 0) return null;
    if (!/^(?:\d{1,4}|[\u05d0-\u05ea]{1,6}\*{0,2})$/u.test(marker)) return null;
    return { line, marker };
  } catch {
    return null;
  }
}

export interface ReaderBookNoteTarget {
  /** Zero-based source line index used by the native reader. */
  line: number;
  /** Zero-based position in the combined inline/database note list. */
  note: number;
}

/** Parses native footnote preview links. */
export function parseReaderBookNoteHref(value: string): ReaderBookNoteTarget | null {
  const href = value.trim();
  if (!href || /[\u0000-\u001f\u007f]/u.test(href)) return null;
  try {
    const url = new URL(href);
    if (
      url.protocol !== 'otzaria:' ||
      url.hostname.toLowerCase() !== 'book-note' ||
      url.username ||
      url.password ||
      url.port
    ) return null;
    const rawLine = url.searchParams.get('line');
    const rawNote = url.searchParams.get('note');
    if (rawLine === null || rawNote === null || !/^\d+$/u.test(rawLine) || !/^\d+$/u.test(rawNote)) {
      return null;
    }
    const line = Number(rawLine);
    const note = Number(rawNote);
    if (!Number.isSafeInteger(line) || line < 0 || !Number.isSafeInteger(note) || note < 0) {
      return null;
    }
    return { line, note };
  } catch {
    return null;
  }
}

/** Sanitizer entry point: unsafe and unsupported schemes are removed. */
export function sanitizeReaderHref(value: string): string | null {
  const href = value.trim();
  return parseReaderLinkTarget(href) || parseReaderNoteMarkerHref(href) || parseReaderBookNoteHref(href) || parseReaderAnchorHref(href) ? href : null;
}

/** HTTP(S) links open a new browser tab; mail and telephone links use the browser handler. */
export function isReaderExternalWebHref(value: string): boolean {
  const target = parseReaderLinkTarget(value);
  return target?.kind === 'external' && /^https?:\/\//iu.test(target.href);
}

export function readerLinkCanOpenInBackground(target: ReaderLinkTarget | null): boolean {
  // Native direct-book links are cross-book navigation too. Keep them in the
  // same adjacent background-tab path as book:// and inline-book links.
  return target?.kind === 'book' || target?.kind === 'inline-book' || target?.kind === 'book-id';
}

/** Ctrl/Cmd-click on a native reader link means open the destination in a background tab. */
export function readerLinkUsesBackgroundTabGesture(event: {
  ctrlKey: boolean;
  metaKey: boolean;
}): boolean {
  return event.ctrlKey || event.metaKey;
}

/** Keeps fragment IDs limited to plain, inert identifiers used by book markup. */
export function isSafeReaderAnchorId(value: string): boolean {
  return /^[\p{L}\p{N}_.:-]{1,120}$/u.test(value);
}

/** Matches a safe HTML id/name target without constructing a CSS selector. */
export function readerAnchorMatches(id: string | null, name: string | null, target: string): boolean {
  return isSafeReaderAnchorId(target) && (id === target || name === target);
}

export interface ReaderLinkTocEntry {
  title: string;
  index: number;
  level?: number;
}

function normalizeReaderHeading(value: string): string {
  return value.replace(/["'״׳]/gu, '').replace(/\s+/gu, ' ').trim();
}

function findReaderHeadingIndex(
  toc: readonly ReaderLinkTocEntry[],
  heading: string,
  start: number,
  end: number,
): number {
  const wanted = normalizeReaderHeading(heading);
  if (!wanted) return -1;
  for (let i = start; i < end; i++) {
    if (normalizeReaderHeading(toc[i].title) === wanted) return i;
  }
  const partial: number[] = [];
  for (let i = start; i < end; i++) {
    const candidate = normalizeReaderHeading(toc[i].title);
    if (candidate.startsWith(wanted) || candidate.includes(wanted)) partial.push(i);
  }
  return partial.length === 1 ? partial[0] : -1;
}

/**
 * Resolves a book:// or # fragment heading path against a flat, level-tagged TOC.
 * Child headings are searched only inside the matched parent's subtree, so a
 * repeated heading in another chapter cannot steal the link destination.
 */
export function findReaderLinkTocLine(
  toc: readonly ReaderLinkTocEntry[],
  headings: readonly string[],
): number | undefined {
  const segments = headings.map((heading) => heading.trim()).filter(Boolean);
  if (!toc.length || !segments.length) return undefined;

  const knownLevels = toc
    .map((entry) => entry.level)
    .filter((level): level is number => typeof level === 'number' && Number.isFinite(level));
  const hasHierarchy = new Set(knownLevels).size > 1;

  const findJoinedLegacyHeading = (): number | undefined => {
    if (segments.length !== 2) return undefined;
    const wanted = normalizeReaderHeading(segments.join(' '));
    const match = toc.find((entry) => normalizeReaderHeading(entry.title) === wanted);
    return match?.index;
  };

  if (!hasHierarchy) {
    const joined = findJoinedLegacyHeading();
    if (joined !== undefined) return joined;
    for (const segment of [...segments].reverse()) {
      const match = findReaderHeadingIndex(toc, segment, 0, toc.length);
      if (match >= 0) return toc[match].index;
    }
    return undefined;
  }

  let matchedIndex = -1;
  let parentLevel: number | undefined;
  let deepestLine: number | undefined;

  for (const segment of segments) {
    if (matchedIndex >= 0 && parentLevel === undefined) {
      return findJoinedLegacyHeading() ?? deepestLine;
    }

    const start = matchedIndex + 1;
    let end = toc.length;
    if (matchedIndex >= 0 && parentLevel !== undefined) {
      for (let i = start; i < toc.length; i++) {
        const level = toc[i].level;
        if (typeof level === 'number' && level <= parentLevel) {
          end = i;
          break;
        }
      }
    }

    const nextMatch = findReaderHeadingIndex(toc, segment, start, end);
    if (nextMatch < 0) return findJoinedLegacyHeading() ?? deepestLine;

    matchedIndex = nextMatch;
    parentLevel = typeof toc[nextMatch].level === 'number' ? toc[nextMatch].level : undefined;
    deepestLine = toc[nextMatch].index;
  }

  return deepestLine;
}
