import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { api, getUid } from '../api';
import { useApp } from '../store';
import type { ID, LinksResponse, CommentaryLink, BookItem, ContentLineNote } from '../types';

// ── סמלי א׳ עם סימנים — העתקה של אייקוני OtzariaIcons (alef_niqqud וכו') ──
function AlefMarkIcon({ variant, size = 16, className }: { variant: 'nikud' | 'taamim' | 'punctuation' | 'crown' | 'plain'; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
      <text x="12" y="15" textAnchor="middle" fontSize="16" fontWeight="600" fill="currentColor" fontFamily="'Noto Rashi Hebrew', 'Frank Ruhl Libre', serif">א</text>
      {variant === 'nikud' && <circle cx="12" cy="19" r="1.5" fill="currentColor" />}
      {variant === 'taamim' && (
        <>
          <circle cx="12" cy="18.8" r="1.4" fill="currentColor" />
          <rect x="7.5" y="20.4" width="9" height="1.3" rx="0.65" fill="currentColor" />
        </>
      )}
      {variant === 'punctuation' && (
        <>
          <circle cx="9" cy="19.2" r="1.3" fill="currentColor" />
          <circle cx="12" cy="19.2" r="1.3" fill="currentColor" />
          <circle cx="15" cy="19.2" r="1.3" fill="currentColor" />
        </>
      )}
      {/* alef_crown_24_filled — תגין על ראש הא׳ (שמות הקודש) */}
      {variant === 'crown' && (
        <>
          <path d="M8.1 6.6 7.3 3.9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          <path d="M12 6.1V3.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          <path d="M15.9 6.6 16.7 3.9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        </>
      )}
    </svg>
  );
}
import { highlight, normalizeHe, processHtml, snippetAround, stripTags, effectiveHolyName, type TextOpts } from '../utils/text';
import { buildCommentarySearchMatches, commentarySearchResultId, type CommentarySearchMatch } from '../utils/commentarySearch';
import { Spinner, Switch, Otip } from './ui';
import { useDeferredValue } from 'react';
import { ArrowDown, Book, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsDownUp, ChevronsUpDown, ClipboardPaste, Copy, Eraser, ExternalLink, FilePlus2, FileText, Info, LayoutList, Link2, ListChecks, Maximize2, Minimize2, MoreVertical, PenLine, RotateCcw, Scissors, Search, StickyNote, Trash2, X, AlignJustify, ZoomIn, ZoomOut, ArrowUpDown } from './fluentIcons';
import { fetchBookGenerations, groupByEra, FALLBACK_ERA, type BookGenerations } from '../services/bookGenerations';
import { canReportCommentaryBookError, findUniqueCommentaryBook, getCommentaryContextMenuActions, getInlineNoteContextMenuActions, hasNikudOrTeamim, matchesCommentaryReportShortcut, removeNikudAndTeamim, resolveCommentaryReportShortcutAction, type CommentaryContextMenuActionId } from '../utils/commentaryContextMenu';
import { collectInlineNoteEntries, INLINE_NOTES_COMMENTATOR_TITLE, shouldShowInlineNotesSection } from '../utils/inlineNotes';
import ErrorReportDialog from './ErrorReportDialog';
import type { BookErrorReportContext } from '../utils/errorReport';
import { getPersonalNoteContextMenuActions, type PersonalNoteContextMenuActionId } from '../utils/personalNoteContextMenu';
import { getPersonalNoteEditorContextMenuActions, type PersonalNoteEditorContextMenuActionId } from '../utils/personalNoteEditorContextMenu';
import { isReaderContextMenuShortcut, placeReaderContextMenu } from '../utils/readerContextMenu';
import { planReaderLinkOpen } from '../utils/readerLinkOpen';
import { runSingleFlight } from '../utils/readerLinkRequest';
import { findReaderLinkTocLine, parseReaderBookNoteHref, parseReaderNoteMarkerHref, readerAnchorMatches, readerLinkCanOpenInBackground, readerLinkUsesBackgroundTabGesture } from '../utils/readerLinks';
import { parseReaderPersonalNoteHref } from '../utils/readerPersonalNotes';
import { parseReaderAnchorHref } from '../utils/readerAnchors';
import {
  isComposedSuperCommentaryLink,
  superCommentatorParentsFromLinks,
  type ComposedSuperCommentaryLink,
  type SuperCommentatorInfo,
} from '../utils/superCommentaryLinks';
import { runSuperCommentaryFlow } from '../utils/superCommentaryFlow';
import ReaderCopyAsMenu from './ReaderCopyAsMenu';
import ReaderActionIcon from './ReaderActionIcon';
import CommentaryAnchorText from './CommentaryAnchorText';
import CommentaryRangeText from './CommentaryRangeText';
import { hasCommentaryTargetRange } from '../utils/commentaryRangeContent';
import { buildCommentaryLinkedAnchorSpan } from '../utils/commentaryLinkedAnchor';

interface BookFilterPreference {
  hidden: string[];
  category: string;
}
type FilterPreferences = Record<string, BookFilterPreference>;
type Expand = 'all' | 'partial' | 'none';

interface CommentaryContextMenuState {
  kind: 'commentary' | 'personal-note' | 'personal-note-editor' | 'inline-note';
  x: number;
  y: number;
  selectedText: string;
  paragraphText: string;
  noteText?: string;
  /** גוף ההערה ה-inline כפי שנאסף בעת פתיחת התפריט (מקור: _NotesCommentaryWidget). */
  noteHtml?: string;
  selectionStart?: number;
  selectionEnd?: number;
  sourceBook: string;
  line: number;
  sourceBookId?: ID;
  sourceBookTitle?: string;
  sourceLine?: number;
  itemKey: string;
}

function selectedTextWithin(element: HTMLElement): string {
  if (typeof window === 'undefined') return '';
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return '';
  const range = selection.getRangeAt(0);
  const start = range.startContainer.nodeType === 1
    ? range.startContainer as Element
    : range.startContainer.parentElement;
  const end = range.endContainer.nodeType === 1
    ? range.endContainer as Element
    : range.endContainer.parentElement;
  if (!start || !end || !element.contains(start) || !element.contains(end)) return '';
  return selection.toString().trim();
}

function readFilterPreferences(key: string): FilterPreferences {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}') as FilterPreferences;
  } catch {
    return {};
  }
}

const PARTIAL_WORDS = 40;

function isRashiOrTosafot(name: string): boolean {
  const compact = normalizeHe(name).replace(/[^\u0590-\u05ff]/g, '');
  return compact.includes('רשי') || compact.includes('תוספ');
}

export default function CommentaryPanel({
  bookId,
  bookTitle,
  line,
  heRef,
  opts,
  context = 'text',
  allowedCommentators,
  allowedCategories,
  onAvailableCategoriesChange,
  onCommentatorCategoriesChange,
  onSuperCommentatorsChange,
  onSearchMatchesChange,
  selectedSearchMatchId,
  searchQuery,
  onSearchQueryChange,
  expandMode,
  onExpandModeChange,
  showToolbar = true,
  onOpenInNewTab,
  onClosePane,
  filterPaneOpenSignal,
  onInlineNotesAvailabilityChange,
}: {
  bookId: ID;
  bookTitle: string;
  line: number;
  heRef?: string;
  opts: TextOpts;
  context?: 'text' | 'tzurat-hadaf';
  allowedCommentators?: string[] | null;
  allowedCategories?: string[] | null;
  /** דיווח זמינות המפרש הווירטואלי «הערות» לשורה הנוכחית — לרשימת הבחירה של כרטיסיית המפרשים. */
  onInlineNotesAvailabilityChange?: (available: boolean) => void;
  onAvailableCategoriesChange?: (categories: string[]) => void;
  onCommentatorCategoriesChange?: (groups: Array<{ category: string; names: string[] }>) => void;
  /** מפרשי-על שנתגלו לשורה הנוכחית עם שיוך ההורה שדרכו נתגלו. */
  onSuperCommentatorsChange?: (supers: readonly SuperCommentatorInfo[]) => void;
  onSearchMatchesChange?: (matches: CommentarySearchMatch[]) => void;
  selectedSearchMatchId?: string | null;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  expandMode?: Expand;
  onExpandModeChange?: (mode: Expand) => void;
  showToolbar?: boolean;
  onOpenInNewTab?: () => void;
  /** סגירת החלונית (כפתור X בשורת הלשוניות, כמו PanelTabHeader בתוכנה). */
  onClosePane?: () => void;
  /** אות עולה (מונה) לפתיחת חלונית הסינון — "בחר מפרשים מרובים" בתפריט ההקשר של הקורא. */
  filterPaneOpenSignal?: number;
}) {
  const isTzuratHaDaf = context === 'tzurat-hadaf';

  // דורות המפרשים — נטענים פעם אחת (מטמון במודול), לקיבוץ כמו בתוכנה
  useEffect(() => {
    void fetchBookGenerations().then(setGenerations);
  }, []);
  const { library, settings, updateSettings, openBookByTitle, openBookInBackground, openBookInNewTab, openSearch, notes, saveNote, deleteNote, toast } = useApp();
  const [data, setData] = useState<LinksResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // תוכן השורה הנוכחית — לחילוץ ההערות ה-inline של המפרש הווירטואלי «הערות».
  const [lineHtml, setLineHtml] = useState('');
  const [lineDatabaseNotes, setLineDatabaseNotes] = useState<readonly ContentLineNote[]>([]);
  const [bookCommentators, setBookCommentators] = useState<string[]>([]);
  const filterStorageKey = `otz_commentary_filters:${getUid()}`;
  const [filterPreferences, setFilterPreferences] = useState<FilterPreferences>(() => readFilterPreferences(filterStorageKey));
  const [showFilter, setShowFilter] = useState(false);
  // ── מבנה חלונית הצד כמו TabbedCommentaryPanel בתוכנה: מפרשים / קישורים / הערות ──
  const [activeTab, setActiveTab] = useState<'commentators' | 'links' | 'notes'>('commentators');
  const [searchOpen, setSearchOpen] = useState(false);
  const [internalSearchMatchId, setInternalSearchMatchId] = useState<string | null>(null);
  const [searchNavIndex, setSearchNavIndex] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sortOrder, setSortOrder] = useState<'catalog' | 'alphabetic' | 'chronological'>('catalog');
  // Esc סוגר את חלונית תצוגת הטקסט — כמו בתוכנה (TextDisplayPopupPanel)
  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen]);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [eraFilter, setEraFilter] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [selSearchOpen, setSelSearchOpen] = useState(false);
  const [selSearch, setSelSearch] = useState('');
  const [generations, setGenerations] = useState<BookGenerations | null>(null);
  // ספירות קישורים למפרש בכל הספר + מספר שורות — לכלל המפרשים הנדירים
  const [bookStats, setBookStats] = useState<{ counts: Record<string, number>; totalLines: number } | null>(null);
  const [localQ, setLocalQ] = useState('');
  const q = searchQuery ?? localQ;
  const setQ = (value: string) => {
    if (onSearchQueryChange) onSearchQueryChange(value);
    else setLocalQ(value);
  };
  const [localExpand, setLocalExpand] = useState<Expand>('all');
  const expand = expandMode ?? localExpand;
  const setExpand = (mode: Expand) => {
    if (onExpandModeChange) onExpandModeChange(mode);
    else setLocalExpand(mode);
  };
  const [openItems, setOpenItems] = useState<Set<string>>(new Set());
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const noteEditorRef = useRef<HTMLTextAreaElement>(null);
  const [contextMenu, setContextMenu] = useState<CommentaryContextMenuState | null>(null);
  // הקשר דיווח על טעות בספר — קפוא בעת פתיחת הדיאלוג (מקור: ErrorReportHelper.showErrorReportDialog).
  const [bookErrorReportContext, setBookErrorReportContext] = useState<BookErrorReportContext | null>(null);
  const [contextMenuPosition, setContextMenuPosition] = useState<{ left: number; top: number; maxWidth: number; maxHeight: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const panelContentRef = useRef<HTMLDivElement>(null);
  const pendingCommentaryLinkOpensRef = useRef(new Map<string, Promise<void>>());
  const menuReturnFocusRef = useRef<HTMLElement | null>(null);
  const touchTimerRef = useRef<number | null>(null);
  const touchMoveHandlerRef = useRef<((event: PointerEvent) => void) | null>(null);
  const longPressTriggeredRef = useRef(false);

  const clearLongPress = useCallback(() => {
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    if (touchMoveHandlerRef.current) {
      window.removeEventListener('pointermove', touchMoveHandlerRef.current);
      touchMoveHandlerRef.current = null;
    }
  }, []);

  const closeContextMenu = useCallback((restoreFocus = false) => {
    const trigger = menuReturnFocusRef.current;
    setContextMenu(null);
    setContextMenuPosition(null);
    if (restoreFocus && trigger) {
      window.requestAnimationFrame(() => {
        if (trigger.isConnected) trigger.focus();
      });
    }
  }, []);

  const openContextMenuAt = useCallback((
    x: number,
    y: number,
    trigger: HTMLElement,
    link: CommentaryLink,
    sourceBook: string,
    itemKey: string,
  ) => {
    menuReturnFocusRef.current = trigger;
    setContextMenu({
      kind: 'commentary',
      x,
      y,
      selectedText: selectedTextWithin(trigger),
      paragraphText: stripTags(processHtml(link.text, opts)).trim(),
      sourceBook,
      line: link.line,
      sourceBookId: bookId,
      sourceBookTitle: bookTitle,
      sourceLine: line,
      itemKey,
    });
    setContextMenuPosition(null);
  }, [opts]);

  const openInlineNoteContextMenuAt = useCallback((
    x: number,
    y: number,
    trigger: HTMLElement,
    noteHtml: string,
    itemKey: string,
  ) => {
    menuReturnFocusRef.current = trigger;
    setContextMenu({
      kind: 'inline-note',
      x,
      y,
      selectedText: selectedTextWithin(trigger),
      paragraphText: '',
      noteHtml,
      sourceBook: '',
      line: 0,
      itemKey,
    });
    setContextMenuPosition(null);
  }, []);

  const openPersonalNoteContextMenuAt = useCallback((
    x: number,
    y: number,
    trigger: HTMLElement,
    noteId: string,
    noteText: string,
  ) => {
    menuReturnFocusRef.current = trigger;
    setContextMenu({
      kind: 'personal-note',
      x,
      y,
      selectedText: '',
      paragraphText: '',
      noteText,
      sourceBook: bookTitle,
      line,
      itemKey: `personal-note:${noteId}`,
    });
    setContextMenuPosition(null);
  }, [bookTitle, line]);

  const openPersonalNoteEditorContextMenuAt = useCallback((
    x: number,
    y: number,
    trigger: HTMLTextAreaElement,
    noteText: string,
    selectionStart: number,
    selectionEnd: number,
  ) => {
    menuReturnFocusRef.current = trigger;
    setContextMenu({
      kind: 'personal-note-editor',
      x,
      y,
      selectedText: '',
      paragraphText: '',
      noteText,
      selectionStart,
      selectionEnd,
      sourceBook: bookTitle,
      line,
      itemKey: 'personal-note-editor',
    });
    setContextMenuPosition(null);
  }, [bookTitle, line]);

  const restorePersonalNoteEditorSelection = (start: number, end: number) => {
    window.requestAnimationFrame(() => {
      const editor = noteEditorRef.current;
      if (!editor) return;
      editor.focus();
      editor.setSelectionRange(start, end);
    });
  };

  const startLongPress = useCallback((
    event: ReactPointerEvent<HTMLDivElement>,
    link: CommentaryLink,
    sourceBook: string,
    itemKey: string,
  ) => {
    if (event.pointerType !== 'touch' || (event.target as HTMLElement).closest('[data-commentary-context-control]')) return;
    clearLongPress();
    longPressTriggeredRef.current = false;
    const target = event.currentTarget;
    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    const moveHandler = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId === pointerId && Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 10) {
        clearLongPress();
      }
    };
    touchMoveHandlerRef.current = moveHandler;
    window.addEventListener('pointermove', moveHandler, { passive: true });
    touchTimerRef.current = window.setTimeout(() => {
      clearLongPress();
      longPressTriggeredRef.current = true;
      openContextMenuAt(startX, startY, target, link, sourceBook, itemKey);
    }, 550);
  }, [clearLongPress, openContextMenuAt]);

  const copyContextText = async (value: string, successMessage: string) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(value);
      toast(successMessage);
    } catch {
      toast('לא ניתן להעתיק ללוח');
    }
    closeContextMenu(true);
  };

  const openCommentaryInBackground = (sourceBook: string, targetLine: number) => {
    const book = library ? findUniqueCommentaryBook(library.books, sourceBook) : null;
    if (!book) {
      toast('לא ניתן לפתוח ברקע: ספר המפרש אינו מזוהה באופן חד-משמעי');
      return false;
    }
    openBookInBackground(
      { id: book.id, title: book.title, categoryPath: book.categoryPath },
      targetLine,
    );
    return true;
  };

  // Opens a link found inside commentary text (references to other books, external
  // links or in-content anchors) using the same planning rules as the book reader.
  const openCommentaryLink = (href: string, inBackground: boolean) => {
    const requestKey = `${inBackground ? 'background' : 'foreground'}\u0000${href}`;
    return runSingleFlight(pendingCommentaryLinkOpensRef.current, requestKey, async () => {
    const plan = planReaderLinkOpen(href, library ? library.books : null);

    if (plan.status === 'unsupported' || plan.status === 'ambiguous' || plan.status === 'missing' || plan.status === 'excluded') {
      if (plan.message) toast(plan.message);
      return;
    }

    if (plan.status === 'library-unavailable') {
      toast('הספרייה אינה זמינה');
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
      const root = panelContentRef.current;
      const anchorId = plan.target.headings.length === 1 ? plan.target.headings[0] : '';
      const anchor = root && anchorId
        ? Array.from(root.querySelectorAll<HTMLElement>('[id], [name]')).find((element) =>
            readerAnchorMatches(element.getAttribute('id'), element.getAttribute('name'), anchorId),
          )
        : undefined;
      if (anchor) {
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        anchor.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      } else {
        toast('היעד הפנימי לא נמצא');
      }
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

    const bookRef = { id: plan.book.id, title: plan.book.title, categoryPath: plan.book.categoryPath };
    const linkHighlight = plan.target.kind === 'book-id' &&
      (plan.target.highlightText || plan.target.wholeLine || plan.target.selectLine)
      ? {
          line: targetLine,
          ...(plan.target.highlightText ? { text: plan.target.highlightText } : {}),
          ...(plan.target.wholeLine ? { wholeLine: true } : {}),
          ...(plan.target.selectLine ? { selectLine: true } : {}),
        }
      : undefined;
    if (inBackground && readerLinkCanOpenInBackground(plan.target)) {
      openBookInBackground(bookRef, targetLine, linkHighlight, { insertAdjacent: true });
    } else {
      openBookInNewTab(bookRef, targetLine, linkHighlight, { textOnly: true, insertAdjacent: true });
    }
    });
  };
  const openCommentaryAnchorTarget = (book: BookItem, targetLine: number, inBackground: boolean) => {
    const bookRef = { id: book.id, title: book.title, categoryPath: book.categoryPath };
    const highlight = { line: targetLine, selectLine: true };
    if (inBackground) {
      openBookInBackground(bookRef, targetLine, highlight, { insertAdjacent: true });
    } else {
      openBookInNewTab(bookRef, targetLine, highlight, { textOnly: true, insertAdjacent: true });
    }
  };

  const handleCommentaryLinkClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    const href = anchor.getAttribute('href') || '';
    // עוגני מפרשים מטופלים ברכיב הטקסט המקומי, עם רשימת העוגנים של אותו ספר ושורה.
    if (parseReaderAnchorHref(href)) return;
    // קישורי הערות-מסד, סמני הערות ממוספרים והערות אישיות מטופלים אף הם
    // ברכיב הטקסט המקומי (תצוגה מקדימה/פתיחה עם ההערות שנטענו) — בלי זה
    // המטפל הזה בולע את הלחיצה ומנסה לפתוח אותם כקישורי-קורא («לא נתמך»).
    if (parseReaderBookNoteHref(href) || parseReaderNoteMarkerHref(href) || parseReaderPersonalNoteHref(href)) return;
    // Preserve the browser's conventional Ctrl/Cmd-click gesture as an adjacent background tab.
    if (event.shiftKey || event.altKey) return;
    event.preventDefault();
    openCommentaryLink(href, readerLinkUsesBackgroundTabGesture(event));
  };

  // Native commentary links use custom otzaria:// and book:// schemes. Intercept
  // middle-click as well as left-click so the browser never tries to open those
  // schemes itself; preserve the user's new-background-tab gesture.
  const handleCommentaryLinkAuxClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.button !== 1) return;
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    const href = anchor.getAttribute('href') || '';
    // CommentaryAnchorText owns native anchor markers and their background action.
    if (parseReaderAnchorHref(href)) return;
    // גם קישורי ההערות נשיים לרכיב הטקסט המקומי — לא לפתוח אותם מכאן.
    if (parseReaderBookNoteHref(href) || parseReaderNoteMarkerHref(href) || parseReaderPersonalNoteHref(href)) return;
    event.preventDefault();
    openCommentaryLink(href, true);
  };

  const runContextMenuAction = async (
    action: CommentaryContextMenuActionId | PersonalNoteContextMenuActionId | PersonalNoteEditorContextMenuActionId,
  ) => {
    if (!contextMenu) return;
    const current = contextMenu;
    if (current.kind === 'inline-note') {
      // מקור: lib/text_book/view/commentary_list_base.dart (_NotesCommentaryWidget) —
      // העתקת הבחירה, העתקה ללא ניקוד, ודיווח על הספר הראשי ושורתו (ההקשר קפוא).
      if (action === 'copy-selection') {
        await copyContextText(current.selectedText, 'הטקסט הועתק');
      } else if (action === 'copy-selection-without-nikud') {
        await copyContextText(removeNikudAndTeamim(current.selectedText), 'הטקסט הועתק ללא ניקוד');
      } else if (action === 'report-book-error') {
        setBookErrorReportContext({
          bookTitle,
          line,
          heRef: heRef || undefined,
          selectedText: current.selectedText,
        });
        closeContextMenu(false);
      }
      return;
    }
    if (current.kind === 'personal-note') {
      if (action === 'copy-note') {
        await copyContextText(current.noteText || '', 'ההערה הועתקה');
      }
      return;
    }
    if (current.kind === 'personal-note-editor') {
      const text = current.noteText || '';
      const start = Math.max(0, Math.min(current.selectionStart ?? text.length, text.length));
      const end = Math.max(start, Math.min(current.selectionEnd ?? start, text.length));
      const selected = text.slice(start, end);

      if (action === 'cut-selection' || action === 'copy-selection') {
        if (!selected) {
          closeContextMenu(true);
          return;
        }
        try {
          if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
          await navigator.clipboard.writeText(selected);
        } catch {
          toast(action === 'cut-selection' ? 'לא ניתן לגזור ללוח' : 'לא ניתן להעתיק ללוח');
          closeContextMenu(true);
          return;
        }

        if (action === 'cut-selection') {
          setNoteDraft(text.slice(0, start) + text.slice(end));
          closeContextMenu(false);
          restorePersonalNoteEditorSelection(start, start);
          toast('הטקסט נחתך');
        } else {
          closeContextMenu(false);
          restorePersonalNoteEditorSelection(start, end);
          toast('הטקסט הועתק');
        }
        return;
      }

      if (action === 'paste') {
        try {
          if (!navigator.clipboard?.readText) throw new Error('Clipboard unavailable');
          const pasted = await navigator.clipboard.readText();
          if (!pasted) {
            toast('הלוח ריק');
            closeContextMenu(false);
            restorePersonalNoteEditorSelection(start, end);
            return;
          }
          setNoteDraft(text.slice(0, start) + pasted + text.slice(end));
          const cursor = start + pasted.length;
          closeContextMenu(false);
          restorePersonalNoteEditorSelection(cursor, cursor);
          toast('הטקסט הודבק');
        } catch {
          toast('לא ניתן להדביק מהלוח');
          closeContextMenu(true);
        }
        return;
      }

      if (action === 'select-all') {
        closeContextMenu(false);
        restorePersonalNoteEditorSelection(0, text.length);
      }
      return;
    }
    if (action === 'copy-selection') {
      await copyContextText(current.selectedText, 'הטקסט הועתק');
    } else if (action === 'copy-selection-without-nikud') {
      await copyContextText(
        removeNikudAndTeamim(current.selectedText),
        'הטקסט הועתק ללא ניקוד',
      );
    } else if (action === 'copy-paragraph') {
      await copyContextText(current.paragraphText, 'הפסקה הועתקה');
    } else if (action === 'search-selection') {
      closeContextMenu(false);
      openSearch(current.selectedText);
    } else if (action === 'open-commentary') {
      closeContextMenu(false);
      openBookByTitle(current.sourceBook, current.line);
    } else if (action === 'open-commentary-background') {
      closeContextMenu(false);
      openCommentaryInBackground(current.sourceBook, current.line);
    } else if (action === 'report-link-target') {
      const details = window.prompt('תאר בקצרה מה שגוי ביעד הקישור:');
      if (details === null) {
        closeContextMenu(true);
        return;
      }
      if (!details.trim()) {
        toast('יש להזין תיאור לפני שליחת הדיווח');
        closeContextMenu(true);
        return;
      }
      const report = {
        type: 'reader-link-target',
        source: { bookId: current.sourceBookId, bookTitle: current.sourceBookTitle, line: current.sourceLine },
        target: { bookTitle: current.sourceBook, line: current.line },
        selectedText: current.selectedText.slice(0, 500),
        commentaryText: current.paragraphText.slice(0, 1000),
        details: details.trim().slice(0, 1000),
      };
      closeContextMenu(false);
      try {
        await api.submitFeedback(`דיווח על יעד קישור\\n${JSON.stringify(report, null, 2)}`);
        toast('הדיווח נשלח. תודה!');
      } catch (error) {
        toast(`שליחת הדיווח נכשלה: ${(error as Error).message}`);
      }
    } else if (action === 'report-book-error') {
      // מקור: lib/text_book/view/commentary_list_base.dart — הספר המדווח הוא ספר
      // המפרש שתוכנו מוצג, שורת הדיווח היא שורת הקישור, והטקסט המסומן נאסף
      // בעת פתיחת התפריט. ההקשר קפוא ואינו מושפע מניווט מאוחר.
      setBookErrorReportContext({
        bookTitle: current.sourceBook,
        line: current.line,
        selectedText: current.selectedText,
      });
      closeContextMenu(false);
    }
  };

  const handleContextMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(contextMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled), [role="menuitemcheckbox"]:not(:disabled)') || []);
    if (!items.length) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex = currentIndex;
    if (event.key === 'ArrowDown') nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
    else if (event.key === 'ArrowUp') nextIndex = currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;
    else if (event.key === 'Escape') {
      event.preventDefault();
      closeContextMenu(true);
      return;
    } else return;
    event.preventDefault();
    items[nextIndex].focus();
  };

  useLayoutEffect(() => {
    if (!contextMenu || !contextMenuRef.current) return;
    const rect = contextMenuRef.current.getBoundingClientRect();
    setContextMenuPosition(placeReaderContextMenu(
      { x: contextMenu.x, y: contextMenu.y },
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight },
    ));
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) return;
    contextMenuRef.current
      ?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
      ?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!contextMenuRef.current?.contains(event.target as Node)) closeContextMenu(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        closeContextMenu(true);
      }
    };
    const reposition = () => {
      const menu = contextMenuRef.current;
      if (!menu) return;
      const rect = menu.getBoundingClientRect();
      setContextMenuPosition(placeReaderContextMenu(
        { x: contextMenu.x, y: contextMenu.y },
        { width: rect.width, height: rect.height },
        { width: window.innerWidth, height: window.innerHeight },
      ));
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', reposition);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', reposition);
    };
  }, [contextMenu, closeContextMenu]);

  useEffect(() => () => clearLongPress(), [clearLongPress]);
  useEffect(() => {
    closeContextMenu(false);
  }, [bookId, line, closeContextMenu]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .links(bookId, line)
      .then((r) => !cancelled && setData(r))
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [bookId, line]);

  // תוכן השורה למפרש הווירטואלי «הערות»: בצורת הדף הוא אינו מוצע כלל
  // (page_shape_screen מנער את kNotesCommentatorTitle מהזמינים).
  useEffect(() => {
    if (isTzuratHaDaf) {
      setLineHtml('');
      setLineDatabaseNotes([]);
      return;
    }
    let cancelled = false;
    setLineHtml('');
    setLineDatabaseNotes([]);
    api
      .content(bookId, line, line)
      .then((r) => {
        if (cancelled) return;
        const current = r.lines.find((l) => l.lineIndex === line) ?? r.lines[0];
        setLineHtml(current?.content ?? '');
        setLineDatabaseNotes(current?.notes ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [bookId, line, isTzuratHaDaf]);

  // all commentators of the whole book (for the filter)
  useEffect(() => {
    let c = false;
    setBookCommentators([]);
    api
      .commentators(bookId)
      .then((r) => {
        if (c) return;
        setBookCommentators(r.commentators || []);
        if (r.counts || r.totalLines != null) setBookStats({ counts: r.counts ?? {}, totalLines: r.totalLines ?? 0 });
      })
      .catch(() => undefined);
    return () => {
      c = true;
    };
  }, [bookId]);

  useEffect(() => {
    try {
      localStorage.setItem(filterStorageKey, JSON.stringify(filterPreferences));
    } catch {
      /* best effort */
    }
  }, [filterStorageKey, filterPreferences]);

  // סנכרון שוטף מההגדרות: עדכוני סינון שמגיעים מחוץ לפאנל (למשל טוגלים בתפריט
  // ההקשר של הקורא) מוחלים מיד גם על הפאנל הפתוח. מיזוג לפי מפתח ספר — הערך
  // האחרון שנכתב להגדרות גובר; כתיבה חזרה להגדרות נעשית רק מ-updateBookPreference,
  // כדי שהאפקט לא ייצור לולאה.
  useEffect(() => {
    const remote = settings.commentaryFiltersByBook;
    if (!remote || typeof remote !== 'object') return;
    setFilterPreferences((local) => ({ ...local, ...remote }));
  }, [settings.commentaryFiltersByBook]);

  // פתיחת חלונית הסינון בבקשה מבחוץ: כל עלייה באות פותחת פעם אחת.
  const handledFilterPaneSignalRef = useRef(0);
  useEffect(() => {
    if (!filterPaneOpenSignal || filterPaneOpenSignal <= handledFilterPaneSignalRef.current) return;
    handledFilterPaneSignalRef.current = filterPaneOpenSignal;
    setShowFilter(true);
  }, [filterPaneOpenSignal]);

  // Keep Tzurat HaDaf preferences separate from the regular text reader preferences.
  const preferenceKey = isTzuratHaDaf ? `tzurat-hadaf:${String(bookId)}` : String(bookId);
  const pref = filterPreferences[preferenceKey] ?? { hidden: [], category: '' };
  const hidden = useMemo(() => new Set(pref.hidden), [pref.hidden]);
  const cat = pref.category;
  const updateBookPreference = useCallback(
    (patch: Partial<BookFilterPreference>) => {
      const next: FilterPreferences = {
        ...filterPreferences,
        [preferenceKey]: { ...(filterPreferences[preferenceKey] ?? { hidden: [], category: '' }), ...patch },
      };
      setFilterPreferences(next);
      updateSettings({ commentaryFiltersByBook: next });
    },
    [preferenceKey, filterPreferences, updateSettings],
  );

  const usingAll = !!data && (!data.links || data.links.length === 0) && !!data.allLinks?.length;
  const loadedLinks: CommentaryLink[] = useMemo(() => (data ? (usingAll ? data.allLinks! : data.links || []) : []), [data, usingAll]);
  // מפרשי-על (למשל שער הציון על רש״י): הקישורים שלהם אינם על השורה הראשית אלא
  // על שורות המפרש, ולכן הם נשלפים ומורכבים ברקע לפי המקור (super_commentary_links.dart).
  const [superLinks, setSuperLinks] = useState<ComposedSuperCommentaryLink[]>([]);
  // הודעת כשל אחת לכל (ספר, שורה) — לא להציף הודעות בעת rerender.
  const superFailuresNotifiedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    setSuperLinks([]);
  }, [bookId, line]);
  // שיוך מפרש-על ← הורה (הראשון זוכה, כמו superCommentatorParents במקור)
  // לצורך הצעתם לבחירה מפורשת בכרטיסיית המפרשים.
  const superCommentators = useMemo(
    () => superCommentatorParentsFromLinks(superLinks),
    [superLinks],
  );
  useEffect(() => {
    onSuperCommentatorsChange?.(superCommentators);
  }, [superCommentators, onSuperCommentatorsChange]);
  useEffect(() => {
    if (!library || loadedLinks.length === 0) return;
    let cancelled = false;
    const directCommentators = Array.from(new Set([
      ...bookCommentators,
      ...loadedLinks.map((link) => link.sourceBook),
      ...(data?.availableCommentators ?? []),
    ]));
    void runSuperCommentaryFlow({
      mainLine: line,
      mainBookTitle: bookTitle,
      mainLinks: loadedLinks,
      directCommentators,
      // הורי השרשרת: כל ספר מפרש ישיר בשורה שניתן ליישב לספר יחיד בקטלוג.
      resolveBook: (title) => findUniqueCommentaryBook(library.books, title),
      fetchParentLinks: (bookId, parentLine) => api.links(bookId, parentLine),
      isCancelled: () => cancelled,
    }).then((result) => {
      if (result.status !== 'completed') return;
      if (result.composed.length > 0) setSuperLinks(result.composed);
      if (result.failed > 0 && !superFailuresNotifiedRef.current.has(`${bookId}:${line}`)) {
        superFailuresNotifiedRef.current.add(`${bookId}:${line}`);
        toast('חלק מקישורי מפרשי-העל לא נטענו');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [library, loadedLinks, line, bookTitle, bookCommentators, data]);

  // מקור: lib/shortcuts/shortcut_validator.dart (reportErrorKey ← ctrl+shift+r) ו-
  // lib/text_book/view/page_shape/simple_text_viewer.dart (_handleCommentaryKeyEvent →
  // CommentaryKeyAction.reportError): קיצור המקשים לדיווח על טעות בספר פועל מחלונית
  // המפרשים כשיש טקסט מסומן בפריט מפרש והספר המדווח מזוהה יחיד בקטלוג. באתר,
  // בניגוד ליישום שולחני, האירוע אינו נבלע כשהפעולה אינה פועלת — קיצור הרענון
  // של הדפדפן נשמר למשתמש בכל שאר המקרים.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!matchesCommentaryReportShortcut(event)) return;
      const targetEl = event.target instanceof Element ? event.target : null;
      const anchorNode = window.getSelection()?.anchorNode ?? null;
      const anchorElement = anchorNode instanceof Element ? anchorNode : anchorNode?.parentElement ?? null;
      const item = anchorElement?.closest<HTMLElement>('[data-commentary-item]') ?? null;
      const sourceBook = item ? (item.getAttribute('data-commentary-book') || '').trim() : '';
      const reportLine = item ? Number(item.getAttribute('data-commentary-line')) : Number.NaN;
      const selectedText = window.getSelection()?.toString() ?? '';
      const action = resolveCommentaryReportShortcutAction({
        matches: true,
        inEditableTarget: Boolean(targetEl?.closest('input, textarea, select, [contenteditable="true"], [data-commentary-context-control]')),
        dialogOpen: Boolean(contextMenu) || Boolean(bookErrorReportContext) || settingsOpen,
        hasContainer: Boolean(panelContentRef.current),
        hasSelection: Boolean(selectedText.trim()),
        item: item ? { sourceBook, line: reportLine } : null,
      }, library?.books);
      if (action !== 'report' || !item) return;
      // ההקשר קפוא בזמן הקיצור, במקביל לנתיב תפריט ההקשר.
      event.preventDefault();
      setBookErrorReportContext({
        bookTitle: sourceBook,
        line: reportLine,
        selectedText,
      });
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [contextMenu, bookErrorReportContext, settingsOpen, library]);
  // Rashi and Tosafot remain available in the normal text reader but are intentionally
  // omitted from Tzurat HaDaf's separate commentator panel.
  const links: CommentaryLink[] = useMemo(
    () => {
      const base = isTzuratHaDaf ? loadedLinks.filter((link) => !isRashiOrTosafot(link.sourceBook)) : loadedLinks;
      if (superLinks.length === 0) return base;
      return [...base, ...superLinks];
    },
    [loadedLinks, isTzuratHaDaf, superLinks],
  );
  const categoryKeys = useMemo(() => Array.from(new Set(links.map((l) => l.category).filter(Boolean))), [links]);
  const categories = useMemo(() => ['הכל', ...categoryKeys], [categoryKeys]);
  useEffect(() => {
    onAvailableCategoriesChange?.(categoryKeys);
  }, [categoryKeys, onAvailableCategoriesChange]);
  const commentatorCategories = useMemo(() => {
    const groups = new Map<string, string[]>();
    const seen = new Set<string>();
    for (const link of links) {
      if (seen.has(link.sourceBook)) continue;
      seen.add(link.sourceBook);
      if (!groups.has(link.category)) groups.set(link.category, []);
      groups.get(link.category)!.push(link.sourceBook);
    }
    return Array.from(groups, ([category, names]) => ({ category, names }));
  }, [links]);
  useEffect(() => {
    onCommentatorCategoriesChange?.(commentatorCategories);
  }, [commentatorCategories, onCommentatorCategoriesChange]);
  const effCat = cat === '*' ? 'הכל' : cat && categories.includes(cat) ? cat : categoryKeys.includes('COMMENTARY') ? 'COMMENTARY' : 'הכל';

  const allowedSet = useMemo(
    () => allowedCommentators == null ? null : new Set(allowedCommentators),
    [allowedCommentators],
  );

  // כניסות המפרש הווירטואלי «הערות» לשורה הנוכחית — הערות HTML inline קודם,
  // ואחר כך הערות מסד (אינדקס מאוחד כמו ב-readerBookNotes).
  const inlineNotes = useMemo(
    () => collectInlineNoteEntries(lineHtml, lineDatabaseNotes),
    [lineHtml, lineDatabaseNotes],
  );
  const notesSelectedExplicitly = Boolean(allowedSet?.has(INLINE_NOTES_COMMENTATOR_TITLE));
  const notesVisible = useMemo(
    () => shouldShowInlineNotesSection({
      isTzuratHadaf: isTzuratHaDaf,
      noteCount: inlineNotes.length,
      allowed: allowedSet == null || allowedSet.has(INLINE_NOTES_COMMENTATOR_TITLE),
      hiddenByPreference: hidden.has(INLINE_NOTES_COMMENTATOR_TITLE),
    }),
    [isTzuratHaDaf, inlineNotes.length, allowedSet, hidden],
  );
  // דיווח זמינות לבעלים (כרטיסיית מפרשים) כדי שהשם «הערות» יוצע לבחירה גם שם.
  const inlineNotesAvailable = !isTzuratHaDaf && inlineNotes.length > 0;
  useEffect(() => {
    onInlineNotesAvailabilityChange?.(inlineNotesAvailable);
  }, [inlineNotesAvailable, onInlineNotesAvailabilityChange]);

  const allSources = useMemo(() => {
    const s = new Set<string>();
    const names = [
      ...bookCommentators,
      ...links.map((link) => link.sourceBook),
      ...(data?.availableCommentators || []),
      // המפרש הווירטואלי «הערות» מוצע לבחירה כשיש הערות לשורה (במקור: מצורף
      // לקבוצת 'שאר מפרשים' — groupByEra מציב אותו שם באופן אוטומטי).
      ...(inlineNotesAvailable ? [INLINE_NOTES_COMMENTATOR_TITLE] : []),
    ];
    for (const name of names) {
      if (isTzuratHaDaf && isRashiOrTosafot(name)) continue;
      s.add(name);
    }
    return Array.from(s);
  }, [bookCommentators, links, data?.availableCommentators, inlineNotesAvailable, isTzuratHaDaf]);

  // defer: הקלדה לא מסננת מיד את כל הרשימה (ביצועים)
  const qn = normalizeHe(useDeferredValue(q).trim());
  const visible = useMemo(() => {
    // קישורי מפרש-על מורכבים מוצגים גם בברירת המחדל (בלי בחירת קטגוריה
    // מפורשת): במקור הם מוצגים כמפרשים לכל דבר, גם כשסוגם SUPER_COMMENTARY.
    const composedDefaultVisible = !cat;
    const filtered = links.filter(
      (l) => (effCat === 'הכל' || l.category === effCat || (isComposedSuperCommentaryLink(l) && composedDefaultVisible)) && !hidden.has(l.sourceBook) &&
        (!allowedSet || allowedSet.has(l.sourceBook)) &&
        (!allowedCategories || allowedCategories.includes(l.category)) &&
        (!qn || normalizeHe(stripTags(l.text)).includes(qn) || normalizeHe(l.sourceBook).includes(qn)),
    );
    const groups = new Map<string, CommentaryLink[]>();
    for (const l of filtered) {
      if (!groups.has(l.sourceBook)) groups.set(l.sourceBook, []);
      groups.get(l.sourceBook)!.push(l);
    }
    return Array.from(groups.entries());
  }, [links, effCat, cat, hidden, allowedSet, allowedCategories, qn]);

  // ── פאנל הבחירה (CommentatorsSelectionPanel): קבוצות דורות, צ'יפים, מיון,
  //    'הצג את כל המפרשים' ומפרשים נדירים — כמו בתוכנה הרשמית ──
  // כלל מפרשים נדירים (kRareCommentatorMinBookLines=100, kRareCommentatorMinLinks=10):
  // בספרים מעל 100 שורות מפרש עם פחות מ-10 קישורים מוסתר מהבחירה,
  // אלא אם לשורה הנוכחית יש קישור ממנו.
  const rareHiddenSources = useMemo(() => {
    if (!bookStats || bookStats.totalLines <= 100) return new Set<string>();
    const lineSources = new Set(links.map((l) => l.sourceBook));
    return new Set(Object.keys(bookStats.counts).filter((t) => (bookStats.counts[t] ?? 0) < 10 && !lineSources.has(t)));
  }, [bookStats, links]);
  const selectionSources = useMemo(
    () => allSources.filter((s) => !rareHiddenSources.has(s)),
    [allSources, rareHiddenSources],
  );
  // קיבוץ המפרשים לפי דורות (buildCommentatorGroups): תורה שבכתב, חז"ל, גאונים,
  // ראשונים, אחרונים, מחברי זמננו — והשאר ב'שאר מפרשים'
  const selectionEraGroups = useMemo(() => groupByEra(selectionSources, generations), [selectionSources, generations]);
  // מיון (BookSortOrder): הסדר הקיים / לפי שם הספר / לפי שנת פטירה.
  // אין לנו נתוני פטירה — כמו במקור, שנים חסרות שומרות על סדר הקלט.
  const sortedSelectionGroups = useMemo(() => {
    if (sortOrder === 'catalog') return selectionEraGroups;
    const cmp = (a: string, b: string) => {
      if (sortOrder === 'alphabetic') return normalizeHe(a).localeCompare(normalizeHe(b), 'he');
      return 0; // chronological: אין שנים — נשאר סדר הקטלוג
    };
    return selectionEraGroups.map((g) => ({ era: g.era, names: [...g.names].sort(cmp) }));
  }, [selectionEraGroups, sortOrder]);
  // סוגי קישור לפי מפרש — לצ'יפי הסוגים
  const categoriesBySource = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const l of links) {
      const arr = m.get(l.sourceBook) ?? [];
      if (!arr.includes(l.category)) arr.push(l.category);
      m.set(l.sourceBook, arr);
    }
    return m;
  }, [links]);
  // 'על <book>': מפרשים ישירים על הספר — 'רשי על בראשית' לבראשית, או מפרש
  // בלי 'על ...' בשם (תורה שבכתב/תרגום ישיר)
  const directOnBook = useMemo(() => {
    const bt = normalizeHe(bookTitle);
    return new Set(selectionSources.filter((name) => {
      const n = normalizeHe(name);
      if (!n.includes(' על ')) return true;
      const base = n.split(' על ').pop() ?? '';
      return base === bt || base.startsWith(`${bt} `);
    }));
  }, [selectionSources, bookTitle]);
  const selSearchQ = normalizeHe(selSearch.trim());
  const filteredSelectionGroups = useMemo(() => {
    return sortedSelectionGroups
      .map((g) => ({ ...g, names: g.names.filter((name) => {
        const eraOk = eraFilter.length === 0 || eraFilter.includes(g.era) || (eraFilter.includes(`על ${bookTitle}`) && directOnBook.has(name));
        const typeOk = typeFilter.length === 0 || (categoriesBySource.get(name)?.some((c) => typeFilter.includes(c)) ?? false);
        const searchOk = !selSearchQ || normalizeHe(name).includes(selSearchQ);
        return eraOk && typeOk && searchOk;
      }) }))
      .filter((g) => g.names.length > 0);
  }, [sortedSelectionGroups, eraFilter, typeFilter, selSearchQ, bookTitle, directOnBook, categoriesBySource]);
  const eraChipItems = useMemo(
    () => [
      ...['תורה שבכתב', 'חז"ל', 'גאונים', 'ראשונים', 'אחרונים', 'מחברי זמננו'].filter((era) => selectionEraGroups.some((g) => g.era === era && g.names.length > 0)),
      `על ${bookTitle}`,
    ],
    [selectionEraGroups, bookTitle],
  );
  const typeChipItems = useMemo(
    () => Array.from(new Set(links.map((l) => l.category).filter(Boolean))).map((c) => ({ key: c, label: catLabel(c) })),
    [links],
  );
  const allVisibleSelected = useMemo(
    () => selectionSources.length > 0 && selectionSources.every((name) => !hidden.has(name)),
    [selectionSources, hidden],
  );
  const setSourceVisible = (name: string, visible: boolean) => {
    const next = new Set(hidden);
    if (visible) next.delete(name);
    else next.add(name);
    updateBookPreference({ hidden: Array.from(next) });
  };
  const toggleAllVisible = (v: boolean) => {
    if (v) updateBookPreference({ hidden: [] });
    else updateBookPreference({ hidden: [...selectionSources] });
  };
  const eraSelectAllLabel = (era: string) => {
    switch (era) {
      case 'תורה שבכתב': return 'הצג את כל התורה שבכתב';
      case 'חז"ל': return 'הצג את כל חז"ל';
      case 'גאונים': return 'הצג את כל הגאונים';
      case 'ראשונים': return 'הצג את כל הראשונים';
      case 'אחרונים': return 'הצג את כל האחרונים';
      case 'מחברי זמננו': return 'הצג את כל מחברי זמננו';
      default: return 'הצג את כל שאר המפרשים';
    }
  };
  const eraAllSelected = (era: string) => {
    const names = selectionEraGroups.find((g) => g.era === era)?.names ?? [];
    return names.length > 0 && names.every((n) => !hidden.has(n));
  };
  const toggleEraAll = (era: string, v: boolean) => {
    const names = selectionEraGroups.find((g) => g.era === era)?.names ?? [];
    const next = new Set(hidden);
    if (v) for (const n of names) next.delete(n);
    else for (const n of names) next.add(n);
    updateBookPreference({ hidden: Array.from(next) });
  };
  const toggleEraChip = (chip: string) => {
    setEraFilter((prev) => (prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip]));
  };
  const toggleTypeChip = (key: string) => {
    setTypeFilter((prev) => (prev.includes(key) ? prev.filter((c) => c !== key) : [...prev, key]));
  };
  const SORT_OPTIONS: Array<{ value: 'catalog' | 'alphabetic' | 'chronological'; label: string }> = [
    { value: 'catalog', label: 'הסדר הקיים' },
    { value: 'alphabetic', label: 'לפי שם הספר' },
    { value: 'chronological', label: 'לפי שנת פטירת המחברים' },
  ];

  // ── קיפול קבוצות מפרש בתצוגה (expansionStates): כותרת המפרש פותחת/סוגרת,
  //    כפתור הרחב/כווץ הכל קובע את ברירת המחדל — כמו בתוכנה ──
  const [groupOpenOverrides, setGroupOpenOverrides] = useState<Map<string, boolean>>(new Map());
  const [defaultGroupOpen, setDefaultGroupOpen] = useState(true);
  const allGroupsOpen = visible.every(([src]) => (groupOpenOverrides.has(src) ? groupOpenOverrides.get(src)! : defaultGroupOpen));
  const toggleAllGroups = useCallback(() => {
    setDefaultGroupOpen((prev) => {
      setGroupOpenOverrides(new Map());
      return !prev;
    });
  }, []);
  const isGroupOpen = (src: string) => (groupOpenOverrides.has(src) ? groupOpenOverrides.get(src)! : defaultGroupOpen);
  const toggleGroupOpen = (src: string) => {
    setGroupOpenOverrides((prev) => {
      const n = new Map(prev);
      n.set(src, !(groupOpenOverrides.has(src) ? groupOpenOverrides.get(src)! : defaultGroupOpen));
      return n;
    });
  };
  // 'המפרש הבא': גלילה לכותרת המפרש הבאה מתחת לנקודת הצפייה
  const scrollToNextCommentator = () => {
    const container = panelContentRef.current;
    if (!container) return;
    const headers = Array.from(container.querySelectorAll<HTMLElement>('[data-commentator-header="true"]'));
    if (!headers.length) return;
    const threshold = container.getBoundingClientRect().top + 4;
    const target = headers.find((h) => h.getBoundingClientRect().top > threshold) ?? headers[0];
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // ניווט בין תוצאות החיפוש הפנימי (SearchResultNavigator)
  useEffect(() => {
    if (!internalSearchMatchId) return;
    const frame = window.requestAnimationFrame(() => {
      const target = panelContentRef.current?.querySelector<HTMLElement>(`[data-commentary-search-id="${CSS.escape(internalSearchMatchId)}"]`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [internalSearchMatchId]);
  const navigateSearch = (dir: 1 | -1) => {
    if (!searchMatches.length) return;
    const next = (searchNavIndex + dir + searchMatches.length) % searchMatches.length;
    setSearchNavIndex(next);
    setInternalSearchMatchId(searchMatches[next].id);
  };
  // כרטיסיית קישורים — כל הקישורים (פירושים + הפניות/מסורת הש״ס) כרשימה שטוחה
  const linksTabItems = useMemo(() => [...links, ...(data?.references ?? [])], [links, data]);

  const linkIndexes = useMemo(() => new Map(links.map((link, index) => [link, index] as const)), [links]);
  const searchMatches = useMemo(
    () => buildCommentarySearchMatches(links, q, {
      allowedCommentators,
      allowedCategories,
      hiddenCommentators: hidden,
      category: effCat,
      includeComposedSuper: !cat,
    }),
    [links, q, allowedCommentators, allowedCategories, hidden, effCat, cat],
  );

  useEffect(() => {
    onSearchMatchesChange?.(searchMatches);
  }, [searchMatches, onSearchMatchesChange]);

  useEffect(() => {
    if (!selectedSearchMatchId) return;
    const frame = window.requestAnimationFrame(() => {
      const rows = panelContentRef.current?.querySelectorAll<HTMLElement>('[data-commentary-search-id]');
      const target = rows ? Array.from(rows).find((row) => row.getAttribute('data-commentary-search-id') === selectedSearchMatchId) : null;
      if (!target) return;
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedSearchMatchId, searchMatches, line]);

  const toggleSource = (s: string) => {
    const next = new Set(hidden);
    if (next.has(s)) next.delete(s);
    else next.add(s);
    updateBookPreference({ hidden: Array.from(next) });
  };

  const setMode = (m: Expand) => {
    setExpand(m);
    setOpenItems(new Set());
  };
  const itemKey = (src: string, i: number) => `${src}#${i}`;
  const isOpen = (k: string) => (expand === 'all' ? !openItems.has(k) : openItems.has(k));
  const toggleItem = (k: string) =>
    setOpenItems((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const myNotes = notes.filter((n) => String(n.bookId) === String(bookId) && n.line === line);

  const renderText = (l: CommentaryLink, k: string) => {
    const open = isOpen(k);
    const full = processHtml(l.text, opts);
    const fullHtml = qn ? highlight(full, q) : full;
    // פריט מפרש שהיעד שלו טווח רב-שורות (lineEnd מתוך link_range) — גוף מלא
    // עם כל שורות הטווח דרך api.content, מקביל ל-contentLines במקור.
    // בלי טווח (או בזמן טעינה/כשל בתוך הרכיב) — תצוגת שורה יחידה כרגיל.
    const anchoredFullText = hasCommentaryTargetRange(l) ? (
      <CommentaryRangeText
        link={l}
        lineEnd={l.lineEnd}
        books={library?.books ?? null}
        opts={opts}
        q={q}
        qn={qn}
        onOpenTarget={openCommentaryAnchorTarget}
        onUnavailable={toast}
      />
    ) : (
      <CommentaryAnchorText
        link={l}
        html={fullHtml}
        books={library?.books ?? null}
        linkedAnchor={buildCommentaryLinkedAnchorSpan(l)}
        onOpenTarget={openCommentaryAnchorTarget}
        onUnavailable={toast}
      />
    );
    if (open) return anchoredFullText;
    const plain = stripTags(processHtml(l.text, opts));
    const words = plain.split(/\s+/).filter(Boolean);
    const short = qn ? snippetAround(plain, q, 8) : words.slice(0, PARTIAL_WORDS).join(' ') + (words.length > PARTIAL_WORDS ? '…' : '');
    if (!qn && words.length <= PARTIAL_WORDS && expand !== 'none') return anchoredFullText;
    return (
      <span>
        <span dangerouslySetInnerHTML={{ __html: qn ? highlight(short, q) : short }} />{' '}
        <button onClick={() => toggleItem(k)} className="text-xs text-primary hover:underline" style={{ fontFamily: 'Heebo' }}>
          עוד
        </button>
      </span>
    );
  };

  const contextMenuActions = contextMenu
    ? contextMenu.kind === 'personal-note'
      ? getPersonalNoteContextMenuActions(contextMenu.noteText || '')
      : contextMenu.kind === 'personal-note-editor'
        ? getPersonalNoteEditorContextMenuActions({
            hasSelection: (contextMenu.selectionEnd ?? 0) > (contextMenu.selectionStart ?? 0),
            hasText: (contextMenu.noteText || '').length > 0,
          })
        : contextMenu.kind === 'inline-note'
          ? getInlineNoteContextMenuActions({
              hasSelection: Boolean(contextMenu.selectedText),
              hasNikudSelection: hasNikudOrTeamim(contextMenu.selectedText),
            })
          : getCommentaryContextMenuActions({
            hasSelection: Boolean(contextMenu.selectedText),
            hasNikudSelection: hasNikudOrTeamim(contextMenu.selectedText),
            hasParagraph: Boolean(contextMenu.paragraphText),
            hasCommentary: Boolean(contextMenu.sourceBook),
            canOpenInBackground: Boolean(
              library && findUniqueCommentaryBook(library.books, contextMenu.sourceBook),
            ),
            canReportBookError: canReportCommentaryBookError(library?.books, contextMenu.sourceBook),
            canReportTarget: Boolean(String(contextMenu.sourceBookId ?? '').trim() && contextMenu.sourceBookTitle?.trim() && contextMenu.sourceBook.trim() && contextMenu.line > 0 && (contextMenu.sourceLine ?? 0) > 0),
          })
    : [];
  const isCommentaryContextMenu = contextMenu?.kind === 'commentary';
  const quickContextMenuActions = isCommentaryContextMenu
    ? contextMenuActions.filter(
        (action) => action.id === 'search-selection' || action.id === 'copy-selection',
      )
    : [];
  const listContextMenuActions = isCommentaryContextMenu
    ? contextMenuActions.filter(
        (action) => action.id !== 'search-selection' && action.id !== 'copy-selection',
      )
    : contextMenuActions;

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-surface">
      {showToolbar && (
        // שורת הלשוניות (PanelTabHeader): מפרשים / קישורים / הערות + סגירה
        <div dir="rtl" className="flex h-11 shrink-0 items-center gap-0.5 border-b border-outline-variant bg-surface px-1">
          <button
            type="button"
            onClick={() => setActiveTab('commentators')}
            aria-current={activeTab === 'commentators' ? 'page' : undefined}
            className={`flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition ${
              activeTab === 'commentators' ? 'bg-sec-container text-on-sec-container' : 'text-on-variant hover:bg-surface-3'
            }`}
          >
            <Book size={16} /> מפרשים
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('links')}
            aria-current={activeTab === 'links' ? 'page' : undefined}
            className={`flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition ${
              activeTab === 'links' ? 'bg-sec-container text-on-sec-container' : 'text-on-variant hover:bg-surface-3'
            }`}
          >
            <Link2 size={16} /> קישורים
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            aria-current={activeTab === 'notes' ? 'page' : undefined}
            className={`flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition ${
              activeTab === 'notes' ? 'bg-sec-container text-on-sec-container' : 'text-on-variant hover:bg-surface-3'
            }`}
          >
            <StickyNote size={16} /> הערות
          </button>
          <div className="flex-1" />
          {onClosePane && (
            <Otip
              type="button"
              onClick={onClosePane}
              label="סגור את החלונית"
              aria-label="סגור את החלונית"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3"
            >
              <X size={20} />
            </Otip>
          )}
        </div>
      )}

      {showToolbar && activeTab === 'commentators' && (
        // סרגל הכלים (CommentaryPanelToolbar) מתחת ללשוניות — כמו בתוכנה:
        // בחירת מפרשים, הרחב/כווץ את כל המפרשים, פתח כרטיסייה, המפרש הבא,
        // חיפוש, הקטן/הגדל גודל, תצוגת הטקסט (א׳ עם ניקוד).
        <div dir="rtl" className="relative flex h-11 shrink-0 items-center gap-0.5 border-b border-outline-variant bg-surface px-1">
          <Otip
            type="button"
            onClick={() => setShowFilter((s) => !s)}
            label="בחירת מפרשים"
            aria-label="בחירת מפרשים"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              showFilter ? 'bg-sec-container text-on-sec-container' : 'text-on-variant hover:bg-surface-3'
            }`}
          >
            <LayoutList size={20} />
          </Otip>
          <Otip
            type="button"
            onClick={toggleAllGroups}
            label={allGroupsOpen ? 'כווץ את כל המפרשים' : 'הרחב את כל המפרשים'}
            aria-label={allGroupsOpen ? 'כווץ את כל המפרשים' : 'הרחב את כל המפרשים'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3"
          >
            {allGroupsOpen ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
          </Otip>
          {onOpenInNewTab && (
            <Otip
              type="button"
              onClick={onOpenInNewTab}
              label="פתח כרטיסיית מפרשים"
              aria-label="פתח כרטיסיית מפרשים"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3"
            >
              <ExternalLink size={20} />
            </Otip>
          )}
          <Otip
            type="button"
            onClick={scrollToNextCommentator}
            disabled={visible.length === 0}
            label="המפרש הבא"
            aria-label="המפרש הבא"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3 disabled:pointer-events-none disabled:opacity-40"
          >
            <ArrowDown size={20} />
          </Otip>
          <Otip
            type="button"
            onClick={() => setSearchOpen((s) => !s)}
            label="חיפוש"
            aria-label="חיפוש במפרשים"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${searchOpen ? 'bg-sec-container text-on-sec-container' : 'text-on-variant hover:bg-surface-3'}`}
          >
            <Search size={20} />
          </Otip>
          <div className="flex-1" />
          <Otip
            type="button"
            onClick={() => updateSettings({ commentaryFontSize: Math.max(10, Math.round(Number(settings.commentaryFontSize) || 17) - 1) })}
            label="הקטן את גודל הטקסט"
            aria-label="הקטן את גודל הטקסט"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3"
          >
            <ZoomOut size={20} />
          </Otip>
          <Otip
            type="button"
            onClick={() => updateSettings({ commentaryFontSize: Math.min(40, Math.round(Number(settings.commentaryFontSize) || 17) + 1) })}
            label="הגדל את גודל הטקסט"
            aria-label="הגדל את גודל הטקסט"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3"
          >
            <ZoomIn size={20} />
          </Otip>
          <Otip
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            label="תצוגת הטקסט: ניקוד, טעמים, פיסוק, ציוני מפרשים ושמות הקודש"
            aria-label="תצוגת הטקסט"
            aria-expanded={settingsOpen}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${settingsOpen ? 'bg-sec-container text-on-sec-container' : 'text-on-variant hover:bg-surface-3'}`}
          >
            <AlefMarkIcon variant="nikud" size={20} />
          </Otip>

          {/* פאנל תצוגת הטקסט (TextDisplayPopupPanel, רוחב 300) — השורות שבתוכנה:
              ניקוד, טעמי המקרא (כמו הניקוד), סימני פיסוק, ציוני המפרשים, שמות הקודש;
              Esc סוגר, ושורת הסבר עם איפוס בתחתית */}
          {settingsOpen && (
            <div
              dir="rtl"
              className="menu-panel absolute left-2 top-11 z-30 w-[300px] rounded-lg border border-outline-variant bg-surface shadow-xl"
              role="dialog"
              aria-label="תצוגת הטקסט"
            >
              <div className="px-3 pb-2 pt-3">
                <div className="text-[18px] font-bold text-primary">תצוגת הטקסט</div>
                <div className="mt-0.5 text-xs text-on-variant">מפרשים</div>
              </div>
              <div className="border-t border-outline-variant" />
              <div className="px-2 py-1.5">
                <div className="flex items-center gap-2 py-1">
                  <span className="shrink-0 text-on-variant"><AlefMarkIcon variant="nikud" size={17} /></span>
                  <span className="min-w-0 flex-1 text-[13px]">ניקוד</span>
                  <Switch checked={(settings.nikudPolicy || 'all') !== 'none'} onChange={(v) => updateSettings({ nikudPolicy: v ? 'all' : 'none' })} />
                </div>
                <div className="flex items-center gap-2 py-1">
                  <span className="shrink-0 text-on-variant"><AlefMarkIcon variant="taamim" size={17} /></span>
                  <span className="min-w-0 flex-1 text-[13px]">טעמי המקרא</span>
                  <button
                    type="button"
                    onClick={() => updateSettings({ teamimFollowNikud: settings.teamimFollowNikud === false })}
                    aria-pressed={settings.teamimFollowNikud !== false}
                    className={`h-8 shrink-0 rounded-full px-3 text-xs transition-colors ${
                      settings.teamimFollowNikud !== false
                        ? 'border-[1.5px] border-primary bg-sec-container font-semibold text-primary'
                        : 'border border-outline-variant text-on-variant hover:bg-surface-3'
                    }`}
                  >
                    כמו הניקוד
                  </button>
                  <Switch
                    checked={settings.teamimFollowNikud !== false ? (settings.nikudPolicy || 'all') !== 'none' : settings.showTeamim !== false}
                    onChange={(v) => updateSettings({ showTeamim: v, teamimFollowNikud: false })}
                  />
                </div>
                <div className="flex items-center gap-2 py-1">
                  <span className="shrink-0 text-on-variant"><AlefMarkIcon variant="punctuation" size={17} /></span>
                  <span className="min-w-0 flex-1 text-[13px]">סימני פיסוק</span>
                  <Switch checked={settings.showPunctuation !== false} onChange={(v) => updateSettings({ showPunctuation: v })} />
                </div>
                <div className="flex items-center gap-2 py-1">
                  <span className="shrink-0 text-on-variant"><AlefMarkIcon variant="plain" size={17} /></span>
                  <span className="min-w-0 flex-1 text-[13px]">ציוני המפרשים</span>
                  <Switch checked={settings.showCommentaryMarkers !== false} onChange={(v) => updateSettings({ showCommentaryMarkers: v })} />
                </div>
                <div className="flex items-center gap-2 py-1">
                  <span className="shrink-0 text-on-variant"><AlefMarkIcon variant="crown" size={17} /></span>
                  <span className="min-w-0 flex-1 text-[13px]">שמות הקודש</span>
                  <Switch checked={settings.holyNamesShown !== false} onChange={(v) => updateSettings({ holyNamesShown: v })} />
                </div>
              </div>
              <div className="border-t border-outline-variant" />
              <div className="flex items-center gap-2 px-3 py-2 text-[11px] text-on-variant">
                <Info size={13} className="shrink-0" />
                <span className="flex-1">השינויים נשמרים בהגדרות שלך</span>
                <Otip
                  type="button"
                  onClick={() => updateSettings({ nikudPolicy: 'all', showTeamim: true, teamimFollowNikud: true, showPunctuation: true, showCommentaryMarkers: true, holyNamesShown: true })}
                  className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-on-variant hover:bg-surface-3"
                  label="איפוס"
                  aria-label="איפוס תצוגת הטקסט"
                >
                  <RotateCcw size={13} />
                  איפוס
                </Otip>
              </div>
            </div>
          )}
        </div>
      )}

      {showToolbar && activeTab === 'commentators' && searchOpen && (
        <div className="border-b border-outline-variant px-2 py-1.5">
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-variant" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="חפש בתוך המפרשים המוצגים..."
              className="h-8 w-full rounded-lg border border-outline-variant bg-surface-1 pr-8 pl-24 text-xs outline-none focus:border-primary"
            />
            <div className="absolute left-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
              {q.trim() && (
                <>
                  <span className="px-1 text-[11px] tabular-nums text-on-variant">{searchMatches.length ? `${Math.min(searchNavIndex + 1, searchMatches.length)}/${searchMatches.length}` : '0/0'}</span>
                  <Otip
                    onClick={() => navigateSearch(-1)}
                    disabled={!searchMatches.length}
                    label="התוצאה הקודמת"
                    aria-label="התוצאה הקודמת"
                    className="rounded p-0.5 text-on-variant hover:bg-surface-3 disabled:pointer-events-none disabled:opacity-40"
                  >
                    <ChevronRight size={14} />
                  </Otip>
                  <Otip
                    onClick={() => navigateSearch(1)}
                    disabled={!searchMatches.length}
                    label="התוצאה הבאה"
                    aria-label="התוצאה הבאה"
                    className="rounded p-0.5 text-on-variant hover:bg-surface-3 disabled:pointer-events-none disabled:opacity-40"
                  >
                    <ChevronLeft size={14} />
                  </Otip>
                </>
              )}
              <Otip onClick={() => { setQ(''); setSearchOpen(false); }} label="סגור חיפוש" aria-label="סגור חיפוש" className="rounded p-0.5 text-on-variant hover:bg-surface-3">
                <X size={14} />
              </Otip>
            </div>
          </div>
        </div>
      )}

      {showToolbar && activeTab === 'commentators' && showFilter && (
        <div dir="rtl" className="flex min-h-0 flex-1 flex-col border-b border-outline-variant">
          {/* שורת הצ'יפים: דורות | מפריד | סוגי קישור — שני צירי סינון נפרדים */}
          <div className="flex items-stretch gap-2 border-b border-outline-variant px-3 py-1.5">
            <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
              {eraChipItems.map((chip) => (
                <button
                  key={chip}
                  onClick={() => toggleEraChip(chip)}
                  className={`shrink-0 rounded-lg border px-2.5 py-0.5 text-xs transition ${
                    eraFilter.includes(chip) ? 'border-transparent bg-sec-container text-on-sec-container' : 'border-outline-variant text-on-variant hover:bg-surface-3'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
            <div className="w-px shrink-0 bg-outline-variant" />
            <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
              {typeChipItems.map((chip) => (
                <button
                  key={chip.key}
                  onClick={() => toggleTypeChip(chip.key)}
                  className={`shrink-0 rounded-lg border px-2.5 py-0.5 text-xs transition ${
                    typeFilter.includes(chip.key) ? 'border-transparent bg-sec-container text-on-sec-container' : 'border-outline-variant text-on-variant hover:bg-surface-3'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
          {/* כותרת 'מפרשים על <book>' + חיפוש נפתח + מיון (NavTreeHeader) */}
          <div className="flex items-center justify-between border-b border-outline-variant px-3 py-1.5">
            <span className="text-sm font-semibold">מפרשים על {bookTitle}</span>
            <div className="relative flex items-center gap-1">
              {selSearchOpen && (
                <input
                  autoFocus
                  value={selSearch}
                  onChange={(e) => setSelSearch(e.target.value)}
                  placeholder="סינון מפרשים..."
                  className="h-7 w-40 rounded-lg border border-outline-variant bg-surface-1 px-2 text-xs outline-none focus:border-primary"
                />
              )}
              <Otip
                type="button"
                onClick={() => setSelSearchOpen((v) => !v)}
                label="חיפוש ברשימה"
                aria-label="חיפוש ברשימה"
                className={`flex h-[26px] w-[26px] items-center justify-center rounded-lg ${selSearchOpen ? 'bg-sec-container text-on-sec-container' : 'text-on-variant hover:bg-surface-3'}`}
              >
                <Search size={16} />
              </Otip>
              <Otip
                type="button"
                onClick={() => setSortMenuOpen((v) => !v)}
                label="מיון ספרים ומפרשים"
                aria-label="מיון ספרים ומפרשים"
                aria-expanded={sortMenuOpen}
                className={`flex h-[26px] w-[26px] items-center justify-center rounded-lg ${sortOrder !== 'catalog' ? 'bg-sec-container text-on-sec-container' : 'text-on-variant hover:bg-surface-3'}`}
              >
                <ArrowUpDown size={16} />
              </Otip>
              {sortMenuOpen && (
                <div className="absolute left-0 top-7 z-20 w-max min-w-[150px] max-w-[min(340px,calc(100vw-16px))] rounded-lg border border-outline-variant bg-surface py-2 shadow-lg">
                  {SORT_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => { setSortOrder(option.value); setSortMenuOpen(false); }}
                      className={`flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-surface-3 ${sortOrder === option.value ? 'font-semibold text-primary' : 'text-on-surface'}`}
                    >
                      {option.label}
                      {sortOrder === option.value && <Check size={18} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {/* הרשימה: 'הצג את כל המפרשים', כותרות דורות, 'הצג את כל ה<דור>', שורות מפרשים */}
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5">
            {allSources.length === 0 && (
              <div className="p-6 text-center text-sm text-on-variant">אין מפרשים</div>
            )}
            {filteredSelectionGroups.length === 0 && allSources.length > 0 && (
              <div className="p-6 text-center text-sm text-on-variant">לא נמצאו מפרשים תואמים</div>
            )}
            {selectionSources.length > 0 && (
              <div className="mt-1 flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-surface-3">
                <button type="button" onClick={() => toggleAllVisible(!allVisibleSelected)} className="min-w-0 flex-1 text-start text-[13px]">
                  הצג את כל המפרשים
                </button>
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={(e) => toggleAllVisible(e.target.checked)}
                  aria-label="הצג את כל המפרשים"
                  className="h-4 w-4 shrink-0 accent-primary"
                />
              </div>
            )}
            {filteredSelectionGroups.map((g) => (
              <div key={g.era}>
                <div className="mt-2 px-1.5 text-[11px] font-bold text-on-variant">{g.era}</div>
                <div className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-surface-3">
                  <button type="button" onClick={() => toggleEraAll(g.era, !eraAllSelected(g.era))} className="min-w-0 flex-1 truncate text-start text-[13px]">
                    {eraSelectAllLabel(g.era)}
                  </button>
                  <input
                    type="checkbox"
                    checked={eraAllSelected(g.era)}
                    onChange={(e) => toggleEraAll(g.era, e.target.checked)}
                    aria-label={eraSelectAllLabel(g.era)}
                    className="h-4 w-4 shrink-0 accent-primary"
                  />
                </div>
                {g.names.map((name) => (
                  <div key={name} className="flex items-center justify-between rounded-lg px-4 py-1 hover:bg-surface-3">
                    <Otip
                      type="button"
                      onClick={() => setSourceVisible(name, hidden.has(name))}
                      className={`min-w-0 flex-1 truncate text-start text-[13px] ${hidden.has(name) ? 'text-on-variant' : ''}`}
                      label={name}
                    >
                      {name}
                    </Otip>
                    <input
                      type="checkbox"
                      checked={!hidden.has(name)}
                      onChange={(e) => setSourceVisible(name, e.target.checked)}
                      aria-label={name}
                      className="h-4 w-4 shrink-0 accent-primary"
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <div ref={panelContentRef} dir="rtl" className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {activeTab === 'links' && (
          <div>
            {linksTabItems.length === 0 ? (
              <div className="p-6 text-center text-sm text-on-variant">אין קישורים לשורה זו</div>
            ) : (
              linksTabItems.map((l, i) => (
                <button
                  key={`${l.sourceBook}:${i}`}
                  onClick={() => openBookByTitle(l.sourceBook, l.line)}
                  className="mb-1 flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-start hover:bg-surface-3"
                >
                  <span className="mt-1 shrink-0 text-on-variant"><ArrowDown size={13} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-primary">{l.sourceBook}</span>
                    {l.dibburHamatchil && (
                      <span className="mt-0.5 block truncate text-xs text-on-variant">{l.dibburHamatchil}</span>
                    )}
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        {activeTab === 'notes' && (
        <>
        {/* personal notes */}
        <section className="mb-3 rounded-lg border border-dashed border-outline-variant bg-surface-1 px-2.5 py-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 text-[11px] font-medium text-on-variant">
              <PenLine size={12} /> חידושי תורה
              {myNotes.length > 0 && <span className="opacity-70">({myNotes.length})</span>}
            </div>
            {noteDraft === null && (
              <button onClick={() => { setNoteDraft(''); setEditingId(undefined); }} className="text-[11px] text-primary hover:underline">
                + הוסף
              </button>
            )}
          </div>
          {noteDraft !== null && (
            <div className="mb-2">
              <textarea
                ref={noteEditorRef}
                autoFocus
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  openPersonalNoteEditorContextMenuAt(
                    event.clientX,
                    event.clientY,
                    event.currentTarget,
                    event.currentTarget.value,
                    event.currentTarget.selectionStart,
                    event.currentTarget.selectionEnd,
                  );
                }}
                onKeyDown={(event) => {
                  if (!isReaderContextMenuShortcut(event.key, event.shiftKey)) return;
                  event.preventDefault();
                  const rect = event.currentTarget.getBoundingClientRect();
                  openPersonalNoteEditorContextMenuAt(
                    rect.left,
                    rect.bottom,
                    event.currentTarget,
                    event.currentTarget.value,
                    event.currentTarget.selectionStart,
                    event.currentTarget.selectionEnd,
                  );
                }}
                aria-label={`עריכת הערה אישית על ${heRef || bookTitle}`}
                aria-haspopup="menu"
                aria-keyshortcuts="ContextMenu Shift+F10"
                rows={4}
                placeholder={`חידוש על ${heRef || bookTitle}…`}
                className="w-full rounded-lg border border-outline-variant bg-surface p-2 text-[15px] outline-none focus:border-primary"
                style={{ fontFamily: fontStack(settings.commentaryFontFamily) }}
              />
              <div className="mt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={(event) => {
                    const editor = noteEditorRef.current;
                    if (!editor) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    openPersonalNoteEditorContextMenuAt(
                      rect.left,
                      rect.bottom,
                      editor,
                      editor.value,
                      editor.selectionStart,
                      editor.selectionEnd,
                    );
                  }}
                  aria-label="אפשרויות עריכת הערה"
                  aria-haspopup="menu"
                  aria-expanded={contextMenu?.kind === 'personal-note-editor'}
                  title="אפשרויות עריכה"
                  className="rounded-lg p-1 text-on-variant hover:bg-surface-3"
                >
                  <MoreVertical size={13} />
                </button>
                <button onClick={() => { setNoteDraft(null); setEditingId(undefined); }} className="rounded-lg px-3 py-1 text-xs text-on-variant hover:bg-surface-3">ביטול</button>
                <button
                  onClick={() => {
                    if (!noteDraft.trim()) return;
                    saveNote({ id: editingId, bookId, line, heRef, text: noteDraft.trim() });
                    setNoteDraft(null);
                    setEditingId(undefined);
                    toast('החידוש נשמר');
                  }}
                  className="flex items-center gap-1 rounded-lg bg-primary px-3 py-1 text-xs text-on-primary"
                >
                  <Check size={13} /> שמור
                </button>
              </div>
            </div>
          )}
          {myNotes.map((n) => (
            <div key={n.id} className="group mt-1 flex gap-1.5 rounded-lg bg-surface px-2 py-1">
              <div
                tabIndex={0}
                aria-label={`תוכן הערה אישית: ${bookTitle}`}
                onContextMenu={(event) => {
                  event.preventDefault();
                  openPersonalNoteContextMenuAt(event.clientX, event.clientY, event.currentTarget, n.id, n.text);
                }}
                onKeyDown={(event) => {
                  if (!isReaderContextMenuShortcut(event.key, event.shiftKey)) return;
                  event.preventDefault();
                  const rect = event.currentTarget.getBoundingClientRect();
                  openPersonalNoteContextMenuAt(rect.left, rect.bottom, event.currentTarget, n.id, n.text);
                }}
                className="book-text min-w-0 flex-1 whitespace-pre-wrap rounded-sm/50"
                style={{ fontFamily: fontStack(settings.commentaryFontFamily), fontSize: Math.max(12, settings.commentaryFontSize - 3), lineHeight: 1.45 }}
              >
                {n.text}
              </div>
              <div className="flex shrink-0 flex-col gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <Otip
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    openPersonalNoteContextMenuAt(rect.left, rect.bottom, event.currentTarget, n.id, n.text);
                  }}
                  aria-label={`אפשרויות הערה אישית: ${bookTitle}`}
                  aria-haspopup="menu"
                  aria-expanded={contextMenu?.itemKey === `personal-note:${n.id}`}
                  label="העתק הערה"
                  className="rounded-lg p-0.5 hover:bg-surface-3"
                >
                  <MoreVertical size={11} />
                </Otip>
                <Otip onClick={() => { setNoteDraft(n.text); setEditingId(n.id); }} className="rounded-lg p-0.5 hover:bg-surface-3" label="ערוך"><PenLine size={11} /></Otip>
                <Otip onClick={() => deleteNote(n.id)} className="rounded-lg p-0.5 hover:bg-surface-3 hover:text-error" label="מחק"><Trash2 size={11} /></Otip>
              </div>
            </div>
          ))}
        </section>
        </>
        )}

        {activeTab === 'commentators' && !showFilter && (
        <>
        {loading && !data && <Spinner />}
        {error && <div className="text-sm text-error">{error}</div>}
        {!loading && !error && data && visible.length === 0 && (
          <div className="p-6 text-center text-sm text-on-variant">{qn ? 'אין מפרשים התואמים לחיפוש' : notesSelectedExplicitly ? 'אין הערות לקטע זה' : 'אין מפרשים לשורה זו'}</div>
        )}
        {usingAll && visible.length > 0 && <div className="mb-2 text-xs text-on-variant">מפרשים בסביבת השורה</div>}
        <div style={{ opacity: loading ? 0.5 : 1 }} className="transition-opacity">
          {/* רשימת תצוגה: קבוצות לפי מפרש בלבד (בלי כותרות דורות) —
              כותרת קבוצה כמו _CommentaryGroupHeader: חץ מתרחב + כותרת מודגשת */}
          {visible.map(([src, items]) => (
            <section
              key={src}
              className="mb-1"
              style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 300px' }}
            >
              <button
                type="button"
                data-commentator-header="true"
                onClick={() => toggleGroupOpen(src)}
                aria-expanded={isGroupOpen(src)}
                className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-start hover:bg-surface-3/60"
              >
                {isGroupOpen(src) ? (
                  <ChevronDown size={20} className="shrink-0 text-on-variant opacity-60" />
                ) : (
                  <ChevronLeft size={20} className="shrink-0 text-on-variant opacity-60" />
                )}
                <span
                  className="min-w-0 flex-1 truncate font-bold"
                  style={{ fontSize: Math.max(12, Math.round(settings.commentaryFontSize * 0.85)), fontFamily: fontStack(settings.commentaryFontFamily) }}
                >
                  {src}
                </span>
              </button>
              {isGroupOpen(src) && items.map((l, i) => {
                const k = itemKey(src, i);
                return (
                  <div
                    key={i}
                    data-commentary-item="true"
                    data-commentary-book={src}
                    data-commentary-line={l.line}
                    data-commentary-search-id={commentarySearchResultId(l, linkIndexes.get(l) ?? i)}
                    role="group"
                    tabIndex={0}
                    aria-label={`אפשרויות לפירוש ${src}`}
                    aria-haspopup="menu"
                    aria-keyshortcuts="ContextMenu Shift+F10"
                    onContextMenu={(event: ReactMouseEvent<HTMLDivElement>) => {
                      event.preventDefault();
                      event.stopPropagation();
                      clearLongPress();
                      openContextMenuAt(event.clientX, event.clientY, event.currentTarget, l, src, k);
                    }}
                    onAuxClick={(event: ReactMouseEvent<HTMLDivElement>) => {
                      if (event.button !== 1) return;
                      event.preventDefault();
                      event.stopPropagation();
                      const linkTarget = event.target instanceof Element ? event.target : null;
                      const linkAnchor = linkTarget?.closest<HTMLAnchorElement>('a[href]');
                      if (linkAnchor && event.currentTarget.contains(linkAnchor)) {
                        openCommentaryLink(linkAnchor.getAttribute('href') || '', true);
                        return;
                      }
                      openCommentaryInBackground(src, l.line);
                    }}
                    onKeyDown={(event) => {
                      if (!isReaderContextMenuShortcut(event.key, event.shiftKey)) return;
                      event.preventDefault();
                      const rect = event.currentTarget.getBoundingClientRect();
                      openContextMenuAt(rect.left, rect.bottom, event.currentTarget, l, src, k);
                    }}
                    onPointerDown={(event) => startLongPress(event, l, src, k)}
                    onPointerUp={() => {
                      clearLongPress();
                      if (longPressTriggeredRef.current) {
                        window.setTimeout(() => { longPressTriggeredRef.current = false; }, 0);
                      }
                    }}
                    onPointerCancel={() => {
                      clearLongPress();
                      longPressTriggeredRef.current = false;
                    }}
                    onClickCapture={(event) => {
                      if (longPressTriggeredRef.current) {
                        event.preventDefault();
                        event.stopPropagation();
                        longPressTriggeredRef.current = false;
                        return;
                      }
                      handleCommentaryLinkClickCapture(event);
                    }}
                    onAuxClickCapture={handleCommentaryLinkAuxClickCapture}
                    className={`book-text group relative mb-2 border-r-2 border-outline-variant py-0.5 pr-3 pl-6/50 ${i < items.length - 1 ? 'border-b border-outline-variant/50 pb-3 ' : ''}${(selectedSearchMatchId ?? internalSearchMatchId) === commentarySearchResultId(l, linkIndexes.get(l) ?? i) ? 'rounded-lg bg-sec-container/30 outline outline-1 outline-primary/40' : ''}`}
                    style={{ fontFamily: fontStack(settings.commentaryFontFamily), fontSize: settings.commentaryFontSize, lineHeight: 1.55 }}
                  >
                    <Otip
                      type="button"
                      data-commentary-context-control="true"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={(event) => {
                        event.stopPropagation();
                        const rect = event.currentTarget.getBoundingClientRect();
                        const item = event.currentTarget.closest<HTMLElement>('[data-commentary-item]');
                        if (item) openContextMenuAt(rect.left, rect.bottom, item, l, src, k);
                      }}
                      aria-label={`אפשרויות מפרש: ${src}`}
                      aria-haspopup="menu"
                      aria-expanded={contextMenu?.itemKey === k}
                      label="אפשרויות מפרש"
                      className="absolute left-0 top-0 rounded-lg p-1 text-on-variant opacity-100 hover:bg-surface-3 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                    >
                      <MoreVertical size={14} />
                    </Otip>
                    {l.dibburHamatchil && settings.showCommentaryMarkers && (
                      <button onClick={() => toggleItem(k)} className="block text-start text-[11px] leading-tight text-on-variant hover:text-primary" style={{ fontFamily: 'Heebo, sans-serif' }}>
                        {l.dibburHamatchil}
                      </button>
                    )}
                    {expand === 'none' && !isOpen(k) && !qn ? (
                      <button onClick={() => toggleItem(k)} className="text-xs text-primary hover:underline" style={{ fontFamily: 'Heebo' }}>
                        הצג פירוש
                      </button>
                    ) : (
                      renderText(l, k)
                    )}
                  </div>
                );
              })}
            </section>
          ))}
          {notesVisible && (
            // מקור: lib/text_book/view/commentary_list_base.dart (_NotesCommentaryWidget) —
            // המפרש הווירטואלי «הערות»: כותרת קבועה ורשימת גופי ההערות של השורה.
            <section className="mb-1" data-inline-notes-section="true" aria-label="הערות">
              <div className="flex items-center gap-1.5 rounded-lg px-2 py-1.5">
                <span
                  className="min-w-0 flex-1 truncate font-bold"
                  style={{ fontSize: Math.max(12, Math.round(settings.commentaryFontSize * 0.85)), fontFamily: fontStack(settings.commentaryFontFamily) }}
                >
                  {INLINE_NOTES_COMMENTATOR_TITLE}
                </span>
              </div>
              {inlineNotes.map((noteHtml, i) => {
                const k = `inline-note#${i}`;
                const processedNote = processHtml(noteHtml, opts);
                const noteContentHtml = qn ? highlight(processedNote, q) : processedNote;
                return (
                  <div
                    key={k}
                    data-inline-note-item="true"
                    role="group"
                    tabIndex={0}
                    aria-label="אפשרויות הערה"
                    aria-haspopup="menu"
                    aria-keyshortcuts="ContextMenu Shift+F10"
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      openInlineNoteContextMenuAt(event.clientX, event.clientY, event.currentTarget, noteHtml, k);
                    }}
                    onKeyDown={(event) => {
                      if (!isReaderContextMenuShortcut(event.key, event.shiftKey)) return;
                      event.preventDefault();
                      const rect = event.currentTarget.getBoundingClientRect();
                      openInlineNoteContextMenuAt(rect.left, rect.bottom, event.currentTarget, noteHtml, k);
                    }}
                    className="book-text group relative mb-2 border-r-2 border-outline-variant py-0.5 pr-3 pl-6/50"
                    style={{ fontFamily: fontStack(settings.commentaryFontFamily), fontSize: settings.commentaryFontSize, lineHeight: 1.55 }}
                  >
                    <Otip
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={(event) => {
                        event.stopPropagation();
                        const rect = event.currentTarget.getBoundingClientRect();
                        const item = event.currentTarget.closest<HTMLElement>('[data-inline-note-item]');
                        if (item) openInlineNoteContextMenuAt(rect.left, rect.bottom, item, noteHtml, k);
                      }}
                      aria-label="אפשרויות הערה"
                      aria-haspopup="menu"
                      aria-expanded={contextMenu?.itemKey === k}
                      label="אפשרויות הערה"
                      className="absolute left-0 top-0 rounded-lg p-1 text-on-variant opacity-100 hover:bg-surface-3 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                    >
                      <MoreVertical size={14} />
                    </Otip>
                    <div dangerouslySetInnerHTML={{ __html: noteContentHtml }} />
                  </div>
                );
              })}
            </section>
          )}
        </div>
        </>
        )}
      </div>
      {contextMenu && typeof document !== 'undefined' && createPortal(
        <div
          ref={contextMenuRef}
          role="menu"
          aria-label={contextMenu.kind === 'personal-note'
            ? `אפשרויות הערה אישית: ${contextMenu.sourceBook}`
            : contextMenu.kind === 'personal-note-editor'
              ? 'אפשרויות עריכת הערה'
              : contextMenu.kind === 'inline-note'
                ? 'אפשרויות הערה'
                : `אפשרויות מפרש: ${contextMenu.sourceBook}`}
          dir="rtl"
          onKeyDown={handleContextMenuKeyDown}
          style={{
            position: 'fixed',
            left: contextMenuPosition?.left ?? contextMenu.x,
            top: contextMenuPosition?.top ?? contextMenu.y,
            width: isCommentaryContextMenu ? 'max-content' : 264,
            minWidth: isCommentaryContextMenu ? 150 : undefined,
            maxWidth: contextMenuPosition?.maxWidth ?? 'calc(100vw - 16px)',
            maxHeight: contextMenuPosition?.maxHeight ?? 'calc(100vh - 16px)',
            overflowY: 'auto',
            boxSizing: 'border-box',
            zIndex: 12000,
          }}
          className={isCommentaryContextMenu
            ? 'rounded-lg bg-surface-2 py-2 text-on-surface shadow-md'
            : 'rounded-lg border border-outline-variant bg-surface p-1.5 text-on-surface shadow-2xl'}
        >
          {contextMenu.kind !== 'commentary' && (
            <div className="px-3 py-2 text-xs font-semibold text-on-variant">
              {contextMenu.kind === 'inline-note'
                ? 'הערה'
                : contextMenu.kind === 'personal-note' ? 'הערה אישית' : 'עריכת הערה'}
            </div>
          )}
          {isCommentaryContextMenu && (
            <div
              role="group"
              aria-label="פעולות מהירות"
              dir="rtl"
              className="flex w-full items-start justify-center gap-1 overflow-x-auto px-1 py-0.5"
            >
              {quickContextMenuActions.map((action) => (
                <Otip
                  key={action.id}
                  type="button"
                  role="menuitem"
                  aria-label={action.label}
                  label={action.label}
                  disabled={action.disabled}
                  onClick={() => void runContextMenuAction(action.id)}
                  className="flex min-w-12 max-w-24 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 text-[11px] leading-4 text-on-surface hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ReaderActionIcon name={action.id === 'search-selection' ? 'library' : 'copy'} />
                  <span>{action.id === 'search-selection' ? 'חיפוש' : 'העתקה'}</span>
                </Otip>
              ))}
            </div>
          )}
          {isCommentaryContextMenu && (
            <ReaderCopyAsMenu
              text={contextMenu.selectedText}
              base={opts}
              replacement={effectiveHolyName(settings) === 'יהוה' ? 'קוק' : effectiveHolyName(settings)}
              onCopy={copyContextText}
            />
          )}
          {listContextMenuActions.map((action) => (
            <div key={action.id} role="none">
              {(isCommentaryContextMenu && action.id === 'open-commentary'
                || (contextMenu.kind === 'inline-note' && action.id === 'report-book-error')) && (
                <div role="separator" className="my-1 border-t border-outline-variant" />
              )}
              <button
                type="button"
                role="menuitem"
                disabled={action.disabled}
                onClick={() => void runContextMenuAction(action.id)}
                className={isCommentaryContextMenu
                  ? 'flex min-h-9 w-full items-center gap-2 rounded-lg px-3 py-0 text-start text-sm font-normal transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40'
                  : 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40'}
              >
                {isCommentaryContextMenu
                  ? action.id === 'copy-selection-without-nikud'
                    ? <Eraser size={18} className="shrink-0" />
                    : action.id === 'copy-paragraph'
                      ? <FileText size={18} className="shrink-0" />
                      : action.id === 'open-commentary-background'
                        ? <FilePlus2 size={18} className="shrink-0" />
                        : <BookOpen size={18} className="shrink-0" />
                  : action.id === 'search-selection'
                    ? <Search size={15} className="shrink-0" />
                    : action.id === 'cut-selection'
                      ? <Scissors size={15} className="shrink-0" />
                      : action.id === 'paste'
                        ? <ClipboardPaste size={15} className="shrink-0" />
                        : action.id === 'select-all'
                          ? <ListChecks size={15} className="shrink-0" />
                          : action.id.startsWith('copy-')
                            ? <Copy size={15} className="shrink-0" />
                            : <BookOpen size={15} className="shrink-0" />}
                <span className="min-w-0 flex-1">{action.label}</span>
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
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

const CAT_LABELS: Record<string, string> = {
  COMMENTARY: 'פירושים',
  SUPER_COMMENTARY: 'פירושים על המפרשים',
  TARGUM: 'תרגומים',
  REFERENCE: 'מראי מקומות',
  QUOTATION: 'ציטוטים',
  SOURCE: 'מקורות',
  HALACHA: 'הלכה',
  MIDRASH: 'מדרש',
  OTHER: 'אחר',
};
export function catLabel(c: string): string {
  return CAT_LABELS[c.toUpperCase()] ?? c;
}

export function fontStack(name: string): string {
  switch (name) {
    case 'David Libre':
      return '"David Libre", "Frank Ruhl Libre", serif';
    case 'Heebo':
      return '"Heebo", sans-serif';
    case 'Rashi':
      return '"Noto Rashi Hebrew", "Frank Ruhl Libre", serif';
    default:
      return '"Frank Ruhl Libre", "David Libre", serif';
  }
}
