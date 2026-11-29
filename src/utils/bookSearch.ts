// פורט נאמן של חיפוש הספרייה מהאפליקציה המקורית (Flutter):
// lib/data/repository/data_repository.dart — _normalizeBookSearchText,
// _wordPairMatches, _maxAllowedEdits, _editDistanceAtMost,
// _titleHasQueryWordsInOrder, filterBookSearchEntries (דירוג שכבות + ratio).

/// מסיר ניקוד וטעמים, מחליף מקף-חיבור ופסק ברווח, מוחק גרשיים וגרש,
/// ומחליף כל תו שאינו אות או ספרה ברווח (נרמול לחיפוש ספרים).
export function normalizeBookSearchText(input: string): string {
  if (!input) return '';
  let out = '';
  let pendingSpace = false;
  for (const raw of input) {
    const c = raw.codePointAt(0)!;
    // ניקוד וטעמים נמחקים; מקף-חיבור ופסק הופכים לרווח
    if (c >= 0x0591 && c <= 0x05c7) {
      if (c === 0x05be || c === 0x05c0) pendingSpace = true;
      continue;
    }
    // גרשיים נמחקים בלי להשאיר רווח, כדי שרמב"ם ייקרא רמבם
    if (c === 0x22 || c === 0x27 || c === 0x05f3 || c === 0x05f4) continue;

    let kept: number;
    if (c >= 0x61 && c <= 0x7a) kept = c;
    else if (c >= 0x41 && c <= 0x5a) kept = c + 0x20;
    else if (c >= 0x30 && c <= 0x39) kept = c;
    else if (c >= 0x0590 && c <= 0x05ff) kept = c;
    else {
      pendingSpace = true;
      continue;
    }

    if (pendingSpace) {
      pendingSpace = false;
      if (out) out += ' ';
    }
    out += String.fromCodePoint(kept);
  }
  return out;
}

/// סלחנות שגיאות הכתיב, נגזרת מאורך המילה הארוכה.
function maxAllowedEdits(len: number): number {
  if (len <= 4) return 0;
  if (len <= 8) return 1;
  if (len <= 12) return 2;
  if (len <= 16) return 3;
  return 4;
}

/// מרחק עריכה מוגבל — false ברגע שחורג מהחסם.
function editDistanceAtMost(a: string, b: string, allowed: number): boolean {
  if (a === b) return true;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen - Math.min(a.length, b.length) > allowed) return false;
  if (a.length > b.length) [a, b] = [b, a];
  let prev: number[] = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    const cur = [j];
    let rowMin = j;
    for (let i = 1; i <= a.length; i++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(prev[i] + 1, cur[i - 1] + 1, prev[i - 1] + cost);
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > allowed) return false;
    prev = cur;
  }
  return prev[a.length] <= allowed;
}

/// התאמת זוג מילים: הכלה, או מרחק עריכה שסיפו נגזר מהארוכה.
export function wordPairMatches(queryWord: string, textWord: string): boolean {
  if (textWord.includes(queryWord)) return true;
  if (queryWord.length < 3) return false;
  const allowed = maxAllowedEdits(Math.max(queryWord.length, textWord.length));
  if (allowed === 0) return false;
  if (Math.abs(textWord.length - queryWord.length) > allowed) return false;
  return editDistanceAtMost(queryWord, textWord, allowed);
}

/// יחס דמיון fuzzywuzzy (0–100): מרחק לוינשטיין מתוקנן לאורך המרבי.
export function ratio(a: string, b: string): number {
  if (!a.length && !b.length) return 100;
  if (!a.length || !b.length) return 0;
  if (a === b) return 100;
  let prev: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    prev = cur;
  }
  const dist = prev[b.length];
  return Math.round((1 - dist / Math.max(a.length, b.length)) * 100);
}

/// האם כל מילות השאילתה מופיעות כמילים שלמות בכותרת, לפי סדרן.
function titleHasQueryWordsInOrder(normalizedTitle: string, queryWords: string[]): boolean {
  const words = normalizedTitle.split(' ').filter(Boolean);
  let wi = 0;
  for (const word of words) {
    if (wi < queryWords.length && word === queryWords[wi]) wi++;
  }
  return wi === queryWords.length;
}

export interface BookSearchEntry {
  index: number;
  title: string;
  author: string;
  categoryPath: string;
  topics: string;
}

export interface RankedResult {
  index: number;
  viaCategoryOnly: boolean;
  tier: number;
  ratio: number;
}

/// התאמת כל מילות השאילתה לספר: מילות כותרת/מחבר קודם, ומילות נתיב
/// התיקיות רק כנפילה — ואז ההתאמה מדורגת מתחת לכל התאמה בכותרת.
export function filterBookSearchEntries(
  entries: BookSearchEntry[],
  queryWords: string[],
  normalizedQuery: string,
  topics: string[] = [],
): RankedResult[] {
  const filtersByTopic = topics.length > 0;
  const categoryWordsByPath = new Map<string, Set<string>>();

  const prepared = entries.map((entry) => {
    const normalizedTitle = normalizeBookSearchText(entry.title);
    const normalizedAuthor = normalizeBookSearchText(entry.author);
    const entryTopics = filtersByTopic
      ? new Set(entry.topics.split(',').map((t) => t.trim()).filter(Boolean))
      : new Set<string>();

    const searchWords = new Set<string>([
      ...normalizedTitle.split(' '),
      ...(normalizedAuthor ? normalizedAuthor.split(' ') : []),
    ]);
    searchWords.delete('');

    const categoryWords = entry.categoryPath
      ? categoryWordsByPath.set(entry.categoryPath,
          new Set(normalizeBookSearchText(entry.categoryPath).split(' ').filter(Boolean))).get(entry.categoryPath)!
      : new Set<string>();

    return { index: entry.index, normalizedTitle, searchWords, categoryWords, entryTopics };
  });

  const pairMemo = new Map<string, Map<string, boolean>>();
  const wordMatchesEntry = (queryWord: string, searchWords: Set<string>): boolean => {
    let memo = pairMemo.get(queryWord);
    if (!memo) pairMemo.set(queryWord, (memo = new Map()));
    for (const textWord of searchWords) {
      let hit = memo.get(textWord);
      if (hit === undefined) {
        hit = wordPairMatches(queryWord, textWord);
        memo.set(textWord, hit);
      }
      if (hit) return true;
    }
    return false;
  };

  const filtered: Array<{ p: (typeof prepared)[number]; viaCategoryOnly: boolean }> = [];
  for (const p of prepared) {
    if (filtersByTopic && !topics.every((topic) => p.entryTopics.has(topic))) continue;
    let matches = true;
    let viaCategoryOnly = false;
    for (const word of queryWords) {
      if (wordMatchesEntry(word, p.searchWords)) continue;
      if (p.categoryWords.size && wordMatchesEntry(word, p.categoryWords)) {
        viaCategoryOnly = true;
        continue;
      }
      matches = false;
      break;
    }
    if (matches) filtered.push({ p, viaCategoryOnly });
  }

  const scored = filtered.map(({ p, viaCategoryOnly }) => ({
    index: p.index,
    viaCategoryOnly,
    // שכבות עדיפות: כותרת מדויקת > מכילה ברצף > מילותיה לפי הסדר > נתיב > fuzzy
    tier: viaCategoryOnly ? -1 : p.normalizedTitle === normalizedQuery ? 4
      : p.normalizedTitle.includes(normalizedQuery) ? 3
      : titleHasQueryWordsInOrder(p.normalizedTitle, queryWords) ? 2
      : 0,
    ratio: ratio(normalizedQuery, p.normalizedTitle),
  }));

  scored.sort((a, b) => {
    if (a.tier !== b.tier) return b.tier - a.tier;
    if (a.ratio !== b.ratio) return b.ratio - a.ratio;
    return a.index - b.index;
  });

  return scored;
}
