import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import type { BookItem, CommentaryLink, ContentLine, ContentLineNote, ContentResponse } from '../types';
import {
  commentaryRangeCacheKey,
  filterCommentaryRangeLines,
  hasCommentaryTargetRange,
  toCommentaryRangeRowLink,
} from '../utils/commentaryRangeContent';
import { buildCommentaryLinkedAnchorSpan } from '../utils/commentaryLinkedAnchor';
import { highlight, processHtml, type TextOpts } from '../utils/text';
import CommentaryAnchorText from './CommentaryAnchorText';

interface CommentaryRangeTextProps {
  link: CommentaryLink;
  /** קצה טווח היעד (lineEnd) — נדרש כדי שהטווח ייחשב רב-שורות. */
  lineEnd?: number;
  books: readonly BookItem[] | null;
  opts: TextOpts;
  q: string;
  qn: string;
  onOpenTarget: (book: BookItem, targetLine: number, inBackground: boolean) => void;
  onUnavailable: (message: string) => void;
}

// ── מטמון משותף לכל הפריטים: בקשת תוכן אחת ל-(ספר, line, lineEnd) במקום
// בקשה לכל פריט מפרש שנפתח — מקביל למפתח המטמון של contentLines במקור.
const rangeContentCache = new Map<string, Promise<ContentResponse>>();

function fetchCommentaryRangeContentCached(
  key: string,
  bookId: NonNullable<CommentaryLink['targetBookId']>,
  line: number,
  lineEnd: number,
): Promise<ContentResponse> {
  const cached = rangeContentCache.get(key);
  if (cached) return cached;
  const promise = api.content(bookId, line, lineEnd);
  rangeContentCache.set(key, promise);
  promise.catch(() => rangeContentCache.delete(key));
  if (rangeContentCache.size > 200) {
    const oldest = rangeContentCache.keys().next().value;
    if (oldest) rangeContentCache.delete(oldest);
  }
  return promise;
}

interface RangeRowsState {
  status: 'loading' | 'ready' | 'error';
  lines: ContentLine[];
}

/**
 * גוף פריט מפרש שהיעד שלו טווח רב-שורות (line..lineEnd): טוען את כל שורות
 * הטווח מ-api.content, מסנן לטווח הכולל, ומרנדר כל שורה דרך
 * CommentaryAnchorText עם השורה המדויקת — כך עוגנים, הערות וקישורים
 * מקוננים פועלים על כל שורת יעד (מקביל ל-contentLines ב-panel_anchor_links
 * של המקור). בזמן טעינה, בכשל, בספר חסר או בטווח ריק — נופל בחזרה
 * לתצוגת שורה יחידה מ-link.text, בדיוק כמו פריט רגיל.
 */
export default function CommentaryRangeText({
  link,
  lineEnd,
  books,
  opts,
  q,
  qn,
  onOpenTarget,
  onUnavailable,
}: CommentaryRangeTextProps) {
  const multiRow = hasCommentaryTargetRange({ line: link.line, lineEnd });
  // הציטוט המקושר יושב על שורת היעד הראשונה של הקישור (link.line) בלבד —
  // מקביל לתנאי lineIndex == anchorSourceLink.index2 - 1 במקור.
  const { linkedAnchorStart, linkedAnchorEnd } = link;
  const linkedAnchorSpan = useMemo(
    () => buildCommentaryLinkedAnchorSpan({ linkedAnchorStart, linkedAnchorEnd }),
    [linkedAnchorStart, linkedAnchorEnd],
  );
  const cacheKey = multiRow && link.targetBookId != null
    ? commentaryRangeCacheKey(link.targetBookId, link.line, lineEnd as number)
    : '';
  const [rows, setRows] = useState<RangeRowsState>({ status: 'loading', lines: [] });
  const requestRef = useRef(0);

  useEffect(() => {
    if (!multiRow || link.targetBookId == null) {
      requestRef.current++;
      setRows({ status: 'error', lines: [] });
      return;
    }
    const requestId = ++requestRef.current;
    let cancelled = false;
    setRows({ status: 'loading', lines: [] });
    void fetchCommentaryRangeContentCached(cacheKey, link.targetBookId, link.line, lineEnd as number)
      .then((response) => {
        if (cancelled || requestId !== requestRef.current) return;
        const kept = filterCommentaryRangeLines(response.lines, link.line, lineEnd as number);
        setRows({ status: kept.length ? 'ready' : 'error', lines: kept });
      })
      .catch(() => {
        if (cancelled || requestId !== requestRef.current) return;
        setRows({ status: 'error', lines: [] });
      });
    return () => { cancelled = true; };
  }, [cacheKey, multiRow, link.targetBookId, link.line, lineEnd]);

  // זהות יציבה להערות לכל שורה — כדי שה-effect ב-CommentaryAnchorText
  // לא יופעל מחדש בכל רינדור עקב מערך חדש.
  const rowNotesByKey = useMemo(() => {
    const map = new Map<number, ContentLineNote[]>();
    for (const row of rows.lines) map.set(row.lineIndex, row.notes ?? []);
    return map;
  }, [rows.lines]);

  // נתיב הנפילה — תצוגת שורה יחידה מ-link.text, זהה לפריט רגיל.
  const fallbackHtml = qn ? highlight(processHtml(link.text, opts), q) : processHtml(link.text, opts);
  const fallback = (
    <CommentaryAnchorText
      link={link}
      html={fallbackHtml}
      books={books}
      linkedAnchor={linkedAnchorSpan}
      onOpenTarget={onOpenTarget}
      onUnavailable={onUnavailable}
    />
  );

  if (rows.status !== 'ready') return fallback;

  return (
    <span data-commentary-range-body="true">
      {rows.lines.map((row) => {
        const rowHtml = qn ? highlight(processHtml(row.content, opts), q) : processHtml(row.content, opts);
        return (
          <span key={row.lineIndex} data-commentary-range-row={row.lineIndex} className="block">
            <CommentaryAnchorText
              link={toCommentaryRangeRowLink(link, row)}
              html={rowHtml}
              books={books}
              anchorLine={row.lineIndex}
              knownNotes={rowNotesByKey.get(row.lineIndex)}
              linkedAnchor={row.lineIndex === link.line ? linkedAnchorSpan : undefined}
              onOpenTarget={onOpenTarget}
              onUnavailable={onUnavailable}
            />
          </span>
        );
      })}
    </span>
  );
}
