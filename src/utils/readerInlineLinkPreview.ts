import type { BookItem } from '../types';
import { planReaderLinkOpen } from './readerLinkOpen';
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
