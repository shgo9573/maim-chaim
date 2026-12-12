import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  History,
  Minus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { cn } from '../utils/cn';
import type { LibNode } from '../utils/library';
import {
  ADVANCED_ONLY_WORD_OPTION_KEYS,
  EXACT_PRIMARY_OPTION_KEYS,
  EXACT_REMAINING_OPTION_KEYS,
  TYPO_TOLERANCE_OPTION_KEY,
  VOCALIZED_WORD_OPTION_KEYS,
  WORD_OPTION_DESCRIPTIONS,
  WORD_OPTION_KEYS,
} from '../utils/searchOptionKeys';
import type { ComposedSearchOptions } from '../types';

// ─────────────────────────────────────────────────────────────────────────────
// חלון החיפוש — שחזור פיקסל-פיקסל של SearchDialog מתוכנת אוצריא (v0.9.96):
// כותרת "חיפוש בספרייה" + מקטעי מצב (מדויק/מתקדם/מקורב) + שדה חיפוש עם היסטוריה
// + היקף ומרווח בין מילים + אפשרויות מילה (כרטיסיות) + עורך פר-מילה עם ניווט
// חיצים, מרווח למילה הבאה ומילה חילופית + "אפשרויות נוספות" (החרגת תוצאות)
// + כפתור "חפש". באישור הדיאלוג נסגר ונפתחת לשונית תוצאות — כמו בתוכנה.
// ─────────────────────────────────────────────────────────────────────────────

type SearchMode = 'exact' | 'advanced' | 'fuzzy';

const MODE_SEGMENTS: { mode: SearchMode; label: string; tooltip: string }[] = [
  { mode: 'exact', label: 'מדויק', tooltip: 'חיפוש מדוייק' },
  { mode: 'advanced', label: 'מתקדם', tooltip: 'חיפוש מתקדם' },
  { mode: 'fuzzy', label: 'מקורב', tooltip: 'חיפוש מקורב' },
];

const SAVED_ALTERNATIVES_STORAGE = 'otzaria-saved-alternatives-v1';

function loadSavedAlternatives(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(SAVED_ALTERNATIVES_STORAGE);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveSavedAlternatives(store: Record<string, string[]>) {
  try {
    localStorage.setItem(SAVED_ALTERNATIVES_STORAGE, JSON.stringify(store));
  } catch { /* העדפה מקומית בלבד */ }
}

// מתג גלולה קומפקטי — AppTogglePill: תווית + מתג קטן בגלולה מודגשת
function TogglePill({ label, value, onChange, tooltip }: { label: string; value: boolean; onChange: (v: boolean) => void; tooltip?: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      title={tooltip}
      aria-pressed={value}
      className={cn(
        'flex h-8 items-center gap-1.5 rounded-lg px-2.5 transition-colors motion-reduce:transition-none',
        value ? 'bg-sec-container text-on-sec-container' : 'bg-surface-2 text-on-variant hover:bg-surface-3',
      )}
    >
      <span className={cn('text-[13px] font-medium', value ? 'text-primary' : '')}>{label}</span>
      <span
        className={cn(
          'relative inline-flex h-4 w-8 shrink-0 items-center rounded-full transition-colors motion-reduce:transition-none',
          value ? 'bg-primary' : 'bg-outline-variant',
        )}
      >
        <span
          className={cn(
            'absolute h-3 w-3 rounded-full bg-surface shadow transition-all motion-reduce:transition-none',
            value ? 'right-[2px]' : 'right-[18px]',
          )}
        />
      </span>
    </button>
  );
}

// כרטיסיית אפשרות — FilterChip בסגנון Material 3 (בלי סימון צ'ק, מצב נבחר מודגש)
function OptionChip({ label, selected, onToggle, tooltip }: { label: string; selected: boolean; onToggle: () => void; tooltip?: string }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={tooltip}
      aria-pressed={selected}
      className={cn(
        'h-8 rounded-lg border px-3 text-[13px] font-medium transition-colors motion-reduce:transition-none',
        selected
          ? 'border-transparent bg-sec-container text-on-sec-container'
          : 'border-outline-variant bg-surface text-on-variant hover:bg-surface-2',
      )}
    >
      {label}
    </button>
  );
}

// שדה עם תווית צפה — InputDecoration בסגנון Material 3 (outlined + filled)
function LabeledField({
  label,
  hint,
  value,
  onChange,
  onEnter,
  onClear,
  onAdd,
  numeric,
  disabled,
  ariaLabel,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  onEnter?: () => void;
  onClear?: () => void;
  onAdd?: () => void;
  numeric?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div className={cn('relative', disabled && 'opacity-60')}>
      <div className="flex h-12 items-center gap-1 rounded-lg border border-outline-variant bg-surface-2 px-2">
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            disabled={disabled}
            className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3 disabled:opacity-40"
            aria-label={`הוסף ${label}`}
            title={`הוסף ${label}`}
          >
            <Plus size={20} />
          </button>
        )}
        <input
          type={numeric ? 'text' : 'text'}
          inputMode={numeric ? 'numeric' : undefined}
          dir="rtl"
          value={value}
          disabled={disabled}
          onChange={(e) => {
            const v = numeric ? e.target.value.replace(/[^0-9]/g, '').slice(0, 2) : e.target.value;
            onChange(v);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onEnter?.();
            }
          }}
          placeholder={hint}
          aria-label={ariaLabel ?? label}
          className="min-w-0 flex-1 bg-transparent px-1 text-sm text-on-surface outline-none placeholder:text-on-variant/70"
        />
        {onClear && value !== '' && (
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3"
            aria-label={`נקה ${label}`}
            title="נקה"
          >
            <X size={18} />
          </button>
        )}
      </div>
      <span className="absolute right-3 bg-surface-2 px-1 text-xs text-on-variant" style={{ top: -9 }}>{label}</span>
    </div>
  );
}

// SpinBox — FuzzyDistance: שדה מספרי עם כפתורי −/+ , רוחב 140 כמו בתוכנה
function DistanceSpinBox({ label, value, onChange, disabled, tooltip, min = 0, max = 30 }: { label: string; value: number; onChange: (v: number) => void; disabled?: boolean; tooltip: string; min?: number; max?: number }) {
  return (
    <div className="relative w-[140px]" title={tooltip}>
      <div className={cn('flex h-12 items-center rounded-lg border border-outline-variant bg-surface-2', disabled && 'opacity-60')}>
        <button
          type="button"
          disabled={disabled || value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="flex h-full w-9 shrink-0 items-center justify-center rounded-e-lg text-on-variant hover:bg-surface-3 disabled:opacity-35"
          aria-label="הפחת"
        >
          <Minus size={16} />
        </button>
        <input
          dir="ltr"
          value={value}
          disabled={disabled}
          onChange={(e) => {
            const v = parseInt(e.target.value.replace(/[^0-9]/g, ''), 10);
            if (!Number.isNaN(v)) onChange(Math.min(max, Math.max(min, v)));
          }}
          aria-label={label}
          className="h-full min-w-0 flex-1 bg-transparent text-center text-sm text-on-surface outline-none"
        />
        <button
          type="button"
          disabled={disabled || value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="flex h-full w-9 shrink-0 items-center justify-center rounded-s-lg text-on-variant hover:bg-surface-3 disabled:opacity-35"
          aria-label="הוסף"
        >
          <Plus size={16} />
        </button>
      </div>
      <span className={cn('absolute right-3 bg-surface-2 px-1 text-xs', disabled ? 'text-on-variant/80' : 'text-on-variant')} style={{ top: -9 }}>{label}</span>
    </div>
  );
}

const splitWords = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean);

export default function SearchWindow() {
  const { closeSearchWindow, runComposedSearch, library, recentSearches } = useApp();

  // ── מצב הדיאלוג ──
  const [mode, setMode] = useState<SearchMode>('exact');
  const [text, setText] = useState('');
  const [distance, setDistance] = useState(2);
  const [limit, setLimit] = useState(100);
  const [sortBy, setSortBy] = useState<'relevance' | 'catalogue'>('relevance');
  const [scope, setScope] = useState<string[]>([]);
  const [scopeBooks, setScopeBooks] = useState<number[]>([]);
  const [scopeNav, setScopeNav] = useState<LibNode[]>([]);
  const [scopeFilter, setScopeFilter] = useState('');
  const [savedScopes, setSavedScopes] = useState<Array<{ name: string; categories: string[]; bookIds: number[] }>>([]);
  const [scopeMenuOpen, setScopeMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [defaultsOpen, setDefaultsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState<boolean | null>(null);
  const [negativeText, setNegativeText] = useState('');

  // אפשרויות מילה — גלובלי ('זהה לכל המילים') או פר-מילה
  const [useGlobal, setUseGlobal] = useState(true);
  const [useSavedAlts, setUseSavedAlts] = useState(false);
  const [globalOpts, setGlobalOpts] = useState<Record<string, boolean>>({});
  const [perWordOpts, setPerWordOpts] = useState<Record<string, Record<string, boolean>>>({});
  const [alternativeWords, setAlternativeWords] = useState<Record<number, string[]>>({});
  const [spacingValues, setSpacingValues] = useState<Record<string, string>>({});
  const [savedAltsStore, setSavedAltsStore] = useState<Record<string, string[]>>(() => loadSavedAlternatives());

  // עורך פר-מילה: המילה שתחת הסמן (כמו בתוכנה — לפי מיקום הסמן בשדה)
  const [caretIndex, setCaretIndex] = useState<number | null>(null);
  const [altDraft, setAltDraft] = useState('');
  const [negCaretIndex, setNegCaretIndex] = useState<number | null>(null);
  const [negAltDraft, setNegAltDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const negInputRef = useRef<HTMLInputElement>(null);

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

  const words = useMemo(() => splitWords(text), [text]);
  const negWords = useMemo(() => splitWords(negativeText), [negativeText]);
  const topCats = useMemo(() => library?.root.children.map((c) => c.name) ?? [], [library]);

  // ── איתור המילה שתחת הסמן (analyzeCurrentWord) ──
  const wordAtCaret = (value: string, pos: number | null): number | null => {
    if (pos === null || pos < 0 || !value.trim()) return null;
    let offset = 0;
    const rawParts = value.split(/(\s+)/);
    for (let i = 0; i < rawParts.length; i++) {
      const part = rawParts[i];
      const isWord = i % 2 === 0 && part.trim().length > 0;
      if (isWord && pos >= offset && pos <= offset + part.length) return i / 2;
      offset += part.length;
    }
    return null;
  };

  const updateCaret = () => setCaretIndex(wordAtCaret(text, inputRef.current?.selectionStart ?? null));
  const updateNegCaret = () => setNegCaretIndex(wordAtCaret(negativeText, negInputRef.current?.selectionStart ?? null));

  const navigateToWord = (index: number, isNegative: boolean) => {
    const list = isNegative ? negWords : words;
    if (index < 0 || index >= list.length) return;
    const value = isNegative ? negativeText : text;
    const rawParts = value.split(/(\s+)/);
    const wordPart = rawParts[index * 2];
    if (wordPart === undefined) return;
    let offset = 0;
    for (let j = 0; j < index * 2; j++) offset += rawParts[j].length;
    const pos = offset + Math.floor(wordPart.length / 2);
    const ref = isNegative ? negInputRef : inputRef;
    if (ref.current) {
      ref.current.focus();
      requestAnimationFrame(() => {
        ref.current?.setSelectionRange(pos, pos);
        if (isNegative) setNegCaretIndex(index);
        else setCaretIndex(index);
      });
    }
  };

  // ── אפשרויות המילה הנוכחית ──
  const currentIndex = mode === 'advanced' ? caretIndex : null;
  const currentWord = currentIndex !== null ? words[currentIndex] : undefined;
  const currentWordKey = currentWord !== undefined && currentIndex !== null ? `${currentWord}_${currentIndex}` : '';
  const isWordSelected = currentWord !== undefined;

  const negCurrentWord = negCaretIndex !== null ? negWords[negCaretIndex] : undefined;
  const negWordKey = negCurrentWord !== undefined && negCaretIndex !== null ? `${negCurrentWord}_${negCaretIndex}` : '';

  const effectiveAlternatives = useMemo(() => {
    if (currentIndex === null) return [] as string[];
    const base = [...(alternativeWords[currentIndex] ?? [])];
    if (useSavedAlts && currentWord) {
      for (const alt of savedAltsStore[currentWord] ?? []) {
        if (alt !== currentWord && !base.includes(alt)) base.push(alt);
      }
    }
    return base;
  }, [alternativeWords, currentIndex, useSavedAlts, currentWord, savedAltsStore]);

  const currentSpacing = currentIndex !== null ? spacingValues[`${currentIndex}-${currentIndex + 1}`] ?? '' : '';
  const hasCustomSpacing = Object.values(spacingValues).some((v) => v.trim() !== '');

  const optionEnabledFor = (key: string): boolean => {
    if (useGlobal) return globalOpts[key] ?? false;
    if (currentWordKey) return perWordOpts[currentWordKey]?.[key] ?? false;
    return false;
  };

  const toggleOption = (key: string) => {
    if (useGlobal) {
      setGlobalOpts((o) => ({ ...o, [key]: !(o[key] ?? false) }));
      return;
    }
    if (!currentWordKey) return;
    setPerWordOpts((o) => ({
      ...o,
      [currentWordKey]: { ...(o[currentWordKey] ?? {}), [key]: !(o[currentWordKey]?.[key] ?? false) },
    }));
  };

  // ── מילים חלופיות ──
  const addAlternative = (draft: string, setDraft: (v: string) => void) => {
    const t = draft.trim();
    if (!t || currentIndex === null || !currentWord) return;
    setAlternativeWords((m) => {
      const list = m[currentIndex] ?? [];
      if (list.includes(t)) return m;
      return { ...m, [currentIndex]: [...list, t] };
    });
    const next = { ...savedAltsStore };
    const list = next[currentWord] ?? [];
    if (!list.includes(t)) next[currentWord] = [...list, t];
    setSavedAltsStore(next);
    saveSavedAlternatives(next);
    setDraft('');
  };

  const removeAlternative = (index: number) => {
    if (currentIndex === null) return;
    setAlternativeWords((m) => {
      const list = [...(m[currentIndex] ?? [])];
      const removed = list.splice(index, 1)[0];
      const next = { ...m };
      if (list.length) next[currentIndex] = list;
      else delete next[currentIndex];
      if (removed && currentWord) {
        const store = { ...savedAltsStore };
        store[currentWord] = (store[currentWord] ?? []).filter((a) => a !== removed);
        if (!store[currentWord].length) delete store[currentWord];
        setSavedAltsStore(store);
        saveSavedAlternatives(store);
      }
      return next;
    });
  };

  const setSpacing = (raw: string) => {
    if (currentIndex === null) return;
    const key = `${currentIndex}-${currentIndex + 1}`;
    setSpacingValues((m) => {
      const next = { ...m };
      if (raw.trim() !== '') next[key] = raw.trim();
      else delete next[key];
      return next;
    });
  };

  // ── שליחה ──
  const submit = useCallback(() => {
    const query = text.trim();
    if (!query) return;
    // במצב הרגיל ('זהה לכל המילים') האפשרויות חלות על כל מילות השאילתה
    const wordOptions: Record<string, Record<string, boolean>> = {};
    if (mode !== 'fuzzy') {
      if (useGlobal) {
        for (let i = 0; i < words.length; i++) {
          const marked = Object.entries(globalOpts).filter(([, v]) => v);
          if (marked.length) wordOptions[`${words[i]}_${i}`] = Object.fromEntries(marked);
        }
      } else {
        Object.assign(wordOptions, perWordOpts);
      }
    }
    const altWords = useGlobal && useSavedAlts
      ? (() => {
          const merged: Record<number, string[]> = {};
          for (let i = 0; i < words.length; i++) {
            const list = [...(alternativeWords[i] ?? [])];
            for (const alt of savedAltsStore[words[i]] ?? []) {
              if (alt !== words[i] && !list.includes(alt)) list.push(alt);
            }
            if (list.length) merged[i] = list;
          }
          return merged;
        })()
      : alternativeWords;
    runComposedSearch(query, {
      mode,
      category: 'all',
      limit,
      sortBy,
      gematria: false,
      slop: distance,
      proximityScope: 'wordDistance',
      grouping: 'none',
      categories: scope,
      bookIds: scopeBooks,
      wordOptions,
      alternativeWords: altWords,
      customSpacing: spacingValues,
      negativeQuery: negativeText.trim(),
      anyOrder: false,
    });
  }, [text, mode, distance, limit, sortBy, scope, scopeBooks, useGlobal, globalOpts, perWordOpts, words, alternativeWords, useSavedAlts, savedAltsStore, spacingValues, negativeText, runComposedSearch]);

  const hasActiveMore = mode === 'advanced' ? negativeText.trim() !== '' : mode === 'exact' ? (EXACT_REMAINING_OPTION_KEYS.some((k) => globalOpts[k]) ) : false;
  const moreExpanded = moreOpen ?? hasActiveMore;

  const advancedChips = mode === 'advanced'
    ? [...WORD_OPTION_KEYS, ...ADVANCED_ONLY_WORD_OPTION_KEYS, ...VOCALIZED_WORD_OPTION_KEYS]
    : [];

  const negativeAdvancedChips = [...WORD_OPTION_KEYS, ...ADVANCED_ONLY_WORD_OPTION_KEYS, ...VOCALIZED_WORD_OPTION_KEYS];

  const renderAdvancedControls = (
    isNegative: boolean,
    wordList: string[],
    caret: number | null,
    optionsMaps: { perWord: Record<string, Record<string, boolean>>; alt: Record<number, string[]>; spacing: Record<string, string> },
    altDraftValue: string,
    setAltDraftValue: (v: string) => void,
  ) => {
    const word = caret !== null ? wordList[caret] : undefined;
    const wordKey = word !== undefined && caret !== null ? `${word}_${caret}` : '';
    const selected = word !== undefined;
    const alts = caret !== null ? optionsMaps.alt[caret] ?? [] : [];
    const spacingVal = caret !== null ? optionsMaps.spacing[`${caret}-${caret + 1}`] ?? '' : '';
    const optFor = (key: string) => {
      if (isNegative) return false;
      if (useGlobal) return globalOpts[key] ?? false;
      if (wordKey) return perWordOpts[wordKey]?.[key] ?? false;
      return false;
    };
    const toggle = (key: string) => {
      if (isNegative) return;
      toggleOption(key);
    };
    return (
      <>
        {/* שורת ניווט בין מילים + מתגי היקף ההגדרות */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={!selected || (caret ?? 0) <= 0}
            onClick={() => navigateToWord((caret ?? 0) - 1, isNegative)}
            className="rounded-lg p-2 text-on-variant hover:bg-surface-3 disabled:opacity-35"
            aria-label="מילה קודמת"
            title="מילה קודמת"
          >
            <ChevronRight size={22} />
          </button>
          <div
            className={cn(
              'rounded-lg px-4 py-2 text-lg font-bold',
              selected ? 'bg-sec-container text-on-sec-container' : 'bg-surface-3 text-on-variant',
            )}
          >
            {selected ? word : 'בחר מילה'}
          </div>
          <button
            type="button"
            disabled={!selected || (caret ?? 0) >= wordList.length - 1}
            onClick={() => navigateToWord((caret ?? 0) + 1, isNegative)}
            className="rounded-lg p-2 text-on-variant hover:bg-surface-3 disabled:opacity-35"
            aria-label="מילה הבאה"
            title="מילה הבאה"
          >
            <ChevronLeft size={22} />
          </button>
          {!isNegative && (
            <div className="flex flex-wrap items-center gap-2">
              <TogglePill
                label="חלופות שמורות"
                value={useSavedAlts}
                onChange={setUseSavedAlts}
                tooltip={useSavedAlts ? 'החיפוש יורחב במילים החילופיות שנשמרו עבור מילות השאילתה' : 'הפעל כדי להרחיב את החיפוש במילים החילופיות שנשמרו'}
              />
              <TogglePill
                label="זהה לכל המילים"
                value={useGlobal}
                onChange={setUseGlobal}
                tooltip={useGlobal ? 'ההגדרות חלות על כל המילים בשאילתה ולא משתנות בעת שינוי המילים' : 'ההגדרות נשמרות לכל מילה בנפרד'}
              />
            </div>
          )}
        </div>
        <div className="mt-3 text-[13px] font-semibold text-primary">אפשרויות מילה</div>
        <div className="mt-2 flex flex-wrap gap-x-1.5 gap-y-1">
          {(isNegative ? negativeAdvancedChips : advancedChips).map((key) => (
            <OptionChip
              key={key}
              label={key}
              selected={optFor(key)}
              onToggle={() => toggle(key)}
              tooltip={WORD_OPTION_DESCRIPTIONS[key] ?? key}
            />
          ))}
        </div>
        {selected && caret !== null && (
          <>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {caret < wordList.length - 1 ? (
                <LabeledField
                  label="מרווח למילה הבאה"
                  hint="0-30"
                  value={spacingVal}
                  numeric
                  onChange={setSpacing}
                  onClear={() => setSpacing('')}
                />
              ) : (
                <div />
              )}
              <LabeledField
                label="מילה חילופית"
                hint="הקלד מילה..."
                value={altDraftValue}
                onChange={setAltDraftValue}
                onAdd={() => (isNegative ? undefined : addAlternative(altDraftValue, setAltDraftValue))}
                onEnter={() => (isNegative ? undefined : addAlternative(altDraftValue, setAltDraftValue))}
                disabled={isNegative}
              />
            </div>
            {alts.length > 0 && (
              <div className="mt-2 max-h-[100px] overflow-y-auto rounded-lg border border-outline-variant">
                {alts.map((alt, i) => (
                  <div key={alt} className="flex items-center justify-between px-3 py-1.5 text-sm text-on-surface odd:bg-surface-1">
                    <span>{alt}</span>
                    <button
                      type="button"
                      onClick={() => removeAlternative(i)}
                      className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3"
                      aria-label={`מחק ${alt}`}
                      title="מחק"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </>
    );
  };

  return (
    <div
      className="dialog-backdrop fixed inset-0 z-[130] flex items-center justify-center bg-black/45 p-3 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeSearchWindow();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-window-title"
        dir="rtl"
        className="dialog-card flex w-full max-w-[720px] flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface text-on-surface shadow-2xl motion-reduce:animate-none"
        style={{ height: 'clamp(500px, 84vh, 720px)' }}
      >
        {/* כותרת — AppDialogHeader: תג אייקון, כותרת ומשנה, איקס סגירה */}
        <header className="flex shrink-0 items-center gap-3 border-b border-outline-variant px-4 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sec-container text-on-sec-container">
            <Search size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="search-window-title" className="truncate text-base font-semibold">חיפוש בספרייה</h2>
            <p className="truncate text-xs text-on-variant">בחר שאילתה, סוג חיפוש והיקף</p>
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

        {/* גוף גולל */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-2">
          {/* בורר מצב החיפוש — מקטעים ברוחב מלא */}
          <div className="mt-2 flex h-10 w-full items-stretch overflow-hidden rounded-full border border-outline-variant" role="tablist" aria-label="סוג חיפוש">
            {MODE_SEGMENTS.map((seg, i) => (
              <button
                key={seg.mode}
                type="button"
                role="tab"
                aria-selected={mode === seg.mode}
                title={seg.tooltip}
                onClick={() => setMode(seg.mode)}
                className={cn(
                  'flex-1 text-sm font-medium transition-colors motion-reduce:transition-none',
                  i > 0 && 'border-s border-outline-variant',
                  mode === seg.mode ? 'bg-sec-container text-on-sec-container' : 'text-on-variant hover:bg-surface-2',
                )}
              >
                {seg.label}
              </button>
            ))}
          </div>

          <div className="mt-3">
            {/* שדה החיפוש + כפתורי היסטוריה וניקוי */}
            <div className="relative">
              <div className="flex h-12 w-full items-center gap-1 rounded-lg border border-outline-variant bg-surface-2 pr-3">
                <button
                  type="button"
                  onClick={submit}
                  disabled={!text.trim()}
                  className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3 disabled:opacity-40"
                  aria-label="חפש"
                  title="חפש"
                >
                  <Search size={20} />
                </button>
                <input
                  ref={inputRef}
                  dir="rtl"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onSelect={updateCaret}
                  onClick={updateCaret}
                  onKeyUp={updateCaret}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      submit();
                    }
                  }}
                  placeholder="הקלד מילות חיפוש · לצמצום: מצה@רשי/פסחים"
                  aria-label="חיפוש"
                  className="min-w-0 flex-1 bg-transparent text-[15px] text-on-surface outline-none placeholder:text-on-variant/70"
                />
                <button
                  type="button"
                  onClick={() => setHistoryOpen((o) => !o)}
                  className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3"
                  aria-label="היסטוריית חיפושים"
                  aria-expanded={historyOpen}
                  title="היסטוריית חיפושים"
                >
                  <History size={19} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setText('');
                    setCaretIndex(null);
                    setPerWordOpts({});
                    setAlternativeWords({});
                    setSpacingValues({});
                  }}
                  className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3"
                  aria-label="נקה חיפוש"
                  title="נקה"
                >
                  <X size={18} />
                </button>
              </div>
              <span className="absolute right-4 bg-surface-2 px-1 text-xs text-on-variant" style={{ top: -9 }}>חיפוש</span>
              {historyOpen && (
                <div className="absolute inset-x-0 top-[52px] z-20 max-h-56 overflow-y-auto rounded-lg border border-outline-variant bg-surface-2 shadow-lg" dir="rtl">
                  {recentSearches.length === 0 ? (
                    <div className="px-4 py-3 text-sm text-on-variant">אין היסטוריית חיפושים</div>
                  ) : (
                    recentSearches.map((item) => (
                      <button
                        key={item.query}
                        type="button"
                        onClick={() => {
                          setText(item.query);
                          setHistoryOpen(false);
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2.5 text-start text-sm text-on-surface hover:bg-surface-3"
                      >
                        <History size={15} className="shrink-0 text-on-variant" />
                        <span className="truncate">{item.query}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* שורת "איפה ואיך": היקף החיפוש + מרווח בין מילים */}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (!scopeMenuOpen) {
                      try {
                        setSavedScopes(JSON.parse(localStorage.getItem('otzaria-saved-scopes-v1') ?? '[]'));
                      } catch { setSavedScopes([]); }
                      setScopeFilter('');
                    }
                    setScopeMenuOpen((o) => !o);
                  }}
                  className={cn(
                    'flex h-12 min-w-[150px] items-center gap-2 rounded-lg border px-3 text-sm transition-colors motion-reduce:transition-none',
                    scope.length ? 'border-primary/50 bg-primary/5 text-primary' : 'border-outline-variant bg-surface-2 text-on-surface hover:bg-surface-3',
                  )}
                  aria-expanded={scopeMenuOpen}
                  title="היקף החיפוש"
                >
                  <Bookmark size={18} className="shrink-0 text-on-variant" />
                  <span className="min-w-0 flex-1 truncate text-start">
                    {scope.length === 0 && scopeBooks.length === 0
                      ? 'כל הספרייה'
                      : [scope.join(', '), scopeBooks.length > 0 ? `${scopeBooks.length} ספרים` : ''].filter(Boolean).join(' · ')}
                  </span>
                  <ChevronDown size={16} className={cn('shrink-0 transition', scopeMenuOpen && 'rotate-180')} />
                </button>
                <span className="absolute right-3 bg-surface-2 px-1 text-xs text-on-variant" style={{ top: -9 }}>היקף החיפוש</span>
                {scopeMenuOpen && (
                  <div className="absolute top-[52px] z-20 w-80 max-h-80 overflow-y-auto rounded-lg border border-outline-variant bg-surface shadow-lg" dir="rtl">
                    {/* עץ היקף — ניווט drill-down כמו SearchScopeMenuButton: קטגוריות ← תתי-קטגוריות ← ספרים */}
                    <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-outline-variant bg-surface px-3 py-2">
                      {scopeNav.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setScopeNav((nav) => nav.slice(0, -1))}
                          className="rounded-lg p-1 text-on-variant hover:bg-surface-2"
                          aria-label="חזרה"
                        >
                          <ChevronRight size={18} />
                        </button>
                      )}
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-on-surface">
                        {scopeNav.length === 0 ? 'כל הספרייה' : scopeNav.map((n) => n.name).join(' › ')}
                      </span>
                      {(scope.length > 0 || scopeBooks.length > 0) && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const name = scopeNav.length > 0 ? scopeNav[scopeNav.length - 1].name : 'היקף';
                              try {
                                const saved = JSON.parse(localStorage.getItem('otzaria-saved-scopes-v1') ?? '[]') as Array<{ name: string; categories: string[]; bookIds: number[] }>;
                                saved.push({ name: `${name} (${scope.length + scopeBooks.length})`, categories: scope, bookIds: scopeBooks });
                                localStorage.setItem('otzaria-saved-scopes-v1', JSON.stringify(saved.slice(-10)));
                                setSavedScopes(saved.slice(-10));
                              } catch { /* שמירה נכשלה — מתעלמים */ }
                            }}
                            className="rounded-lg p-1 text-on-variant hover:bg-surface-2"
                            aria-label="שמור היקף"
                            title="שמור היקף"
                          >
                            <Bookmark size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setScope([]);
                              setScopeBooks([]);
                            }}
                            className="rounded-lg p-1 text-on-variant hover:bg-surface-2"
                            aria-label="נקה היקף"
                            title="נקה היקף"
                          >
                            <X size={16} />
                          </button>
                        </>
                      )}
                    </div>
                    {/* שדה סינון — type-to-filter כמו בתוכנה */}
                    <div className="px-3 pt-2">
                      <input
                        value={scopeFilter}
                        onChange={(e) => setScopeFilter(e.target.value)}
                        placeholder="סינון..."
                        aria-label="סינון היקף"
                        className="h-9 w-full rounded-lg border border-outline-variant bg-surface-2 px-3 text-sm text-on-surface outline-none focus:border-primary"
                      />
                    </div>
                    {savedScopes.length > 0 && (
                      <div className="border-b border-outline-variant pb-1">
                        <div className="px-3 pt-2 text-xs font-semibold text-on-variant">היקפים שמורים</div>
                        {savedScopes.map((sv, i) => (
                          <div key={i} className="flex items-center hover:bg-surface-2">
                            <button
                              type="button"
                              onClick={() => {
                                setScope(sv.categories);
                                setScopeBooks(sv.bookIds);
                                setScopeNav([]);
                                setScopeMenuOpen(false);
                              }}
                              className="min-w-0 flex-1 truncate px-3 py-2 text-start text-sm text-on-surface"
                            >
                              {sv.name}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = savedScopes.filter((_, j) => j !== i);
                                localStorage.setItem('otzaria-saved-scopes-v1', JSON.stringify(next));
                                setSavedScopes(next);
                              }}
                              className="shrink-0 px-2 py-2 text-on-variant hover:text-error"
                              aria-label={`מחק ${sv.name}`}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setScope([]);
                        setScopeBooks([]);
                        setScopeMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-start text-sm text-on-surface hover:bg-surface-2"
                    >
                      <input type="checkbox" checked={scope.length === 0 && scopeBooks.length === 0} readOnly className="h-4 w-4 accent-[var(--c-primary)]" />
                      כל הספרייה
                    </button>
                    {(() => {
                      const q = scopeFilter.trim();
                      if (q) {
                        // סינון — רשימה שטוחה של קטגוריות וספרים תואמים
                        const cats: LibNode[] = [];
                        const walk = (n: LibNode) => {
                          for (const c of n.children) {
                            if (c.name.includes(q)) cats.push(c);
                            walk(c);
                          }
                        };
                        if (library) walk(library.root);
                        const books = (library?.books ?? []).filter((b) => b.title.includes(q)).slice(0, 30);
                        if (cats.length === 0 && books.length === 0) {
                          return <div className="px-4 py-3 text-sm text-on-variant">אין התאמות</div>;
                        }
                        return (
                          <>
                            {cats.slice(0, 20).map((c) => (
                              <div key={c.path} className="flex items-center hover:bg-surface-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setScopeNav([]);
                                    setScopeFilter('');
                                    // פתיחה ישירה ברמה של הקטגוריה שנמצאה
                                    const chain = c.path.split('/').map((seg) => seg.trim());
                                    const nodes: LibNode[] = [];
                                    let curN = library?.root;
                                    for (const seg of chain) {
                                      const nextN = curN?.children.find((x) => x.name === seg);
                                      if (!nextN) break;
                                      nodes.push(nextN);
                                      curN = nextN;
                                    }
                                    setScopeNav(nodes);
                                  }}
                                  className="min-w-0 flex-1 truncate px-2 py-2.5 text-start text-sm text-on-surface"
                                  title={c.path}
                                >
                                  <span className="text-on-variant">›</span> {c.name}
                                  <span className="ms-1 text-xs text-on-variant">({c.count})</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setScope((s) => (s.includes(c.name) ? s.filter((x) => x !== c.name) : [...s, c.name]))}
                                  className="shrink-0 px-3 py-2.5"
                                  aria-label={`בחר ${c.name}`}
                                >
                                  <input type="checkbox" checked={scope.includes(c.name)} readOnly className="h-4 w-4 accent-[var(--c-primary)]" />
                                </button>
                              </div>
                            ))}
                            {books.map((bk) => (
                              <div key={String(bk.id)} className="flex items-center px-4 hover:bg-surface-2">
                                <button
                                  type="button"
                                  onClick={() => setScopeBooks((ids) => (ids.includes(Number(bk.id)) ? ids.filter((x) => x !== Number(bk.id)) : [...ids, Number(bk.id)]))}
                                  className="min-w-0 flex-1 truncate py-2.5 text-start text-sm text-on-surface"
                                  title={bk.title}
                                >
                                  <input type="checkbox" checked={scopeBooks.includes(Number(bk.id))} readOnly className="me-2 h-4 w-4 accent-[var(--c-primary)]" />
                                  {bk.title}
                                </button>
                              </div>
                            ))}
                          </>
                        );
                      }
                      const cur = scopeNav.length ? scopeNav[scopeNav.length - 1] : library?.root;
                      if (!cur) return null;
                      return (
                        <>
                          {cur.children.map((child) => (
                            <div key={child.path} className="flex items-center hover:bg-surface-2">
                              <button
                                type="button"
                                onClick={() => setScopeNav((nav) => [...nav, child])}
                                className="min-w-0 flex-1 truncate px-2 py-2.5 text-start text-sm text-on-surface"
                                title={child.name}
                              >
                                <span className="text-on-variant">›</span> {child.name}
                                <span className="ms-1 text-xs text-on-variant">({child.count})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setScope((s) => (s.includes(child.name) ? s.filter((c) => c !== child.name) : [...s, child.name]))}
                                className="shrink-0 px-3 py-2.5"
                                aria-label={`בחר ${child.name}`}
                              >
                                <input type="checkbox" checked={scope.includes(child.name)} readOnly className="h-4 w-4 accent-[var(--c-primary)]" />
                              </button>
                            </div>
                          ))}
                          {cur.books.map((bk) => (
                            <div key={String(bk.id)} className="flex items-center px-4 hover:bg-surface-2">
                              <button
                                type="button"
                                onClick={() => setScopeBooks((ids) => (ids.includes(Number(bk.id)) ? ids.filter((x) => x !== Number(bk.id)) : [...ids, Number(bk.id)]))}
                                className="min-w-0 flex-1 truncate py-2.5 text-start text-sm text-on-surface"
                                title={bk.title}
                              >
                                <input type="checkbox" checked={scopeBooks.includes(Number(bk.id))} readOnly className="me-2 h-4 w-4 accent-[var(--c-primary)]" />
                                {bk.title}
                              </button>
                            </div>
                          ))}
                        </>
                      );
                    })()}
                    <div className="sticky bottom-0 border-t border-outline-variant bg-surface">
                      <button
                        type="button"
                        onClick={() => setScopeMenuOpen(false)}
                        className="w-full px-4 py-2.5 text-start text-sm font-semibold text-primary hover:bg-surface-2"
                      >
                        אישור
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <DistanceSpinBox
                label={mode === 'fuzzy' ? 'מרחק חיפוש' : hasCustomSpacing && mode === 'advanced' ? 'מרווח בין מילים (מושבת)' : 'מרווח בין מילים'}
                value={distance}
                onChange={setDistance}
                disabled={mode === 'advanced' && hasCustomSpacing}
                tooltip={mode === 'fuzzy'
                  ? 'קובע עד כמה מותר לתוצאה להיות שונה מהמילים שהוקלדו.'
                  : 'קובע כמה מילים יכולות להופיע בין מילות החיפוש. כאשר מוגדרים מרווחים ידניים בין מילים, השדה הזה מושבת.'}
              />
              {/* NumOfResults — מספר תוצאות (10–10000) כמו בתוכנה */}
              <DistanceSpinBox
                label="מספר תוצאות"
                value={limit}
                onChange={(v) => setLimit(Math.max(10, v))}
                min={10}
                max={10000}
                tooltip="מספר התוצאות שיוצגו בכל טעינה."
              />
              {/* OrderOfResults — מיון לפי רלוונטיות/סדר קטלוגי כמו בתוכנה */}
              <div className="relative w-[190px]" title="סדר הצגת התוצאות">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value === 'catalogue' ? 'catalogue' : 'relevance')}
                  aria-label="מיון"
                  className="h-12 w-full rounded-lg border border-outline-variant bg-surface-2 px-3 text-sm text-on-surface outline-none focus:border-primary"
                >
                  <option value="relevance">מיון לפי רלוונטיות</option>
                  <option value="catalogue">מיון לפי סדר קטלוגי</option>
                </select>
                <span className="absolute right-3 bg-surface-2 px-1 text-xs text-on-variant" style={{ top: -9 }}>מיון</span>
              </div>
            </div>
          </div>

          {/* תוכן לפי מצב */}
          {mode === 'advanced' && (
            <div className="mt-3 w-full rounded-lg border border-outline-variant bg-surface-1 p-3">
              {renderAdvancedControls(false, words, caretIndex, { perWord: perWordOpts, alt: alternativeWords, spacing: spacingValues }, altDraft, setAltDraft)}
            </div>
          )}
          {mode === 'exact' && (
            <div className="mt-3 flex flex-wrap gap-x-1.5 gap-y-1">
              {EXACT_PRIMARY_OPTION_KEYS.map((key) => (
                <OptionChip
                  key={key}
                  label={key}
                  selected={globalOpts[key] ?? false}
                  onToggle={() => setGlobalOpts((o) => ({ ...o, [key]: !(o[key] ?? false) }))}
                  tooltip={WORD_OPTION_DESCRIPTIONS[key] ?? key}
                />
              ))}
            </div>
          )}

          {/* אפשרויות נוספות */}
          {mode !== 'fuzzy' && (
            <div className="mt-1">
              <button
                type="button"
                onClick={() => setMoreOpen(!moreExpanded)}
                className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-on-variant hover:bg-surface-2"
                aria-expanded={moreExpanded}
              >
                {moreExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                אפשרויות נוספות
              </button>
              {moreExpanded && (
                <div className="fade-in mt-1 motion-reduce:animate-none">
                  {mode === 'exact' && (
                    <div className="flex flex-wrap gap-x-1.5 gap-y-1">
                      {EXACT_REMAINING_OPTION_KEYS.map((key) => (
                        <OptionChip
                          key={key}
                          label={key}
                          selected={globalOpts[key] ?? false}
                          onToggle={() => setGlobalOpts((o) => ({ ...o, [key]: !(o[key] ?? false) }))}
                          tooltip={key === TYPO_TOLERANCE_OPTION_KEY ? WORD_OPTION_DESCRIPTIONS[TYPO_TOLERANCE_OPTION_KEY] : WORD_OPTION_DESCRIPTIONS[key] ?? key}
                        />
                      ))}
                      <OptionChip
                        label="שמור על סדר המילים המקורי"
                        selected
                        onToggle={() => {}}
                        tooltip="כשמבוטל, מילות החיפוש נמצאות בכל סדר בתוך מגבלת המרווח."
                      />
                    </div>
                  )}
                  {mode === 'advanced' && (
                    <div className="mt-1">
                      <div className="text-[13px] font-semibold text-primary">החרגת תוצאות</div>
                      <div className="relative mt-2">
                        <div className="flex h-12 w-full items-center gap-1 rounded-lg border border-outline-variant bg-surface-2 px-2">
                          <span className="rounded-lg p-1.5 text-on-variant" aria-hidden>
                            <Minus size={18} />
                          </span>
                          <input
                            ref={negInputRef}
                            dir="rtl"
                            value={negativeText}
                            onChange={(e) => setNegativeText(e.target.value)}
                            onSelect={updateNegCaret}
                            onClick={updateNegCaret}
                            onKeyUp={updateNegCaret}
                            placeholder="תוצאות שמכילות מילים אלו לא יופיעו"
                            aria-label="ללא"
                            className="min-w-0 flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-on-variant/70"
                          />
                          {negativeText && (
                            <button
                              type="button"
                              onClick={() => {
                                setNegativeText('');
                                setNegCaretIndex(null);
                              }}
                              className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3"
                              aria-label="נקה החרגה"
                            >
                              <X size={18} />
                            </button>
                          )}
                        </div>
                        <span className="absolute right-3 bg-surface-2 px-1 text-xs text-on-variant" style={{ top: -9 }}>ללא</span>
                      </div>
                      {negativeText.trim() !== '' && (
                        <div className="mt-2 w-full rounded-lg border border-outline-variant bg-surface-1 p-3">
                          {renderAdvancedControls(true, negWords, negCaretIndex, { perWord: {}, alt: {}, spacing: {} }, negAltDraft, setNegAltDraft)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* פוטר: ברירות מחדל | חפש */}
        <div className="shrink-0 border-t border-outline-variant py-2.5 pe-6 ps-4">
          <div className="flex items-center">
            <div className="relative">
              <button
                type="button"
                onClick={() => setDefaultsOpen((o) => !o)}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm text-on-variant hover:bg-surface-2"
                aria-expanded={defaultsOpen}
              >
                <Bookmark size={18} />
                ברירות מחדל
              </button>
              {defaultsOpen && (
                <div className="absolute bottom-11 right-0 z-30 w-72 rounded-lg border border-outline-variant bg-surface py-1 shadow-lg" dir="rtl">
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        localStorage.setItem('otzaria-search-default-mode', mode);
                        localStorage.setItem('otzaria-search-default-distance', String(distance));
                      } catch { /* העדפה מקומית בלבד */ }
                      setDefaultsOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-4 py-2.5 text-start text-sm text-on-surface hover:bg-surface-2"
                  >
                    <Bookmark size={16} className="text-on-variant" />
                    קבע מצב זה כברירת מחדל
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGlobalOpts({});
                      setPerWordOpts({});
                      setDistance(2);
                      setScope([]);
                      setDefaultsOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-4 py-2.5 text-start text-sm text-on-surface hover:bg-surface-2"
                  >
                    <X size={16} className="text-on-variant" />
                    אפס לברירות המחדל
                  </button>
                </div>
              )}
            </div>
            <div className="flex-1" />
            <button
              type="button"
              onClick={submit}
              disabled={!text.trim()}
              className={cn(
                'flex h-10 items-center gap-2 rounded-lg px-5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                text.trim() ? 'bg-primary text-on-primary hover:opacity-90' : 'bg-surface-3 text-on-variant opacity-60',
              )}
              title="חפש"
            >
              <Search size={18} />
              חפש
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
