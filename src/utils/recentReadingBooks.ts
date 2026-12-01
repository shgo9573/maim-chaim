import type { ReadingHistoryItem } from '../types';

export function getRecentReadingBooks(
  history: ReadingHistoryItem[],
  limit = 4,
): ReadingHistoryItem[] {
  const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
  if (safeLimit === 0) return [];

  const sorted = [...history].sort((a, b) => {
    const aTime = Date.parse(a.lastReadAt) || 0;
    const bTime = Date.parse(b.lastReadAt) || 0;
    return bTime - aTime;
  });
  const seen = new Set<string>();
  const recent: ReadingHistoryItem[] = [];

  for (const item of sorted) {
    const bookId = String(item.bookId ?? '').trim();
    if (!bookId || !item.bookTitle.trim() || seen.has(bookId)) continue;
    seen.add(bookId);
    recent.push(item);
    if (recent.length >= safeLimit) break;
  }

  return recent;
}
