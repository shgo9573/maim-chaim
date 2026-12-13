// ── כלי מילון כללי (builtin.aramaic_dictionary / builtin.acronyms_dictionary / builtin.biographies) ──
// חיפוש ממוקד בספרי העזר הרלוונטיים מתוך הספרייה: הכלי בוחר את הספרים המתאימים
// לפי קטגוריה/כותרת ומריץ את החיפוש עליהם בלבד, כמו הכלים המובנים באפליקציה.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Search, X } from './fluentIcons';
import { api } from '../api';
import { useApp } from '../store';
import type { BookItem, SearchResultItem } from '../types';
import { processHtml } from '../utils/text';
import { fontStack } from './CommentaryPanel';
import { Spinner } from './ui';
import { buildLexiconSearchPlan } from '../utils/lexiconSearch';

export interface LexiconToolConfig {
  placeholder: string;
  /** בחירת ספרי המילון מתוך הקטלוג */
  matchBook: (book: BookItem) => boolean;
  /** הודעה כשלא נמצאו ספרי מילון בספרייה */
  emptyHint: string;
  /** מילון ייעודי מהשרת (כמו בתוכנה) במקום חיפוש ספרים: 'aramaic' | 'acronyms' */
  dictionaryKind?: 'aramaic' | 'acronyms';
}

function matchesText(haystack: string | undefined, needles: string[]): boolean {
  const s = haystack || '';
  return needles.some((n) => s.includes(n));
}

export default function LexiconSearchTool({
  config,
  initialQuery,
  initialQueryId,
  onInitialQueryConsumed,
}: {
  config: LexiconToolConfig;
  initialQuery?: string;
  initialQueryId?: string;
  onInitialQueryConsumed?: () => void;
}) {
  const { library, libraryLoading, openBookInNewTab, settings } = useApp();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResultItem[] | null>(null);
  const [dictResults, setDictResults] = useState<Array<{ term: string; hebrew: string; dictionary: string }> | null>(null);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const consumedInitialQueryIdRef = useRef<string | null>(null);

  const lexiconBooks = useMemo(
    () => (library?.books ?? []).filter((b) => config.matchBook(b)),
    [library, config],
  );
  const bookIds = useMemo(() => lexiconBooks.map((b) => Number(b.id)).filter(Number.isFinite), [lexiconBooks]);

  const run = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q) return;
      // מילון ייעודי — שליפה מנקודת הקצה של המילונים הרשמיים (לא מנוע החיפוש), כמו בתוכנה
      if (config.dictionaryKind) {
        setLoading(true);
        setError('');
        setSearched(q);
        try {
          const endpoint = (config.dictionaryKind === 'aramaic' ? '/api/tools/aramaic-dictionary' : '/api/tools/acronyms') + `?q=${encodeURIComponent(q)}&limit=100`;
          const res = await fetch(endpoint, { headers: { Accept: 'application/json' } });
          if (!res.ok) throw new Error(`שגיאת שרת (${res.status})`);
          const data = (await res.json()) as {
            results: Array<{ aramaic?: string; hebrew?: string; dictionary?: string; acronym?: string; meanings?: string[] }>;
          };
          setDictResults(
            data.results.map((r) =>
              config.dictionaryKind === 'aramaic'
                ? { term: String(r.aramaic ?? ''), hebrew: String(r.hebrew ?? ''), dictionary: String(r.dictionary ?? 'מילון פשיטא') }
                : { term: String(r.acronym ?? ''), hebrew: (r.meanings ?? []).join(' · '), dictionary: '' },
            ),
          );
          setResults(null);
        } catch (e) {
          setError((e as Error).message);
          setDictResults(null);
        } finally {
          setLoading(false);
        }
        return;
      }
      const plan = buildLexiconSearchPlan(q, bookIds);
      if (!plan) {
        setLoading(false);
        setError('');
        setSearched(q);
        setResults([]);
        setDictResults(null);
        return;
      }
      setLoading(true);
      setError('');
      setSearched(plan.query);
      try {
        const r = await api.search({
          query: plan.query,
          limit: 60,
          offset: 0,
          sortBy: 'relevance',
          book_ids: plan.bookIds,
        });
        setResults(r.results);
        setDictResults(null);
      } catch (e) {
        setError((e as Error).message);
        setResults(null);
        setDictResults(null);
      } finally {
        setLoading(false);
      }
    },
    [bookIds, config.dictionaryKind],
  );

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const query = initialQuery?.trim() ?? '';
    if (
      !query ||
      !initialQueryId ||
      libraryLoading ||
      consumedInitialQueryIdRef.current === initialQueryId
    ) return;
    consumedInitialQueryIdRef.current = initialQueryId;
    setQuery(query);
    onInitialQueryConsumed?.();
    void run(query);
  }, [initialQuery, initialQueryId, libraryLoading, onInitialQueryConsumed, run]);

  const textOpts = { nikud: settings.showNikud, teamim: settings.showTeamim, punctuation: settings.showPunctuation, holyName: settings.holyNameReplacement };

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel" dir="rtl">
      <div className="flex shrink-0 flex-col gap-2 border-b border-outline-variant bg-topbar px-4 py-2.5" style={{ minHeight: 52 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(query);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative min-w-0 max-w-[520px] flex-1">
            <Search size={15} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-on-variant" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={config.placeholder}
              className="h-9 w-full rounded-lg border-none bg-[var(--c-hover)] ps-8 pe-3 text-[13px] text-on-surface outline-none placeholder:text-on-variant focus:bg-primary/10"
            />
          </div>
          <button
            type="submit"
            disabled={!query.trim() || (!config.dictionaryKind && bookIds.length === 0)}
            className="h-9 rounded-lg bg-primary px-4 text-[13px] font-medium text-on-primary hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            חיפוש
          </button>
        </form>
        <div className="text-[12px] text-on-variant">
          {config.dictionaryKind
            ? config.dictionaryKind === 'aramaic'
              ? 'מילון פשיטא ומילונים ארמיים נוספים'
              : 'מילון ראשי התיבות'
            : bookIds.length > 0
              ? `${lexiconBooks.length} ספרי עזר בתחום`
              : config.emptyHint}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {loading && <Spinner label="מחפש..." />}
        {error && !loading && <div className="m-4 rounded-lg bg-surface-2 p-4 text-sm text-error">{error}</div>}
        {!loading && !error && dictResults && dictResults.length === 0 && (
          <div className="p-8 text-center text-sm text-on-variant">לא נמצאו ערכים עבור &quot;{searched}&quot;</div>
        )}
        {!loading && !error && dictResults && dictResults.length > 0 && (
          <div className="mx-auto flex max-w-[900px] flex-col gap-2">
            {dictResults.map((d, i) => (
              <div key={`${d.term}:${i}`} className="rounded-lg border border-outline-variant bg-card px-4 py-3 text-start">
                <div className="flex items-baseline gap-2">
                  <span className="font-bold text-primary">{d.term}</span>
                  {d.dictionary && d.dictionary !== 'מילון פשיטא' && (
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">{d.dictionary}</span>
                  )}
                </div>
                <div className="book-text mt-1 text-[16px] leading-relaxed text-on-surface" style={{ fontFamily: fontStack(settings.fontFamily) }}>
                  {d.hebrew}
                </div>
              </div>
            ))}
          </div>
        )}
        {!loading && !error && results && results.length === 0 && (
          <div className="p-8 text-center text-sm text-on-variant">
            {bookIds.length === 0 ? config.emptyHint : `לא נמצאו תוצאות עבור "${searched}"`}
          </div>
        )}
        {!loading && !error && results && results.length > 0 && (
          <div className="mx-auto flex max-w-[900px] flex-col gap-2">
            {results.map((r) => (
              <button
                key={`${r.bookId}:${r.lineIndex}`}
                type="button"
                onClick={() => openBookInNewTab({ id: r.bookId, title: r.bookTitle, categoryPath: r.categoryPath }, r.lineIndex)}
                className="rounded-lg border border-outline-variant bg-card px-4 py-3 text-start hover:bg-surface-3"
              >
                <div className="flex items-baseline gap-2">
                  <span className="font-bold text-primary">{r.bookTitle}</span>
                  {r.reference && <span className="text-sm text-on-variant">{r.reference}</span>}
                </div>
                {r.snippet && (
                  <div
                    className="book-text mt-1 line-clamp-3 text-[16px] leading-relaxed text-on-surface"
                    style={{ fontFamily: fontStack(settings.fontFamily) }}
                    dangerouslySetInnerHTML={{ __html: processHtml(String(r.snippet), textOpts) }}
                  />
                )}
              </button>
            ))}
          </div>
        )}
        {!loading && !results && !error && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-on-variant">
            <BookOpen size={56} className="text-on-surface/25" />
            <div className="text-sm">{config.placeholder}</div>
          </div>
        )}
      </div>
    </div>
  );
}

export const ARAMAIC_CONFIG: LexiconToolConfig = {
  placeholder: 'חיפוש במילון ארמי-עברי',
  emptyHint: 'לא נמצאו ספרי מילון ארמי בספרייה זו',
  matchBook: (b) => matchesText(b.title, ['ארמי', 'ארמית', 'אונקלוס', 'ירושלמי מקוצר']) || matchesText(b.categoryPath, ['ארמי', 'מילונים']),
  // המילון הארמי בתוכנה הרשמית הוא מאגר ייעודי (מילון פשיטא ועוד) — לא חיפוש ספרים
  dictionaryKind: 'aramaic',
};

export const ACRONYMS_CONFIG: LexiconToolConfig = {
  placeholder: 'חיפוש במילון ראשי תיבות',
  emptyHint: 'לא נמצאו ספרי ראשי תיבות בספרייה זו',
  matchBook: (b) => matchesText(b.title, ['ראשי תיבות', 'ראשי־תיבות', 'מילון']) || matchesText(b.categoryPath, ['מילונים']),
  // גם מילון ראשי התיבות הוא מאגר ייעודי בתוכנה הרשמית
  dictionaryKind: 'acronyms',
};

export const BIOGRAPHIES_CONFIG: LexiconToolConfig = {
  placeholder: 'חיפוש בביוגרפיות מגדולי ישראל',
  emptyHint: 'לא נמצאו ספרי ביוגרפיות בספרייה זו',
  // בלי 'תולדות' חופשי — שלא ייתפסו פירושים כמו 'תולדות יצחק על התורה'
  matchBook: (b) =>
    matchesText(b.title, ['ביוגרפיה', 'ביוגרפיות', 'מגדולי', 'אישים', 'תולדות תנאים', 'תולדות עם ישראל', 'תולדות גדולי', 'תולדות הצדיקים']) ||
    matchesText(b.categoryPath, ['ביוגרפיה', 'מגדולי', 'אישים', 'תולדות']),
};

export function LexiconCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} aria-label="סגור" className="rounded-lg p-1.5 text-on-variant hover:bg-hover">
      <X size={18} />
    </button>
  );
}
