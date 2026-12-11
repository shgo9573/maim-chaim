// ── מילוני הכלים (ארמי-עברי, ראשי תיבות) ──
// נתונים רשמיים מפרויקט Otzaria/otzaria (assets/dictionary.json, assets/Acronyms.json).
// אינם חלק ממנוע החיפוש — לוגיקת דירוג מקבילה ל-rankAramaicMatches שבאפליקציה.

export type AramaicDictMap = Record<string, Array<Record<string, string>>>;
export type AcronymsMap = Record<string, string[]>;

export interface AramaicResult {
  aramaic: string;
  hebrew: string;
  dictionary: string;
}

export interface AcronymResult {
  acronym: string;
  meanings: string[];
}

/** נרמול כמו התוכנה: הסרת ניקוד/טעמים, קיפול רווחים והסרת גרשיים */
export function normalizeDictionaryTerm(raw: string): string {
  return raw
    .replace(/[\u0591-\u05C7]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .replaceAll('"', '')
    .replaceAll('״', '')
    .replaceAll("'", '')
    .replaceAll('׳', '');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const PESHITA_DICTIONARY = 'מילון פשיטא';

/**
 * דירוג התאמות ארמיות כמו rankAramaicMatches בתוכנה:
 * מדויק (0) < מתחיל (1) < מילה שלמה (2) < מכיל (3); מילון פשיטא קודם בשוויון,
 * ואז מיקום, אורך וסדר הקלט.
 */
export function rankAramaicEntries(dictMap: AramaicDictMap, query: string): AramaicResult[] {
  const normalizedQuery = normalizeDictionaryTerm(query);
  if (!normalizedQuery) return [];
  const peshitaFirst = Object.keys(dictMap).sort((a, b) => (a === PESHITA_DICTIONARY ? -1 : b === PESHITA_DICTIONARY ? 1 : 0));
  const wholeWord = new RegExp(`(^|\\s)${escapeRegExp(normalizedQuery)}($|\\s)`);
  type Ranked = { rank: number; other: boolean; pos: number; length: number; order: number; aramaic: string; hebrew: string; dictionary: string };
  const ranked: Ranked[] = [];
  let order = 0;
  for (const dictName of peshitaFirst) {
    const isPeshita = dictName === PESHITA_DICTIONARY;
    for (const entry of dictMap[dictName]) {
      const aramaic = Object.keys(entry)[0];
      if (!aramaic) continue;
      const normalized = normalizeDictionaryTerm(aramaic);
      const pos = normalized.indexOf(normalizedQuery);
      if (pos < 0) {
        order++;
        continue;
      }
      const rank = normalized === normalizedQuery ? 0 : pos === 0 ? 1 : wholeWord.test(normalized) ? 2 : 3;
      ranked.push({ rank, other: !isPeshita, pos, length: normalized.length, order, aramaic, hebrew: String(entry[aramaic] ?? ''), dictionary: dictName });
      order++;
    }
  }
  ranked.sort(
    (a, b) =>
      a.rank - b.rank ||
      (a.other !== b.other ? (a.other ? 1 : -1) : 0) ||
      a.pos - b.pos ||
      a.length - b.length ||
      a.order - b.order,
  );
  return ranked.map(({ aramaic, hebrew, dictionary }) => ({ aramaic, hebrew, dictionary }));
}

/** ראשי תיבות: מדויק ← מתחיל ← מכיל, אחרי נרמול */
export function searchAcronyms(acronyms: AcronymsMap, query: string): AcronymResult[] {
  const normalizedQuery = normalizeDictionaryTerm(query);
  if (!normalizedQuery) return [];
  const exact: AcronymResult[] = [];
  const starts: AcronymResult[] = [];
  const contains: AcronymResult[] = [];
  for (const [acronym, meanings] of Object.entries(acronyms)) {
    const normalized = normalizeDictionaryTerm(acronym);
    if (!normalized) continue;
    if (normalized === normalizedQuery) exact.push({ acronym, meanings });
    else if (normalized.startsWith(normalizedQuery)) starts.push({ acronym, meanings });
    else if (normalized.includes(normalizedQuery)) contains.push({ acronym, meanings });
  }
  return [...exact, ...starts, ...contains];
}
