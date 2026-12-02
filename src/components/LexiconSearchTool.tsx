// ── כלי מילון כללי (builtin.aramaic_dictionary / builtin.acronyms_dictionary / builtin.biographies) ──
// חיפוש ממוקד בספרי העזר הרלוונטיים מתוך הספרייה: הכלי בוחר את הספרים המתאימים
// לפי קטגוריה/כותרת ומריץ את החיפוש עליהם בלבד, כמו הכלים המובנים באפליקציה.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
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
      const plan = buildLexiconSearchPlan(q, bookIds);
      if (!plan) {
        setLoading(false);
        setError('');
        setSearched(q);
        setResults([]);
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
      } catch (e) {
        setError((e as Error).message);
        setResults(null);
      } finally {
        setLoading(false);
      }
    },
    [bookIds],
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
            disabled={!query.trim() || bookIds.length === 0}
            className="h-9 rounded-lg bg-primary px-4 text-[13px] font-medium text-on-primary hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            חיפוש
          </button>
        </form>
        <div className="text-[12px] text-on-variant">
          {bookIds.length > 0 ? `${lexiconBooks.length} ספרי עזר בתחום` : config.emptyHint}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {loading && <Spinner label="מחפש..." />}
        {error && !loading && <div className="m-4 rounded-lg bg-surface-2 p-4 text-sm text-error">{error}</div>}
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
};

export const ACRONYMS_CONFIG: LexiconToolConfig = {
  placeholder: 'חיפוש במילון ראשי תיבות',
  emptyHint: 'לא נמצאו ספרי ראשי תיבות בספרייה זו',
  matchBook: (b) => matchesText(b.title, ['ראשי תיבות', 'ראשי־תיבות', 'מילון']) || matchesText(b.categoryPath, ['מילונים']),
};

export const BIOGRAPHIES_CONFIG: LexiconToolConfig = {
  placeholder: 'חיפוש בביוגרפיות מגדולי ישראל',
  emptyHint: 'לא נמצאו ספרי ביוגרפיות בספרייה זו',
  matchBook: (b) => matchesText(b.title, ['ביוגרפיה', 'מגדול', 'תולדות', 'אישים']) || matchesText(b.categoryPath, ['ביוגרפיה', 'מגדולי', 'אישים', 'תולדות']),
};

export function LexiconCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} aria-label="סגור" className="rounded-lg p-1.5 text-on-variant hover:bg-hover">
      <X size={18} />
    </button>
  );
}
