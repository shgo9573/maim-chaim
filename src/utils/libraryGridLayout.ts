export type LibraryGridMode = 'regular' | 'narrow' | 'search';
export type LibraryGridItemKind = 'category' | 'book';

export const LIBRARY_GRID_NARROW_BREAKPOINT = 800;
export const LIBRARY_NARROW_CATEGORY_MIN_HEIGHT = 64;
export const LIBRARY_SEARCH_SHELF_MIN_HEIGHT = 40;
export const LIBRARY_BOOK_CARD_MIN_HEIGHT = 112;

export function resolveLibraryGridMode(
  isCompact: boolean,
  width: number,
  isSearchResults: boolean,
): LibraryGridMode {
  const safeWidth = Number.isFinite(width) && width >= 0 ? width : 1000;
  if (isSearchResults) return 'search';
  return isCompact && safeWidth < LIBRARY_GRID_NARROW_BREAKPOINT ? 'narrow' : 'regular';
}

export function getLibraryGridItemMinHeight(
  kind: LibraryGridItemKind,
  mode: LibraryGridMode,
): number {
  if (kind === 'book') return LIBRARY_BOOK_CARD_MIN_HEIGHT;
  if (mode === 'narrow') return LIBRARY_NARROW_CATEGORY_MIN_HEIGHT;
  if (mode === 'search') return LIBRARY_SEARCH_SHELF_MIN_HEIGHT;
  return LIBRARY_BOOK_CARD_MIN_HEIGHT;
}
