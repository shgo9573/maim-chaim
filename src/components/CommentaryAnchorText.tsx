import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { api } from '../api';
import type { BookItem, CommentaryLink, ContentLineNote } from '../types';
import { EXCLUDED_BOOK_NOTICE } from '../utils/bookFilter';
import {
  decorateReaderLineWithAnchors,
  parseReaderAnchorHref,
  type ReaderAnchorLink,
  type ReaderAnchorNote,
} from '../utils/readerAnchors';
import {
  formatReaderInlineLinkPreviewText,
  isReaderInlinePreviewHoverPointer,
} from '../utils/readerInlineLinkPreview';
import {
  decorateReaderLineWithBookNoteLinks,
  resolveReaderBookNoteDatabaseIndex,
  resolveReaderBookNotePreview,
} from '../utils/readerBookNotes';
import { parseReaderBookNoteHref, parseReaderNoteMarkerHref } from '../utils/readerLinks';
import { formatReaderPersonalNotesPreview, groupReaderPersonalNotes, parseReaderPersonalNoteHref, selectReaderPersonalNotesForPreview } from '../utils/readerPersonalNotes';
import { useApp } from '../store';
import { resolveReaderCommentaryNumberedNotePreviewTarget } from '../utils/readerInlineLinkPreview';
import { sanitize } from '../utils/text';
import {
  resolveReaderCommentaryAnchorSourceBook,
  resolveReaderCommentaryAnchorTarget,
} from '../utils/readerCommentaryAnchors';
import ReaderInlineLinkPreview from './ReaderInlineLinkPreview';

interface CommentaryAnchorTextProps {
  link: CommentaryLink;
  html: string;
  books: readonly BookItem[] | null;
  onOpenTarget: (book: BookItem, line: number, inBackground: boolean) => void;
  onUnavailable: (message: string) => void;
}

interface AnchorData {
  status: 'loading' | 'ready' | 'error';
  anchors: ReaderAnchorLink[];
  notes: ReaderAnchorNote[];
  bookNotes: ContentLineNote[];
}

interface PreviewState {
  requestId: number;
  anchor: HTMLAnchorElement;
  href: string;
  title: string;
  subtitle: string;
  reference: string;
  status: 'loading' | 'ready' | 'error';
  preview: string;
  previewHtml?: string;
  canOpen: boolean;
  target?: { book: BookItem; line: number };
}

function unavailableMessage(status: 'invalid' | 'missing-book' | 'excluded-book'): string {
  if (status === 'excluded-book') return EXCLUDED_BOOK_NOTICE;
  if (status === 'missing-book') return 'הספר המקושר אינו זמין בקטלוג';
  return 'קישור העוגן אינו זמין עוד';
}

/**
 * Adds the same anchored-commentary markers used by Otzaria's CommentaryContent.
 * Anchor offsets are projected through the source line's database footnotes before
 * the HTML is decorated, and links keep the native otzaria://anchor URL contract.
 */
export default function CommentaryAnchorText({
  link,
  html,
  books,
  onOpenTarget,
  onUnavailable,
}: CommentaryAnchorTextProps) {
  const { notes: personalNotes } = useApp();
  const sourceBook = useMemo(
    () => resolveReaderCommentaryAnchorSourceBook(link, books),
    [link.targetBookId, link.sourceBook, books],
  );
  const [anchorData, setAnchorData] = useState<AnchorData>({
    status: 'loading',
    anchors: [],
    notes: [],
    bookNotes: [],
  });

  useEffect(() => {
    let cancelled = false;
    if (!sourceBook || !Number.isSafeInteger(link.line) || link.line < 1) {
      setAnchorData({ status: 'ready', anchors: [], notes: [], bookNotes: [] });
      return () => { cancelled = true; };
    }

    setAnchorData({ status: 'loading', anchors: [], notes: [], bookNotes: [] });
    void api.anchors(sourceBook.id, link.line, link.line)
      .then(async (anchorResponse) => {
        const anchors = anchorResponse.anchors ?? [];
        // Most commentary lines have neither anchor metadata nor footnotes.
        // Avoid an extra content request for those lines.
        if (!anchors.length && !html.includes('footnote')) {
          if (!cancelled) setAnchorData({ status: 'ready', anchors, notes: [], bookNotes: [] });
          return;
        }

        const content = await api.content(sourceBook.id, link.line, link.line);
        const sourceLine = content.lines?.find((item) => item.lineIndex === link.line);
        if (!sourceLine) throw new Error('Commentary source line is unavailable');
        const notes: ReaderAnchorNote[] = (sourceLine.notes ?? []).map((note) => ({
          charPos: note.charPos,
          body: note.body,
        }));
        if (!cancelled) {
          setAnchorData({
            status: 'ready',
            anchors,
            notes,
            bookNotes: sourceLine.notes ?? [],
          });
        }
      })
      .catch(() => {
        if (!cancelled) setAnchorData({ status: 'error', anchors: [], notes: [], bookNotes: [] });
      });

    return () => { cancelled = true; };
  }, [sourceBook?.id, link.line, html]);

  const renderedHtml = useMemo(() => {
    if (anchorData.status !== 'ready') return html;
    const linkedNotesHtml = decorateReaderLineWithBookNoteLinks(
      html,
      link.line - 1,
      anchorData.bookNotes,
    );
    if (!anchorData.anchors.length) return linkedNotesHtml;
    return decorateReaderLineWithAnchors(
      linkedNotesHtml,
      link.line - 1,
      anchorData.anchors,
      anchorData.notes,
    );
  }, [anchorData, html, link.line]);

  const previewRequestRef = useRef(0);
  const showTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const pinnedRef = useRef(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);

  const clearPreviewTimers = useCallback(() => {
    if (showTimerRef.current !== null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const closePreview = useCallback(() => {
    clearPreviewTimers();
    previewRequestRef.current++;
    pinnedRef.current = false;
    setPreview(null);
  }, [clearPreviewTimers]);

  const keepPreviewOpen = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const schedulePreviewHide = useCallback(() => {
    if (pinnedRef.current) return;
    if (showTimerRef.current !== null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      if (!pinnedRef.current) {
        previewRequestRef.current++;
        setPreview(null);
      }
    }, 180);
  }, []);

  const showPreview = useCallback((
    anchor: HTMLAnchorElement,
    href: string,
    immediate = false,
  ) => {
    if (pinnedRef.current) return false;

    const personalNoteTarget = parseReaderPersonalNoteHref(href);
    if (personalNoteTarget) {
      if (personalNoteTarget.line !== link.line - 1 || !sourceBook) return false;
      if (preview?.anchor === anchor && preview.href === href) { keepPreviewOpen(); return true; }
      clearPreviewTimers();
      const requestId = ++previewRequestRef.current;
      const loadPersonalNotes = () => {
        showTimerRef.current = null;
        if (requestId !== previewRequestRef.current || !anchor.isConnected) return;
        const grouped = groupReaderPersonalNotes(personalNotes, sourceBook.id);
        const lineNotes = grouped.get(personalNoteTarget.line) ?? [];
        const selected = selectReaderPersonalNotesForPreview(lineNotes, personalNoteTarget);
        setPreview({ requestId, anchor, href, title: 'הערות אישיות', subtitle: link.sourceBook, reference: '', status: 'ready', preview: selected.length ? formatReaderPersonalNotesPreview(selected), canOpen: false });
      };
      if (immediate) loadPersonalNotes(); else showTimerRef.current = window.setTimeout(loadPersonalNotes, 280);
      return true;
    }
    const noteMarkerTarget = parseReaderNoteMarkerHref(href);
    if (noteMarkerTarget) {
      if (!sourceBook || noteMarkerTarget.line !== link.line - 1) return false;
      if (preview?.anchor === anchor && preview.href === href) {
        keepPreviewOpen();
        return true;
      }

      clearPreviewTimers();
      const requestId = ++previewRequestRef.current;
      const loadNumberedNote = () => {
        showTimerRef.current = null;
        if (requestId !== previewRequestRef.current || !anchor.isConnected) return;
        setPreview({
          requestId, anchor, href, title: 'הערה מקושרת', subtitle: link.sourceBook,
          reference: '', status: 'loading', preview: '', canOpen: false,
        });
        void api.links(sourceBook.id, link.line)
          .then((response) => {
            if (requestId !== previewRequestRef.current) return;
            const target = resolveReaderCommentaryNumberedNotePreviewTarget(
              href, link.line - 1, response.links ?? [], books,
            );
            if (!target) {
              setPreview((current) => current?.requestId === requestId
                ? { ...current, status: 'ready', preview: 'לא נמצאה הערה תואמת לסמן הזה', canOpen: false }
                : current);
              return;
            }
            setPreview((current) => current?.requestId === requestId
              ? {
                  ...current, title: target.book.title, subtitle: 'הערה מקושרת',
                  reference: target.reference, status: 'ready', preview: target.preview,
                  canOpen: true, target: { book: target.book, line: target.line },
                }
              : current);
          })
          .catch(() => {
            setPreview((current) => current?.requestId === requestId
              ? { ...current, status: 'error', canOpen: false }
              : current);
          });
      };
      if (immediate) loadNumberedNote();
      else showTimerRef.current = window.setTimeout(loadNumberedNote, 280);
      return true;
    }

    const noteTarget = parseReaderBookNoteHref(href);
    if (noteTarget) {
      if (noteTarget.line !== link.line - 1) return false;
      if (preview?.anchor === anchor && preview.href === href) {
        keepPreviewOpen();
        return true;
      }

      clearPreviewTimers();
      const requestId = ++previewRequestRef.current;
      const loadNote = () => {
        showTimerRef.current = null;
        if (requestId !== previewRequestRef.current || !anchor.isConnected) return;
        const noteHtml = resolveReaderBookNotePreview(
          href,
          link.line - 1,
          html,
          anchorData.bookNotes,
        );
        if (!noteHtml) {
          setPreview({
            requestId,
            anchor,
            href,
            title: 'הערת שוליים',
            subtitle: link.sourceBook,
            reference: '',
            status: 'ready',
            preview: 'ההערה המקושרת אינה זמינה',
            canOpen: false,
          });
          return;
        }

        const databaseNoteIndex = resolveReaderBookNoteDatabaseIndex(
          href,
          link.line - 1,
          html,
          anchorData.bookNotes,
        );
        let previewHtml = sanitize(noteHtml);
        if (databaseNoteIndex !== null && anchorData.anchors.length) {
          previewHtml = decorateReaderLineWithAnchors(
            previewHtml,
            link.line - 1,
            anchorData.anchors,
            anchorData.notes,
            databaseNoteIndex,
          );
        }
        setPreview({
          requestId,
          anchor,
          href,
          title: 'הערת שוליים',
          subtitle: link.sourceBook,
          reference: '',
          status: 'ready',
          preview: formatReaderInlineLinkPreviewText(noteHtml),
          previewHtml,
          canOpen: false,
        });
      };

      if (immediate) loadNote();
      else showTimerRef.current = window.setTimeout(loadNote, 280);
      return true;
    }

    const target = resolveReaderCommentaryAnchorTarget(href, anchorData.anchors, books);
    if (target.status === 'invalid') return false;

    if (preview?.anchor === anchor && preview.href === href) {
      keepPreviewOpen();
      return true;
    }

    clearPreviewTimers();
    const requestId = ++previewRequestRef.current;
    const load = () => {
      showTimerRef.current = null;
      if (requestId !== previewRequestRef.current || !anchor.isConnected) return;

      if (target.status !== 'resolved') {
        setPreview({
          requestId,
          anchor,
          href,
          title: target.title || 'קישור מעוגן',
          subtitle: 'קישור מתוך מפרש',
          reference: '',
          status: 'ready',
          preview: target.status === 'excluded-book'
            ? EXCLUDED_BOOK_NOTICE
            : 'הספר המקושר אינו זמין בספרייה',
          canOpen: false,
        });
        return;
      }

      setPreview({
        requestId,
        anchor,
        href,
        title: target.book.title,
        subtitle: 'קישור מתוך מפרש',
        reference: target.reference,
        status: 'loading',
        preview: '',
        canOpen: true,
        target: { book: target.book, line: target.line },
      });
      void api.content(target.book.id, target.line, target.line)
        .then((response) => {
          if (requestId !== previewRequestRef.current) return;
          const targetLine = response.lines?.find((item) => item.lineIndex === target.line);
          if (!targetLine) {
            setPreview((current) => current?.requestId === requestId
              ? {
                  ...current,
                  status: 'ready',
                  preview: 'השורה המקושרת אינה זמינה בספר היעד',
                  canOpen: false,
                }
              : current);
            return;
          }
          const previewText = formatReaderInlineLinkPreviewText(targetLine.content);
          setPreview((current) => current?.requestId === requestId
            ? { ...current, status: 'ready', preview: previewText }
            : current);
        })
        .catch(() => {
          setPreview((current) => current?.requestId === requestId
            ? { ...current, status: 'error' }
            : current);
        });
    };

    if (immediate) load();
    else showTimerRef.current = window.setTimeout(load, 280);
    return true;
  }, [
    anchorData.anchors,
    anchorData.notes,
    anchorData.bookNotes,
    books,
    preview,
    keepPreviewOpen,
    clearPreviewTimers,
    html,
    link.line,
    link.sourceBook,
    sourceBook?.id,
    personalNotes,
  ]);

  useEffect(() => {
    if (!preview || !sourceBook) return;
    const target = parseReaderPersonalNoteHref(preview.href);
    if (!target || target.line !== link.line - 1) return;
    const lineNotes = groupReaderPersonalNotes(personalNotes, sourceBook.id).get(target.line) ?? [];
    const selected = selectReaderPersonalNotesForPreview(lineNotes, target);
    const nextPreview = formatReaderPersonalNotesPreview(selected);
    setPreview((current) => current?.requestId === preview.requestId && current.preview !== nextPreview
      ? { ...current, status: 'ready', preview: nextPreview }
      : current);
  }, [personalNotes, preview?.requestId, preview?.href, sourceBook?.id, link.line]);

  const openAnchor = useCallback((href: string, inBackground: boolean) => {
    const target = resolveReaderCommentaryAnchorTarget(href, anchorData.anchors, books);
    if (target.status !== 'resolved') {
      onUnavailable(unavailableMessage(target.status));
      return;
    }
    closePreview();
    onOpenTarget(target.book, target.line, inBackground);
  }, [anchorData.anchors, books, closePreview, onOpenTarget, onUnavailable]);

  const handlePointerOver = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (!isReaderInlinePreviewHoverPointer(event.pointerType)) return;
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    if (event.relatedTarget instanceof Node && anchor.contains(event.relatedTarget)) return;
    const href = anchor.getAttribute('href');
    if (href) showPreview(anchor, href);
  };

  const handlePointerOut = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (!isReaderInlinePreviewHoverPointer(event.pointerType)) return;
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    if (event.relatedTarget instanceof Node && anchor.contains(event.relatedTarget)) return;
    schedulePreviewHide();
  };

  const handleFocusCapture = (event: React.FocusEvent<HTMLSpanElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    const href = anchor?.getAttribute('href');
    if (anchor && href) showPreview(anchor, href, true);
  };

  const handleClick = (event: ReactMouseEvent<HTMLSpanElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    const href = anchor.getAttribute('href') || '';
    if (parseReaderPersonalNoteHref(href) || parseReaderBookNoteHref(href) || parseReaderNoteMarkerHref(href)) {
      event.preventDefault();
      event.stopPropagation();
      showPreview(anchor, href, true);
      return;
    }
    if (!parseReaderAnchorHref(href)) return;
    event.preventDefault();
    event.stopPropagation();
    openAnchor(href, false);
  };

  const handleAuxClick = (event: ReactMouseEvent<HTMLSpanElement>) => {
    if (event.button !== 1) return;
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    const href = anchor.getAttribute('href') || '';
    if (parseReaderPersonalNoteHref(href) || parseReaderBookNoteHref(href) || parseReaderNoteMarkerHref(href)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!parseReaderAnchorHref(href)) return;
    event.preventDefault();
    event.stopPropagation();
    openAnchor(href, true);
  };

  useEffect(() => () => {
    clearPreviewTimers();
    previewRequestRef.current++;
  }, [clearPreviewTimers]);

  const previewTarget = preview?.target;
  return (
    <>
      <span
        data-commentary-anchor-scope="true"
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onFocusCapture={handleFocusCapture}
        onBlurCapture={schedulePreviewHide}
        onClick={handleClick}
        onAuxClick={handleAuxClick}
        dangerouslySetInnerHTML={{ __html: renderedHtml }}
      />
      {preview && (
        <ReaderInlineLinkPreview
          anchor={preview.anchor}
          title={preview.title}
          subtitle={preview.subtitle}
          reference={preview.reference}
          canOpen={preview.canOpen}
          status={preview.status}
          preview={preview.preview}
          previewHtml={preview.previewHtml}
          onPreviewAnchorClick={(href) => openAnchor(href, false)}
          onKeepOpen={keepPreviewOpen}
          onScheduleHide={schedulePreviewHide}
          onPinnedChange={(pinned) => { pinnedRef.current = pinned; }}
          onClose={closePreview}
          onOpen={() => {
            if (!previewTarget) return;
            closePreview();
            onOpenTarget(previewTarget.book, previewTarget.line, false);
          }}
          onOpenInBackground={() => {
            if (!previewTarget) return;
            closePreview();
            onOpenTarget(previewTarget.book, previewTarget.line, true);
          }}
        />
      )}
    </>
  );
}
