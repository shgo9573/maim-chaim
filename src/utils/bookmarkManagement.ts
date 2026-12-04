import type { BookmarkItem } from '../types';

export type BookmarkSortMode = 'category' | 'dateAdded';

export interface BookmarkDisplayGroup {
  key: string;
  title: string;
  items: BookmarkItem[];
}

function categoryTitle(category?: string, fallback?: string): string {
  const parts = (category || '').split(/[\\/,]/).map((part) => part.trim()).filter(Boolean);
  return parts.at(-1) || fallback || 'ללא קטגוריה';
}

function dateGroup(timestamp: number, now: number): { key: string; title: string; rank: number } {
  if (!timestamp) return { key: 'unknown', title: 'ללא תאריך', rank: 4 };
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const start = startOfToday.getTime();
  const day = 24 * 60 * 60 * 1000;
  if (timestamp >= start) return { key: 'today', title: 'היום', rank: 0 };
  if (timestamp >= start - day) return { key: 'yesterday', title: 'אתמול', rank: 1 };
  if (timestamp >= start - 7 * day) return { key: 'week', title: 'בשבעת הימים האחרונים', rank: 2 };
  return { key: 'older', title: 'קודמות', rank: 3 };
}

/** מקבץ את תצוגת הסימניות בלבד; אינו משנה את מערך המקור או את מזהי הפעולות. */
export function groupBookmarksForDisplay(
  bookmarks: readonly BookmarkItem[],
  sortMode: BookmarkSortMode = 'category',
  now = Date.now(),
): BookmarkDisplayGroup[] {
  const groups = new Map<string, BookmarkDisplayGroup>();
  if (sortMode === 'dateAdded') {
    for (const item of bookmarks) {
      const date = Date.parse(item.createdAt);
      const bucket = dateGroup(Number.isFinite(date) ? date : 0, now);
      const group = groups.get(bucket.key) ?? { key: bucket.key, title: bucket.title, items: [] };
      group.items.push(item);
      groups.set(bucket.key, group);
    }
    const order = ['today', 'yesterday', 'week', 'older', 'unknown'];
    return [...groups.values()].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  }

  const counts = new Map<string, number>();
  for (const item of bookmarks) {
    const id = String(item.bookId);
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  for (const item of bookmarks) {
    const bookId = String(item.bookId);
    const repeatedBook = (counts.get(bookId) || 0) > 1;
    const key = repeatedBook ? `book:${bookId}` : `category:${item.category || 'uncategorized'}`;
    const title = repeatedBook ? item.bookTitle : categoryTitle(item.category, item.bookTitle);
    const group = groups.get(key) ?? { key, title, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()];
}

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
