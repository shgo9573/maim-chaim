import type { BookmarkItem } from '../types';

export type BookmarkSortMode = 'category' | 'dateAdded';

/** סינון ומיון מקומי של סימניות, בלי בקשת רשת ובלי לשנות את סדר האחסון. */
export function filterAndSortBookmarks(
  bookmarks: readonly BookmarkItem[],
  query = '',
  sortMode: BookmarkSortMode = 'category',
): BookmarkItem[] {
  const needle = query.trim().toLocaleLowerCase('he');
  const filtered = bookmarks.filter((bookmark) => {
    if (!needle) return true;
    const searchable = [
      bookmark.bookTitle,
      bookmark.category,
      bookmark.heRef,
      bookmark.description,
      bookmark.textSnippet,
    ].filter(Boolean).join(' ').toLocaleLowerCase('he');
    return searchable.includes(needle);
  });
  return [...filtered].sort((a, b) => {
    if (sortMode === 'dateAdded') {
      const dateDifference = (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
      if (dateDifference) return dateDifference;
    } else {
      const categoryDifference = (a.category || '').localeCompare(b.category || '', 'he');
      if (categoryDifference) return categoryDifference;
      const titleDifference = a.bookTitle.localeCompare(b.bookTitle, 'he');
      if (titleDifference) return titleDifference;
      const lineDifference = a.lineIndex - b.lineIndex;
      if (lineDifference) return lineDifference;
    }
    return a.id.localeCompare(b.id);
  });
}
