export interface ReaderToolbarTitle {
  primary: string;
  secondary: string;
  tooltip: string;
}

function significantWords(value: string): string[] {
  return value
    .replace(/\p{Mn}/gu, '')
    .replace(/['"״׳’”“`]/gu, '')
    .replace(/[-–־,.]/gu, ' ')
    .split(/\s+/u)
    .map((word) => word.trim())
    .filter((word) => word.length > 2);
}

function addBookTitleToReference(reference: string, bookTitle: string): string {
  if (reference.startsWith(bookTitle)) return reference;
  if (!reference.trim()) return bookTitle;

  const bookWordList = significantWords(bookTitle);
  const bookWords = new Set(bookWordList);
  const referenceWordList = significantWords(reference);
  const referenceWords = new Set(referenceWordList);

  if (bookWords.size > 0 && [...bookWords].every((word) => referenceWords.has(word))) {
    return reference;
  }

  if (
    referenceWordList.length > 0 &&
    referenceWordList.every((word) => bookWords.has(word)) &&
    referenceWordList[0] === bookWordList[0]
  ) {
    return bookTitle;
  }

  return `${bookTitle}, ${reference}`;
}

export function formatReaderToolbarTitle(
  bookTitle: string,
  reference: string,
  author?: string,
): ReaderToolbarTitle {
  const name = bookTitle.trim();
  const location = reference.trim();
  const primary = addBookTitleToReference(location, name);
  const secondary = author?.trim() ?? '';

  return {
    primary,
    secondary,
    tooltip: secondary ? `${primary}\n${secondary}` : primary,
  };
}
