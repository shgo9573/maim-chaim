export interface LexiconSearchPlan {
  query: string;
  bookIds: number[];
}

/**
 * Builds a safe, book-scoped lexicon search plan. Returning null when no
 * matching dictionary books exist prevents a dictionary lookup from silently
 * falling back to a search across the entire library.
 */
export function buildLexiconSearchPlan(
  query: string,
  bookIds: readonly number[],
): LexiconSearchPlan | null {
  const normalizedQuery = String(query ?? '').trim();
  const scopedBookIds = [...new Set(
    bookIds.filter((id) => Number.isSafeInteger(id) && id > 0),
  )];

  if (!normalizedQuery || scopedBookIds.length === 0) return null;
  return { query: normalizedQuery, bookIds: scopedBookIds };
}
