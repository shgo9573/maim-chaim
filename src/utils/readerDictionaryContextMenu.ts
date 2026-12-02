/**
 * Resolves the text sent from the reader context menu to the Aramaic lexicon.
 * A real text selection takes precedence; otherwise use the word beneath the
 * pointer, matching Otzaria's buildReaderDictionaryEntries behavior.
 */
export function getReaderDictionaryLookupQuery(
  selectedText: string | null | undefined,
  wordAtPointer: string | null | undefined,
): string {
  const selected = String(selectedText ?? '').trim();
  if (selected) return selected;
  return String(wordAtPointer ?? '').trim();
}
