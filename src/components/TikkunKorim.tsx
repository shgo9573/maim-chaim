// ── תיקון קוראים (builtin.tikkun_korim) ──
// תצוגת תיקון לקריאת התורה: כל פסוק מוצג פעמיים — בצד ימין עם ניקוד וטעמים (לקריאה)
// ובצד שמאל ללא ניקוד (לתרגול), כמו בתיקון מודפס. ניווט לפי חומש ופרשה/פרק מתוך תוכן העניינים.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store';
import type { BookItem, ContentLine, TocEntry } from '../types';
import { processHtml, effectiveHolyName } from '../utils/text';
import { fontStack } from './CommentaryPanel';
import { Spinner } from './ui';

const CHUMASHIM = ['בראשית', 'שמות', 'ויקרא', 'במדבר', 'דברים'];
const WINDOW_LINES = 40;

export default function TikkunKorim() {
  const { library, settings, toast } = useApp();
  const [bookId, setBookId] = useState<number | null>(null);
  const [toc, setToc] = useState<TocEntry[]>([]);
  const [entryIndex, setEntryIndex] = useState(0);
  const [lines, setLines] = useState<ContentLine[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [fontSize, setFontSize] = useState(22);

  const chumashBooks = useMemo(
    () => (library?.books ?? []).filter((b) => CHUMASHIM.includes(b.title.replace(/ קודש| ה'?/, '').trim())),
    [library],
  );

  // בחירת החומש הראשון שנמצא בספרייה
  useEffect(() => {
    if (chumashBooks.length > 0) setBookId(Number(chumashBooks[0].id));
  }, [chumashBooks]);

  // טעינת תוכן העניינים לחומש הנוכחי
  useEffect(() => {
    if (bookId === null) return;
    let cancelled = false;
    setToc([]);
    setEntryIndex(0);
    setLines(null);
    api
      .toc(bookId)
      .then((t) => !cancelled && setToc(t.filter((e) => (e.level ?? 1) <= 2)))
      .catch(() => !cancelled && setToc([]));
    return () => {
      cancelled = true;
    };
  }, [bookId]);

  const currentEntry = toc[entryIndex];

  // טעינת טווח השורות של הפרשה/הפרק הנוכחי
  const loadWindow = useCallback(
    async (start: number) => {
      if (bookId === null) return;
      setLoading(true);
      try {
        const nextToc = toc[entryIndex + 1];
        const end = nextToc && nextToc.index > start ? Math.min(start + WINDOW_LINES - 1, nextToc.index - 1) : start + WINDOW_LINES - 1;
        const d = await api.content(bookId, start, end);
        setLines(d.lines);
      } catch {
        toast('טעינת הפסוקים נכשלה');
        setLines([]);
      } finally {
        setLoading(false);
      }
    },
    [bookId, toc, entryIndex, toast],
  );

  useEffect(() => {
    if (currentEntry?.index !== undefined) void loadWindow(Math.max(1, currentEntry.index));
    else if (toc.length === 0 && bookId !== null) void loadWindow(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, entryIndex, toc.length]);

  const textOptsRead = { nikud: true, teamim: true, punctuation: true, holyName: effectiveHolyName(settings) };
  // טור הסת"ם — כמו בתוקנים: אותיות בלבד, בלי ניקוד וטעמים, בכתב אשורית (אוצריא אשורית)
  const textOptsStam = { nikud: false, teamim: false, punctuation: false, holyName: effectiveHolyName(settings) };
  const ashuritFont = "'OtzariaAshurit', 'Frank Ruhl Libre', serif";
  const font = fontStack(settings.fontFamily);

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel" dir="rtl">
      {/* סרגל הבחירה */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-outline-variant bg-topbar px-4 py-2" style={{ minHeight: 52 }}>
        <select
          value={bookId ?? ''}
          onChange={(e) => setBookId(Number(e.target.value))}
          className="h-9 rounded-lg border border-outline-variant bg-surface px-2 text-sm text-on-surface outline-none focus:border-primary"
          aria-label="חומש"
        >
          {chumashBooks.map((b: BookItem) => (
            <option key={String(b.id)} value={Number(b.id)}>
              {b.title}
            </option>
          ))}
        </select>
        {toc.length > 0 && (
          <select
            value={entryIndex}
            onChange={(e) => setEntryIndex(Number(e.target.value))}
            className="h-9 max-w-[280px] rounded-lg border border-outline-variant bg-surface px-2 text-sm text-on-surface outline-none focus:border-primary"
            aria-label="פרשה או פרק"
          >
            {toc.map((e, i) => (
              <option key={`${e.index}-${i}`} value={i}>
                {e.title}
              </option>
            ))}
          </select>
        )}
        <div className="ms-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEntryIndex((i) => Math.max(0, i - 1))}
            disabled={entryIndex <= 0}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-on-variant hover:bg-hover disabled:opacity-35"
            title="הקודם"
            aria-label="הקודם"
          >
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            onClick={() => setEntryIndex((i) => Math.min(toc.length - 1, i + 1))}
            disabled={toc.length === 0 || entryIndex >= toc.length - 1}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-on-variant hover:bg-hover disabled:opacity-35"
            title="הבא"
            aria-label="הבא"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="mx-1 h-5 w-px bg-outline-variant" />
          <button type="button" onClick={() => setFontSize((f) => Math.max(14, f - 2))} className="flex h-9 w-9 items-center justify-center rounded-lg text-on-variant hover:bg-hover" title="הקטן טקסט" aria-label="הקטן טקסט">
            <Minus size={16} />
          </button>
          <button type="button" onClick={() => setFontSize((f) => Math.min(40, f + 2))} className="flex h-9 w-9 items-center justify-center rounded-lg text-on-variant hover:bg-hover" title="הגדל טקסט" aria-label="הגדל טקסט">
            <Plus size={16} />
          </button>
        </div>
      </div>

      {/* התיקון: שתי עמודות לכל שורה */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {loading && <Spinner label="טוען את הפסוקים..." />}
        {!loading && lines && lines.length === 0 && <div className="p-8 text-center text-sm text-on-variant">אין תוכן להצגה</div>}
        {!loading && lines && lines.length > 0 && (
          <div className="mx-auto max-w-[1100px]">
            {lines.map((line) => (
              <div key={line.lineIndex} className="tikkun-row mb-3 grid grid-cols-2 gap-3 rounded-lg">
                {/* טור הסת"ם — כתב אשורית (בצד אחד), כמו בתיקון המודפס ובתוכנה */}
                <div
                  className="book-text rounded-lg bg-surface px-3 py-2 leading-[1.9] text-on-surface"
                  style={{ fontFamily: ashuritFont, fontSize }}
                  dir="rtl"
                  dangerouslySetInnerHTML={{ __html: processHtml(line.content, textOptsStam) }}
                />
                <div
                  className="book-text rounded-lg border border-outline-variant/60 bg-surface px-3 py-2 leading-[1.9] text-on-surface"
                  style={{ fontFamily: font, fontSize }}
                  dir="rtl"
                  dangerouslySetInnerHTML={{ __html: processHtml(line.content, textOptsRead) }}
                />
              </div>
            ))}
            {lines.length > 0 && (
              <div className="py-3 text-center">
                <button
                  type="button"
                  onClick={() => setEntryIndex((i) => Math.min(toc.length - 1, i + 1))}
                  disabled={toc.length === 0 || entryIndex >= toc.length - 1}
                  className="rounded-lg border border-outline-variant px-4 py-2 text-sm text-on-variant hover:bg-surface-3 disabled:opacity-35"
                >
                  המשך לקטע הבא
                </button>
              </div>
            )}
          </div>
        )}
        {!loading && !lines && bookId !== null && (
          <div className="flex h-full items-center justify-center text-sm text-on-variant">טוען...</div>
        )}
        {!loading && bookId === null && (
          <div className="flex h-full items-center justify-center text-sm text-on-variant">לא נמצאו חומשים בספרייה</div>
        )}
      </div>
    </div>
  );
}
