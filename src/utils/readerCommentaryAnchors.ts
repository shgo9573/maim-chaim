import type { BookItem, CommentaryLink } from '../types';
import { isExcludedBook } from './bookFilter';
import {
  resolveReaderAnchorBook,
  resolveReaderAnchorLink,
  type ReaderAnchorLink,
} from './readerAnchors';

export type ReaderCommentaryAnchorTargetResolution =
  | {
      status: 'resolved';
      book: BookItem;
      line: number;
      reference: string;
      link: ReaderAnchorLink;
    }
  | { status: 'missing-book'; title: string }
  | { status: 'excluded-book'; title: string }
  | { status: 'invalid' };

/**
 * Resolves the book whose line is shown in a commentary item. Prefer the exact
 * database ID; only legacy links without an ID may fall back to a unique title.
 */
export function resolveReaderCommentaryAnchorSourceBook(
  link: CommentaryLink,
  books: readonly BookItem[] | null | undefined,
): BookItem | null {
  if (!books?.length) return null;
  const hasId = link.targetBookId !== undefined && link.targetBookId !== null;
  const matches = hasId
    ? books.filter((book) => String(book.id) === String(link.targetBookId))
    : books.filter((book) => book.title.trim() === link.sourceBook.trim());
  if (matches.length !== 1) return null;
  const match = matches[0];
  if (!match || isExcludedBook(match)) return null;
  return match;
}

/** Resolves a native anchor marker without guessing a book or a line. */
export function resolveReaderCommentaryAnchorTarget(
  href: string,
  anchors: readonly ReaderAnchorLink[],
  books: readonly BookItem[] | null | undefined,
): ReaderCommentaryAnchorTargetResolution {
  const resolved = resolveReaderAnchorLink(href, anchors);
  if (!resolved) return { status: 'invalid' };
  const book = resolveReaderAnchorBook(resolved.link, books);
  if (!book) return { status: 'missing-book', title: resolved.link.targetBookTitle };
  if (isExcludedBook(book)) return { status: 'excluded-book', title: book.title };
  return {
    status: 'resolved',
    book,
    line: resolved.link.targetLine,
    reference: resolved.link.targetReference?.trim() || 'שורה ' + resolved.link.targetLine,
    link: resolved.link,
  };
}
