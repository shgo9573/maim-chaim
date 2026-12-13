import { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Search, X } from './fluentIcons';
import type { CommentarySearchMatch } from '../utils/commentarySearch';
import { Otip } from './ui';

export default function CommentarySearchPane({
  query,
  matches,
  activeIndex,
  onQueryChange,
  onPrevious,
  onNext,
  onSelect,
  autoFocus = false,
}: {
  query: string;
  matches: CommentarySearchMatch[];
  activeIndex: number;
  onQueryChange: (query: string) => void;
  onPrevious: () => void;
  onNext: () => void;
  onSelect: (index: number) => void;
  autoFocus?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const activeResultRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    activeResultRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, matches.length]);

  const hasQuery = query.trim().length > 0;
  const hasMatches = matches.length > 0;
  const countLabel = hasMatches
    ? `${activeIndex + 1} מתוך ${matches.length}`
    : hasQuery
      ? 'לא נמצאו תוצאות בשורה זו'
      : 'הזן מילה או ביטוי לחיפוש';

  return (
    <div className="flex h-full min-h-0 flex-col" dir="rtl">
      <div className="shrink-0 border-b border-outline-variant p-2">
        <label className="mb-2 block text-xs font-medium text-on-variant">
          חפש בתוך המפרשים המוצגים
        </label>
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-variant" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || !hasMatches) return;
              event.preventDefault();
              if (event.shiftKey) onPrevious();
              else onNext();
            }}
            placeholder="מילה או ביטוי"
            aria-label="חיפוש במפרשים המוצגים"
            className="h-9 w-full rounded-lg border border-outline-variant bg-surface pr-9 pl-9 text-sm outline-none focus:border-primary"
          />
          {query && (
            <Otip
              type="button"
              onClick={() => onQueryChange('')}
              aria-label="נקה חיפוש"
              label="נקה חיפוש"
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded p-1 text-on-variant hover:bg-surface-3"
            >
              <X size={14} />
            </Otip>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs text-on-variant" aria-live="polite">{countLabel}</span>
          <div className="flex items-center gap-1">
            <Otip
              type="button"
              onClick={onPrevious}
              disabled={!hasMatches || activeIndex <= 0}
              aria-label="תוצאה קודמת"
              label="תוצאה קודמת"
              className="flex h-7 w-7 items-center justify-center rounded-md text-on-variant hover:bg-surface-3 disabled:opacity-35"
            >
              <ChevronUp size={16} />
            </Otip>
            <Otip
              type="button"
              onClick={onNext}
              disabled={!hasMatches || activeIndex >= matches.length - 1}
              aria-label="תוצאה הבאה"
              label="תוצאה הבאה"
              className="flex h-7 w-7 items-center justify-center rounded-md text-on-variant hover:bg-surface-3 disabled:opacity-35"
            >
              <ChevronDown size={16} />
            </Otip>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-1.5" role="list" aria-label="תוצאות חיפוש במפרשים">
        {matches.map((match, index) => (
          <div key={match.id} role="listitem">
            <button
              ref={activeIndex === index ? activeResultRef : null}
              type="button"
              aria-current={activeIndex === index ? 'true' : undefined}
              onClick={() => onSelect(index)}
              className={`mb-1 block w-full rounded-lg border px-2.5 py-2 text-start transition-colors ${
                activeIndex === index
                  ? 'border-primary/50 bg-sec-container text-on-sec-container'
                  : 'border-transparent text-on-surface hover:bg-surface-3'
              }`}
            >
              <span className="block truncate text-xs font-semibold">{match.sourceBook}</span>
              <span className="mt-1 block text-xs leading-5">{match.snippet}</span>
            </button>
          </div>
        ))}
        {!hasMatches && (
          <div className="p-4 text-center text-xs text-on-variant">
            {hasQuery ? 'לא נמצאו מפרשים המכילים את הביטוי בשורה הנוכחית' : 'תוצאות החיפוש יוצגו כאן'}
          </div>
        )}
      </div>
    </div>
  );
}
