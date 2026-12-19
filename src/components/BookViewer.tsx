import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlignJustify, AlertCircle, ArrowLeft, ArrowRight, Bookmark, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsDown, ChevronsLeft, ChevronsRight, ChevronsUp, Download, Filter, Hash, Info, Languages, Link2, MessageSquareText, MoreHorizontal, Navigation, PanelBottom, PanelRight, PanelRightClose, PanelRightOpen, Printer, RotateCcw, ScrollText, Search, TextSearch, TextQuote, X, Copy, ZoomIn, ZoomOut } from './fluentIcons';
import { api } from '../api';
import { useApp } from '../store';
import { useWindowLayout } from '../hooks/useWindowLayout';
import type { BookItem, BookTab, ContentLine, TocEntry } from '../types';
import { buildDeepLink, highlight, highlightWords, processHtml, sanitize, stripTags, effectiveHolyName, type TextOpts } from '../utils/text';
import { highlightGraphemeRangeInHtml, lineGraphemeCount, mapGraphemeOffsetsToDisplay, resolveLineGraphemeSlice } from '../utils/graphemeHighlight';
import { buildLinkedAnchorHighlight, visibleRangeToGraphemeRange } from '../utils/readerLinkedAnchor';
import BookSidebar from './BookSidebar';
import BookInfoDialog from './BookInfoDialog';
import ErrorReportDialog from './ErrorReportDialog';
import type { BookErrorReportContext } from '../utils/errorReport';
import CommentaryPanel, { catLabel, fontStack } from './CommentaryPanel';
import { EmptyState, IconBtn, Otip, Spinner } from './ui';
import { hebrewNumber, masechtaForName, parseDafRef } from '../utils/talmud';
import { EXCLUDED_BOOK_NOTICE, isExcludedBook } from '../utils/bookFilter';
import { isReaderContextMenuShortcut, placeReaderContextMenu } from '../utils/readerContextMenu';
import { buildNativeTextMarkLink, findReaderLinkTocLine, parseReaderBookNoteHref, parseReaderLinkTarget, parseReaderNoteMarkerHref, readerAnchorMatches, readerLinkCanOpenInBackground, type ReaderGraphemeRange } from '../utils/readerLinks';
import { computeReaderExactLinkRange } from '../utils/readerExactLink';
import { getReaderDisplayGraphemeOffset } from '../utils/readerSelectionGraphemes';
import { planReaderLinkOpen } from '../utils/readerLinkOpen';
import { formatReaderInlineLinkPreviewText, isReaderInlinePreviewHoverPointer, resolveReaderInlineLinkPreviewTarget, resolveReaderNumberedNotePreviewTarget } from '../utils/readerInlineLinkPreview';
import { decorateReaderLineWithBookNoteLinks, resolveReaderBookNoteDatabaseIndex, resolveReaderBookNotePreview } from '../utils/readerBookNotes';
import { decorateReaderLineWithAnchors, mergeReaderAnchorLinks, parseReaderAnchorHref, resolveReaderAnchorBook, resolveReaderAnchorLink, type ReaderAnchorLink } from '../utils/readerAnchors';

import { findUniqueReaderCommentaryBook, groupReaderCommentaryLinks } from '../utils/readerCommentaryContextMenu';
import { allCommentatorsVisible, paragraphCommentatorGroups, paragraphCommentatorNames, setCommentatorsVisibility, type ReaderCommentatorGroup } from '../utils/readerCommentatorsSelectionMenu';
import { groupReaderReferenceLinks, partitionReaderReferenceLinks, partitionReaderSourceLinks, readerMenuTargetUnavailableReason, resolveReaderMenuTargetBook, selectReaderDirectSourceItem, visibleSourceMenuItems } from '../utils/readerReferenceContextMenu';
import { findAcronymMatches, getReaderWordAtPoint, isLikelyAcronym, summarizeAcronymMeaning } from '../utils/readerAcronymLookup';
import { getReaderDictionaryLookupQuery } from '../utils/readerDictionaryContextMenu';
import ReaderContextIconRow from './ReaderContextIconRow';
import ReaderCopyAsMenu from './ReaderCopyAsMenu';
import { getReaderDirectLinkMenuItems } from '../utils/readerDirectLinkMenu';
import { getInitialReaderRange } from '../utils/readerPagination';
import { resolveReaderNavLayout } from '../utils/readerNavLayout';
import { resolveReaderSidebarLayout } from '../utils/readerSidebarLayout';
import { resolveReaderToolbarMetrics } from '../utils/readerToolbarMetrics';
import { formatReaderToolbarTitle } from '../utils/readerToolbarTitle';
import { getReaderPaneShortcutAction } from '../utils/readerPaneShortcuts';
import { normalizeReaderNavigationHistory, recordReaderNavigation, travelReaderNavigation } from '../utils/readerNavigationHistory';
import { isBookmarkHighlightLine } from '../utils/bookmarkNavigation';
import { decorateReaderLineWithPersonalNotes, groupReaderPersonalNotes, parseReaderPersonalNoteHref, selectReaderPersonalNotesForPreview } from '../utils/readerPersonalNotes';
import ReaderNotePreview from './ReaderNotePreview';
import ReaderInlineLinkPreview from './ReaderInlineLinkPreview';
import ReaderLinkPreview from './ReaderLinkPreview';

const CHUNK = 200;
const PRELOAD_MARGIN = '2400px 0px';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] || character);
}

const LineView = memo(function LineView({
  line,
  html,
  selected,
  isMatch,
  bookmarkTarget,
  inline,
  isHead,
  showRef,
  onSelect,
}: {
  line: ContentLine;
  html: string;
  selected: boolean;
  isMatch?: boolean;
  bookmarkTarget?: boolean;
  inline: boolean;
  isHead: boolean;
  showRef?: boolean;
  onSelect: (i: number) => void;
}) {
  const heading = isHead || /^\s*<h\d/i.test(html);
  const refLabel = showRef && !heading && line.heRef ? line.heRef : '';
  return (
    <div
      data-line={line.lineIndex}
      onClick={() => onSelect(line.lineIndex)}
      className={`cursor-text rounded transition-colors ${selected ? 'bg-primary/15' : ''} ${isMatch && !selected ? 'bg-primary/5' : ''} ${bookmarkTarget ? 'reader-bookmark-target' : ''} ${inline && !heading ? 'inline' : 'block'}`}
      style={{
        marginBottom: inline && !heading ? 0 : '0.15em',
        ...(isMatch ? { boxShadow: 'inset -3px 0 0 0 var(--c-primary)', paddingInlineEnd: 6 } : null),
        ...(isHead ? { textAlign: 'center', fontWeight: 700, fontSize: '1.25em', margin: '0.5em 0 0.3em' } : null),
      }}
    >
      {refLabel && (
        <span
          className={`select-none text-[0.6em] font-medium text-on-variant ${inline ? 'ml-1' : 'block leading-tight'}`}
          style={{ fontFamily: 'Heebo, sans-serif' }}
        >
          {refLabel}
        </span>
      )}
      <span dangerouslySetInnerHTML={{ __html: html || '&nbsp;' }} />
      {inline && !heading && ' '}
    </div>
  );
});

interface SelMenu {
  text: string;
  line: number;
  from: number;
  to: number;
  left: number;
  top: number;
}

interface ReaderContextMenu {
  x: number;
  y: number;
  line: number;
  selectionLine: number;
  text: string;
  from: number;
  to: number;
  selectionSingleLine: boolean;
  /** טווח grapheme מדויק שחושב בעת לכידת הבחירה (null כשהחישוב נכשל). */
  exact: ReaderGraphemeRange | null;
  linkUrl?: string;
  word: string;
}

interface ReaderNoteDraft {
  line: number;
  heRef: string;
  selectedText: string;
  anchorFrom?: number;
  anchorTo?: number;
}

interface ReaderNotePreviewState {
  line: number;
  ids: string[];
  x: number;
  y: number;
}

interface ReaderInlineLinkPreviewState {
  requestId: number;
  anchor: HTMLAnchorElement;
  href: string;
  openHref?: string;
  book: BookItem;
  line: number;
  reference: string;
  status: 'loading' | 'ready' | 'error';
  preview: string;
  previewHtml?: string;
  canOpen?: boolean;
}

function isPointInsideReaderSelection(range: Range, lineNode: HTMLElement, x: number, y: number) {
  const documentWithCaret = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  const caretRange = documentWithCaret.caretRangeFromPoint?.(x, y) ?? null;
  if (caretRange) return range.isPointInRange(caretRange.startContainer, caretRange.startOffset);
  const caretPosition = documentWithCaret.caretPositionFromPoint?.(x, y) ?? null;
  if (caretPosition) return range.isPointInRange(caretPosition.offsetNode, caretPosition.offset);
  try {
    return range.intersectsNode(lineNode);
  } catch {
    return false;
  }
}

interface ReaderExactCaptureContext {
  getSanitizedLineHtml: (line: number) => string | undefined;
  opts: TextOpts;
}

function getReaderSelectionForContextMenu(
  root: HTMLElement,
  lineNode: HTMLElement,
  rangeOverride?: Range,
  exactContext?: ReaderExactCaptureContext | null,
) {
  const selection = window.getSelection();
  const range = rangeOverride ?? (
    selection && !selection.isCollapsed && selection.rangeCount > 0
      ? selection.getRangeAt(0)
      : null
  );
  if (!range) return null;
  if (!root.contains(range.commonAncestorContainer)) return null;
  try {
    if (!range.intersectsNode(lineNode)) return null;
  } catch {
    return null;
  }

  const text = range.toString().trim();
  const startElement = range.startContainer.nodeType === 1
    ? (range.startContainer as Element)
    : range.startContainer.parentElement;
  const startLine = startElement?.closest<HTMLElement>('[data-line]');
  if (!text || !startLine) return null;

  const before = document.createRange();
  before.selectNodeContents(startLine);
  before.setEnd(range.startContainer, range.startOffset);
  const prefix = before.toString();
  const trimmedPrefix = prefix.trim();
  let from = trimmedPrefix ? trimmedPrefix.split(/\s+/).length : 0;
  if (trimmedPrefix && !/\s$/.test(prefix)) from -= 1;
  const endElement = range.endContainer.nodeType === 1
    ? (range.endContainer as Element)
    : range.endContainer.parentElement;
  const endLine = endElement?.closest<HTMLElement>('[data-line]');
  const selectedWords = text.split(/\s+/).filter(Boolean).length;
  const endLineNumber = endLine ? Number(endLine.dataset.line) : NaN;
  // היסטי grapheme בטקסט התצוגה עד לגבולות הבחירה — מחושבים כאן, בזמן לכידת הבחירה,
  // לפני שהבחירה נעלמת; משמשים לחישוב הקישור המדויק בפורמט native.
  const displayStartHint = startLine
    ? getReaderDisplayGraphemeOffset(startLine, range.startContainer, range.startOffset)
    : null;
  const displayEndHint = endLine
    ? getReaderDisplayGraphemeOffset(endLine, range.endContainer, range.endOffset)
    : null;
  const startLineNumber = Number(startLine.dataset.line) || Number(lineNode.dataset.line);
  let exact: ReaderGraphemeRange | null = null;
  if (exactContext && Number.isInteger(endLineNumber) && endLineNumber > 0) {
    exact = computeReaderExactLinkRange({
      startLine: startLineNumber,
      endLine: endLineNumber,
      sanitizedStartHtml: exactContext.getSanitizedLineHtml(startLineNumber) ?? '',
      sanitizedEndHtml: exactContext.getSanitizedLineHtml(endLineNumber),
      selectedText: text,
      displayStartHint,
      displayEndHint,
      opts: exactContext.opts,
    });
  }
  return {
    text,
    line: startLineNumber,
    from,
    to: from + Math.max(1, selectedWords) - 1,
    sameLine: endLine === startLine,
    endLine: Number.isInteger(endLineNumber) && endLineNumber > 0 ? endLineNumber : null,
    displayStartHint,
    displayEndHint,
    exact,
  };
}

export default function BookViewer({ tab, onInitialContentReady }: { tab: BookTab; onInitialContentReady?: () => void }) {
  const { screen, activeTabId, settings, updateSettings, updateTab, addBookmark, saveNote, notes, openSearch, openBookByTitle, openBookInNewTab, openBookInBackground, openCommentatorsInNewTab, saveHistory, library, libraryLoading, toast, openTzuratHaDaf, openToolTab } = useApp();
  const { isCompact, isMobile } = useWindowLayout();
  const [lines, setLines] = useState<ContentLine[]>([]);
  const [anchorLinks, setAnchorLinks] = useState<ReaderAnchorLink[]>([]);
  const anchorBookIdRef = useRef(String(tab.bookId));
  anchorBookIdRef.current = String(tab.bookId);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [selMenu, setSelMenu] = useState<SelMenu | null>(null);
  const [contextMenu, setContextMenu] = useState<ReaderContextMenu | null>(null);
  // הקשר דיווח על טעות בספר — קפוא בעת פתיחת הדיאלוג (מקור: ErrorReportHelper.showErrorReportDialog).
  const [bookErrorReportContext, setBookErrorReportContext] = useState<BookErrorReportContext | null>(null);
  const [commentaryMenuExpanded, setCommentaryMenuExpanded] = useState(false);
  const [commentaryMenuStatus, setCommentaryMenuStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [commentaryMenuItems, setCommentaryMenuItems] = useState<ReturnType<typeof groupReaderCommentaryLinks>>([]);
  // מפרשי השורה מקובצים לפי קטגוריה — לפקדי הבחירה בתפריט ההקשר (מקביל ל-commentatorGroups במקור).
  const [commentaryMenuGroups, setCommentaryMenuGroups] = useState<ReaderCommentatorGroup[]>([]);
  // אות פתיחת חלונית הסינון של הפאנל ("בחר מפרשים מרובים"); מתאפס כשהפאנל נסגר.
  const [commentatorsFilterSignal, setCommentatorsFilterSignal] = useState(0);
  const [referenceMenuExpanded, setReferenceMenuExpanded] = useState(false);
  const [referenceMenuItems, setReferenceMenuItems] = useState<ReturnType<typeof groupReaderReferenceLinks>>([]);
  const [anchoredReferenceItems, setAnchoredReferenceItems] = useState<ReturnType<typeof groupReaderReferenceLinks>>([]);
  // מקורות השורה (SOURCE) — מקביל ל-sourceEntries/displayedSourceLink במקור.
  const [sourceMenuItems, setSourceMenuItems] = useState<ReturnType<typeof groupReaderReferenceLinks>>([]);
  const [acronymMenuExpanded, setAcronymMenuExpanded] = useState(false);
  const [acronymMeaningDialog, setAcronymMeaningDialog] = useState<{ acronym: string; meaning: string } | null>(null);
  const [noteDraft, setNoteDraft] = useState<ReaderNoteDraft | null>(null);
  const [noteText, setNoteText] = useState('');
  const [notePreview, setNotePreview] = useState<ReaderNotePreviewState | null>(null);
  const notePreviewTimerRef = useRef<number | undefined>(undefined);
  const closeNotePreview = useCallback(() => {
    window.clearTimeout(notePreviewTimerRef.current);
    setNotePreview(null);
  }, []);
  // hoverPreviewDelay = 280ms גם לפני הצגת תצוגת ההערות
  const openNotePreview = useCallback((state: ReaderNotePreviewState) => {
    window.clearTimeout(notePreviewTimerRef.current);
    notePreviewTimerRef.current = window.setTimeout(() => setNotePreview(state), 280);
  }, []);
  useEffect(() => () => window.clearTimeout(notePreviewTimerRef.current), []);
  const [inlineLinkPreview, setInlineLinkPreview] = useState<ReaderInlineLinkPreviewState | null>(null);
  const inlinePreviewRequestRef = useRef(0);
  const inlinePreviewShowTimerRef = useRef<number | null>(null);
  const inlinePreviewHideTimerRef = useRef<number | null>(null);
  const inlinePreviewPinnedRef = useRef(false);
  const readerPointerTypeRef = useRef<{ type: string; anchor: HTMLAnchorElement } | null>(null);

  const clearInlinePreviewTimers = useCallback(() => {
    if (inlinePreviewShowTimerRef.current !== null) {
      window.clearTimeout(inlinePreviewShowTimerRef.current);
      inlinePreviewShowTimerRef.current = null;
    }
    if (inlinePreviewHideTimerRef.current !== null) {
      window.clearTimeout(inlinePreviewHideTimerRef.current);
      inlinePreviewHideTimerRef.current = null;
    }
  }, []);

  const closeInlineLinkPreview = useCallback(() => {
    inlinePreviewRequestRef.current += 1;
    clearInlinePreviewTimers();
    inlinePreviewPinnedRef.current = false;
    setInlineLinkPreview(null);
  }, [clearInlinePreviewTimers]);

  const keepInlineLinkPreviewOpen = useCallback(() => {
    if (inlinePreviewHideTimerRef.current !== null) {
      window.clearTimeout(inlinePreviewHideTimerRef.current);
      inlinePreviewHideTimerRef.current = null;
    }
  }, []);

  const scheduleInlineLinkPreviewHide = useCallback(() => {
    if (inlinePreviewPinnedRef.current) return;
    if (inlinePreviewShowTimerRef.current !== null) {
      window.clearTimeout(inlinePreviewShowTimerRef.current);
      inlinePreviewShowTimerRef.current = null;
    }
    if (inlinePreviewHideTimerRef.current !== null) {
      window.clearTimeout(inlinePreviewHideTimerRef.current);
    }
    inlinePreviewHideTimerRef.current = window.setTimeout(() => {
      inlinePreviewHideTimerRef.current = null;
      if (!inlinePreviewPinnedRef.current) closeInlineLinkPreview();
    }, 180);
  }, [closeInlineLinkPreview]);

  const showInlineLinkPreview = useCallback((
    anchor: HTMLAnchorElement,
    href: string,
    immediate = false,
  ) => {
    if (inlinePreviewPinnedRef.current) return false;
    const target = resolveReaderInlineLinkPreviewTarget(href, library?.books ?? null);
    const noteMarkerTarget = parseReaderNoteMarkerHref(href);
    const bookNoteTarget = parseReaderBookNoteHref(href);
    const anchorLinkTarget = resolveReaderAnchorLink(href, anchorLinks);
    if (!target && !noteMarkerTarget && !bookNoteTarget && !anchorLinkTarget) return false;

    if (inlineLinkPreview?.anchor === anchor && inlineLinkPreview.href === href) {
      keepInlineLinkPreviewOpen();
      return true;
    }

    clearInlinePreviewTimers();
    const requestId = ++inlinePreviewRequestRef.current;
    setInlineLinkPreview(null);

    const loadPreview = () => {
      inlinePreviewShowTimerRef.current = null;
      if (requestId !== inlinePreviewRequestRef.current || !anchor.isConnected) return;

      if (target) {
        setInlineLinkPreview({
          requestId,
          anchor,
          href,
          book: target.book,
          line: target.line,
          reference: target.reference,
          status: 'loading',
          preview: '',
        });
        void api.content(target.book.id, target.line, target.line)
          .then((response) => {
            if (requestId !== inlinePreviewRequestRef.current) return;
            const line = response.lines?.find((item) => item.lineIndex === target.line) ?? response.lines?.[0];
            const preview = formatReaderInlineLinkPreviewText(line?.content ?? '');
            setInlineLinkPreview((current) => current?.requestId === requestId
              ? { ...current, status: 'ready', preview }
              : current);
          })
          .catch(() => {
            setInlineLinkPreview((current) => current?.requestId === requestId
              ? { ...current, status: 'error' }
              : current);
          });
        return;
      }

      if (anchorLinkTarget) {
        const link = anchorLinkTarget.link;
        const candidateBook = resolveReaderAnchorBook(link, library?.books ?? null);
        const targetBook = candidateBook && !isExcludedBook(candidateBook) ? candidateBook : null;
        const placeholderBook: BookItem = targetBook ?? {
          id: 'anchor-' + String(link.linkId) + '-' + link.anchorSide,
          title: link.targetBookTitle,
          categoryPath: 'הספר המקושר אינו זמין בספרייה',
        };
        const reference = link.targetReference || 'שורה ' + link.targetLine;
        setInlineLinkPreview({
          requestId,
          anchor,
          href,
          book: placeholderBook,
          line: link.targetLine,
          reference,
          status: targetBook ? 'loading' : 'ready',
          preview: targetBook ? '' : 'הספר המקושר אינו זמין בספרייה',
          canOpen: Boolean(targetBook),
        });
        if (!targetBook) return;
        void api.content(targetBook.id, link.targetLine, link.targetLine)
          .then((response) => {
            if (requestId !== inlinePreviewRequestRef.current) return;
            const targetLine = response.lines?.find((item) => item.lineIndex === link.targetLine);
            if (!targetLine) {
              setInlineLinkPreview((current) => current?.requestId === requestId
                ? { ...current, status: 'ready', preview: 'השורה המקושרת אינה זמינה בספר היעד', canOpen: false }
                : current);
              return;
            }
            const preview = formatReaderInlineLinkPreviewText(targetLine.content);
            setInlineLinkPreview((current) => current?.requestId === requestId
              ? { ...current, status: 'ready', preview, canOpen: true }
              : current);
          })
          .catch(() => {
            setInlineLinkPreview((current) => current?.requestId === requestId
              ? { ...current, status: 'error', canOpen: true }
              : current);
          });
        return;
      }

      if (bookNoteTarget) {
        const sourceLineNumber = bookNoteTarget.line + 1;
        const placeholderBook: BookItem = {
          id: tab.bookId,
          title: tab.title || 'הערה בספר',
          categoryPath: tab.category || '',
        };
        setInlineLinkPreview({
          requestId,
          anchor,
          href,
          book: placeholderBook,
          line: sourceLineNumber,
          reference: '',
          status: 'loading',
          preview: '',
        });
        void api.content(tab.bookId, sourceLineNumber, sourceLineNumber)
          .then(async (response) => {
            if (requestId !== inlinePreviewRequestRef.current) return;
            const sourceLine = response.lines?.find((item) => item.lineIndex === sourceLineNumber);
            const noteHtml = sourceLine
              ? resolveReaderBookNotePreview(
                  href,
                  bookNoteTarget.line,
                  sourceLine.content,
                  sourceLine.notes ?? [],
                )
              : null;
            if (!sourceLine || !noteHtml) {
              setInlineLinkPreview((current) => current?.requestId === requestId
                ? { ...current, status: 'ready', preview: 'לא נמצאה הערה זמינה בקישור הזה' }
                : current);
              return;
            }

            // URL note indexes include inline HTML notes first and line_note rows
            // afterward. Only database-backed notes have source-line anchor offsets.
            const databaseNoteIndex = resolveReaderBookNoteDatabaseIndex(
              href,
              bookNoteTarget.line,
              sourceLine.content,
              sourceLine.notes ?? [],
            );
            const noteCategory = library?.books.find((item) => String(item.id) === String(tab.bookId))?.categoryPath || tab.category || '';
            const noteIsTanakh = noteCategory.startsWith('תנ"ך') || noteCategory.startsWith("תנ'ך");
            const noteNikud = settings.nikudPolicy === 'none'
              ? false
              : settings.nikudPolicy === 'tanakh_only'
                ? noteIsTanakh && settings.showNikud
                : settings.showNikud;
            const noteTextOptions: TextOpts = {
              nikud: noteNikud,
              teamim: settings.teamimFollowNikud !== false ? noteNikud : settings.showTeamim !== false,
              punctuation: settings.showPunctuation,
              holyName: effectiveHolyName(settings),
            };
            let previewHtml = processHtml(noteHtml, noteTextOptions);
            if (databaseNoteIndex !== null) {
              try {
                const anchorResponse = await api.anchors(tab.bookId, sourceLineNumber, sourceLineNumber);
                if (requestId !== inlinePreviewRequestRef.current) return;
                const anchorsForLine = mergeReaderAnchorLinks(anchorLinks, anchorResponse.anchors ?? []);
                setAnchorLinks((current) => mergeReaderAnchorLinks(current, anchorResponse.anchors ?? []));
                previewHtml = decorateReaderLineWithAnchors(
                  previewHtml,
                  bookNoteTarget.line,
                  anchorsForLine,
                  sourceLine.notes ?? [],
                  databaseNoteIndex,
                );
              } catch {
                // Keep the safe note body visible if anchor metadata is unavailable.
              }
            }

            const preview = formatReaderInlineLinkPreviewText(noteHtml);
            setInlineLinkPreview((current) => current?.requestId === requestId
              ? { ...current, status: 'ready', preview, previewHtml }
              : current);
          })
          .catch(() => {
            setInlineLinkPreview((current) => current?.requestId === requestId
              ? { ...current, status: 'error' }
              : current);
          });
        return;
      }

      const markerTarget = noteMarkerTarget!;
      const placeholderBook: BookItem = {
        id: `note-marker-${tab.bookId}-${markerTarget.line}`,
        title: 'הערה מקושרת',
        categoryPath: '',
      };
      setInlineLinkPreview({
        requestId,
        anchor,
        href,
        book: placeholderBook,
        line: markerTarget.line + 1,
        reference: '',
        status: 'loading',
        preview: '',
      });
      void api.links(tab.bookId, markerTarget.line + 1)
        .then((response) => {
          if (requestId !== inlinePreviewRequestRef.current) return;
          const noteTarget = resolveReaderNumberedNotePreviewTarget(
            href,
            response.links ?? [],
            library?.books ?? null,
          );
          if (!noteTarget) {
            setInlineLinkPreview((current) => current?.requestId === requestId
              ? { ...current, status: 'ready', preview: 'לא נמצאה הערה תואמת לסמן הזה' }
              : current);
            return;
          }
          setInlineLinkPreview((current) => current?.requestId === requestId
            ? {
                ...current,
                book: noteTarget.book,
                line: noteTarget.line,
                reference: noteTarget.reference,
                openHref: noteTarget.openHref,
                status: 'ready',
                preview: noteTarget.preview,
              }
            : current);
        })
        .catch(() => {
          setInlineLinkPreview((current) => current?.requestId === requestId
            ? { ...current, status: 'error' }
            : current);
        });
    };

    if (immediate) loadPreview();
    else {
      inlinePreviewShowTimerRef.current = window.setTimeout(loadPreview, 280); // hoverPreviewDelay הרשמי
    }
    return true;
  }, [library, settings, anchorLinks, inlineLinkPreview, clearInlinePreviewTimers, keepInlineLinkPreviewOpen, tab.bookId, tab.title, tab.category]);
  const [bookSearchQuery, setBookSearchQuery] = useState('');
  const [bookSearchAutoRun, setBookSearchAutoRun] = useState(false);
  const [topLine, setTopLine] = useState(tab.line);
  const navigationHistoryRef = useRef(normalizeReaderNavigationHistory(tab.navigationHistory));
  const currentLineRef = useRef(tab.line);
  const personalNotesByLine = useMemo(() => groupReaderPersonalNotes(notes, tab.bookId), [notes, tab.bookId]);
  const anchorLinksByLine = useMemo(() => {
    const grouped = new Map<number, ReaderAnchorLink[]>();
    for (const link of anchorLinks) {
      const current = grouped.get(link.lineIndex) ?? [];
      current.push(link);
      grouped.set(link.lineIndex, current);
    }
    return grouped;
  }, [anchorLinks]);
  const notePreviewNotes = useMemo(() => notePreview
    ? selectReaderPersonalNotesForPreview(personalNotesByLine.get(notePreview.line) ?? [], notePreview)
    : [], [personalNotesByLine, notePreview]);

  useEffect(() => {
    navigationHistoryRef.current = normalizeReaderNavigationHistory(tab.navigationHistory);
  }, [tab.id, tab.navigationHistory]);

  useEffect(() => {
    currentLineRef.current = tab.line;
  }, [tab.id, tab.line]);

  useEffect(() => {
    closeNotePreview();
    closeInlineLinkPreview();
  }, [tab.id, closeNotePreview, closeInlineLinkPreview]);

  useEffect(() => () => {
    clearInlinePreviewTimers();
    inlinePreviewRequestRef.current += 1;
  }, [clearInlinePreviewTimers]);
  const resolveReferenceBook = (item: (typeof referenceMenuItems)[number]) => {
    const books = library?.books ?? [];
    if (item.bookId != null) {
      return books.find((book) => String(book.id) === String(item.bookId)) ?? null;
    }
    return findUniqueReaderCommentaryBook(books, item.title);
  };
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 900);
  const [sidebarTab, setSidebarTab] = useState<'toc' | 'search'>('toc');
  const [searchSeed, setSearchSeed] = useState(0);
  const bookLayout = settings.perBookSettingsEnabled ? settings.perBookLayoutSettings?.[String(tab.bookId)] : undefined;
  const [commentOpen, setCommentOpen] = useState(() => bookLayout?.commentaryOpen ?? settings.commentaryOpenByDefault ?? settings.commentaryViewMode !== 'inline');
  const [commentWidth, setCommentWidth] = useState(() => bookLayout?.commentaryPanelWidth ?? settings.commentaryPanelWidth ?? 40); // Area(weight: 0.4) במקור
  // התוכן נשאר בעץ בזמן אנימציית הסגירה (animPanelSlide 300ms) — כמו AdaptiveSidePane
  const [commentaryRendered, setCommentaryRendered] = useState(commentOpen);
  const [panelHandleHover, setPanelHandleHover] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(() => bookLayout?.navigationPanelWidth ?? settings.navigationPanelWidth ?? 16);
  const [bodyWidth, setBodyWidth] = useState(0);
  const sidebarLayout = useMemo(() => resolveReaderSidebarLayout(bodyWidth, sidebarWidth), [bodyWidth, sidebarWidth]);
  const sidebarUsesOverlay = sidebarLayout.mode === 'overlay';
  const previousSidebarModeRef = useRef<'push' | 'overlay' | null>(null);
  const commentWidthRef = useRef(commentWidth);
  const sidebarWidthRef = useRef(sidebarWidth);
  commentWidthRef.current = commentWidth;
  sidebarWidthRef.current = sidebarWidth;
  const [commentLine, setCommentLine] = useState(tab.line);
  const [endReached, setEndReached] = useState(false);

  const scRef = useRef<HTMLDivElement>(null);
  const navCenterRef = useRef<HTMLDivElement>(null);
  const [navCenterWidth, setNavCenterWidth] = useState(0);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const firstContextMenuItemRef = useRef<HTMLButtonElement>(null);
  const commentaryMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const commentaryMenuFirstItemRef = useRef<HTMLButtonElement>(null);
  const referenceMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const acronymMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const referenceMenuFirstItemRef = useRef<HTMLButtonElement>(null);
  const focusReferenceMenuItemRef = useRef(false);
  const commentaryMenuRequestRef = useRef(0);
  const focusCommentaryMenuItemRef = useRef(false);
  const touchTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; line: number; linkUrl?: string } | null>(null);
  const selectionSnapshotRef = useRef<ReturnType<typeof getReaderSelectionForContextMenu> | null>(null);
  const readerRootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const topSentinel = useRef<HTMLDivElement>(null);
  const botSentinel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = bodyRef.current;
    if (!element) return;
    const measure = () => setBodyWidth(Math.max(0, element.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure, { passive: true });
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    const previous = previousSidebarModeRef.current;
    if (previous === 'push' && sidebarLayout.mode === 'overlay' && sidebarOpen) {
      setSidebarOpen(false);
    }
    previousSidebarModeRef.current = sidebarLayout.mode;
  }, [sidebarLayout.mode, sidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen || !sidebarUsesOverlay) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setSidebarOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [sidebarOpen, sidebarUsesOverlay]);

  useLayoutEffect(() => {
    const element = navCenterRef.current;
    if (!element) return;
    const measure = () => setNavCenterWidth(Math.max(0, element.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure, { passive: true });
    return () => window.removeEventListener('resize', measure);
  }, []);

  useLayoutEffect(() => {
    if (!contextMenu || !contextMenuRef.current) return;
    const rect = contextMenuRef.current.getBoundingClientRect();
    const position = placeReaderContextMenu(
      { x: contextMenu.x, y: contextMenu.y },
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight },
    );
    if (Math.abs(position.left - contextMenu.x) > 0.5 || Math.abs(position.top - contextMenu.y) > 0.5) {
      setContextMenu((current) => current ? { ...current, x: position.left, y: position.top } : current);
    }
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) return;
    const frame = window.requestAnimationFrame(() => firstContextMenuItemRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu || !commentaryMenuExpanded || !focusCommentaryMenuItemRef.current || commentaryMenuStatus === 'loading') return;
    const frame = window.requestAnimationFrame(() => {
      commentaryMenuFirstItemRef.current?.focus();
      focusCommentaryMenuItemRef.current = false;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [contextMenu, commentaryMenuExpanded, commentaryMenuStatus, commentaryMenuItems]);

  useEffect(() => {
    if (!contextMenu || !referenceMenuExpanded || !focusReferenceMenuItemRef.current || commentaryMenuStatus === 'loading') return;
    const frame = window.requestAnimationFrame(() => {
      referenceMenuFirstItemRef.current?.focus();
      focusReferenceMenuItemRef.current = false;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [contextMenu, referenceMenuExpanded, commentaryMenuStatus, referenceMenuItems]);

  useEffect(() => {
    commentaryMenuRequestRef.current += 1;
    setContextMenu(null);
    setCommentaryMenuExpanded(false);
    setReferenceMenuExpanded(false);
    setCommentaryMenuStatus('idle');
    setCommentaryMenuItems([]);
    setReferenceMenuItems([]);
    setNoteDraft(null);
    setNoteText('');
    setBookSearchAutoRun(false);
  }, [tab.bookId]);

  useEffect(() => () => {
    if (touchTimerRef.current !== null) window.clearTimeout(touchTimerRef.current);
  }, []);
  const pending = useRef<null | { type: 'jump'; line: number } | { type: 'prepend'; h: number; t: number }>(null);
  const busyDown = useRef(false);
  const busyUp = useRef(false);
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const totalRef = useRef(total);
  totalRef.current = total;
  const reachedEndRef = useRef(false);
  const topReachedRef = useRef(false);

  const saveLayoutPreference = useCallback((patch: { commentaryPanelWidth?: number; navigationPanelWidth?: number; commentaryOpen?: boolean }) => {
    if (settings.perBookSettingsEnabled) {
      const all = settings.perBookLayoutSettings || {};
      const key = String(tab.bookId);
      updateSettings({ perBookLayoutSettings: { ...all, [key]: { ...(all[key] || {}), ...patch } } });
    } else {
      const { commentaryOpen: open, ...sizes } = patch;
      updateSettings({ ...sizes, ...(open !== undefined ? { commentaryOpenByDefault: open } : {}) });
    }
  }, [settings.perBookSettingsEnabled, settings.perBookLayoutSettings, tab.bookId, updateSettings]);

  useEffect(() => {
    const own = settings.perBookSettingsEnabled ? settings.perBookLayoutSettings?.[String(tab.bookId)] : undefined;
    setCommentWidth(own?.commentaryPanelWidth ?? settings.commentaryPanelWidth ?? 19);
    setSidebarWidth(own?.navigationPanelWidth ?? settings.navigationPanelWidth ?? 16);
    setCommentOpen(own?.commentaryOpen ?? settings.commentaryOpenByDefault ?? settings.commentaryViewMode !== 'inline');
  }, [tab.bookId, settings.perBookSettingsEnabled, settings.perBookLayoutSettings, settings.commentaryPanelWidth, settings.navigationPanelWidth, settings.commentaryOpenByDefault, settings.commentaryViewMode]);

  const book = library?.byId.get(String(tab.bookId));
  const blocked = isExcludedBook(book || { id: tab.bookId, title: tab.title, categoryPath: tab.category || '' });
  // Unknown IDs from direct links must wait for the catalogue to resolve source metadata.
  // If the catalogue cannot be loaded, fail closed rather than accidentally exposing an
  // ID whose source cannot be verified.
  const waitingForCatalogue = !book && !blocked && (libraryLoading || !library);

  const [toc, setToc] = useState<TocEntry[] | null>(null);
  const [tocError, setTocError] = useState('');
  useEffect(() => {
    let cancelled = false;
    setToc(null);
    setTocError('');
    if (blocked) {
      setTocError(EXCLUDED_BOOK_NOTICE);
      return () => { cancelled = true; };
    }
    if (waitingForCatalogue) return () => { cancelled = true; };
    api
      .toc(tab.bookId)
      .then((t) => !cancelled && setToc(t))
      .catch((e) => !cancelled && setTocError(e.message));
    return () => {
      cancelled = true;
    };
  }, [tab.bookId, book, blocked, waitingForCatalogue]);
  const headIdx = useMemo(() => new Set((toc || []).map((t) => t.index)), [toc]);

  const title = book?.title || tab.title;
  const category = book?.categoryPath || tab.category || '';
  const isTanakh = category.startsWith('תנ"ך') || category.startsWith("תנ'ך");
  const dafMasechta = masechtaForName(title);
  const isBavli = !!dafMasechta && /תלמוד|גמרא|בבלי/u.test(`${title} ${category}`);


  // fill in the real title once the library is loaded (deep links open before it is)
  useEffect(() => {
    if (book && (book.title !== tab.title || (book.categoryPath && book.categoryPath !== tab.category))) {
      updateTab(tab.id, { title: book.title, category: book.categoryPath });
    }
  }, [book, tab.id, tab.title, tab.category, updateTab]);

  const opts: TextOpts = useMemo(() => {
    const nikud = settings.nikudPolicy === 'none' ? false : settings.nikudPolicy === 'tanakh_only' ? isTanakh && settings.showNikud : settings.showNikud;
    // טעמי המקרא: "כמו הניקוד" (ברירת המחדל) — נגלים עם הניקוד; אחרת בנפרד
    const teamim = settings.teamimFollowNikud !== false ? nikud : settings.showTeamim !== false;
    return { nikud, teamim, punctuation: settings.showPunctuation, holyName: effectiveHolyName(settings) };
  }, [settings.nikudPolicy, settings.showNikud, settings.teamimFollowNikud, settings.showTeamim, settings.showPunctuation, settings.holyNameReplacement, settings.holyNamesShown, isTanakh]);
  const optsKey = JSON.stringify(opts);

  // מקור השורה לחישוב הקישור המדויק — אותו מקור ששכבת ההדגשה המדויקת משתמשת בו.
  const getSanitizedLineHtml = useCallback((lineNumber: number): string | undefined => {
    const line = lines.find((item) => item.lineIndex === lineNumber);
    if (!line) return undefined;
    return sanitize(decorateReaderLineWithBookNoteLinks(line.content, line.lineIndex - 1, line.notes ?? []));
  }, [lines]);
  const exactCaptureContext = useMemo(
    () => ({ getSanitizedLineHtml, opts }),
    [getSanitizedLineHtml, optsKey], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // ---- initial / jump load ----
  const target = tab.jump?.line ?? tab.line;
  const jumpN = tab.jump?.n ?? 0;
  useEffect(() => {
    let cancelled = false;
    setAnchorLinks([]);
    setReady(false);
    setLoading(true);
    setError('');
    busyDown.current = false;
    busyUp.current = false;
    reachedEndRef.current = false;
    topReachedRef.current = false;
    setEndReached(false);
    if (blocked) {
      setLines([]);
      setTotal(0);
      setError(EXCLUDED_BOOK_NOTICE);
      setLoading(false);
      return () => { cancelled = true; };
    }
    if (waitingForCatalogue) {
      if (!libraryLoading && !library) {
        setLines([]);
        setTotal(0);
        setError('לא ניתן לאמת את מקור הספר כי הקטלוג לא נטען. רענן את האתר ונסה שוב.');
        setLoading(false);
      } else {
        setLoading(true);
      }
      return () => { cancelled = true; };
    }
    const { start, end } = getInitialReaderRange(target);
    api
      .content(tab.bookId, start, end)
      .then((r) => {
        if (cancelled) return;
        setTotal(r.totalLines);
        if (r.totalLines) totalRef.current = r.totalLines;
        const safeTarget = r.totalLines > 0 ? Math.min(target, r.totalLines) : target;
        pending.current = { type: 'jump', line: safeTarget };
        setLines(r.lines);
        void api.anchors(tab.bookId, start, end)
          .then((response) => {
            if (!cancelled) setAnchorLinks((current) => mergeReaderAnchorLinks(current, response.anchors ?? []));
          })
          .catch(() => {});
        if (tab.jump || tab.highlight?.selectLine) setSelected(safeTarget);
        if (tab.highlight?.selectLine) {
          setCommentLine(safeTarget);
          setCommentOpen(true);
        }
        const last = r.lines[r.lines.length - 1]?.lineIndex ?? 0;
        if ((r.totalLines > 0 && last >= r.totalLines) || (!r.totalLines && r.lines.length < end - start + 1)) {
          reachedEndRef.current = true;
          setEndReached(true);
        }
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.bookId, jumpN, tab.highlight?.selectLine, library, libraryLoading, blocked, waitingForCatalogue]);

  useEffect(() => {
    if (activeTabId !== tab.id || loading) return;
    if (ready || error || lines.length === 0) onInitialContentReady?.();
  }, [activeTabId, tab.id, loading, ready, error, lines.length, onInitialContentReady]);

  useLayoutEffect(() => {
    const sc = scRef.current;
    const p = pending.current;
    if (!sc || !p) return;
    if (p.type === 'jump') {
      const el = sc.querySelector<HTMLElement>(`[data-line="${p.line}"]`);
      sc.scrollTop = el ? Math.max(0, sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 12) : 0;
      pending.current = null;
      setReady(true);
      currentLineRef.current = p.line;
      setTopLine(p.line);
      setCommentLine(p.line);
    } else {
      sc.scrollTop = p.t + (sc.scrollHeight - p.h);
      pending.current = null;
    }
  }, [lines]);

  const downErrors = useRef(0);
  const loadDown = useCallback(async () => {
    if (busyDown.current || reachedEndRef.current) return;
    const cur = linesRef.current;
    const last = cur[cur.length - 1];
    if (!last) return;
    if (totalRef.current > 0 && last.lineIndex >= totalRef.current) {
      reachedEndRef.current = true;
      setEndReached(true);
      return;
    }
    busyDown.current = true;
    try {
      const from = last.lineIndex + 1;
      // never request beyond the known total – the server may ignore the range
      // and return the same lines again, which used to cause an endless loop
      const effectiveTo = totalRef.current > 0 ? Math.min(last.lineIndex + CHUNK, totalRef.current) : last.lineIndex + CHUNK;
      if (totalRef.current > 0 && from > totalRef.current) {
        reachedEndRef.current = true;
        setEndReached(true);
        return;
      }
      const r = await api.content(tab.bookId, from, effectiveTo);
      void api.anchors(tab.bookId, from, effectiveTo)
        .then((response) => {
          if (anchorBookIdRef.current === String(tab.bookId)) {
            setAnchorLinks((current) => mergeReaderAnchorLinks(current, response.anchors ?? []));
          }
        })
        .catch(() => {});
      if (r.totalLines) {
        setTotal(r.totalLines);
        totalRef.current = r.totalLines;
      }
      const incoming = r.lines || [];
      if (incoming.length === 0) {
        reachedEndRef.current = true;
        setEndReached(true);
        setTotal(last.lineIndex);
        totalRef.current = last.lineIndex;
        return;
      }
      // progress check: if the server returned no lines beyond what we have,
      // it is ignoring the range – stop instead of polling forever
      const fresh = incoming.filter((l) => l.lineIndex > last.lineIndex);
      if (fresh.length === 0) {
        reachedEndRef.current = true;
        setEndReached(true);
        setTotal(last.lineIndex);
        totalRef.current = last.lineIndex;
        return;
      }
      downErrors.current = 0;
      setLines((p) => {
        const lastIdx = p[p.length - 1]?.lineIndex ?? 0;
        return [...p, ...fresh.filter((l) => l.lineIndex > lastIdx)];
      });
      const lastGot = fresh[fresh.length - 1].lineIndex;
      const knownTotal = r.totalLines || totalRef.current;
      const isEnd = knownTotal > 0 ? lastGot >= knownTotal : incoming.length < effectiveTo - from + 1;
      if (isEnd) {
        reachedEndRef.current = true;
        setEndReached(true);
        if (!knownTotal) {
          setTotal(lastGot);
          totalRef.current = lastGot;
        }
      }
    } catch {
      // transient network error: allow a retry, but stop after repeated failures
      // so a persistently failing range can't spin forever
      downErrors.current += 1;
      if (downErrors.current >= 3) {
        reachedEndRef.current = true;
        setEndReached(true);
      }
    } finally {
      busyDown.current = false;
    }
  }, [tab.bookId]);

  const loadUp = useCallback(async () => {
    if (busyUp.current || topReachedRef.current) return;
    const cur = linesRef.current;
    const first = cur[0];
    if (!first || first.lineIndex <= 1) return;
    busyUp.current = true;
    try {
      const start = Math.max(1, first.lineIndex - CHUNK);
      const r = await api.content(tab.bookId, start, first.lineIndex - 1);
      void api.anchors(tab.bookId, start, first.lineIndex - 1)
        .then((response) => {
          if (anchorBookIdRef.current === String(tab.bookId)) {
            setAnchorLinks((current) => mergeReaderAnchorLinks(current, response.anchors ?? []));
          }
        })
        .catch(() => {});
      const sc = scRef.current;
      const incoming = r.lines || [];
      const fresh = incoming.filter((l) => l.lineIndex < first.lineIndex);
      if (fresh.length === 0) {
        // server ignored the range – stop polling upward
        topReachedRef.current = true;
        return;
      }
      if (sc && fresh.length) {
        pending.current = { type: 'prepend', h: sc.scrollHeight, t: sc.scrollTop };
        setLines((p) => {
          const firstIdx = p[0]?.lineIndex ?? Infinity;
          return [...fresh.filter((l) => l.lineIndex < firstIdx), ...p];
        });
      }
    } catch {
      /* ignore – a failed upward fetch simply retries on next intersection */
    } finally {
      busyUp.current = false;
    }
  }, [tab.bookId]);

  useEffect(() => {
    const sc = scRef.current;
    if (!ready || !sc || endReached) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          if (e.target === botSentinel.current) loadDown();
          if (e.target === topSentinel.current) loadUp();
        }
      },
      { root: sc, rootMargin: PRELOAD_MARGIN },
    );
    if (topSentinel.current) io.observe(topSentinel.current);
    if (botSentinel.current) io.observe(botSentinel.current);
    return () => io.disconnect();
  }, [ready, lines, loadDown, loadUp, endReached]);

  // if the viewport isn't filled yet (short lines), keep loading
  useEffect(() => {
    const sc = scRef.current;
    if (!ready || !sc || endReached) return;
    if (sc.scrollHeight <= sc.clientHeight + 200) loadDown();
  }, [ready, lines, loadDown, endReached]);

  // ---- scroll tracking ----
  const rafRef = useRef(0);
  const onScroll = () => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const sc = scRef.current;
      if (!sc || !ready) return;
      const top = sc.getBoundingClientRect().top;
      const nodes = sc.querySelectorAll<HTMLElement>('[data-line]');
      // binary search for the first visible line
      let lo = 0;
      let hi = nodes.length - 1;
      let found = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (nodes[mid].getBoundingClientRect().bottom > top + 6) {
          found = mid;
          hi = mid - 1;
        } else lo = mid + 1;
      }
      if (found >= 0) {
        const nextLine = Number(nodes[found].dataset.line);
        currentLineRef.current = nextLine;
        setTopLine(nextLine);
      }
    });
  };

  // persist position (debounced)
  const curRef = useRef({ topLine, lines });
  curRef.current = { topLine, lines };
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => {
      updateTab(tab.id, { line: topLine });
      const l = curRef.current.lines.find((x) => x.lineIndex === topLine);
      saveHistory({ bookId: tab.bookId, bookTitle: title, category, lastPosition: topLine, lastSection: l?.heRef || '' });
    }, 2500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topLine, ready]);

  // commentary line follows selection / top line (debounced)
  const wanted = selected ?? topLine;
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => setCommentLine(wanted), 350);
    return () => window.clearTimeout(t);
  }, [wanted, ready]);

  const goTo = useCallback(
    (line: number, hlText?: string) => {
      const navigationHistory = recordReaderNavigation(
        navigationHistoryRef.current,
        currentLineRef.current,
        line,
      );
      navigationHistoryRef.current = navigationHistory;
      currentLineRef.current = line;
      updateTab(tab.id, {
        line,
        jump: { line, n: Date.now() },
        navigationHistory,
        ...(hlText !== undefined ? { highlight: { text: hlText } } : {}),
      });
      if (hlText === undefined && window.innerWidth < 900) setSidebarOpen(false);
    },
    [tab.id, updateTab],
  );

  const navigateHistory = useCallback((direction: 'back' | 'forward') => {
    const result = travelReaderNavigation(
      navigationHistoryRef.current,
      currentLineRef.current,
      direction,
    );
    if (!result) return;
    navigationHistoryRef.current = result.history;
    currentLineRef.current = result.line;
    setSelected(null);
    updateTab(tab.id, {
      line: result.line,
      jump: { line: result.line, n: Date.now() },
      navigationHistory: result.history,
    });
    if (window.innerWidth < 900) setSidebarOpen(false);
  }, [tab.id, updateTab]);

  const openBookSearch = (query = '', autoRun = false) => {
    setBookSearchQuery(query);
    setBookSearchAutoRun(autoRun);
    setSidebarOpen(true);
    setSidebarTab('search');
    setSearchSeed((seed) => seed + 1);
  };

  const openCommentaryForLine = (line: number) => {
    setSelected(line);
    setCommentLine(line);
    if (!commentOpen) {
      setCommentOpen(true);
      saveLayoutPreference({ commentaryOpen: true });
    }
  };

  const openLocalTzuratHaDaf = () => {
    if (!dafMasechta) return;
    // Resolve the daf/amud closest to the reader's current position.
    let ref = parseDafRef(lines.find((l) => l.lineIndex === topLine)?.heRef || '');
    if (toc) {
      let best: TocEntry | undefined;
      for (const entry of toc) {
        if (entry.index <= topLine && /^דף\s/u.test(entry.title) && (!best || entry.index >= best.index)) best = entry;
      }
      const fromToc = best && parseDafRef(best.title);
      if (fromToc) ref = fromToc;
    }
    const daf = ref?.daf ?? 2;
    const amud = ref?.amud ?? 'a';
    openTzuratHaDaf({ id: tab.bookId, title, categoryPath: category }, daf, amud, 'reuse');
  };

  const onSelect = useCallback((i: number) => {
    const sel = window.getSelection();
    if (sel && sel.toString().length > 0) return;
    setSelected((s) => (s === i ? null : i));
  }, []);

  // ---- selection menu (copy text / link to line / link to text) ----
  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const root = scRef.current;
        const sel = window.getSelection();
        if (!root || !sel || sel.isCollapsed || sel.rangeCount === 0) {
          setSelMenu(null);
          return;
        }
        const range = sel.getRangeAt(0);
        if (!root.contains(range.commonAncestorContainer)) {
          setSelMenu(null);
          return;
        }
        const text = sel.toString().trim();
        const startEl = range.startContainer.nodeType === 1 ? (range.startContainer as Element) : range.startContainer.parentElement;
        const lineNode = startEl?.closest<HTMLElement>('[data-line]');
        const rect = range.getBoundingClientRect();
        if (!text || !lineNode || (rect.width === 0 && rect.height === 0)) {
          setSelMenu(null);
          return;
        }
        // word offsets inside the line
        const before = document.createRange();
        before.selectNodeContents(lineNode);
        before.setEnd(range.startContainer, range.startOffset);
        const prefix = before.toString();
        const prefTrim = prefix.trim();
        let from = prefTrim ? prefTrim.split(/\s+/).length : 0;
        if (prefTrim && !/\s$/.test(prefix)) from -= 1; // selection starts mid-word
        const count = text.split(/\s+/).filter(Boolean).length;
        const to = from + Math.max(1, count) - 1;
        const left = Math.min(window.innerWidth - 190, Math.max(190, rect.left + rect.width / 2));
        const top = rect.top > 70 ? rect.top - 52 : Math.min(window.innerHeight - 54, rect.bottom + 8);
        setSelMenu({ text, line: Number(lineNode.dataset.line), from, to, left, top });
      });
    };
    document.addEventListener('selectionchange', update);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('selectionchange', update);
    };
  }, []);

  const copy = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(msg);
      setSelMenu(null);
      setContextMenu(null);
    } catch {
      setContextMenu(null);
      toast('לא ניתן להעתיק ללוח');
    }
  };

  const copyTextAsLink = async (selection: Pick<SelMenu, 'text' | 'line' | 'from' | 'to'>) => {
    const href = buildDeepLink({ book: String(tab.bookId), title, line: selection.line, from: selection.from, to: selection.to, text: selection.text });
    const html = `<a href="${escapeHtml(href)}" style="color:#1769e0;text-decoration:underline">${escapeHtml(selection.text)}</a>`;
    const plain = `${selection.text}\n${href}`;
    try {
      if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([plain], { type: 'text/plain' }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(plain);
      }
      toast('הטקסט הועתק כקישור');
      setSelMenu(null);
      setContextMenu(null);
    } catch {
      try {
        await navigator.clipboard.writeText(plain);
        toast('הטקסט הועתק כקישור');
        setSelMenu(null);
        setContextMenu(null);
      } catch {
        setContextMenu(null);
        toast('לא ניתן להעתיק ללוח');
      }
    }
  };

  const copySelectionAsLink = async () => {
    if (!selMenu) return;
    await copyTextAsLink(selMenu);
  };

  const curLine = lines.find((l) => l.lineIndex === topLine);
  const refLabel = curLine?.heRef || '';
  const toolbarTitle = useMemo(
    () => formatReaderToolbarTitle(title, refLabel, book?.author),
    [title, refLabel, book?.author],
  );
  const contextMenuLine = contextMenu
    ? lines.find((line) => line.lineIndex === contextMenu.line)
    : undefined;
  // מילון ראשי תיבות — לפי המקור: הטקסט המסומן קודם, ובלי בחירה המילה שתחת לנקודת הלחיצה.
  const acronymLookupText = contextMenu
    ? (contextMenu.text.trim() || contextMenu.word.trim())
    : '';
  const acronymEntries = contextMenu && isLikelyAcronym(acronymLookupText)
    ? findAcronymMatches(acronymLookupText)
    : [];
  const dictionaryLookupQuery = contextMenu
    ? getReaderDictionaryLookupQuery(contextMenu.text, contextMenu.word)
    : '';
  const directLinkMenuItems = contextMenu
    ? getReaderDirectLinkMenuItems({
        line: contextMenu.line,
        sectionWordCount: stripTags(contextMenuLine?.content || '')
          .trim()
          .split(/\s+/u)
          .filter(Boolean).length,
        selection: contextMenu.text.trim()
          ? {
              text: contextMenu.text,
              line: contextMenu.selectionLine,
              from: contextMenu.from,
              to: contextMenu.to,
              exact: contextMenu.exact,
            }
          : null,
      })
    : [];
  // פריט «מעבר למקור» — המקור הישיר של השורה (SOURCE יוצא), ומקורות נוספים
  // לקבוצת המקורות בתת-התפריט «קישורים» בלי כפילות של היעד הישיר.
  const sourceMenuDirectItem = contextMenu
    ? selectReaderDirectSourceItem(sourceMenuItems)
    : null;
  const visibleSourceItems = contextMenu
    ? visibleSourceMenuItems(sourceMenuItems, sourceMenuDirectItem?.key)
    : [];
  // הפריט הראשון שאפשר לפתוח — בקבוצת המקורות, אחר כך ההפניות המעוגנות ואז השאר — מקבל את הפוקוס בפתיחת תת-התפריט.
  const firstAvailableReferenceKey = [...visibleSourceItems, ...anchoredReferenceItems, ...referenceMenuItems].find((item) => {
    const book = resolveReferenceBook(item);
    return !libraryLoading && Boolean(book) && !isExcludedBook(book);
  })?.key;

  // פריט יחיד בתת-התפריט «קישורים» — מקביל ל-buildLinkContextMenuEntry במקור.
  // משמש בין השאר את קבוצת ההפניות המעוגנות ואת קבוצת השאר כאחד.
  const renderLinksSubmenuItem = (item: (typeof referenceMenuItems)[number]) => {
    const targetBook = resolveReferenceBook(item);
    const unavailableReason = libraryLoading
      ? 'טוען את פרטי הספרייה'
      : !targetBook
        ? 'לא ניתן לפתוח: שם הספר אינו ייחודי בקטלוג או שהספר אינו זמין'
        : isExcludedBook(targetBook)
          ? EXCLUDED_BOOK_NOTICE
          : '';
    const referenceLabel = item.reference || ('שורה ' + item.line);
    // עוגן הציטוט בצד המקושר: פריט עם טווח תקין פותח את היעד עם הדגשת הקטע המצוטט
    // ובחירת השורה — בדיוק כמו פתיחת קישור העוגן ה-inline (openReaderAnchor).
    // פריט בלי עוגן שומר על ההתנהגות הקודמת במלואה (פתיחה בלי הדגשה).
    const referenceHighlight = item.linkedAnchor
      ? {
          line: item.line,
          selectLine: true,
          linkedAnchor: { line: item.line, start: item.linkedAnchor.start, end: item.linkedAnchor.end },
        }
      : undefined;
    const openReference = () => {
      if (!targetBook || unavailableReason) return;
      setContextMenu(null);
      setCommentaryMenuExpanded(false);
      setReferenceMenuExpanded(false);
      openBookInNewTab(targetBook, item.line, referenceHighlight);
    };
    const openReferenceInBackground = () => {
      if (!targetBook || unavailableReason) return;
      setContextMenu(null);
      setCommentaryMenuExpanded(false);
      setReferenceMenuExpanded(false);
      openBookInBackground(targetBook, item.line, referenceHighlight);
    };
    return (
      <ReaderLinkPreview
        key={item.key}
        title={item.title}
        subtitle={item.categoryLabel}
        reference={referenceLabel}
        preview={targetBook && !isExcludedBook(targetBook) ? item.preview : ''}
        onOpen={openReference}
        onOpenInBackground={openReferenceInBackground}
      >
        <button
          ref={item.key === firstAvailableReferenceKey ? referenceMenuFirstItemRef : undefined}
          type="button"
          role="menuitem"
          disabled={Boolean(unavailableReason)}
          title={unavailableReason || item.preview || item.title}
          aria-label={item.title + ', ' + item.categoryLabel + ', ' + referenceLabel}
          className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || !event.shiftKey) return;
            event.preventDefault();
            openReferenceInBackground();
          }}
          onClick={openReference}
        >
          <Link2 size={18} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block truncate">{item.title}</span>
            <span className="block text-xs text-on-variant">
              {item.categoryLabel} · {referenceLabel}
            </span>
            {item.preview && (
              <span className="mt-0.5 block line-clamp-2 text-xs text-on-variant">
                {item.preview}
              </span>
            )}
          </span>
        </button>
      </ReaderLinkPreview>
    );
  };

  const addMarkAt = (lineIndex: number) => {
    const line = lines.find((item) => item.lineIndex === lineIndex);
    void addBookmark({
      bookId: tab.bookId,
      bookTitle: title,
      lineIndex,
      textSnippet: stripTags(line?.content || '').slice(0, 120),
      heRef: line?.heRef || '',
      category,
    });
  };

  const addMark = () => addMarkAt(selected ?? topLine);

  const openReaderLink = async (href: string, inBackground = false) => {
    if (parseReaderAnchorHref(href)) {
      openReaderAnchor(href, inBackground);
      return;
    }
    const plan = planReaderLinkOpen(href, library ? library.books : null);

    if (plan.status === 'unsupported' || plan.status === 'ambiguous' || plan.status === 'missing' || plan.status === 'excluded') {
      if (plan.message) toast(plan.message);
      return;
    }

    if (plan.status === 'library-unavailable') {
      toast(libraryLoading ? 'הספרייה עדיין נטענת, נסה שוב בעוד רגע' : 'הספרייה אינה זמינה');
      return;
    }

    if (plan.status === 'external') {
      if (/^mailto:/iu.test(plan.href)) {
        window.location.assign(plan.href);
        return;
      }
      const opened = window.open(plan.href, '_blank', 'noopener,noreferrer');
      if (!opened) toast('הדפדפן חסם את פתיחת הקישור');
      return;
    }

    if (plan.status === 'anchor') {
      if (inBackground) return;
      const root = scRef.current;
      // A single fragment can be an HTML id/name (for example a footnote).
      // Multiple raw # segments are a TOC path, not one literal DOM id.
      const anchorId = plan.target.headings.length === 1 ? plan.target.headings[0] : '';
      const anchor = root && anchorId
        ? Array.from(root.querySelectorAll<HTMLElement>('[id], [name]')).find((element) =>
            readerAnchorMatches(element.getAttribute('id'), element.getAttribute('name'), anchorId),
          )
        : undefined;
      if (anchor) {
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        anchor.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        return;
      }
      const targetLine = findReaderLinkTocLine(toc ?? [], plan.target.headings);
      if (targetLine !== undefined) {
        goTo(targetLine);
        return;
      }
      toast('היעד הפנימי לא נמצא בספר');
      return;
    }

    let targetLine = plan.line;
    if (plan.target.kind === 'book' && plan.target.headings.length > 0) {
      try {
        const targetToc = await api.toc(plan.book.id);
        const headingLine = findReaderLinkTocLine(targetToc, plan.target.headings);
        if (headingLine === undefined) {
          toast('לא נמצאה הכותרת המבוקשת; הספר ייפתח בתחילתו');
        } else {
          targetLine = headingLine;
        }
      } catch {
        toast('לא ניתן לטעון את תוכן העניינים; הספר ייפתח בתחילתו');
      }
    }

    const bookRef = {
      id: plan.book.id,
      title: plan.book.title,
      categoryPath: plan.book.categoryPath,
    };
    const linkHighlight = plan.target.kind === 'book-id' &&
      (plan.target.highlightText || plan.target.wholeLine || plan.target.selectLine || plan.target.graphemeRange)
      ? {
          line: targetLine,
          ...(plan.target.highlightText ? { text: plan.target.highlightText } : {}),
          ...(plan.target.wholeLine ? { wholeLine: true } : {}),
          ...(plan.target.selectLine ? { selectLine: true } : {}),
          ...(plan.target.graphemeRange ? { graphemeRange: plan.target.graphemeRange } : {}),
        }
      : undefined;
    if (inBackground) openBookInBackground(bookRef, targetLine, linkHighlight, { insertAdjacent: true });
    else openBookInNewTab(bookRef, targetLine, linkHighlight, { textOnly: true, insertAdjacent: true });
  };


  const openReaderAnchor = (href: string, inBackground = false) => {
    const resolved = resolveReaderAnchorLink(href, anchorLinks);
    if (!resolved) {
      toast('קישור העוגן אינו זמין עוד');
      return;
    }
    if (!library) {
      toast(libraryLoading ? 'הספרייה עדיין נטענת, נסה שוב בעוד רגע' : 'הספרייה אינה זמינה');
      return;
    }
    const targetBook = resolveReaderAnchorBook(resolved.link, library.books);
    if (!targetBook || isExcludedBook(targetBook)) {
      toast(targetBook ? EXCLUDED_BOOK_NOTICE : 'הספר המקושר אינו זמין בקטלוג');
      return;
    }
    const targetLine = resolved.link.targetLine;
    // עוגן הציטוט בצד המקושר (link_anchor בצד היעד): כשהמסד סיפק טווח תקין,
    // השורה הנפתחת תדגיש את הקטע המצוטט המדויק ולא רק תיבחר; בלי טווח —
    // התנהגות הקודמת (selectLine) נשמרת במלואה.
    const linkedAnchor = buildLinkedAnchorHighlight(resolved.link, targetLine);
    const linkHighlight = {
      line: targetLine,
      selectLine: true,
      ...(linkedAnchor ? { linkedAnchor } : {}),
    };
    if (inBackground) openBookInBackground(targetBook, targetLine, linkHighlight, { insertAdjacent: true });
    else openBookInNewTab(targetBook, targetLine, linkHighlight, { textOnly: true, insertAdjacent: true });
  };

  const handleReaderPointerDownCapture = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    readerPointerTypeRef.current = anchor && event.currentTarget.contains(anchor)
      ? { type: event.pointerType, anchor }
      : null;
  };

  const handleReaderPointerOver = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isReaderInlinePreviewHoverPointer(event.pointerType)) return;
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    if (event.relatedTarget instanceof Node && anchor.contains(event.relatedTarget)) return;
    const href = anchor.getAttribute('href');
    if (!href || !showInlineLinkPreview(anchor, href)) scheduleInlineLinkPreviewHide();
  };

  const handleReaderPointerOut = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isReaderInlinePreviewHoverPointer(event.pointerType)) return;
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    if (event.relatedTarget instanceof Node && anchor.contains(event.relatedTarget)) return;
    scheduleInlineLinkPreviewHide();
  };

  const handleReaderFocusCapture = (event: React.FocusEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    const href = anchor?.getAttribute('href');
    if (anchor && href) showInlineLinkPreview(anchor, href, true);
  };

  const handleReaderBlurCapture = () => scheduleInlineLinkPreviewHide();

  const handleReaderLinkClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    const href = anchor.getAttribute('href');
    if (!href) return;

    const pointerType = readerPointerTypeRef.current?.anchor === anchor
      ? readerPointerTypeRef.current.type
      : null;
    readerPointerTypeRef.current = null;

    const noteTarget = parseReaderPersonalNoteHref(href);
    if (noteTarget) {
      event.stopPropagation();
      event.preventDefault();
      closeInlineLinkPreview();
      const matchingNotes = selectReaderPersonalNotesForPreview(
        personalNotesByLine.get(noteTarget.line) ?? [],
        noteTarget,
      );
      if (!matchingNotes.length) {
        toast('ההערה האישית כבר אינה זמינה');
        return;
      }
      openNotePreview({
        line: noteTarget.line,
        ids: matchingNotes.map((note) => note.id),
        x: event.clientX,
        y: event.clientY,
      });
      return;
    }

    if (parseReaderNoteMarkerHref(href) || parseReaderBookNoteHref(href)) {
      event.stopPropagation();
      event.preventDefault();
      showInlineLinkPreview(anchor, href, true);
      return;
    }

    const anchorTarget = parseReaderAnchorHref(href);
    if (anchorTarget) {
      event.stopPropagation();
      event.preventDefault();
      if (pointerType === 'touch' && !anchorTarget.range) {
        if (!showInlineLinkPreview(anchor, href, true)) toast('הקישור אינו זמין');
        return;
      }
      closeInlineLinkPreview();
      openReaderAnchor(href);
      return;
    }

    const linkTarget = parseReaderLinkTarget(href);
    if (!linkTarget) return;
    event.stopPropagation();
    if (linkTarget.kind === 'external') return;

    event.preventDefault();
    if (pointerType === 'touch' && linkTarget.kind === 'inline-book') {
      if (!showInlineLinkPreview(anchor, href, true)) void openReaderLink(href);
      return;
    }

    closeInlineLinkPreview();
    void openReaderLink(href);
  };

  const handleReaderLinkAuxClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 1) return;
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    const href = anchor.getAttribute('href');
    if (!href) return;

    if (parseReaderAnchorHref(href)) {
      event.preventDefault();
      event.stopPropagation();
      closeInlineLinkPreview();
      openReaderAnchor(href, true);
      return;
    }

    if (parseReaderNoteMarkerHref(href) || parseReaderBookNoteHref(href)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (parseReaderPersonalNoteHref(href)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    const linkTarget = parseReaderLinkTarget(href);
    if (!readerLinkCanOpenInBackground(linkTarget)) return;
    event.preventDefault();
    event.stopPropagation();
    closeInlineLinkPreview();
    void openReaderLink(href, true);
  };

  const openReaderContextMenuAt = (
    x: number,
    y: number,
    lineNode: HTMLElement,
    selectionOverride?: ReturnType<typeof getReaderSelectionForContextMenu> | null,
    linkUrl?: string,
  ) => {
    const clickedLine = Number(lineNode.dataset.line);
    if (!Number.isInteger(clickedLine) || clickedLine < 1) return;
    const selection = selectionOverride === undefined
      ? (scRef.current ? getReaderSelectionForContextMenu(scRef.current, lineNode, undefined, exactCaptureContext) : null)
      : selectionOverride;
    commentaryMenuRequestRef.current += 1;
    setCommentaryMenuExpanded(false);
    setReferenceMenuExpanded(false);
    setCommentaryMenuStatus('idle');
    setCommentaryMenuItems([]);
    setReferenceMenuItems([]);
    setSourceMenuItems([]);
    focusCommentaryMenuItemRef.current = false;
    focusReferenceMenuItemRef.current = false;
    setSelMenu(null);
    setAcronymMenuExpanded(false);
    // טעינה מקדימה עם פתיחת התפריט — מקביל ל-prefetchParagraphCommentators במקור;
    // מהירוב הטעינה ממריץ גם את הטעינה של תתי-התפריטים וגם את הופעת השורה
    // «מעבר למקור» בלי לחכות לפתיחת תת-תפריט.
    void loadReaderCommentaryLinks(clickedLine);
    const hasSelectionText = Boolean(selection?.text?.trim());
    setContextMenu({
      x,
      y,
      line: clickedLine,
      selectionLine: selection?.line ?? clickedLine,
      text: selection?.text ?? '',
      from: selection?.from ?? 0,
      to: selection?.to ?? 0,
      selectionSingleLine: selection?.sameLine ?? false,
      exact: selection?.exact ?? null,
      ...(linkUrl ? { linkUrl } : {}),
      word: hasSelectionText ? '' : getReaderWordAtPoint(x, y),
    });
  };

  const handleReaderMouseDownCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 2) {
      selectionSnapshotRef.current = null;
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    const lineNode = target?.closest<HTMLElement>('[data-line]');
    const root = scRef.current;
    const selection = window.getSelection();
    if (!lineNode || !root || !selection || selection.isCollapsed || selection.rangeCount === 0) {
      selectionSnapshotRef.current = null;
      return;
    }

    const range = selection.getRangeAt(0);
    const pointerIsInsideSelection = isPointInsideReaderSelection(
      range,
      lineNode,
      event.clientX,
      event.clientY,
    );
    selectionSnapshotRef.current = pointerIsInsideSelection
      ? getReaderSelectionForContextMenu(root, lineNode, range, exactCaptureContext)
      : null;
  };

  const handleReaderContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const lineNode = target?.closest<HTMLElement>('[data-line]');
    if (!lineNode) return;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    const linkUrl = anchor && lineNode.contains(anchor) ? anchor.getAttribute('href') || undefined : undefined;
    event.preventDefault();
    const selectionSnapshot = selectionSnapshotRef.current;
    clearReaderTouchTimer();
    openReaderContextMenuAt(event.clientX, event.clientY, lineNode, selectionSnapshot, linkUrl);
  };

  const handleReaderKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isReaderContextMenuShortcut(event.key, event.shiftKey)) return;
    event.preventDefault();
    const selection = window.getSelection();
    const startElement = selection && !selection.isCollapsed && selection.rangeCount > 0
      ? (selection.getRangeAt(0).startContainer.nodeType === 1
        ? selection.getRangeAt(0).startContainer as Element
        : selection.getRangeAt(0).startContainer.parentElement)
      : null;
    const eventTarget = event.target instanceof Element ? event.target : null;
    const eventLine = Number(eventTarget?.closest<HTMLElement>('[data-line]')?.dataset.line);
    const selectionLine = Number(startElement?.closest<HTMLElement>('[data-line]')?.dataset.line);
    const lineIndex = Number.isInteger(eventLine) && eventLine > 0
      ? eventLine
      : Number.isInteger(selectionLine) && selectionLine > 0
        ? selectionLine
        : selected ?? topLine;
    const lineNode = scRef.current?.querySelector<HTMLElement>('[data-line="' + lineIndex + '"]');
    if (!lineNode) return;
    const activeLink = eventTarget?.closest<HTMLAnchorElement>('a[href]');
    const linkUrl = activeLink && lineNode.contains(activeLink) ? activeLink.getAttribute('href') || undefined : undefined;
    const rect = lineNode.getBoundingClientRect();
    openReaderContextMenuAt(rect.left + Math.min(rect.width / 2, 180), rect.bottom, lineNode, undefined, linkUrl);
  };

  const clearReaderTouchTimer = () => {
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    touchStartRef.current = null;
    selectionSnapshotRef.current = null;
  };

  const handleReaderTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    const target = event.target instanceof Element ? event.target : null;
    const lineNode = target?.closest<HTMLElement>('[data-line]');
    const line = Number(lineNode?.dataset.line);
    if (!touch || event.touches.length !== 1 || !lineNode || !Number.isInteger(line) || line < 1) return;
    clearReaderTouchTimer();
    const touchAnchor = target?.closest<HTMLAnchorElement>('a[href]');
    const linkUrl = touchAnchor && lineNode.contains(touchAnchor) ? touchAnchor.getAttribute('href') || undefined : undefined;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, line, ...(linkUrl ? { linkUrl } : {}) };

    const root = scRef.current;
    const selection = window.getSelection();
    if (root && selection && !selection.isCollapsed && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      if (isPointInsideReaderSelection(range, lineNode, touch.clientX, touch.clientY)) {
        selectionSnapshotRef.current = getReaderSelectionForContextMenu(root, lineNode, range, exactCaptureContext);
      }
    }

    touchTimerRef.current = window.setTimeout(() => {
      const point = touchStartRef.current;
      const selectionSnapshot = selectionSnapshotRef.current;
      touchTimerRef.current = null;
      selectionSnapshotRef.current = null;
      if (!point) return;
      const node = scRef.current?.querySelector<HTMLElement>('[data-line="' + point.line + '"]');
      if (node) openReaderContextMenuAt(point.x, point.y, node, selectionSnapshot, point.linkUrl);
    }, 560);
  };

  const handleReaderTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
    const point = touchStartRef.current;
    const touch = event.touches[0];
    if (!point || !touch) return;
    if (Math.hypot(touch.clientX - point.x, touch.clientY - point.y) > 12) {
      clearReaderTouchTimer();
    }
  };

  const loadReaderCommentaryLinks = async (line: number) => {
    const requestId = ++commentaryMenuRequestRef.current;
    setCommentaryMenuStatus('loading');
    setCommentaryMenuItems([]);
    setCommentaryMenuGroups([]);
    setReferenceMenuItems([]);
    setAnchoredReferenceItems([]);
    setSourceMenuItems([]);
    try {
      const response = await api.links(tab.bookId, line);
      if (requestId !== commentaryMenuRequestRef.current) return;
      setCommentaryMenuItems(groupReaderCommentaryLinks(response.links ?? []));
      setCommentaryMenuGroups(paragraphCommentatorGroups(response.links ?? []));
      // קבוצות התפריט לפי groupParagraphLinks במקור: מקורות, הפניות מעוגנות
      // (LINKER עם עוגן בשורה המוצגת) ושאר הקישורים. SOURCE שיעדו מחוץ
      // למשפחת הבסיס המוצהרת (declaredBase=false) עובר לקבוצת השאר, כמו במקור;
      // בלי נתוני provenance (undefined) הוא נשאר בקבוצת המקורות כקודם.
      const referenceParts = partitionReaderReferenceLinks(response.references ?? []);
      const sourceParts = partitionReaderSourceLinks(response.sources ?? []);
      setAnchoredReferenceItems(groupReaderReferenceLinks(referenceParts.anchored));
      setReferenceMenuItems(groupReaderReferenceLinks([...referenceParts.others, ...sourceParts.undeclared]));
      setSourceMenuItems(groupReaderReferenceLinks(sourceParts.declared));
      setCommentaryMenuStatus('loaded');
    } catch {
      if (requestId !== commentaryMenuRequestRef.current) return;
      setCommentaryMenuStatus('error');
    }
  };

  // רשימת ההסתרה של הספר הנוכחי + החלת גלוי/מוסתר מתוך תפריט ההקשר:
  // כתיבה להגדרות (commentaryFiltersByBook) — הפאנל הפתוח מסתנכרן אליהן באופן שוטף.
  const bookFilterPrefs = settings.commentaryFiltersByBook ?? {};
  const readerFilterKey = String(tab.bookId);
  const readerHiddenCommentators = bookFilterPrefs[readerFilterKey]?.hidden ?? [];
  const applyReaderCommentatorsVisibility = useCallback(
    (names: readonly string[], visible: boolean) => {
      updateSettings({
        commentaryFiltersByBook: {
          ...settings.commentaryFiltersByBook,
          [readerFilterKey]: {
            category: settings.commentaryFiltersByBook?.[readerFilterKey]?.category ?? '',
            hidden: setCommentatorsVisibility(readerHiddenCommentators, names, visible),
          },
        },
      });
    },
    [settings.commentaryFiltersByBook, readerFilterKey, readerHiddenCommentators, updateSettings],
  );
  // איפוס אות חלונית הסינון כשהפאנל נסגר, כדי שפתיחה רגילה לא תפתח אותה שוב.
  useEffect(() => {
    if (!commentOpen) setCommentatorsFilterSignal(0);
  }, [commentOpen]);
  // החזקת התוכן 320ms אחרי הסגירה — אנימציית ההחלקה החוצה נראית עד הסוף.
  useEffect(() => {
    if (commentOpen) {
      setCommentaryRendered(true);
      return;
    }
    const t = window.setTimeout(() => setCommentaryRendered(false), 320);
    return () => window.clearTimeout(t);
  }, [commentOpen]);

  const toggleReaderCommentaryMenu = () => {
    if (!contextMenu) return;
    if (commentaryMenuExpanded) {
      setCommentaryMenuExpanded(false);
      return;
    }
    setReferenceMenuExpanded(false);
    setCommentaryMenuExpanded(true);
    if (commentaryMenuStatus === 'idle' || commentaryMenuStatus === 'error') {
      void loadReaderCommentaryLinks(contextMenu.line);
    }
  };

  const closeReaderCommentaryMenu = () => {
    setCommentaryMenuExpanded(false);
    window.requestAnimationFrame(() => commentaryMenuTriggerRef.current?.focus());
  };

  const toggleReaderReferenceMenu = () => {
    if (!contextMenu) return;
    if (referenceMenuExpanded) {
      setReferenceMenuExpanded(false);
      return;
    }
    setCommentaryMenuExpanded(false);
    setReferenceMenuExpanded(true);
    if (commentaryMenuStatus === 'idle' || commentaryMenuStatus === 'error') {
      void loadReaderCommentaryLinks(contextMenu.line);
    }
  };

  const closeReaderReferenceMenu = () => {
    setReferenceMenuExpanded(false);
    window.requestAnimationFrame(() => referenceMenuTriggerRef.current?.focus());
  };

  const toggleReaderAcronymMenu = () => {
    setCommentaryMenuExpanded(false);
    setReferenceMenuExpanded(false);
    setAcronymMenuExpanded((current) => !current);
  };

  const closeReaderAcronymMenu = () => {
    setAcronymMenuExpanded(false);
    window.requestAnimationFrame(() => acronymMenuTriggerRef.current?.focus());
  };

  const closeReaderContextMenu = () => {
    commentaryMenuRequestRef.current += 1;
    setCommentaryMenuExpanded(false);
    setReferenceMenuExpanded(false);
    setAcronymMenuExpanded(false);
    setCommentaryMenuStatus('idle');
    setCommentaryMenuItems([]);
    setReferenceMenuItems([]);
    setContextMenu(null);
    window.requestAnimationFrame(() => scRef.current?.focus({ preventScroll: true }));
  };

  const handleContextMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (acronymMenuExpanded) {
        closeReaderAcronymMenu();
        return;
      }
      if (commentaryMenuExpanded) {
        closeReaderCommentaryMenu();
        return;
      }
      if (referenceMenuExpanded) {
        closeReaderReferenceMenu();
        return;
      }
      closeReaderContextMenu();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = Array.from(contextMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled), [role="menuitemcheckbox"]:not(:disabled)') || []);
    if (!items.length) return;
    event.preventDefault();
    const activeIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? items.length - 1
        : event.key === 'ArrowDown'
          ? (activeIndex + 1 + items.length) % items.length
          : (activeIndex <= 0 ? items.length - 1 : activeIndex - 1);
    items[nextIndex].focus();
  };

  const saveContextNote = () => {
    if (!noteDraft) return;
    const text = noteText.trim();
    if (!text) {
      toast('יש להזין תוכן להערה');
      return;
    }
    saveNote({
      bookId: tab.bookId,
      line: noteDraft.line - 1,
      heRef: noteDraft.heRef,
      text,
      ...(noteDraft.anchorFrom !== undefined && noteDraft.anchorTo !== undefined
        ? { anchorFrom: noteDraft.anchorFrom, anchorTo: noteDraft.anchorTo, anchorText: noteDraft.selectedText }
        : {}),
    });
    setNoteDraft(null);
    setNoteText('');
    toast('ההערה נשמרה');
  };

  const onCopy = (e: React.ClipboardEvent) => {
    if (settings.copyIncludeHeader !== 'always') return;
    const text = window.getSelection()?.toString();
    if (!text) return;
    const header =
      settings.copyHeaderFormat === 'title_only' ? title : settings.copyHeaderFormat === 'full_path' ? `${category}/${title}${refLabel ? ' ' + refLabel : ''}` : `${title}${refLabel ? ', ' + refLabel : ''}`;
    e.clipboardData.setData('text/plain', `${text}\n\n(${header})`);
    e.preventDefault();
  };

  // resizable divider
  const dragging = useRef(false);
  const [dividerDragging, setDividerDragging] = useState(false);
  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = true;
    setDividerDragging(true);
    const move = (ev: MouseEvent) => {
      if (!dragging.current || !bodyRef.current) return;
      const r = bodyRef.current.getBoundingClientRect();
      // SidePaneSpecs.splitView: minPaneWidth 280, minMainContentWidth 200,
      // maxPaneFraction 0.75 מהרוחב הפנוי, dragLeavesForMain 300
      const min = Math.max(16, 280 / r.width * 100);
      const mainMin = Math.max(16, 200 / r.width * 100);
      const free = 100 - (sidebarOpen ? sidebarWidthRef.current : 0);
      const max = Math.max(min, Math.min(free * 0.75, free - 300 / r.width * 100));
      setCommentWidth(Math.max(min, Math.min(max, (ev.clientX - r.left) / r.width * 100)));
    };
    const up = () => {
      dragging.current = false;
      setDividerDragging(false);
      saveLayoutPreference({ commentaryPanelWidth: commentWidthRef.current });
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const startSidebarDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = true;
    const move = (ev: MouseEvent) => {
      if (!dragging.current || !bodyRef.current) return;
      const r = bodyRef.current.getBoundingClientRect();
      const maxPaneWidth = Math.min(600, r.width - 22 - 520);
      if (maxPaneWidth < 200) return;
      const paneWidth = Math.max(200, Math.min(maxPaneWidth, r.right - ev.clientX - 22));
      setSidebarWidth(paneWidth / r.width * 100);
    };
    const up = () => {
      dragging.current = false;
      saveLayoutPreference({ navigationPanelWidth: sidebarWidthRef.current });
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const toggleCommentary = useCallback(() => {
    const next = !commentOpen;
    setCommentOpen(next);
    saveLayoutPreference({ commentaryOpen: next });
  }, [commentOpen, saveLayoutPreference]);

  const toggleNavigation = useCallback(() => {
    setSidebarOpen((open) => !open);
  }, []);

  useEffect(() => {
    if (screen !== 'reading' || activeTabId !== tab.id) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const root = readerRootRef.current;
      if (!root || !(event.target instanceof Node) || !root.contains(event.target)) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="menu"], [role="dialog"]')) return;
      const action = getReaderPaneShortcutAction(event, settings.readerPaneShortcuts);
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      if (action === 'toggle-commentary') toggleCommentary();
      else toggleNavigation();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [screen, activeTabId, tab.id, toggleCommentary, toggleNavigation, settings.readerPaneShortcuts]);

  const inline = settings.continuousReadingMode;
  const hl = tab.highlight;
  const matchSet = useMemo(() => new Set(hl?.matches ?? []), [hl?.matches]);
  const matchPos = useMemo(() => {
    const m = hl?.matches;
    if (!m?.length) return -1;
    const cur = selected ?? topLine;
    const exact = m.indexOf(cur);
    return exact >= 0 ? exact : -1;
  }, [hl?.matches, selected, topLine]);

  const gotoMatch = (dir: 1 | -1) => {
    const m = hl?.matches;
    if (!m?.length) return;
    const cur = selected ?? topLine;
    let next: number;
    if (dir === 1) next = m.find((x) => x > cur) ?? m[0];
    else next = [...m].reverse().find((x) => x < cur) ?? m[m.length - 1];
    setSelected(next);
    goTo(next);
  };
  const processed = useMemo(
    () =>
      lines.map((l) => {
        const linkedNotesHtml = decorateReaderLineWithBookNoteLinks(l.content, l.lineIndex - 1, l.notes ?? []);
        let html = processHtml(linkedNotesHtml, opts);
        // קישור native עם טווח grapheme מדויק: ההיסטים הם בטקסט המקור, לכן הם מתורגמים
        // אל טקסט התצוגה (ניקוד/טעמים/פיסוק/שמות קודש) לפי חוזה TextHighlightRange של המקור,
        // והמקטע המדויק נעטף ב-mark. במיפוי שנכשל — חוזרת הדגשת הטקסט הקיימת.
        const graphemeRange = hl?.graphemeRange;
        const linkedAnchor = hl?.linkedAnchor;
        const zeroLine = l.lineIndex - 1;
        let preciseGrapheme = false;
        if (
          graphemeRange &&
          hl?.from === undefined &&
          zeroLine >= graphemeRange.startLine &&
          zeroLine <= graphemeRange.endLine
        ) {
          const sanitized = sanitize(linkedNotesHtml);
          const slice = resolveLineGraphemeSlice(graphemeRange, zeroLine, lineGraphemeCount(sanitized));
          const mapped = slice ? mapGraphemeOffsetsToDisplay(sanitized, slice.start, slice.end, opts) : null;
          if (mapped) {
            html = highlightGraphemeRangeInHtml(html, mapped.start, mapped.end);
            preciseGrapheme = true;
          }
        } else if (
          linkedAnchor &&
          hl?.from === undefined &&
          linkedAnchor.line === l.lineIndex
        ) {
          // עוגן הציטוט בצד המקושר (הפניה מעוגנת): האופסטים הם תווים-גלויים
          // על השורה הגולמית (מוסכמת link_anchor של המקור), מתורגמים למקטעי
          // grapheme של טקסט המקור ואז אל טקסט התצוגה — בדיוק כמו קישור native.
          // בהמרה שנכשלת (טווח פגום/מעבר לשורה) חוזרת הדגשת selectLine בלבד.
          const sanitized = sanitize(linkedNotesHtml);
          const graphemes = visibleRangeToGraphemeRange(sanitized, linkedAnchor.start, linkedAnchor.end);
          const mapped = graphemes ? mapGraphemeOffsetsToDisplay(sanitized, graphemes.start, graphemes.end, opts) : null;
          if (mapped) {
            html = highlightGraphemeRangeInHtml(html, mapped.start, mapped.end);
            preciseGrapheme = true;
          }
        }
        if (!preciseGrapheme) {
          if (hl?.from !== undefined && hl.line === l.lineIndex) html = highlightWords(html, hl.from, hl.to ?? hl.from);
          else if (hl?.text && (hl.line === undefined || hl.line === l.lineIndex)) html = highlight(html, hl.text);
        }
        html = decorateReaderLineWithAnchors(
          html,
          l.lineIndex - 1,
          anchorLinksByLine.get(l.lineIndex) ?? [],
          l.notes ?? [],
        );
        return decorateReaderLineWithPersonalNotes(
          html,
          l.lineIndex - 1,
          personalNotesByLine.get(l.lineIndex - 1) ?? [],
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, optsKey, hl?.text, hl?.line, hl?.from, hl?.to, hl?.graphemeRange, hl?.linkedAnchor, personalNotesByLine, anchorLinksByLine],
  );

  const atStart = lines[0]?.lineIndex <= 1;
  const atEnd = endReached || (lines.length > 0 && total > 0 && lines[lines.length - 1].lineIndex >= total);
  const readerNavigation = normalizeReaderNavigationHistory(tab.navigationHistory);
  const backLine = readerNavigation.back[readerNavigation.back.length - 1];
  const forwardLine = readerNavigation.forward[readerNavigation.forward.length - 1];
  const navigationLabel = (line: number) =>
    lines.find((item) => item.lineIndex === line)?.heRef || `שורה ${line}`;
  const navLayout = useMemo(
    () => resolveReaderNavLayout(navCenterWidth, isCompact, isMobile),
    [navCenterWidth, isCompact, isMobile],
  );
  const navButtonSizeClass = isMobile ? 'h-12 w-12' : navLayout.compactButtons ? 'h-9 w-9' : 'h-10 w-10';
  const toolbarMetrics = useMemo(() => resolveReaderToolbarMetrics(isCompact, isMobile), [isCompact, isMobile]);
  const toolbarButtonSizeClass = isMobile ? 'h-12 w-12' : isCompact ? 'h-9 w-9' : 'h-10 w-10';

  // תצוגת מפרשים: בצד או מתחת לטקסט (AppPopupMenuButton של מסך הספר)
  const [viewMode, setViewMode] = useState<'side' | 'below'>(() => (window.innerWidth >= 900 ? 'side' : 'below'));
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [nikudMenuOpen, setNikudMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [infoBook, setInfoBook] = useState<BookItem | null>(null);
  const closeMenus = () => {
    setViewMenuOpen(false);
    setNikudMenuOpen(false);
    setMoreMenuOpen(false);
  };
  const openCommentaryInView = (mode: 'side' | 'below') => {
    setViewMode(mode);
    if (!commentOpen) {
      setCommentOpen(true);
      saveLayoutPreference({ commentaryOpen: true });
    }
    closeMenus();
  };

  // ייצוא הספר (reader_export_actions בתוכנה): הורדת כל הטקסט כקובץ
  const exportBookAsText = useCallback(async () => {
    try {
      const data = await api.bookContent(tab.bookId);
      const body = (data.lines || []).map((l) => stripTags(l.content)).join('\n');
      const blob = new Blob([`${title}\n\n${body}\n`], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title}.txt`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('הספר הורד כקובץ טקסט');
    } catch {
      toast('ייצוא הספר נכשל');
    }
  }, [tab.bookId, title, toast]);

  // ניווט פרקים/קטעים סביב הכותרת (ReaderNavCenter: הדף/פרק הקודם-הבא, הקטע הקודם-הבא)
  const flatToc = useMemo(() => (toc ? [...toc].sort((a, b) => a.index - b.index) : []), [toc]);
  const navToToc = useCallback(
    (dir: 1 | -1) => {
      const cur = selected ?? topLine;
      const entry =
        dir === 1
          ? flatToc.find((e) => e.index > cur)
          : [...flatToc].reverse().find((e) => e.index < cur);
      if (entry) goTo(entry.index);
      else if (dir === -1) goTo(1);
      else if (totalRef.current) goTo(totalRef.current);
    },
    [flatToc, selected, topLine, goTo],
  );
  const navToLine = useCallback(
    (dir: 1 | -1) => {
      const cur = selected ?? topLine;
      const target = cur + dir;
      if (target < 1 || (totalRef.current && target > totalRef.current)) return;
      goTo(target);
    },
    [selected, topLine, goTo],
  );

  const resetBookSettings = () => {
    const rest = { ...(settings.perBookLayoutSettings || {}) };
    delete rest[String(tab.bookId)];
    updateSettings({ perBookLayoutSettings: rest });
    setMoreMenuOpen(false);
    toast('הגדרות הספר אופסו');
  };

  const holyNameOptions = ["ה'", 'יהוה', 'יקוק', 'אדוני'];
  const cycleHolyName = () => {
    const idx = holyNameOptions.indexOf(settings.holyNameReplacement || "ה'");
    const next = holyNameOptions[(idx + 1) % holyNameOptions.length];
    updateSettings({ holyNameReplacement: next });
  };

  return (
    <div ref={readerRootRef} className="flex h-full min-h-0 flex-col bg-surface">
      {/* toolbar — שחזור AppTopBar של מסך הספר (text_book_screen._buildReaderAppBar) */}
      <div
        aria-label="סרגל פעולות הספר"
        className={`flex min-w-0 shrink-0 items-center border-b border-outline-variant bg-surface px-2 ${isCompact ? 'gap-1' : 'gap-2'}`}
        style={{ height: toolbarMetrics.height, paddingTop: toolbarMetrics.verticalPadding, paddingBottom: toolbarMetrics.verticalPadding }}
      >
        {/* פתיחה (צד ימין): הצג/הסתר ניווט + חזרה למיקום הקודם (ReaderBackButton) */}
        <IconBtn className={toolbarButtonSizeClass} title={sidebarOpen ? 'הסתר ניווט' : 'הצג ניווט'} onClick={() => setSidebarOpen((o) => !o)}>
          {sidebarOpen ? <PanelRightClose size={20} /> : <PanelRightOpen size={20} />}
        </IconBtn>
        <Otip
          type="button"
          disabled={backLine === undefined}
          onClick={() => navigateHistory('back')}
          label={backLine === undefined ? 'חזרה למיקום הקודם' : `חזרה אל ${navigationLabel(backLine)}`}
          aria-label={backLine === undefined ? 'חזרה למיקום הקודם' : `חזרה אל ${navigationLabel(backLine)}`}
          className={`flex ${toolbarButtonSizeClass} shrink-0 items-center justify-center rounded-lg transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-35 ${backLine === undefined ? '' : 'text-on-variant hover:bg-surface-3'}`}
        >
          <ArrowLeft size={18} />
        </Otip>

        {/* ארבעת חיצי הניווט מוצגים יחד או עוברים יחד לתפריט הפעולות. */}
        <div ref={navCenterRef} className="flex min-w-0 flex-1 items-center justify-center gap-0">
          {navLayout.arrowsInBar && (
            <>
              <div className="shrink-0 px-0.5">
                <IconBtn className={navButtonSizeClass} title="הדף/פרק הקודם" onClick={() => navToToc(-1)}>
                  <ChevronsLeft size={18} />
                </IconBtn>
              </div>
              <div className="shrink-0 px-0.5">
                <IconBtn className={navButtonSizeClass} title="הקטע הקודם" onClick={() => navToLine(-1)}>
                  <ChevronLeft size={18} />
                </IconBtn>
              </div>
            </>
          )}
          <div
            title={toolbarTitle.tooltip}
            aria-label={toolbarTitle.tooltip}
            className={`flex min-w-0 flex-col justify-center text-center ${navLayout.arrowsInBar ? 'mx-1' : ''}`}
            style={{ height: 36, width: navLayout.titleWidth, maxWidth: 340, flex: '0 1 auto' }}
          >
            <div className={`truncate font-medium leading-tight ${isCompact ? 'text-[13px]' : 'text-[15px]'}`}>
              {toolbarTitle.primary}
            </div>
            {toolbarTitle.secondary && (
              <div className={`truncate leading-tight text-on-variant ${isCompact ? 'text-[10px]' : 'text-xs'}`}>
                {toolbarTitle.secondary}
              </div>
            )}
          </div>
          {navLayout.arrowsInBar && (
            <>
              <div className="shrink-0 px-0.5">
                <IconBtn className={navButtonSizeClass} title="הקטע הבא" onClick={() => navToLine(1)}>
                  <ChevronRight size={18} />
                </IconBtn>
              </div>
              <div className="shrink-0 px-0.5">
                <IconBtn className={navButtonSizeClass} title="הדף/פרק הבא" onClick={() => navToToc(1)}>
                  <ChevronsRight size={18} />
                </IconBtn>
              </div>
            </>
          )}
        </div>

        {hl?.matches && hl.matches.length > 0 && (
          <div className="hidden items-center gap-0.5 rounded-lg bg-sec-container px-1.5 py-0.5 text-xs text-on-sec-container sm:flex" title="תוצאות החיפוש בספר זה">
            <Otip onClick={() => gotoMatch(-1)} className="rounded-lg p-1 hover:bg-surface-3/40" aria-label="תוצאה קודמת">
              <ChevronUp size={14} />
            </Otip>
            <span className="tabular-nums">
              {matchPos >= 0 ? matchPos + 1 : '–'}/{hl.matches.length}
            </span>
            <button onClick={() => gotoMatch(1)} className="rounded-lg p-1 hover:bg-surface-3/40" aria-label="תוצאה הבאה">
              <ChevronDown size={14} />
            </button>
          </div>
        )}
        {hl && (
          <Otip onClick={() => updateTab(tab.id, { highlight: undefined })} className="hidden items-center gap-1 rounded-lg bg-primary/15 px-2.5 py-1 text-xs sm:flex" label="נקה הדגשה">
            <X size={12} /> הדגשה
          </Otip>
        )}

        {/* פעולות (צד שמאל), בסדר מימין לשמאל כמו ResponsiveActionBar */}
        {forwardLine !== undefined && (
          <Otip
            type="button"
            onClick={() => navigateHistory('forward')}
            label={`מעבר קדימה אל ${navigationLabel(forwardLine)}`}
            aria-label={`מעבר קדימה אל ${navigationLabel(forwardLine)}`}
            className={`flex ${toolbarButtonSizeClass} shrink-0 items-center justify-center rounded-lg text-on-variant transition-colors hover:bg-surface-3`}
          >
            <ArrowRight size={18} />
          </Otip>
        )}

        {/* תצוגת מפרשים: מתחת / בצד / צורת הדף */}
        <div className="relative shrink-0">
          <IconBtn
            className={toolbarButtonSizeClass}
            title="בחר סוג תצוגת מפרשים"
            active={commentOpen}
            onClick={() => { setMoreMenuOpen(false); setNikudMenuOpen(false); setViewMenuOpen((o) => !o); }}
          >
            {viewMode === 'below' ? <PanelBottom size={20} /> : <PanelRight size={20} />}
          </IconBtn>
          {viewMenuOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setViewMenuOpen(false)} />
              <div className="absolute end-0 top-full z-30 mt-1 w-max min-w-[150px] max-w-[min(340px,calc(100vw-16px))] overflow-hidden rounded-lg border border-outline-variant bg-surface-3 py-2 shadow-[0_3px_8px_rgba(0,0,0,0.16)]">
                <button
                  onClick={() => openCommentaryInView('below')}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <PanelBottom size={18} className="text-on-variant" />
                  <span className="flex-1">מפרשים מתחת</span>
                  {viewMode === 'below' && commentOpen && <Check size={18} className="text-primary" />}
                </button>
                <button
                  onClick={() => openCommentaryInView('side')}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <PanelRight size={18} className="text-on-variant" />
                  <span className="flex-1">מפרשים בצד</span>
                  {viewMode === 'side' && commentOpen && <Check size={18} className="text-primary" />}
                </button>
                {isBavli && (
                  <button
                    onClick={() => { setViewMenuOpen(false); openLocalTzuratHaDaf(); }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                  >
                    <BookOpen size={18} className="text-on-variant" />
                    <span className="flex-1">צורת הדף</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* תצוגת הטקסט: לחיצה מחליפה ניקוד, החץ פותח את כל הפרופיל (TextBookDisplayBarButton) */}
        <div className="relative flex shrink-0 items-center">
          <IconBtn
            className={toolbarButtonSizeClass}
            title={settings.showNikud ? 'הסתר ניקוד' : 'הצג ניקוד'}
            active={settings.showNikud}
            onClick={() => { setNikudMenuOpen(false); updateSettings({ showNikud: !settings.showNikud }); }}
          >
            <span className="text-[19px] font-bold leading-none" style={{ fontFamily: fontStack(settings.fontFamily) }}>
              {settings.showNikud ? 'אֶ' : 'א'}
            </span>
          </IconBtn>
          <Otip
            type="button"
            label="הצגת הטקסט"
            aria-label="הצגת הטקסט"
            onClick={() => { setViewMenuOpen(false); setMoreMenuOpen(false); setNikudMenuOpen((o) => !o); }}
            className="-ms-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-on-variant hover:bg-surface-3"
          >
            <ChevronDown size={13} />
          </Otip>
          {nikudMenuOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setNikudMenuOpen(false)} />
              <div className="absolute end-0 top-full z-30 mt-1 w-64 overflow-hidden rounded-lg border border-outline-variant bg-surface-3 py-1 shadow-[0_3px_8px_rgba(0,0,0,0.16)]">
                <button
                  onClick={() => updateSettings({ showNikud: settings.showNikud === false })}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <span className="flex-1">הצגת ניקוד</span>
                  {settings.showNikud !== false && <Check size={18} className="text-primary" />}
                </button>
                <button
                  onClick={() => updateSettings({ showTeamim: settings.showTeamim === false })}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <span className="flex-1">הצגת טעמי המקרא</span>
                  {settings.showTeamim !== false && <Check size={18} className="text-primary" />}
                </button>
                <button
                  onClick={() => updateSettings({ showPunctuation: settings.showPunctuation === false })}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <span className="flex-1">הצגת סימני פיסוק</span>
                  {settings.showPunctuation !== false && <Check size={18} className="text-primary" />}
                </button>
                <button
                  onClick={cycleHolyName}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <span className="flex-1">שם הוי״ה</span>
                  <span className="text-xs text-on-variant">{settings.holyNameReplacement || "ה'"}</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* מצב קריאה רציף — רק לספרי תנ״ך ותלמוד */}
        {(isTanakh || isBavli) && (
          <IconBtn
            className={toolbarButtonSizeClass}
            title={inline ? 'מצב קריאה: רציף' : 'מצב קריאה: שורות בודדות'}
            active={inline}
            onClick={() => updateSettings({ continuousReadingMode: !inline })}
          >
            <AlignJustify size={20} />
          </IconBtn>
        )}

        <IconBtn className={toolbarButtonSizeClass} title="חיפוש" onClick={() => { closeMenus(); openBookSearch(''); }}>
          <Search size={20} />
        </IconBtn>
        <IconBtn className={toolbarButtonSizeClass} title="הגדל את גודל הטקסט" onClick={() => updateSettings({ fontSize: Math.min(50, settings.fontSize + 3) })}>
          <ZoomIn size={19} />
        </IconBtn>
        <IconBtn className={toolbarButtonSizeClass} title="הקטן את גודל הטקסט" onClick={() => updateSettings({ fontSize: Math.max(15, settings.fontSize - 3) })}>
          <ZoomOut size={19} />
        </IconBtn>

        {/* פעולות נוספות (overflow) */}
        <div className="relative shrink-0">
          <IconBtn className={toolbarButtonSizeClass} title="פעולות נוספות" onClick={() => { setViewMenuOpen(false); setNikudMenuOpen(false); setMoreMenuOpen((o) => !o); }}>
            <MoreHorizontal size={20} />
          </IconBtn>
          {moreMenuOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setMoreMenuOpen(false)} />
              <div className="menu-panel absolute end-0 top-full z-30 mt-1 w-max min-w-[150px] max-w-[min(340px,calc(100vw-16px))] overflow-hidden rounded-lg border border-outline-variant bg-surface-3 py-2 shadow-[0_3px_8px_rgba(0,0,0,0.16)]">
                {!navLayout.arrowsInBar && (
                  <>
                    <button type="button" role="menuitem" onClick={() => { setMoreMenuOpen(false); navToToc(-1); }} className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3">
                      <ChevronsLeft size={18} className="text-on-variant" /> הדף/פרק הקודם
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setMoreMenuOpen(false); navToLine(-1); }} className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3">
                      <ChevronLeft size={18} className="text-on-variant" /> הקטע הקודם
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setMoreMenuOpen(false); navToLine(1); }} className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3">
                      <ChevronRight size={18} className="text-on-variant" /> הקטע הבא
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setMoreMenuOpen(false); navToToc(1); }} className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3">
                      <ChevronsRight size={18} className="text-on-variant" /> הדף/פרק הבא
                    </button>
                    <div className="my-1 border-t border-outline-variant" role="separator" />
                  </>
                )}
                <button
                  onClick={() => { setMoreMenuOpen(false); addMark(); }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <Bookmark size={18} className="text-on-variant" /> סימניות בספר זה
                </button>
                <button
                  onClick={() => { setMoreMenuOpen(false); window.print(); }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <Printer size={18} className="text-on-variant" /> הדפסה
                </button>
                <button
                  onClick={() => { setMoreMenuOpen(false); void exportBookAsText(); }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <Download size={18} className="text-on-variant" /> ייצוא הספר
                </button>
                <button
                  onClick={() => { setMoreMenuOpen(false); goTo(1); }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <ChevronsUp size={18} className="text-on-variant" /> תחילת הספר
                </button>
                <button
                  onClick={() => { setMoreMenuOpen(false); goTo(totalRef.current || 999999); }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <ChevronsDown size={18} className="text-on-variant" /> סוף הספר
                </button>
                <button
                  onClick={() => { setMoreMenuOpen(false); setInfoBook({ id: tab.bookId, title, categoryPath: tab.category || '' }); }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <Info size={18} className="text-on-variant" /> אודות הספר
                </button>
                <button
                  onClick={() => { setMoreMenuOpen(false); updateSettings({ showLineRefs: !settings.showLineRefs }); }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <Hash size={18} className="text-on-variant" />
                  <span className="flex-1">{settings.showLineRefs ? 'הסתר כותרות שורה' : 'הצג כותרות שורה'}</span>
                  {settings.showLineRefs && <Check size={18} className="text-primary" />}
                </button>
                <button
                  onClick={() => { setMoreMenuOpen(false); copy(buildDeepLink({ book: String(tab.bookId), title, line: selected ?? topLine }), 'הקישור לשורה הועתק'); }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                >
                  <Link2 size={18} className="text-on-variant" /> העתק קישור לשורה הנוכחית
                </button>
                {settings.perBookSettingsEnabled && (
                  <button
                    onClick={resetBookSettings}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-3"
                  >
                    <RotateCcw size={18} className="text-on-variant" /> אפס הגדרות ספר זה
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <div ref={bodyRef} className="relative flex min-h-0 flex-1">
        {sidebarOpen && sidebarUsesOverlay && (
          <button
            type="button"
            tabIndex={-1}
            aria-label="סגור ניווט"
            onClick={() => setSidebarOpen(false)}
            className="absolute inset-0 z-20 cursor-default bg-black/30"
          />
        )}
        {sidebarOpen && (
          <>
            <div
              className={sidebarUsesOverlay ? 'absolute z-30 shadow-xl' : 'relative z-0 shrink-0'}
              style={sidebarUsesOverlay
                ? { top: 14, bottom: 10, right: 10, width: sidebarLayout.overlayWidth }
                : { width: sidebarLayout.occupiedWidth, padding: '14px 12px 10px 10px' }}
            >
              <div
                className="h-full overflow-hidden rounded-lg border border-outline-variant bg-surface-1"
                style={{
                  width: sidebarUsesOverlay ? '100%' : sidebarLayout.paneWidth,
                  boxShadow: sidebarUsesOverlay ? '0 10px 28px rgba(0,0,0,0.22)' : undefined,
                }}
              >
                {!blocked && !waitingForCatalogue && <BookSidebar
                  bookId={tab.bookId}
                  bookTitle={title}
                  tab={sidebarTab}
                  setTab={setSidebarTab}
                  currentLine={topLine}
                  onGo={goTo}
                  opts={opts}
                  searchSeed={searchSeed}
                  searchQuery={bookSearchQuery}
                  searchAutoRun={bookSearchAutoRun}
                  toc={toc}
                  tocError={tocError}
                  onClose={() => setSidebarOpen(false)}
                />}
              </div>
            </div>
            {!sidebarUsesOverlay && (
              <div
                onMouseDown={startSidebarDrag}
                className="hidden w-1.5 shrink-0 cursor-col-resize bg-outline-variant/60 transition-colors hover:bg-primary md:block"
                title="גרור לשינוי רוחב הניווט"
              />
            )}
          </>
        )}

        {commentaryRendered && !blocked && !waitingForCatalogue && (
          <>
            <div
              className={
                viewMode === 'below'
                  ? `commentary-pane commentary-pane--below absolute inset-x-0 bottom-0 z-10 border-t border-outline-variant shadow-[0_-4px_16px_rgba(0,0,0,0.15)] ${commentOpen ? '' : 'pointer-events-none'}`
                  : `commentary-pane commentary-pane--side absolute inset-y-0 left-0 z-10 w-[min(360px,88vw)] overflow-hidden shadow-xl md:static md:z-auto md:shrink-0 md:shadow-none ${commentOpen ? 'md:min-w-[280px]' : 'pointer-events-none'}`
              }
              style={
                viewMode === 'below'
                  ? { ['--pane-h' as string]: commentOpen ? '50%' : '0px', ['--pane-o' as string]: commentOpen ? 1 : 0 }
                  : { ['--cw' as string]: `${commentWidth}%`, order: 3, ['--pane-w' as string]: commentOpen ? 'var(--cw)' : '0px', ['--pane-o' as string]: commentOpen ? 1 : 0 }
              }
            >
              <CommentaryPanel bookId={tab.bookId} bookTitle={title} line={commentLine} heRef={lines.find((l) => l.lineIndex === commentLine)?.heRef} opts={opts} filterPaneOpenSignal={commentatorsFilterSignal} onOpenInNewTab={() => openCommentatorsInNewTab({ id: tab.bookId, title, categoryPath: tab.category }, commentLine)} onClosePane={toggleCommentary} />
            </div>
            {/* מפריד MultiSplitView: אזור גרירה 8px, קו 1.5px במרכז (primary בגרירה) */}
            {viewMode === 'side' && (
              <div
                onMouseDown={startDrag}
                className={`hidden w-2 shrink-0 cursor-col-resize items-center justify-center transition-opacity duration-200 md:flex ${commentOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
                style={{ order: 2 }}
                title="גרור לשינוי רוחב המפרשים"
              >
                <div className={`h-full w-[1.5px] transition-colors ${dividerDragging ? 'bg-primary' : 'bg-outline-variant'}`} />
              </div>
            )}
          </>
        )}

        <div className="relative min-w-0 flex-1" style={{ order: 1 }}>
          {/* ידית "הצג מפרשים" בשולי המסך (PanelOpenHandle בתוכנה): רצועה 20×80
              בצד שמאל בעשירית הגובה, מתרחבת ל-48 בריחוף (animPanelOpacity 200ms easeOut),
              חץ לכיוון התוכן, tooltip 'הצג מפרשים' — מופיעה כשהחלונית סגורה */}
          {!commentOpen && !blocked && !waitingForCatalogue && (
            <Otip
              type="button"
              onClick={() => openCommentaryInView(viewMode === 'below' ? 'below' : 'side')}
              onMouseEnter={() => setPanelHandleHover(true)}
              onMouseLeave={() => setPanelHandleHover(false)}
              label="הצג מפרשים"
              aria-label="הצג מפרשים"
              className="panel-open-handle absolute z-10 flex h-20 items-center justify-center rounded-r-[40px] border border-outline-variant/50 bg-surface shadow-[0_2px_8px_rgba(0,0,0,0.2)]"
              style={{ left: 0, top: '10%', width: panelHandleHover ? 48 : 20 }}
            >
              <span className="flex items-center justify-center">
                <ChevronRight size={panelHandleHover ? 24 : 18} className="text-on-surface" />
              </span>
            </Otip>
          )}
          <div
            ref={scRef}
            tabIndex={0}
            aria-label="תוכן הספר"
            onScroll={() => { onScroll(); setContextMenu(null); closeNotePreview(); }}
            onCopy={onCopy}
            onPointerDownCapture={handleReaderPointerDownCapture}
            onPointerOver={handleReaderPointerOver}
            onPointerOut={handleReaderPointerOut}
            onFocusCapture={handleReaderFocusCapture}
            onBlurCapture={handleReaderBlurCapture}
            onMouseDownCapture={handleReaderMouseDownCapture}
            onContextMenu={handleReaderContextMenu}
            onClickCapture={handleReaderLinkClick}
            onAuxClickCapture={handleReaderLinkAuxClick}
            onKeyDown={handleReaderKeyDown}
            onTouchStart={handleReaderTouchStart}
            onTouchMove={handleReaderTouchMove}
            onTouchEnd={clearReaderTouchTimer}
            onTouchCancel={clearReaderTouchTimer}
            className="relative h-full overflow-y-auto px-4 py-4 outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/30 md:px-10"
          >
            {loading && lines.length === 0 && <Spinner label="טוען את הספר..." />}
            {error && (
              <EmptyState icon={<Search size={48} />} title="שגיאה בטעינת הספר" hint={error}>
                <button onClick={() => updateTab(tab.id, { jump: { line: tab.line, n: Date.now() } })} className="rounded-lg bg-primary px-5 py-2 text-sm text-on-primary">
                  נסה שוב
                </button>
              </EmptyState>
            )}
            {!loading && !error && lines.length === 0 && <EmptyState icon={<Search size={48} />} title="אין תוכן להצגה בספר זה" />}
            {lines.length > 0 && (
              <div
                dir="rtl"
                className="book-text mx-auto"
                style={{
                  maxWidth: settings.textMaxWidth === '100%' ? '60rem' : `calc(60rem * ${parseInt(settings.textMaxWidth) / 100})`,
                  fontFamily: fontStack(settings.fontFamily),
                  fontSize: settings.fontSize,
                  lineHeight: settings.lineHeight,
                  opacity: ready ? 1 : 0,
                }}
              >
                {!atStart && <div ref={topSentinel} className="h-px" />}
                {atStart && <div className="h-2" />}
                {lines.map((l, i) => (
                  <LineView
                    key={isBookmarkHighlightLine(hl, l.lineIndex) ? `${l.lineIndex}-${hl?.flashId ?? 0}` : l.lineIndex}
                    line={l}
                    html={processed[i]}
                    selected={selected === l.lineIndex}
                    isMatch={matchSet.has(l.lineIndex)}
                    bookmarkTarget={isBookmarkHighlightLine(hl, l.lineIndex)}
                    inline={inline}
                    isHead={headIdx.has(l.lineIndex) && !l.heRef && l.content.length < 60}
                    showRef={!!settings.showLineRefs}
                    onSelect={onSelect}
                  />
                ))}
                {!atEnd && !endReached && <div ref={botSentinel} className="h-px" />}
                {atEnd || endReached ? (
                  <div className="py-10 text-center text-sm text-on-variant" style={{ fontFamily: 'Heebo' }}>
                    • סוף הספר •
                  </div>
                ) : (
                  <div className="py-6">
                    <div className="spinner mx-auto" />
                  </div>
                )}
              </div>
            )}
          </div>
          {total > 0 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-transparent">
              <div className="ml-auto h-full bg-primary/60" style={{ width: `${Math.min(100, (topLine / total) * 100)}%` }} />
            </div>
          )}
        </div>
      </div>

      {contextMenu && (
        <div
          className="fixed inset-0 z-[110]"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) closeReaderContextMenu();
          }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <div
            ref={contextMenuRef}
            role="menu"
            aria-label="פעולות על טקסט בספר"
            dir="rtl"
            className="fixed z-[111] flex w-max min-w-[150px] max-w-[calc(100vw-16px)] max-h-[calc(100vh-16px)] box-border flex-col overflow-y-auto rounded-lg bg-surface-2 py-2 text-sm text-on-surface shadow-md"
            style={{ left: contextMenu.x, top: contextMenu.y, minWidth: 'min(150px, calc(100vw - 16px))' }}
            onMouseDown={(event) => event.preventDefault()}
            onKeyDown={handleContextMenuKeyDown}
          >
            <ReaderContextIconRow
              firstItemRef={firstContextMenuItemRef}
              hasSelection={Boolean(contextMenu.text.trim())}
              onSearchAllBooks={() => {
                setContextMenu(null);
                openSearch(contextMenu.text || undefined);
              }}
              onCopySelection={() => void copy(contextMenu.text, 'הטקסט הועתק')}
              onAddNote={() => {
                const noteLine = contextMenu.selectionLine;
                const line = lines.find((item) => item.lineIndex === noteLine);
                setNoteDraft({
                  line: noteLine,
                  heRef: line?.heRef || '',
                  selectedText: contextMenu.text,
                  ...(contextMenu.text.trim() && contextMenu.selectionSingleLine
                    ? { anchorFrom: contextMenu.from, anchorTo: contextMenu.to }
                    : {}),
                });
                setNoteText('');
                setContextMenu(null);
              }}
              directLinkItems={directLinkMenuItems}
              onCopyDirectLink={(item) => {
                if (item.id === 'text-mark-exact') {
                  if (!item.exact) return;
                  const nativeUrl = buildNativeTextMarkLink({
                    bookId: String(tab.bookId),
                    text: contextMenu.text,
                    range: item.exact,
                  });
                  if (!nativeUrl) {
                    toast('לא ניתן לבנות קישור מדויק עבור הבחירה');
                    return;
                  }
                  void copy(nativeUrl, 'הקישור המדויק הועתק');
                  return;
                }
                const url = buildDeepLink({
                  book: String(tab.bookId),
                  title,
                  line: item.line,
                  ...(item.from !== undefined && item.to !== undefined
                    ? { from: item.from, to: item.to }
                    : {}),
                });
                const message = item.id === 'section'
                  ? 'הקישור למקטע הועתק'
                  : item.id === 'section-mark'
                    ? 'הקישור עם הדגשת המקטע הועתק'
                    : 'הקישור עם הדגשת הטקסט הועתק';
                void copy(url, message);
              }}
            />
            {contextMenu.linkUrl && (parseReaderLinkTarget(contextMenu.linkUrl) || parseReaderAnchorHref(contextMenu.linkUrl)) && (
              <>
                <div role="separator" className="my-[3.5px] border-t border-outline-variant" />
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                  onClick={() => {
                    const href = contextMenu.linkUrl!;
                    closeReaderContextMenu();
                    void openReaderLink(href);
                  }}
                >
                  <BookOpen size={18} /> פתח קישור
                </button>
                {(parseReaderAnchorHref(contextMenu.linkUrl) || readerLinkCanOpenInBackground(parseReaderLinkTarget(contextMenu.linkUrl))) && (
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                    onClick={() => {
                      const href = contextMenu.linkUrl!;
                      closeReaderContextMenu();
                      void openReaderLink(href, true);
                    }}
                  >
                    <BookOpen size={18} /> פתח קישור בכרטיסייה חדשה
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                  onClick={() => void copy(contextMenu.linkUrl!, 'כתובת הקישור הועתקה')}
                >
                  <Copy size={18} /> העתק כתובת קישור
                </button>
              </>
            )}
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none motion-reduce:transition-none"
              onClick={() => {
                const line = lines.find((item) => item.lineIndex === contextMenu.line);
                void copy(stripTags(line?.content || '').trim(), 'הפסקה הועתקה');
              }}
            >
              <Copy size={18} /> העתק את כל הפסקה
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!contextMenu.text}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => void copyTextAsLink({
                text: contextMenu.text,
                line: contextMenu.selectionLine,
                from: contextMenu.from,
                to: contextMenu.to,
              })}
            >
              <Link2 size={18} /> העתק טקסט כקישור
            </button>

            <ReaderCopyAsMenu
              text={contextMenu.text}
              base={opts}
              replacement={effectiveHolyName(settings) === 'יהוה' ? 'קוק' : effectiveHolyName(settings)}
              onCopy={(value, message) => void copy(value, message)}
            />

            <div role="separator" className="my-[3.5px] border-t border-outline-variant" />


            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
              onClick={() => {
                setContextMenu(null);
                openBookSearch(contextMenu.text, Boolean(contextMenu.text.trim()));
              }}
            >
              <TextSearch size={18} /> חיפוש בספר
            </button>

            <div role="separator" className="my-[3.5px] border-t border-outline-variant" />

            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
              onClick={() => {
                setContextMenu(null);
                addMarkAt(contextMenu.line);
              }}
            >
              <Bookmark size={18} /> הוסף סימניה לקטע זה
            </button>

            {/* מקור: lib/text_book/view/page_shape/simple_text_viewer.dart — פעולת
                «דווח על טעות בספר» בתפריט הטקסט הראשי עבור ספר רשמי. ההקשר נאסף
                ונקפא בעת פתיחת התפריט: ספר המקור, שורת הפסקה ומראה המקום שלה,
                והטקסט המסומן. */}
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
              onClick={() => {
                const reportedLine = lines.find((item) => item.lineIndex === contextMenu.line);
                setBookErrorReportContext({
                  bookTitle: title,
                  line: contextMenu.line,
                  heRef: reportedLine?.heRef || undefined,
                  selectedText: contextMenu.text,
                });
                setContextMenu(null);
              }}
            >
              <AlertCircle size={18} /> דווח על טעות בספר
            </button>

            <button
              ref={commentaryMenuTriggerRef}
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={commentaryMenuExpanded}
              aria-controls={`reader-commentary-context-submenu-${tab.id}`}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
              onKeyDown={(event) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                if (commentaryMenuExpanded) {
                  closeReaderCommentaryMenu();
                  return;
                }
                focusCommentaryMenuItemRef.current = true;
                toggleReaderCommentaryMenu();
              }}
              onClick={toggleReaderCommentaryMenu}
            >
              <MessageSquareText size={18} />
              <span className="flex-1">מפרשים על שורה זו</span>
              <ChevronDown size={14} className={`transition-transform motion-reduce:transition-none ${commentaryMenuExpanded ? 'rotate-180' : ''}`} />
            </button>
            {commentaryMenuExpanded && (
              <div
                id={`reader-commentary-context-submenu-${tab.id}`}
                role="group"
                aria-label="מפרשים על שורה זו"
                dir="rtl"
                className="mr-3 mt-1 flex flex-col border-r border-outline-variant pr-2"
              >
                <button
                  ref={commentaryMenuFirstItemRef}
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                  onClick={() => {
                    setContextMenu(null);
                    openCommentaryForLine(contextMenu.line);
                  }}
                >
                  <PanelRightOpen size={18} /> הצג את חלונית המפרשים
                </button>
                {/* פקדי בחירת מפרשים על השורה — מקביל ל-buildCommentatorsContextMenuChildren במקור.
                    טוגלים פועלים על מודל ההסתרה לכל ספר; התפריט נשאר פתוח כדי לאפשר כמה החלפות. */}
                {commentaryMenuStatus === 'loaded' && commentaryMenuGroups.length > 0 && (() => {
                  const paragraphNames = paragraphCommentatorNames(commentaryMenuGroups);
                  const paragraphAllVisible = allCommentatorsVisible(paragraphNames, readerHiddenCommentators);
                  return (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                        onClick={() => {
                          setContextMenu(null);
                          setCommentatorsFilterSignal((signal) => signal + 1);
                          openCommentaryForLine(contextMenu.line);
                        }}
                      >
                        <Filter size={18} /> בחר מפרשים מרובים
                      </button>
                      <div role="separator" className="my-[3.5px] border-t border-outline-variant" />
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={paragraphAllVisible}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                        onClick={() => applyReaderCommentatorsVisibility(paragraphNames, !paragraphAllVisible)}
                      >
                        <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center">
                          {paragraphAllVisible ? <Check size={16} /> : null}
                        </span>
                        <span className="flex-1">הצג את כל המפרשים על שורה זו</span>
                      </button>
                      {commentaryMenuGroups.map((group) => {
                        const groupVisible = allCommentatorsVisible(group.commentators, readerHiddenCommentators);
                        return (
                          <div key={group.category} role="group" aria-label={`מפרשים לפי ${catLabel(group.category)}`} className="mr-3 flex flex-col border-r border-outline-variant pr-2">
                            <button
                              type="button"
                              role="menuitemcheckbox"
                              aria-checked={groupVisible}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-right text-xs text-on-variant hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                              onClick={() => applyReaderCommentatorsVisibility(group.commentators, !groupVisible)}
                            >
                              <span className="flex h-[16px] w-[16px] shrink-0 items-center justify-center">
                                {groupVisible ? <Check size={14} /> : null}
                              </span>
                              <span className="flex-1">הצג את כל {catLabel(group.category)}</span>
                            </button>
                            {group.commentators.map((name) => {
                              const visible = !readerHiddenCommentators.includes(name);
                              return (
                                <button
                                  key={name}
                                  type="button"
                                  role="menuitemcheckbox"
                                  aria-checked={visible}
                                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                                  onClick={() => applyReaderCommentatorsVisibility([name], !visible)}
                                >
                                  <span className="flex h-[16px] w-[16px] shrink-0 items-center justify-center">
                                    {visible ? <Check size={14} /> : null}
                                  </span>
                                  <span className="min-w-0 flex-1 truncate">{name}</span>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                      <div role="separator" className="my-[3.5px] border-t border-outline-variant" />
                    </>
                  );
                })()}
                {commentaryMenuStatus === 'loading' && (
                  <div role="presentation" aria-live="polite" className="px-3 py-2 text-xs text-on-variant">
                    טוען מפרשים…
                  </div>
                )}
                {commentaryMenuStatus === 'error' && (
                  <>
                    <div role="presentation" aria-live="polite" className="px-3 py-2 text-xs text-error">
                      לא ניתן לטעון את המפרשים לשורה זו
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                      onClick={() => void loadReaderCommentaryLinks(contextMenu.line)}
                    >
                      נסה שוב
                    </button>
                  </>
                )}
                {commentaryMenuStatus === 'loaded' && commentaryMenuItems.length === 0 && (
                  <div role="presentation" className="px-3 py-2 text-xs text-on-variant">
                    אין מפרשים לשורה זו
                  </div>
                )}
                {commentaryMenuStatus === 'loaded' && commentaryMenuItems.map((item) => {
                  const targetBook = resolveReaderMenuTargetBook(library?.books ?? [], item);
                  const unavailableReason = readerMenuTargetUnavailableReason(
                    targetBook,
                    libraryLoading,
                    'לא ניתן לפתוח: שם הספר אינו ייחודי בקטלוג',
                  );
                  return (
                    <button
                      key={item.title}
                      type="button"
                      role="menuitem"
                      disabled={Boolean(unavailableReason)}
                      title={unavailableReason || item.title}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                      onClick={() => {
                        setContextMenu(null);
                        openBookByTitle(item.title, item.line);
                      }}
                      onAuxClick={(event) => {
                        if (event.button !== 1) return;
                        if (!targetBook || unavailableReason) return;
                        event.preventDefault();
                        event.stopPropagation();
                        setContextMenu(null);
                        setCommentaryMenuExpanded(false);
                        openBookInBackground(targetBook, item.line, undefined, { insertAdjacent: true });
                      }}
                    >
                      <BookOpen size={18} />
                      <span className="min-w-0 flex-1 truncate">{item.title}</span>
                      {item.count > 1 && <span className="text-xs text-on-variant">×{item.count}</span>}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              ref={referenceMenuTriggerRef}
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={referenceMenuExpanded}
              aria-controls={'reader-reference-context-submenu-' + tab.id}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
              onKeyDown={(event) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                if (referenceMenuExpanded) {
                  closeReaderReferenceMenu();
                  return;
                }
                focusReferenceMenuItemRef.current = true;
                toggleReaderReferenceMenu();
              }}
              onClick={toggleReaderReferenceMenu}
            >
              <Link2 size={18} />
              <span className="flex-1">קישורים</span>
              <ChevronDown size={14} className={'transition-transform motion-reduce:transition-none ' + (referenceMenuExpanded ? 'rotate-180' : '')} />
            </button>
            {referenceMenuExpanded && (
              <div
                id={'reader-reference-context-submenu-' + tab.id}
                role="group"
                aria-label="קישורים לשורה זו"
                dir="rtl"
                className="mr-3 mt-1 flex flex-col border-r border-outline-variant pr-2"
              >
                {commentaryMenuStatus === 'loading' && (
                  <div role="presentation" aria-live="polite" className="px-3 py-2 text-xs text-on-variant">
                    טוען קישורים…
                  </div>
                )}
                {commentaryMenuStatus === 'error' && (
                  <>
                    <div role="presentation" aria-live="polite" className="px-3 py-2 text-xs text-error">
                      לא ניתן לטעון קישורים לשורה זו
                    </div>
                    <button
                      ref={referenceMenuFirstItemRef}
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                      onClick={() => void loadReaderCommentaryLinks(contextMenu.line)}
                    >
                      נסה שוב
                    </button>
                  </>
                )}
                {commentaryMenuStatus === 'loaded' && referenceMenuItems.length === 0 && anchoredReferenceItems.length === 0 && visibleSourceItems.length === 0 && (
                  <div role="presentation" className="px-3 py-2 text-xs text-on-variant">
                    אין קישורים לקטע זה
                  </div>
                )}
                {/* קבוצת המקורות — מקביל ל-groupParagraphLinks במקור: קישורי SOURCE
                    שאינם היעד הישיר של «מעבר למקור» ראשונים בתת-התפריט, ומפריד
                    בין הקבוצות כמו במקור. */}
                {commentaryMenuStatus === 'loaded' && visibleSourceItems.map((item) => {
                  const targetBook = resolveReferenceBook(item);
                  const unavailableReason = readerMenuTargetUnavailableReason(targetBook, libraryLoading);
                  const openSource = () => {
                    if (!targetBook || unavailableReason) return;
                    setContextMenu(null);
                    setCommentaryMenuExpanded(false);
                    setReferenceMenuExpanded(false);
                    openBookInNewTab(targetBook, item.line);
                  };
                  const openSourceInBackground = () => {
                    if (!targetBook || unavailableReason) return;
                    setContextMenu(null);
                    setCommentaryMenuExpanded(false);
                    setReferenceMenuExpanded(false);
                    openBookInBackground(targetBook, item.line);
                  };
                  const sourceLabel = item.reference || item.title;
                  return (
                    <ReaderLinkPreview
                      key={item.key}
                      title={sourceLabel}
                      subtitle={item.categoryLabel}
                      reference={item.title}
                      preview={targetBook && !isExcludedBook(targetBook) ? item.preview : ''}
                      onOpen={openSource}
                      onOpenInBackground={openSourceInBackground}
                    >
                      <button
                        ref={item.key === firstAvailableReferenceKey ? referenceMenuFirstItemRef : undefined}
                        type="button"
                        role="menuitem"
                        disabled={Boolean(unavailableReason)}
                        title={unavailableReason || sourceLabel}
                        aria-label={'מקור: ' + sourceLabel + ', ' + item.title}
                        className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter' || !event.shiftKey) return;
                          event.preventDefault();
                          openSourceInBackground();
                        }}
                        onClick={openSource}
                      >
                        <BookOpen size={18} className="mt-0.5 shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{sourceLabel}</span>
                          <span className="block text-xs text-on-variant">{item.title}</span>
                        </span>
                      </button>
                    </ReaderLinkPreview>
                  );
                })}
                {commentaryMenuStatus === 'loaded' && visibleSourceItems.length > 0 && anchoredReferenceItems.length > 0 && (
                  <div role="separator" className="my-1 border-t border-outline-variant" />
                )}
                {/* קבוצת ההפניות המעוגנות — קבוצה 1 ב-groupParagraphLinks במקור:
                    קישורי LINKER שיש להם עוגן-מילה בשורה המוצגת; מפרידים בין
                    הקבוצות כמו buildParagraphLinksMenuChildren במקור. */}
                {commentaryMenuStatus === 'loaded' && anchoredReferenceItems.map((item) => renderLinksSubmenuItem(item))}
                {commentaryMenuStatus === 'loaded' && (visibleSourceItems.length > 0 || anchoredReferenceItems.length > 0) && referenceMenuItems.length > 0 && (
                  <div role="separator" className="my-1 border-t border-outline-variant" />
                )}
                {commentaryMenuStatus === 'loaded' && referenceMenuItems.map((item) => renderLinksSubmenuItem(item))}
              </div>
            )}

            {/* «מעבר למקור: <כתובת>» — מקביל ל-buildSourceEntries במקור
                (sibling_commentaries_menu.dart): הפריט הישיר לשורת המקור של
                הפסקה, מוצג אחרי תת-התפריט «קישורים», עם תצוגה מקדימה בריחוף. */}
            {sourceMenuDirectItem && (() => {
              const targetBook = resolveReferenceBook(sourceMenuDirectItem);
              const unavailableReason = readerMenuTargetUnavailableReason(targetBook, libraryLoading);
              const directSourceLabel = sourceMenuDirectItem.reference || sourceMenuDirectItem.title;
              const openDirectSource = () => {
                if (!targetBook || unavailableReason) return;
                setContextMenu(null);
                openBookInNewTab(targetBook, sourceMenuDirectItem.line);
              };
              const openDirectSourceInBackground = () => {
                if (!targetBook || unavailableReason) return;
                setContextMenu(null);
                openBookInBackground(targetBook, sourceMenuDirectItem.line);
              };
              return (
                <>
                  <div role="separator" className="my-1 border-t border-outline-variant" />
                  <ReaderLinkPreview
                    title={'מעבר למקור: ' + directSourceLabel}
                    subtitle={sourceMenuDirectItem.categoryLabel}
                    reference={sourceMenuDirectItem.title}
                    preview={targetBook && !isExcludedBook(targetBook) ? sourceMenuDirectItem.preview : ''}
                    onOpen={openDirectSource}
                    onOpenInBackground={openDirectSourceInBackground}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      disabled={Boolean(unavailableReason)}
                      title={unavailableReason || 'מעבר למקור: ' + directSourceLabel}
                      aria-label={'מעבר למקור: ' + directSourceLabel + ', ' + sourceMenuDirectItem.title}
                      className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' || !event.shiftKey) return;
                        event.preventDefault();
                        openDirectSourceInBackground();
                      }}
                      onClick={openDirectSource}
                    >
                      <BookOpen size={18} className="mt-0.5 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{'מעבר למקור: ' + directSourceLabel}</span>
                        <span className="block text-xs text-on-variant">{sourceMenuDirectItem.title}</span>
                      </span>
                    </button>
                  </ReaderLinkPreview>
                </>
              );
            })()}

            {dictionaryLookupQuery && (
              <>
                <div role="separator" className="my-1 border-t border-outline-variant" />
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                  onClick={() => {
                    const query = dictionaryLookupQuery;
                    closeReaderContextMenu();
                    openToolTab('builtin.aramaic_dictionary', query);
                  }}
                >
                  <Languages size={18} /> חיפוש במילון ארמי-עברי
                </button>
              </>
            )}
            {acronymEntries.length > 0 && (
              <>
                <div role="separator" className="my-1 border-t border-outline-variant" />
                <button
                  ref={acronymMenuTriggerRef}
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={acronymMenuExpanded}
                  aria-controls={'reader-acronym-context-submenu-' + tab.id}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                    event.preventDefault();
                    toggleReaderAcronymMenu();
                  }}
                  onClick={toggleReaderAcronymMenu}
                >
                  <TextQuote size={15} />
                  <span className="flex-1">פתיחת ראשי תיבות</span>
                  <ChevronDown size={14} className={'transition-transform motion-reduce:transition-none ' + (acronymMenuExpanded ? 'rotate-180' : '')} />
                </button>
                {acronymMenuExpanded && (
                  <div
                    id={'reader-acronym-context-submenu-' + tab.id}
                    role="group"
                    aria-label="פירושי ראשי תיבות"
                    dir="rtl"
                    className="mr-3 mt-1 flex flex-col border-r border-outline-variant pr-2"
                  >
                    {acronymEntries.map((entry) => (
                      <Otip
                        key={entry.acronym}
                        type="button"
                        role="menuitem"
                        label={entry.meaning}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-right hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                        onClick={() => {
                          setContextMenu(null);
                          setAcronymMenuExpanded(false);
                          setAcronymMeaningDialog({ acronym: entry.acronym, meaning: entry.meaning });
                        }}
                      >
                        <BookOpen size={15} />
                        <span className="min-w-0 flex-1 truncate">
                          {entry.acronym} - {summarizeAcronymMeaning(entry.meaning)}
                        </span>
                      </Otip>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {notePreview && notePreviewNotes.length > 0 && (
        <ReaderNotePreview
          notes={notePreviewNotes}
          lineLabel={lines.find((line) => line.lineIndex === notePreview.line + 1)?.heRef || `שורה ${notePreview.line + 1}`}
          position={{ x: notePreview.x, y: notePreview.y }}
          onClose={closeNotePreview}
        />
      )}

      {inlineLinkPreview && (
        <ReaderInlineLinkPreview
          anchor={inlineLinkPreview.anchor}
          title={inlineLinkPreview.book.title}
          subtitle={inlineLinkPreview.book.categoryPath}
          reference={inlineLinkPreview.reference}
          canOpen={inlineLinkPreview.canOpen ?? Boolean(inlineLinkPreview.openHref || parseReaderLinkTarget(inlineLinkPreview.href)?.kind === 'inline-book')}
          status={inlineLinkPreview.status}
          preview={inlineLinkPreview.preview}
          previewHtml={inlineLinkPreview.previewHtml}
          onPreviewAnchorClick={(href) => {
            closeInlineLinkPreview();
            openReaderAnchor(href);
          }}
          onKeepOpen={keepInlineLinkPreviewOpen}
          onScheduleHide={scheduleInlineLinkPreviewHide}
          onPinnedChange={(pinned) => { inlinePreviewPinnedRef.current = pinned; }}
          onClose={closeInlineLinkPreview}
          onOpen={() => {
            const href = inlineLinkPreview.openHref ?? inlineLinkPreview.href;
            if (parseReaderAnchorHref(href)) openReaderAnchor(href);
            else void openReaderLink(href);
          }}
          onOpenInBackground={() => {
            const href = inlineLinkPreview.openHref ?? inlineLinkPreview.href;
            if (parseReaderAnchorHref(href)) openReaderAnchor(href, true);
            else void openReaderLink(href, true);
          }}
        />
      )}

      {noteDraft && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/13 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setNoteDraft(null);
              setNoteText('');
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setNoteDraft(null);
              setNoteText('');
            }
          }}
        >
          <section
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reader-note-title"
            className="w-full max-w-lg rounded-lg border border-outline-variant bg-surface p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 id="reader-note-title" className="text-base font-semibold">הערה אישית</h2>
                <p className="mt-1 text-xs text-on-variant">{title} · {noteDraft.heRef || 'שורה ' + noteDraft.line}</p>
              </div>
              <button
                type="button"
                className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3"
                aria-label="סגור"
                onClick={() => { setNoteDraft(null); setNoteText(''); }}
              >
                <X size={18} />
              </button>
            </div>
            {noteDraft.selectedText && (
              <blockquote className="mb-3 max-h-24 overflow-y-auto rounded-lg bg-surface-1 px-3 py-2 text-sm text-on-variant">
                {noteDraft.selectedText}
              </blockquote>
            )}
            <textarea
              autoFocus
              value={noteText}
              onChange={(event) => setNoteText(event.target.value)}
              rows={6}
              placeholder="כתוב כאן את ההערה או החידוש..."
              className="w-full resize-y rounded-lg border border-outline-variant bg-surface-1 p-3 text-sm leading-relaxed text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                className="rounded-lg px-4 py-2 text-sm text-on-variant hover:bg-surface-3"
                onClick={() => { setNoteDraft(null); setNoteText(''); }}
              >
                ביטול
              </button>
              <button
                type="button"
                disabled={!noteText.trim()}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
                onClick={saveContextNote}
              >
                שמור הערה
              </button>
            </div>
          </section>
        </div>
      )}

      {acronymMeaningDialog && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/13 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAcronymMeaningDialog(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setAcronymMeaningDialog(null);
            }
          }}
        >
          <section
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reader-acronym-title"
            className="w-full max-w-md rounded-lg border border-outline-variant bg-surface p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 id="reader-acronym-title" className="text-base font-semibold">{acronymMeaningDialog.acronym}</h2>
                <p className="mt-1 text-xs text-on-variant">ראשי תיבות</p>
              </div>
              <button
                type="button"
                autoFocus
                className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3"
                aria-label="סגור"
                onClick={() => setAcronymMeaningDialog(null)}
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-on-surface">{acronymMeaningDialog.meaning}</p>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:brightness-95"
                onClick={() => {
                  void copy(acronymMeaningDialog.acronym + ' — ' + acronymMeaningDialog.meaning, 'הפירוש הועתק');
                  setAcronymMeaningDialog(null);
                }}
              >
                העתק פירוש
              </button>
            </div>
          </section>
        </div>
      )}

      {selMenu && !contextMenu && !noteDraft && (
        <div
          className="fixed z-[80] flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-outline-variant bg-surface-2 p-1 text-[13px] text-on-surface shadow-xl"
          style={{ left: selMenu.left, top: selMenu.top }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <button onClick={() => copy(selMenu.text, 'הטקסט הועתק')} className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 hover:bg-surface-3">
            <Copy size={14} /> העתק טקסט
          </button>
          <button onClick={() => copy(buildDeepLink({ book: String(tab.bookId), title, line: selMenu.line }), 'הקישור לשורה הועתק')} className="rounded-lg px-2.5 py-1.5 hover:bg-surface-3">
            קישור לשורה
          </button>
          <button
            onClick={copySelectionAsLink}
            className="rounded-lg bg-sec-container px-2.5 py-1.5 text-on-sec-container hover:brightness-95"
          >
            העתק טקסט כקישור
          </button>
          <button onClick={() => setSelMenu(null)} className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3" aria-label="סגור">
            <X size={14} />
          </button>
        </div>
      )}

      {infoBook && <BookInfoDialog book={infoBook} onClose={() => setInfoBook(null)} />}

      {bookErrorReportContext && (
        <ErrorReportDialog
          context={bookErrorReportContext}
          onSubmit={async (message) => {
            try {
              await api.submitFeedback(message);
              toast('הדיווח נשלח. תודה!');
              setBookErrorReportContext(null);
            } catch (error) {
              toast(`שליחת הדיווח נכשלה: ${(error as Error).message}`);
            }
          }}
          onClose={() => setBookErrorReportContext(null)}
        />
      )}
    </div>
  );
}
