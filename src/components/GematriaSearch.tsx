// ── מסך חיפוש גימטריה (GematriaSearchScreen) — שחזור מדויק ──
//
// שורת חיפוש ממוסגרת (OutlineInputBorder, פינות 8) עם hint 'חפש גימטריה...'
// ו-label 'לחיפוש, הכנס אותיות או מספר של ערך החיפוש'; שורת מצב (נמצאו/ערך
// גימטריה); רשימת תוצאות ככרטיסים בפינות 12 עם אריח מספור 32×32
// primaryContainer ותצוגת הקשר עשירה (לפני/אחרי 40%).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Calculator, Search, X } from './fluentIcons';
import { useApp } from '../store';
import { numberToHebrew } from '../utils/gematria';
import type { Highlight } from '../types';
import { Otip } from './ui';

interface GematriaResultItem {
  bookId: number | string;
  bookTitle: string;
  lineIndex: number;
  heRef: string | null;
  word: string;
  value: number;
  contextBefore: string;
  contextAfter: string;
}

interface GematriaResponse {
  query: string;
  value: number | null;
  results: GematriaResultItem[];
  total: number;
  limited?: boolean;
}

export default function GematriaSearch() {
  const { settings, openBook } = useApp();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GematriaResultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [limited, setLimited] = useState(false);
  const [lastValue, setLastValue] = useState<number | null>(null);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const runRef = useRef(0);

  const performSearch = useCallback(async () => {
    const q = query.trim();
    if (!q) return;
    const run = ++runRef.current;
    setSearching(true);
    try {
      const params = new URLSearchParams({ q });
      params.set('limit', String(settings.gematriaMaxResults ?? 100));
      if (settings.gematriaFilterDuplicates) params.set('filterDuplicates', '1');
      if (settings.gematriaWholeVerseOnly) params.set('wholeVerse', '1');
      if (settings.gematriaTorahOnly) params.set('torahOnly', '1');
      if (settings.gematriaUseSmall) params.set('small', '1');
      if (settings.gematriaIncludeSofiyot) params.set('finalLetters', '1');
      if (settings.gematriaUseKolel) params.set('kolel', '1');
      const res = await fetch(`/api/gematria?${params.toString()}`);
      const data = (await res.json()) as GematriaResponse;
      if (run !== runRef.current) return;
      setResults(data.results || []);
      setTotal(data.total || 0);
      setLimited(Boolean(data.limited));
      setLastValue(data.value ?? null);
      setHasSearched(true);
    } catch {
      if (run !== runRef.current) return;
      setResults([]);
      setTotal(0);
      setLastValue(null);
      setHasSearched(true);
    } finally {
      if (run === runRef.current) setSearching(false);
    }
  }, [query, settings.gematriaMaxResults, settings.gematriaFilterDuplicates, settings.gematriaWholeVerseOnly, settings.gematriaTorahOnly, settings.gematriaUseSmall, settings.gematriaIncludeSofiyot, settings.gematriaUseKolel]);

  // הגדרות הגימטריה השתנו — חיפוש חוזר אוטומטי (כמו showGematriaSettingsDialog)
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    if (query.trim() && hasSearched) performSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.gematriaMaxResults, settings.gematriaFilterDuplicates, settings.gematriaWholeVerseOnly, settings.gematriaTorahOnly, settings.gematriaUseSmall, settings.gematriaIncludeSofiyot, settings.gematriaUseKolel]);

  const clear = () => {
    setQuery('');
    setResults([]);
    setLastValue(null);
    setHasSearched(false);
  };

  const openResult = (r: GematriaResultItem) => {
    const highlight: Highlight = { text: r.word, line: r.lineIndex, flashId: Date.now() };
    openBook({ id: r.bookId, title: r.bookTitle }, r.lineIndex, highlight);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel" dir="rtl">
      {/* שורת החיפוש (EdgeInsets.fromLTRB(8,16,8,8) + מרווח התחלה 8) */}
      <div className="flex items-center px-2 pb-2 pt-4">
        <div className="w-2 shrink-0" />
        <div className="relative min-w-0 flex-1">
          <button
            type="button"
            onClick={performSearch}
            className="absolute start-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-primary hover:bg-hover"
            aria-label="חיפוש"
          >
            <Search size={20} />
          </button>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') performSearch(); }}
            placeholder="חפש גימטריה... — לחיפוש, הכנס אותיות או מספר של ערך החיפוש"
            className="h-12 w-full rounded-lg border border-outline bg-surface px-12 text-[16px] text-on-surface outline-none placeholder:text-on-variant focus:border-primary focus:ring-2 focus:ring-primary/30"
            dir="rtl"
          />
          {query && (
            <Otip
              type="button"
              onClick={clear}
              label="נקה"
              aria-label="נקה"
              className="absolute end-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-on-variant hover:bg-hover"
            >
              <X size={20} />
            </Otip>
          )}
        </div>
      </div>

      {/* שורת המצב */}
      {lastValue !== null && (
        <div className="flex items-center justify-between border-b border-outline-variant px-4 py-3">
          <div className="text-[14px] text-on-surface">
            {limited ? `הוגבל ל-${results.length} תוצאות` : `נמצאו ${total} תוצאות`}
          </div>
          <div className="text-[16px] font-bold text-on-surface">
            ערך גימטריה: {numberToHebrew(lastValue)} ({lastValue})
          </div>
        </div>
      )}

      {/* התוצאות */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {searching ? (
          <div className="flex h-full items-center justify-center">
            <div className="spinner" />
          </div>
        ) : results.length === 0 && hasSearched ? (
          <div className="flex h-full flex-col items-center justify-center gap-4">
            <Search size={64} className="text-on-surface/30" />
            <div className="text-[18px] text-on-surface/60">לא נמצאו תוצאות</div>
          </div>
        ) : results.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-4">
            <Calculator size={64} className="text-on-surface/30" />
            <div className="text-[18px] text-on-surface/60">הזן ערך לחיפוש גימטריה</div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 p-4">
            {results.map((r, i) => (
              <button
                key={`${r.bookId}-${r.lineIndex}-${i}`}
                type="button"
                onClick={() => openResult(r)}
                className="rounded-xl border border-outline/30 bg-card p-4 text-start transition-colors hover:bg-primary-container/30"
              >
                <div className="flex items-start gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-container text-[16px] font-bold text-on-primary-container">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-on-variant" title={r.heRef ? `${r.bookTitle} — ${r.heRef}` : r.bookTitle}>
                      {r.heRef ? `${r.bookTitle} — ${r.heRef}` : r.bookTitle}
                    </span>
                    {r.word && (
                      <span
                        className="mt-2 block leading-[1.5] text-on-surface"
                        style={{ fontFamily: fontStack(settings.fontFamily), fontSize: settings.fontSize }}
                      >
                        {r.contextBefore && <span className="font-light text-on-surface/40">{r.contextBefore} </span>}
                        <span className="font-bold" style={{ fontSize: (settings.fontSize || 22) + 2 }}>{r.word}</span>
                        {r.contextAfter && <span className="font-light text-on-surface/40"> {r.contextAfter}</span>}
                      </span>
                    )}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function fontStack(f: string | undefined): string {
  return f ? `'${f}', 'Frank Ruhl Hofshi', serif` : "'Frank Ruhl Hofshi', serif";
}
