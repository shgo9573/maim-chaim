import { useEffect, useMemo, useRef, useState } from 'react';
import { BookText, ChevronDown, FileSearch, History, Lightbulb, List, Search, X } from './fluentIcons';
import { Loader2 } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store';
import type { BookItem, FindRefResult } from '../types';
import { findShasTractate, parseDafString } from './TzuratHaDafModal';
import { Otip } from './ui';

// ─── מסך איתור מקורות — שחזור הדיאלוג המקורי (lib/find_ref/view/find_ref_dialog.dart) ───

const SEARCH_DEBOUNCE_MS = 250;
const SUGGESTION_COUNT = 3;
const RECENTS_STORAGE_KEY = 'otz_findref_recent';
const RECENTS_MAX = 12;

/// מאגר הדוגמאות שמוצגות כשאין עדיין איתורים אחרונים (_referenceExamples)
const REFERENCE_EXAMPLES = [
  'בראשית פרק א',
  'שו"ע או"ח יב',
  'רמב"ם תפילה ב',
  'תהילים פרק כג',
  'שמות פרק כ',
  'משלי פרק ג',
];

function loadRecents(): string[] {
  try {
    const raw = localStorage.getItem(RECENTS_STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    return Array.isArray(list) ? list.slice(0, RECENTS_MAX) : [];
  } catch {
    return [];
  }
}

function rememberQuery(query: string) {
  const trimmed = query.trim();
  if (!trimmed) return;
  const entries = loadRecents().filter((e) => e !== trimmed);
  entries.unshift(trimmed);
  try {
    localStorage.setItem(RECENTS_STORAGE_KEY, JSON.stringify(entries.slice(0, RECENTS_MAX)));
  } catch { /* ignore */ }
}

type State =
  | { kind: 'idle' }
  | { kind: 'loading'; shown: FindRefResult[] }
  | { kind: 'success'; refs: FindRefResult[] }
  | { kind: 'empty'; query: string }
  | { kind: 'error'; message: string };

/// מצב פתיחה: מסביר מה מקלידים, ומציע את האיתורים האחרונים — ובהיעדרם דוגמאות מתחלפות.
function IdleState({ onApply }: { onApply: (s: string) => void }) {
  const [recents, setRecents] = useState<string[]>(() => loadRecents());
  const suggestionsAreRecent = recents.length > 0;
  // חלון דוגמאות מתחלף בכל פתיחה (_rotatedExamples)
  const examples = useMemo(() => {
    const offset = Math.floor(Math.random() * REFERENCE_EXAMPLES.length);
    return Array.from({ length: SUGGESTION_COUNT }, (_, i) => REFERENCE_EXAMPLES[(offset + i) % REFERENCE_EXAMPLES.length]);
  }, []);
  const suggestions = suggestionsAreRecent ? recents.slice(0, SUGGESTION_COUNT) : examples;

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-8 text-center">
      <span className="flex h-[52px] w-[52px] items-center justify-center rounded-lg bg-sec-container text-on-sec-container">
        <FileSearch size={28} />
      </span>
      <div className="mt-3.5 text-[17px] font-semibold text-on-surface">איתור מקור מדויק</div>
      <p className="mt-1.5 max-w-md text-[13px] text-on-variant">
        הקלד שם ספר ומיקום בתוכו. ראשי תיבות נתמכים, וגם קישור ישיר שהודבק לשדה ייפתח מכאן.
      </p>
      <div className="mt-4 flex items-center gap-1 text-xs text-on-variant">
        {suggestionsAreRecent ? <History size={14} /> : <Lightbulb size={14} />}
        <span>{suggestionsAreRecent ? 'האיתורים האחרונים' : 'דוגמאות'}</span>
        {suggestionsAreRecent && (
          <Otip
            type="button"
            label="נקה"
            aria-label="נקה את האיתורים האחרונים"
            onClick={() => {
              localStorage.removeItem(RECENTS_STORAGE_KEY);
              setRecents([]);
            }}
            className="rounded p-0.5 hover:bg-surface-3"
          >
            <X size={13} />
          </Otip>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        {suggestions.map((s) => (
          <span
            key={s}
            className="flex h-8 items-center gap-1 rounded-lg border border-outline-variant bg-surface px-3 text-[13px] text-on-surface"
          >
            <button type="button" className="hover:text-primary" onClick={() => onApply(s)}>
              {s}
            </button>
            {suggestionsAreRecent && (
              <Otip
                type="button"
                label="הסר"
                aria-label={`הסר ${s}`}
                onClick={() => {
                  const remaining = loadRecents().filter((e) => e !== s);
                  localStorage.setItem(RECENTS_STORAGE_KEY, JSON.stringify(remaining));
                  setRecents(remaining);
                }}
                className="rounded p-0.5 text-on-variant hover:bg-surface-3"
              >
                <X size={12} />
              </Otip>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/// מצב ממוקד עם אייקון, כותרת, הודעה ופעולה (_buildCenteredState)
function CenteredState({ icon, title, message, action }: { icon: React.ReactNode; title: string; message: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-8 text-center">
      <span className="text-on-variant">{icon}</span>
      <div className="mt-4 text-[16px] font-semibold text-on-surface">{title}</div>
      <p className="mt-2 max-w-md text-sm text-on-variant">{message}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/// שורת תוצאה (_buildResultTile): כרטיס מסגרת, קופסת אייקון 36×36,
/// טקסט המקור (שורות עד 2), נתיב הקטגוריות וכפתורי הספר.
function ResultTile({
  result: refResult,
  index,
  selected,
  onOpen,
}: {
  result: FindRefResult;
  index: number;
  selected: boolean;
  onOpen: () => void;
}) {
  const isTocInner = refResult.tocLevel >= 3;
  return (
    <button
      type="button"
      data-find-ref-tile
      onClick={onOpen}
      aria-current={selected}
      className={`mb-1.5 flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-start transition-colors ${
        selected
          ? 'border-primary bg-sec-container/60'
          : 'border-outline-variant bg-surface hover:bg-surface-1'
      }`}
      style={{ minHeight: 52 }}
      aria-label={`פתח ${refResult.reference}`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
          selected ? 'bg-primary-container text-on-primary-container' : 'bg-surface-2 text-on-variant'
        }`}
      >
        {isTocInner ? <List size={20} /> : <BookText size={20} />}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`line-clamp-2 text-[15px] ${selected ? 'font-semibold' : 'font-normal'} leading-snug text-on-surface`}
          data-ref-index={index}
        >
          {refResult.reference}
        </span>
        {refResult.bookPath && (
          <span className="mt-0.5 block truncate text-xs text-on-variant">{refResult.bookPath}</span>
        )}
      </span>
    </button>
  );
}

export default function FindScreen() {
  const { openBookInNewTab, openTzuratHaDaf, openSearch, setScreen, settings, toast } = useApp();
  const [query, setQuery] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [includePersonalBooks, setIncludePersonalBooks] = useState(() => localStorage.getItem('otz_findref_personal') === '1');
  const [hasMoreBelow, setHasMoreBelow] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<number | null>(null);
  const generationRef = useRef(0);
  const stateRef = useRef<State>(state);
  stateRef.current = state;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    localStorage.setItem('otz_findref_personal', includePersonalBooks ? '1' : '0');
  }, [includePersonalBooks]);

  // חיפוש עם השהיה 250ms — כל הקלדה מבטלת חיפוש קודם
  useEffect(() => {
    const trimmed = query.trim();
    generationRef.current += 1;
    const generation = generationRef.current;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    setSelectedIndex(0);
    if (trimmed.length === 0) {
      setState({ kind: 'idle' });
      return;
    }
    setState((s) => ({ kind: 'loading', shown: s.kind === 'success' ? s.refs : [] }));
    debounceRef.current = window.setTimeout(async () => {
      try {
        const refs = await api.findRef(trimmed);
        if (generationRef.current !== generation) return;
        if (refs.length === 0) setState({ kind: 'empty', query: trimmed });
        else setState({ kind: 'success', refs });
      } catch (e: any) {
        if (generationRef.current !== generation) return;
        setState({ kind: 'error', message: e?.message || 'האיתור נכשל' });
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query, includePersonalBooks]);

  const refs = state.kind === 'success' ? state.refs : state.kind === 'loading' ? state.shown : [];

  // פתיחת המקור הנבחר (_openRef): פתיחה בלשונית חדשה + שמירה באיתורים אחרונים
  const openRef = (refResult: FindRefResult) => {
    rememberQuery(query);
    const target: BookItem = { id: refResult.bookId, title: refResult.title, categoryPath: '' };

    // הגדרת "פורמט פתיחת תלמוד בבלי" — מסכת בבלי נפתחת בצורת הדף
    if (settings.talmudBavliOpenFormat === 'pdf' && findShasTractate(refResult.title)) {
      const tocText = refResult.reference.split(', ').slice(1).join(', ');
      const rawDaf = /^דף\s/u.test(tocText) ? tocText : `דף ${tocText || 'ב'}`;
      const parsed = parseDafString(rawDaf);
      openTzuratHaDaf(target, parsed.dafNum, parsed.amud, 'new');
      return;
    }
    openBookInNewTab(target, refResult.segment);
    toast(`נפתח: ${refResult.reference}`);
  };

  // ניווט מקשי החצים גם מתוך שדה ההקלדה, Enter פותח את המסומן
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (refs.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, refs.length - 1));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        openRef(refs[Math.min(selectedIndex, refs.length - 1)]);
        return;
      }
    }
  };

  // גלילת המסומן לנראות
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-ref-index="${selectedIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, state]);

  // האם יש עוד תוכן מתחת לגלילה (לחץ הגלילה-עד-הסוף)
  const updateHasMoreBelow = () => {
    const el = listRef.current;
    if (!el) return setHasMoreBelow(false);
    setHasMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
  };

  return (
    <div dir="rtl" className="flex h-full min-h-0 flex-col bg-panel">
      {/* ── כותרת (_buildHeader) ── */}
      <div className="shrink-0 bg-surface px-6 pb-3.5 pt-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-container text-on-primary-container">
            <FileSearch size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[20px] font-bold leading-tight text-on-surface">איתור מקורות</h1>
            <div className="mt-0.5 truncate text-xs text-on-variant">הקלד מקור מדויק והספר ייפתח במקומו</div>
          </div>
          <Otip
            type="button"
            label="סגור"
            aria-label="סגור את האיתור"
            onClick={() => setScreen('library')}
            className="rounded-lg p-2 text-on-variant transition-colors hover:bg-surface-3 hover:text-on-surface"
          >
            <X size={20} />
          </Otip>
        </div>
      </div>

      {/* ── כרטיס ההקלדה (_buildQueryCard) ── */}
      <div className="shrink-0 px-4 pb-2 pt-1">
        <div className="mx-auto max-w-4xl rounded-lg border border-outline-variant bg-surface p-4">
          <div className="mb-2 text-sm font-medium text-on-surface">מה לאתר</div>
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-variant" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="לדוגמה: בראשית פרק א"
              aria-label="מקור"
              className="h-12 w-full rounded-lg border border-outline bg-surface-2 pr-11 pl-10 text-[15px] text-on-surface outline-none transition-colors placeholder:text-on-variant/70 focus:border-primary"
            />
            {query && (
              <Otip
                type="button"
                label="נקה"
                aria-label="נקה את השדה"
                onClick={() => setQuery('')}
                className="absolute left-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-on-variant hover:bg-surface-3 hover:text-on-surface"
              >
                <X size={16} />
              </Otip>
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            {/* מתג ספרים אישיים (_buildPersonalBooksToggle) */}
            <label
              className="flex cursor-pointer select-none items-center gap-1.5 rounded-lg px-2.5 py-1"
              style={{ backgroundColor: includePersonalBooks ? 'var(--c-sec-container)' : 'var(--c-surface-2)' }}
              title={includePersonalBooks ? 'האיתור כולל גם ספרים שהוספת בעצמך' : 'הפעל כדי לאתר גם בספרים שהוספת בעצמך'}
            >
              <span
                className={`text-[13px] font-medium ${includePersonalBooks ? 'text-primary' : 'text-on-variant'}`}
              >
                כלול ספרים אישיים
              </span>
              <input
                type="checkbox"
                checked={includePersonalBooks}
                onChange={(e) => setIncludePersonalBooks(e.target.checked)}
                className="h-4 w-4 accent-[var(--c-primary)]"
              />
            </label>
            <div className="flex items-center gap-2">
              {state.kind === 'loading' && <Loader2 size={14} className="animate-spin text-on-variant" />}
              {refs.length > 0 && (
                <span className="text-xs text-on-variant">
                  {refs.length === 1 ? 'מקור אחד' : `${refs.length} מקורות`}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── אזור התוצאות (_buildResultsArea) ── */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {state.kind === 'loading' && state.shown.length > 0 ? (
          <div ref={listRef} onScroll={updateHasMoreBelow} className="pointer-events-none h-full overflow-y-auto px-4 pb-2 opacity-60">
            {state.shown.map((r, i) => (
              <ResultTile key={`${r.bookId}:${r.segment}`} result={r} index={i} selected={false} onOpen={() => undefined} />
            ))}
          </div>
        ) : state.kind === 'loading' ? (
          <DelayedLoader />
        ) : state.kind === 'empty' ? (
          <CenteredState
            icon={<FileSearch size={52} />}
            title={`לא הצלחנו לאתר את הספר "${state.query}"`}
            message="נסה טקסט אחר לאיתור הספר המבוקש, או חפש את הטקסט עצמו במאגר"
            action={
              <button
                type="button"
                onClick={() => openSearch(state.query)}
                className="flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm text-on-primary transition-opacity hover:opacity-90"
              >
                <Search size={16} /> פתח חיפוש טקסט
              </button>
            }
          />
        ) : state.kind === 'error' ? (
          <CenteredState icon={<FileSearch size={52} />} title="האיתור נכשל" message={state.message} />
        ) : state.kind === 'success' && refs.length > 0 ? (
          <div
            ref={listRef}
            onScroll={updateHasMoreBelow}
            data-find-ref-results
            className="h-full overflow-y-auto px-4 pb-2"
          >
            {refs.map((r, i) => (
              <ResultTile
                key={`${r.bookId}:${r.segment}:${i}`}
                result={r}
                index={i}
                selected={i === Math.min(selectedIndex, refs.length - 1)}
                onOpen={() => openRef(r)}
              />
            ))}
          </div>
        ) : (
          <IdleState onApply={(s) => setQuery(s)} />
        )}
      </div>

      {/* ── כותרת תחתונה (_buildFooter) ── */}
      <div className="shrink-0 bg-surface px-6 pb-3 pt-2">
        <div className="flex items-center">
          <span className="hidden min-w-0 flex-1 truncate text-xs text-on-variant min-[560px]:block">
            Enter פותח את המקור המסומן, מקשי החצים מנווטים בין התוצאות
          </span>
          <span className="flex-1 min-[560px]:hidden" />
          <Otip
            type="button"
            label="גלול עד הסוף"
            aria-label="גלול את התוצאות עד הסוף"
            disabled={!hasMoreBelow}
            onClick={() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })}
            className="rounded-lg p-2 text-on-variant transition-colors hover:bg-surface-3 hover:text-on-surface disabled:opacity-30"
          >
            <ChevronDown size={18} />
          </Otip>
          <button
            type="button"
            onClick={() => setScreen('library')}
            className="ms-2 flex h-9 items-center rounded-lg px-4 text-sm text-on-surface transition-colors hover:bg-surface-3"
          >
            סגור
          </button>
        </div>
      </div>
    </div>
  );
}

/// טעינה מושהית (_DelayedLoader): ספינר מופיע רק אחרי השהיה קצרה כדי למנוע הבהוב
function DelayedLoader() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setVisible(true), 300);
    return () => window.clearTimeout(t);
  }, []);
  if (!visible) return null;
  return (
    <div className="flex h-full items-center justify-center">
      <Loader2 size={28} className="animate-spin text-primary" />
    </div>
  );
}
