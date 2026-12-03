import type { BookItem, CommentaryLink } from '../types';
import { planReaderLinkOpen } from './readerLinkOpen';
import { parseReaderNoteMarkerHref } from './readerLinks';
import { stripTags } from './text';

export interface ReaderInlineLinkPreviewTarget {
  href: string;
  book: BookItem;
  line: number;
  reference: string;
}

/** Resolves only the inline cross-book links that Otzaria previews in the reader. */
export function resolveReaderInlineLinkPreviewTarget(
  href: string,
  books: readonly BookItem[] | null,
): ReaderInlineLinkPreviewTarget | null {
  const plan = planReaderLinkOpen(href, books);
  if (plan.status !== 'resolved' || plan.target.kind !== 'inline-book') return null;
  return {
    href,
    book: plan.book,
    line: plan.line,
    reference: plan.target.reference,
  };
}

export interface ReaderNumberedNotePreviewTarget {
  book: BookItem;
  /** One-based target line in the linked notes/commentary book. */
  line: number;
  reference: string;
  preview: string;
  /** Native direct-book URI used by the existing reader navigation path. */
  openHref: string;
}

const NOTE_OPENING_MARKER = /^\s*\(\s*(\d{1,4}|[\u05d0-\u05ea]{1,6}\*{0,2})\s*\)/u;

/**
 * Resolves a native numbered-note marker through the existing links endpoint.
 * The source line in the href is zero-based; the API and reader use one-based lines.
 */
export function resolveReaderNumberedNotePreviewTarget(
  href: string,
  links: readonly CommentaryLink[],
  books: readonly BookItem[] | null,
): ReaderNumberedNotePreviewTarget | null {
  const markerTarget = parseReaderNoteMarkerHref(href);
  if (!markerTarget || !books?.length) return null;

  const noteLink = links.find((link) => {
    const category = (link.category ?? '').trim().toUpperCase().replace(/[\s-]+/gu, '_');
    const isFootnote = category === 'FOOTNOTES' || link.sourceBook.trim().startsWith('הערות');
    if (!isFootnote) return false;
    const opening = NOTE_OPENING_MARKER.exec(stripTags(link.text ?? '').trimStart());
    return opening?.[1] === markerTarget.marker;
  });
  if (!noteLink || !Number.isSafeInteger(noteLink.line) || noteLink.line < 1) return null;

  const matchingBooks = noteLink.targetBookId !== undefined && noteLink.targetBookId !== null
    ? books.filter((book) => String(book.id) === String(noteLink.targetBookId))
    : books.filter((book) => book.title.trim() === noteLink.sourceBook.trim());
  if (matchingBooks.length !== 1) return null;

  const book = matchingBooks[0];
  const bookId = String(book.id);
  if (!/^\d+$/u.test(bookId) || !Number.isSafeInteger(Number(bookId)) || Number(bookId) <= 0) return null;

  return {
    book,
    line: noteLink.line,
    reference: noteLink.dibburHamatchil?.trim() ?? '',
    preview: formatReaderInlineLinkPreviewText(noteLink.text),
    openHref: `otzaria://open/book/${encodeURIComponent(bookId)}?index=${noteLink.line - 1}`,
  };
}

/** Resolves a numbered-note marker only when it belongs to the displayed commentary line. */
export function resolveReaderCommentaryNumberedNotePreviewTarget(
  href: string,
  expectedLineIndex: number,
  links: readonly CommentaryLink[],
  books: readonly BookItem[] | null,
): ReaderNumberedNotePreviewTarget | null {
  const marker = parseReaderNoteMarkerHref(href);
  if (!marker || marker.line !== expectedLineIndex) return null;
  return resolveReaderNumberedNotePreviewTarget(href, links, books);
}

/** Converts one fetched HTML line to a bounded, plain-text preview. */
export function formatReaderInlineLinkPreviewText(html: string, maxLength = 420): string {
  const plain = stripTags(html).replace(/\s+/gu, ' ').trim();
  if (!plain) return '';
  const limit = Number.isFinite(maxLength) ? Math.max(1, Math.floor(maxLength)) : 420;
  return plain.length > limit ? plain.slice(0, limit - 1).trimEnd() + '…' : plain;
}


/** Touch opens the preview on tap and must not schedule hover dismissal. */
export function isReaderInlinePreviewHoverPointer(pointerType: string): boolean {
  return pointerType !== 'touch';
}
