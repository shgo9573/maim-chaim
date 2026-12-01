export interface ReaderToolbarTitle {
  primary: string;
  secondary: string;
  tooltip: string;
}

export function formatReaderToolbarTitle(
  bookTitle: string,
  reference: string,
  author?: string,
): ReaderToolbarTitle {
  const name = bookTitle.trim();
  const location = reference.trim();
  const primary = name && location ? `${name}, ${location}` : name || location;
  const secondary = author?.trim() ?? '';

  return {
    primary,
    secondary,
    tooltip: secondary ? `${primary}\n${secondary}` : primary,
  };
}
