import type { CommentaryLink } from '../types';
import { normalizeHe, snippetAround, stripTags } from './text';
import { isComposedSuperCommentaryLink } from './superCommentaryLinks';

export interface CommentarySearchMatch {
  id: string;
  sourceBook: string;
  line: number;
  snippet: string;
}

export interface CommentarySearchOptions {
  allowedCommentators?: readonly string[] | null;
  allowedCategories?: readonly string[] | null;
  hiddenCommentators?: ReadonlySet<string>;
  category?: string;
  /** כאשר נכון, קישורי מפרש-על מורכבים נכללים גם בסינון קטגוריה ברירת-מחדל. */
  includeComposedSuper?: boolean;
}

export function commentarySearchResultId(link: CommentaryLink, index: number): string {
  return `commentary-search-${encodeURIComponent(link.sourceBook)}-${index}`;
}

/**
 * Builds the result list for the active commentators tab. The web API supplies
 * the commentaries for the selected source line, so the search scope is explicit
 * and never silently expands into a whole-library search.
 */
export function buildCommentarySearchMatches(
  links: readonly CommentaryLink[],
  query: string,
  options: CommentarySearchOptions = {},
): CommentarySearchMatch[] {
  const normalizedQuery = normalizeHe(query.trim()).replace(/\s+/g, ' ');
  if (!normalizedQuery) return [];

  const allowedCommentators = options.allowedCommentators == null
    ? null
    : new Set(options.allowedCommentators);
  const allowedCategories = options.allowedCategories == null
    ? null
    : new Set(options.allowedCategories);
  const hiddenCommentators = options.hiddenCommentators ?? new Set<string>();

  return links.flatMap((link, index) => {
    if (hiddenCommentators.has(link.sourceBook)) return [];
    if (allowedCommentators && !allowedCommentators.has(link.sourceBook)) return [];
    if (allowedCategories && !allowedCategories.has(link.category)) return [];
    if (options.category && options.category !== 'הכל' && link.category !== options.category &&
      !(options.includeComposedSuper && isComposedSuperCommentaryLink(link))) return [];

    const plainText = stripTags(link.text).replace(/\s+/g, ' ').trim();
    if (!normalizeHe(plainText).replace(/\s+/g, ' ').includes(normalizedQuery)) return [];

    return [{
      id: commentarySearchResultId(link, index),
      sourceBook: link.sourceBook,
      line: link.line,
      snippet: snippetAround(plainText, query, 7),
    }];
  });
}
