// ── דורות המפרשים (eras) — כמו book_generation במסד הרשמי ──
// הקיבוץ בחלונית המפרשים לפי דורות: תורה שבכתב, חז"ל, גאונים, ראשונים,
// אחרונים, מחברי זמננו — ומפרשים ללא שיוך בקבוצת 'שאר מפרשים'.

export const ERA_GROUPS = [
  'תורה שבכתב',
  'חז"ל',
  'גאונים',
  'ראשונים',
  'אחרונים',
  'מחברי זמננו',
] as const;

export const FALLBACK_ERA = 'שאר מפרשים';

export type BookGenerations = Record<string, string>;

let cache: BookGenerations | null = null;
let pending: Promise<BookGenerations> | null = null;

export function fetchBookGenerations(): Promise<BookGenerations> {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = fetch('/api/tools/book-generations', { headers: { Accept: 'application/json' } })
      .then((res) => (res.ok ? res.json() : { generations: {} }))
      .then((data: { generations?: BookGenerations }) => {
        cache = data.generations ?? {};
        return cache;
      })
      .catch(() => {
        cache = {};
        return cache;
      });
  }
  return pending;
}

export function eraFor(bookTitle: string, generations: BookGenerations | null): string {
  if (!generations) return FALLBACK_ERA;
  const direct = generations[bookTitle];
  if (direct) return direct;
  // פירושים 'X על Y' — ניסיון לפי שם המחבר שבתחילת הכותרת
  const stripped = bookTitle.replace(/["״']/g, '').trim();
  const parts = stripped.split(' ');
  for (let take = parts.length - 1; take >= 1; take--) {
    const candidate = parts.slice(0, take).join(' ');
    if (generations[candidate]) return generations[candidate];
  }
  for (const key of Object.keys(generations)) {
    if (stripped.startsWith(key) && key.length >= 3) return generations[key];
  }
  return FALLBACK_ERA;
}

/** קיבוץ שמות מפרשים לפי דור, בסדר הרשמי ואז 'שאר מפרשים' */
export function groupByEra(
  names: string[],
  generations: BookGenerations | null,
): Array<{ era: string; names: string[] }> {
  const groups = new Map<string, string[]>();
  for (const name of names) {
    const era = eraFor(name, generations);
    const list = groups.get(era) ?? [];
    list.push(name);
    groups.set(era, list);
  }
  const ordered = [...ERA_GROUPS, FALLBACK_ERA]
    .filter((era) => groups.has(era))
    .map((era) => ({ era, names: groups.get(era)! }));
  // דורות מחוץ לרשימה הרשמית (למשל נתוני מקור אחרים) מוצגים לפני 'שאר'
  for (const [era, names] of groups) {
    if (!ERA_GROUPS.includes(era as (typeof ERA_GROUPS)[number]) && era !== FALLBACK_ERA) {
      ordered.push({ era, names });
    }
  }
  return ordered;
}
