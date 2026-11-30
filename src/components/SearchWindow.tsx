import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Search, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../store';
import { Btn, Select } from './ui';
import {
  OPTION_ABBREVIATIONS,
  SEARCH_OPTION_KEYS,
  SUFFIX_OPTION_KEYS,
  toSubscript,
  type SearchOptionKey,
} from '../utils/searchQueryBuilder';
import type { ComposedSearchOptions } from '../types';

// ─────────────────────────────────────────────────────────────────────────────
// חלון החיפוש — כמו חלון החיפוש בתוכנה: נפתח כחלון צף (לא כטאב), מרכיב חיפוש
// עם אפשרויות רבות לכל מילה (קידומות, סיומות, קידומות דקדוקיות, סיומות
// דקדוקיות, כתיב מלא/חסר, חלק ממילה, מילים חלופיות ומרווח בין מילים) ובלחיצה
// על "חפש" נפתחת לשונית שמריצה את החיפוש עם כל האפשרויות.
// ─────────────────────────────────────────────────────────────────────────────

const defaultWindowOpts: ComposedSearchOptions = {
  mode: 'advanced',
  category: 'all',
  limit: 100,
  sortBy: 'relevance',
  gematria: false,
  slop: 0,
  proximityScope: 'wordDistance',
  grouping: 'none',
  categories: [],
  bookIds: [],
  wordOptions: {},
  alternativeWords: {},
  customSpacing: {},
};

export default function SearchWindow() {
  const { closeSearchWindow, runComposedSearch, library } = useApp();
  const [text, setText] = useState('');
  const [opts, setOpts] = useState<ComposedSearchOptions>(defaultWindowOpts);
  const [editorIndex, setEditorIndex] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeSearchWindow();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeSearchWindow]);

  const words = useMemo(() => text.trim().split(/\s+/).filter(Boolean), [text]);
  const topCats = useMemo(() => library?.root.children.map((c) => c.name) ?? [], [library]);

  const setWordOption = (wordKey: string, k: SearchOptionKey, v: boolean) => {
    setOpts((o) => ({
      ...o,
      wordOptions: { ...o.wordOptions, [wordKey]: { ...(o.wordOptions[wordKey] ?? {}), [k]: v } },
    }));
  };

  const commitAlternatives = (i: number, raw: string) => {
    const list = raw.split(/[,،]+/).map((s) => s.trim()).filter(Boolean);
    setOpts((o) => {
      const nextAlt = { ...o.alternativeWords };
      if (list.length) nextAlt[i] = list;
      else delete nextAlt[i];
      return { ...o, alternativeWords: nextAlt };
    });
  };

  const commitSpacing = (i: number, raw: string) => {
    const v = Math.min(30, Math.max(0, parseInt(raw, 10) || 0));
    setOpts((o) => {
      const nextSpacing = { ...o.customSpacing };
      if (raw !== '' && v > 0) nextSpacing[`${i}-${i + 1}`] = String(v);
      else delete nextSpacing[`${i}-${i + 1}`];
      return { ...o, customSpacing: nextSpacing };
    });
  };

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    runComposedSearch(t, opts);
  };

  const editorWord = editorIndex !== null ? words[editorIndex] : undefined;
  const editorWordKey = editorWord ? `${editorWord}_${editorIndex}` : '';
  const editorWordOpts = editorWord ? opts.wordOptions[editorWordKey] ?? {} : {};
  const editorAlts = editorIndex !== null ? opts.alternativeWords[editorIndex] ?? [] : [];
  const editorSpacing = editorIndex !== null ? opts.customSpacing[`${editorIndex}-${editorIndex + 1}`] ?? '' : '';

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/45 p-3 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeSearchWindow();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-window-title"
        dir="rtl"
        className="fade-in flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface text-on-surface shadow-2xl motion-reduce:animate-none"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-outline-variant px-4 py-3 md:px-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-2 text-primary">
            <Search size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="search-window-title" className="text-lg font-semibold">חיפוש באוצריא</h2>
            <p className="text-xs text-on-variant">לחיפוש הקש אנטר או לחץ על סמל החיפוש</p>
          </div>
          <button
            type="button"
            onClick={closeSearchWindow}
            className="rounded-lg p-2 text-on-variant transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
            aria-label="סגור חיפוש"
          >
            <X size={20} />
          </button>
        </header>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-5"
        >
          {/* שדה החיפוש */}
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-variant" />
            <input
              ref={inputRef}
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="רשום מילים לחיפוש…"
              aria-label="מילות חיפוש"
              className="h-12 w-full rounded-lg border border-outline-variant bg-surface-2 pr-11 pl-10 text-[16px] outline-none focus:border-primary focus:bg-surface"
            />
            {text && (
              <button
                type="button"
                onClick={() => {
                  setText('');
                  setEditorIndex(null);
                }}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-on-variant"
                aria-label="נקה חיפוש"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {/* אפשרויות לכל מילה — כמו SearchTermsDisplay בתוכנה */}
          {words.length > 0 && (
            <div className="mt-3 rounded-lg border border-outline-variant bg-surface-1 px-3 py-2.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs text-on-variant">
                <SlidersHorizontal size={13} />
                לחץ על מילה להגדרת אפשרויות חיפוש: קידומות, סיומות, קידומות דקדוקיות, סיומות דקדוקיות, כתיב מלא/חסר, חלק ממילה
              </div>
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 text-[15px] text-on-variant">
                {words.map((w: string, i: number) => {
                  const wordKey = `${w}_${i}`;
                  const wordOpts = opts.wordOptions[wordKey] ?? {};
                  const selectedOpts = SEARCH_OPTION_KEYS.filter((k) => wordOpts[k] === true);
                  const prefixes = selectedOpts.filter((k) => !SUFFIX_OPTION_KEYS.has(k)).map((k) => OPTION_ABBREVIATIONS[k] ?? k);
                  const suffixes = selectedOpts.filter((k) => SUFFIX_OPTION_KEYS.has(k)).map((k) => OPTION_ABBREVIATIONS[k] ?? k);
                  const alts = opts.alternativeWords[i] ?? [];
                  const spacing = opts.customSpacing[`${i}-${i + 1}`];
                  return (
                    <span key={wordKey} className="flex items-center gap-1">
                      {prefixes.length > 0 && <span className="text-[10px] text-primary">({prefixes.join(',')})</span>}
                      <button
                        type="button"
                        onClick={() => setEditorIndex((cur) => (cur === i ? null : i))}
                        className={`rounded px-0.5 font-bold text-on-surface hover:bg-surface-3 ${editorIndex === i ? 'bg-primary/15' : ''}`}
                        title="אפשרויות חיפוש למילה"
                        aria-expanded={editorIndex === i}
                      >
                        {w}
                      </button>
                      {alts.map((alt: string) => (
                        <span key={alt} className="flex items-center gap-1">
                          <span className="text-xs text-primary">או</span>
                          <button
                            type="button"
                            onClick={() => setEditorIndex(i)}
                            className="rounded px-0.5 font-bold text-on-surface hover:bg-surface-3"
                          >
                            {alt}
                          </button>
                        </span>
                      ))}
                      {suffixes.length > 0 && <span className="text-[10px] text-primary">({suffixes.join(',')})</span>}
                      {i < words.length - 1 && <span className="font-bold text-on-surface">+{spacing ? toSubscript(String(spacing)) : ''}</span>}
                    </span>
                  );
                })}
              </div>

              {/* עורך אפשרויות למילה שנבחרה — זהה לאפליקציה */}
              {editorWord && (() => {
                const wi = editorIndex as number;
                const w = editorWord;
                return (
                  <div className="fade-in mt-2.5 rounded-lg border border-outline-variant bg-surface p-3 motion-reduce:animate-none">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="text-sm font-bold text-on-surface">אפשרויות למילה "{w}"</div>
                      <button
                        type="button"
                        onClick={() => setEditorIndex(null)}
                        className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3"
                        aria-label="סגור עורך מילה"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-on-surface">
                      {SEARCH_OPTION_KEYS.map((k) => (
                        <label key={k} className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={editorWordOpts[k] === true}
                            onChange={(e) => setWordOption(`${w}_${wi}`, k, e.target.checked)}
                            className="h-4 w-4 accent-[var(--c-primary)]"
                          />
                          {k}
                        </label>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap items-end gap-4 text-xs text-on-variant">
                      <label className="flex flex-col">
                        מילים חלופיות (מופרדות בפסיק)
                        <input
                          type="text"
                          defaultValue={editorAlts.join(', ')}
                          key={`${w}_${wi}_alts`}
                          onBlur={(e) => commitAlternatives(wi, e.target.value)}
                          className="mt-1 h-9 w-56 rounded-lg border border-outline-variant bg-surface px-2 text-sm text-on-surface outline-none focus:border-primary"
                        />
                      </label>
                      {wi < words.length - 1 && (
                        <label className="flex flex-col">
                          מרווח למילה הבאה (0–30)
                          <input
                            type="number"
                            min={0}
                            max={30}
                            defaultValue={editorSpacing}
                            key={`${w}_${wi}_spacing`}
                            onBlur={(e) => commitSpacing(wi, e.target.value)}
                            className="mt-1 h-9 w-32 rounded-lg border border-outline-variant bg-surface px-2 text-sm text-on-surface outline-none focus:border-primary"
                          />
                        </label>
                      )}
                      <span className="pb-2 text-[11px]">השינויים נשמרים ביציאה מהשדה ומוצגים ליד המילה</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* הגדרות חיפוש כלליות */}
          <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-on-variant">
            <BookOpen size={13} />
            הגדרות חיפוש
          </div>
          <div className="mt-2 flex flex-wrap items-end gap-3">
            <label className="text-xs text-on-variant">
              סוג חיפוש
              <Select
                className="mt-1 block"
                value={opts.mode}
                onChange={(mode) => setOpts((o) => ({ ...o, mode }))}
                options={[
                  { value: 'advanced', label: 'חיפוש מתקדם' },
                  { value: 'exact', label: 'התאמה מדויקת' },
                  { value: 'phrase', label: 'ביטוי' },
                  { value: 'fuzzy', label: 'חיפוש מקורב' },
                ]}
              />
            </label>
            <label className="text-xs text-on-variant">
              קטגוריה
              <Select
                className="mt-1 block max-w-[180px]"
                value={opts.category}
                onChange={(category) => setOpts((o) => ({ ...o, category }))}
                options={[{ value: 'all', label: 'כל הספרייה' }, ...topCats.map((c) => ({ value: c, label: c }))]}
              />
            </label>
            <label className="text-xs text-on-variant">
              מיון
              <Select
                className="mt-1 block"
                value={opts.sortBy}
                onChange={(sortBy) => setOpts((o) => ({ ...o, sortBy }))}
                options={[
                  { value: 'relevance', label: 'לפי רלוונטיות' },
                  { value: 'catalogue', label: 'לפי סדר הספרייה' },
                  { value: 'generation', label: 'לפי תקופה' },
                ]}
              />
            </label>
            <label className="text-xs text-on-variant">
              תוצאות בכל טעינה
              <Select
                className="mt-1 block"
                value={opts.limit}
                onChange={(limit) => setOpts((o) => ({ ...o, limit }))}
                options={[50, 100, 200, 500].map((n) => ({ value: n, label: String(n) }))}
              />
            </label>
            <label className="text-xs text-on-variant">
              מרווח בין מילים
              <Select
                className="mt-1 block"
                value={opts.slop}
                onChange={(slop) => setOpts((o) => ({ ...o, slop }))}
                options={[
                  { value: 0, label: 'צמודות' },
                  { value: 2, label: 'עד 2 מילים' },
                  { value: 5, label: 'עד 5 מילים' },
                  { value: 10, label: 'עד 10 מילים' },
                  { value: 30, label: 'עד 30 מילים' },
                ]}
              />
            </label>
            <label className="text-xs text-on-variant">
              תחום הקרבה
              <Select
                className="mt-1 block"
                value={opts.proximityScope}
                onChange={(proximityScope) => setOpts((o) => ({ ...o, proximityScope }))}
                options={[
                  { value: 'wordDistance', label: 'מרחק מילים' },
                  { value: 'sameParagraph', label: 'אותה פסקה' },
                  { value: 'sameSection', label: 'אותו קטע' },
                ]}
              />
            </label>
            <label className="text-xs text-on-variant">
              קיבוץ תוצאות
              <Select
                className="mt-1 block"
                value={opts.grouping}
                onChange={(grouping) => setOpts((o) => ({ ...o, grouping }))}
                options={[
                  { value: 'none', label: 'ללא' },
                  { value: 'byBook', label: 'לפי ספר' },
                  { value: 'sameSection', label: 'אותו קטע' },
                  { value: 'identicalText', label: 'טקסט זהה' },
                ]}
              />
            </label>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input
                type="checkbox"
                checked={opts.gematria}
                onChange={(e) => setOpts((o) => ({ ...o, gematria: e.target.checked }))}
                className="h-4 w-4 accent-[var(--c-primary)]"
              />
              גימטריה
            </label>
          </div>
          {(opts.categories.length > 0 || opts.bookIds.length > 0) && (
            <div className="mt-2 max-w-[420px] text-xs leading-5 text-on-variant">
              תחום מעץ הספרים:{' '}
              <b className="text-on-surface">
                {opts.categories.length > 0 ? opts.categories.join(', ') : ''}
                {opts.categories.length > 0 && opts.bookIds.length > 0 ? ' · ' : ''}
                {opts.bookIds.length > 0 ? `${opts.bookIds.length} ספרים נבחרים` : ''}
              </b>
            </div>
          )}

          {/* פעולות */}
          <div className="mt-4 flex items-center justify-between gap-2 border-t border-outline-variant pt-3">
            <span className="hidden text-[11px] leading-4 text-on-variant sm:block">
              החיפוש ייפתח בלשונית חדשה עם כל האפשרויות שהוגדרו כאן
            </span>
            <div className="flex shrink-0 gap-2">
              <Btn variant="text" onClick={closeSearchWindow}>
                ביטול
              </Btn>
              <Btn type="submit" variant="filled" disabled={!text.trim()}>
                חפש
              </Btn>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
