import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Activity, Bookmark, BookOpen, Calculator, CalendarCheck, CalendarDays, Check, DatabaseBackup, Download, FolderOpen, History, MessageSquare, PenLine, Ruler, ScrollText, Search, Trash2, Upload, X } from 'lucide-react';
import DailyStudy from './DailyStudy';
import CalendarZmanim from './CalendarZmanim';
import TzuratHaDaf from './TzuratHaDaf';
import BackupRestorePanel from './BackupRestorePanel';
import MeasurementConverter from './MeasurementConverter';
import ShamorZachor from './ShamorZachor';
import { createPortal } from 'react-dom';
import { api } from '../api';
import { useApp } from '../store';
import { Btn, EmptyState, Select, Spinner } from './ui';
import { gematria, timeAgo } from '../utils/text';
import type { BookmarkItem, PersonalNote, ServerStatus } from '../types';
import { filterAndSortPersonalNotes, type PersonalNotesSortOrder } from '../utils/personalNotes';
import { filterAndSortBookmarks, groupBookmarksForDisplay } from '../utils/bookmarkManagement';
import { t as translate } from '../i18n';
import { isReaderContextMenuShortcut, placeReaderContextMenu } from '../utils/readerContextMenu';
import { getBookmarkContextMenuActions, normalizeBookmarkDescription, type BookmarkContextMenuActionId } from '../utils/bookmarkContextMenu';
import { buildHistoryTimeline, getHistoryWorkspaceNames, type HistoryTimelineFilter } from '../utils/historyTimeline';
import { createBookmarkHighlight } from '../utils/bookmarkNavigation';

type Tool = 'daily' | 'calendar' | 'shamor' | 'measurements' | 'daf' | 'bookmarks' | 'history' | 'notes' | 'gematria' | 'backup' | 'status' | 'feedback';

const TOOLS: { key: Tool; label: string; icon: ReactNode }[] = [
  { key: 'daily', label: 'לימוד יומי', icon: <CalendarCheck size={22} /> },
  { key: 'calendar', label: 'לוח וזמנים', icon: <CalendarDays size={22} /> },
  { key: 'shamor', label: 'שמור וזכור', icon: <BookOpen size={22} /> },
  { key: 'measurements', label: 'מדות ושיעורים', icon: <Ruler size={22} /> },

  { key: 'daf', label: 'צורת הדף', icon: <ScrollText size={22} /> },
  { key: 'bookmarks', label: 'סימניות', icon: <Bookmark size={22} /> },
  { key: 'history', label: 'היסטוריה', icon: <History size={22} /> },
  { key: 'notes', label: 'חידושי תורה', icon: <PenLine size={22} /> },
  { key: 'gematria', label: 'מחשבון גימטריה', icon: <Calculator size={22} /> },
  { key: 'backup', label: 'גיבוי ושחזור', icon: <DatabaseBackup size={22} /> },
  { key: 'status', label: 'סטטוס שרת', icon: <Activity size={22} /> },
  { key: 'feedback', label: 'שליחת משוב', icon: <MessageSquare size={22} /> },
];

export default function MoreScreen() {
  const [tool, setTool] = useState<Tool>('daily');
  const { refreshUser, settings } = useApp();
  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel md:flex-row">
      <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-outline-variant bg-panel p-2 md:w-56 md:flex-col md:overflow-visible md:border-b-0 md:border-l md:p-3">
        {TOOLS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTool(t.key)}
            className={`flex shrink-0 items-center gap-3 rounded-lg px-4 py-2.5 text-sm transition ${
              tool === t.key ? 'bg-sec-container font-medium text-on-sec-container' : 'text-on-variant hover:bg-surface-3'
            }`}
          >
            {t.icon}
            <span className="whitespace-nowrap">{translate(t.label, settings.interfaceLanguage)}</span>
          </button>
        ))}
      </div>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <div className={`mx-auto p-4 md:p-6 ${tool === 'daf' ? 'h-full max-w-5xl' : tool === 'notes' || tool === 'shamor' ? 'h-full max-w-none' : 'max-w-3xl'}`}>
          {tool === 'daily' && <DailyStudy />}
          {tool === 'calendar' && <CalendarZmanim />}
          {tool === 'shamor' && <ShamorZachor />}
          {tool === 'measurements' && <MeasurementConverter />}
          {tool === 'daf' && <TzuratHaDaf />}
          {tool === 'bookmarks' && <Bookmarks />}
          {tool === 'history' && <HistoryView />}
          {tool === 'notes' && <NotesView />}
          {tool === 'gematria' && <Gematria />}
          {tool === 'backup' && <Backup />}
          {tool === 'status' && <Status />}
          {tool === 'feedback' && <Feedback />}
        </div>
      </div>
    </div>
  );
}

interface BookmarkContextMenuState {
  bookmarkId: string;
  x: number;
  y: number;
}

export function Bookmarks() {
  const { bookmarks, openBook, setBookmarks, toast } = useApp();
  const [bookmarkQuery, setBookmarkQuery] = useState('');
  const [bookmarkSort, setBookmarkSort] = useState<'category' | 'dateAdded'>(() => {
    try { return localStorage.getItem('otz_bookmark_sort') === 'dateAdded' ? 'dateAdded' : 'category'; }
    catch { return 'category'; }
  });
  useEffect(() => {
    try { localStorage.setItem('otz_bookmark_sort', bookmarkSort); } catch { /* session-only preference */ }
  }, [bookmarkSort]);
  const visibleBookmarks = useMemo(
    () => filterAndSortBookmarks(bookmarks, bookmarkQuery, bookmarkSort),
    [bookmarks, bookmarkQuery, bookmarkSort],
  );
  const visibleBookmarkGroups = useMemo(
    () => groupBookmarksForDisplay(visibleBookmarks, bookmarkSort),
    [visibleBookmarks, bookmarkSort],
  );
  const [collapsedBookmarkGroups, setCollapsedBookmarkGroups] = useState<Set<string>>(() => new Set());
  const toggleBookmarkGroup = (key: string) => {
    setCollapsedBookmarkGroups((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const [contextMenu, setContextMenu] = useState<BookmarkContextMenuState | null>(null);
  const [menuPosition, setMenuPosition] = useState<ReturnType<typeof placeReaderContextMenu> | null>(null);
  const [editingBookmark, setEditingBookmark] = useState<BookmarkItem | null>(null);
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [savingDescription, setSavingDescription] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuReturnFocusRef = useRef<HTMLElement | null>(null);
  const touchTimerRef = useRef<number | null>(null);
  const touchMoveHandlerRef = useRef<((event: PointerEvent) => void) | null>(null);
  const longPressTriggeredRef = useRef(false);

  const closeContextMenu = useCallback((restoreFocus = false) => {
    const trigger = menuReturnFocusRef.current;
    setContextMenu(null);
    setMenuPosition(null);
    if (restoreFocus && trigger) {
      window.requestAnimationFrame(() => {
        if (trigger.isConnected) trigger.focus();
      });
    }
  }, []);

  const openContextMenu = useCallback((
    bookmarkId: string,
    x: number,
    y: number,
    returnFocus: HTMLElement | null,
  ) => {
    menuReturnFocusRef.current = returnFocus;
    setMenuPosition(null);
    setContextMenu({ bookmarkId, x, y });
  }, []);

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

  const startLongPress = useCallback((
    event: ReactPointerEvent<HTMLDivElement>,
    bookmarkId: string,
  ) => {
    const target = event.target;
    if (
      event.pointerType !== 'touch' ||
      (target instanceof HTMLElement && target.closest('[data-bookmark-delete-control]'))
    ) return;

    clearLongPress();
    longPressTriggeredRef.current = false;
    const row = event.currentTarget;
    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    const moveHandler = (moveEvent: PointerEvent) => {
      if (
        moveEvent.pointerId === pointerId &&
        Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 10
      ) {
        clearLongPress();
      }
    };
    touchMoveHandlerRef.current = moveHandler;
    window.addEventListener('pointermove', moveHandler, { passive: true });
    touchTimerRef.current = window.setTimeout(() => {
      clearLongPress();
      longPressTriggeredRef.current = true;
      openContextMenu(bookmarkId, startX, startY, row);
    }, 560);
  }, [clearLongPress, openContextMenu]);

  const finishLongPress = useCallback(() => {
    clearLongPress();
    if (longPressTriggeredRef.current) {
      window.setTimeout(() => {
        longPressTriggeredRef.current = false;
      }, 0);
    }
  }, [clearLongPress]);

  useEffect(() => () => clearLongPress(), [clearLongPress]);

  useLayoutEffect(() => {
    if (!contextMenu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    setMenuPosition(placeReaderContextMenu(
      { x: contextMenu.x, y: contextMenu.y },
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight },
    ));
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) return;
    const frame = window.requestAnimationFrame(() => {
      menuRef.current
        ?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
        ?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeContextMenu(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [contextMenu, closeContextMenu]);

  const handleContextMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') || [],
    );
    if (!items.length) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex = currentIndex;
    if (event.key === 'ArrowDown') nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
    else if (event.key === 'ArrowUp') nextIndex = currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;
    else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeContextMenu(true);
      return;
    } else return;
    event.preventDefault();
    items[nextIndex].focus();
  };

  const deleteBookmark = async (bookmarkId: string) => {
    try {
      const response = await api.deleteBookmark(bookmarkId);
      setBookmarks(response.bookmarks || []);
      toast('הסימניה נמחקה');
    } catch (error) {
      toast((error as Error).message || 'מחיקת הסימניה נכשלה');
    }
  };

  const saveDescription = async () => {
    if (!editingBookmark || savingDescription) return;
    const description = normalizeBookmarkDescription(descriptionDraft);
    if (description === null) {
      toast('התיאור מוגבל ל־500 תווים');
      return;
    }
    setSavingDescription(true);
    try {
      const response = await api.updateBookmarkDescription(editingBookmark.id, description);
      setBookmarks(response.bookmarks || []);
      setEditingBookmark(null);
      setDescriptionDraft('');
      toast(description ? 'תיאור הסימניה עודכן' : 'תיאור הסימניה הוסר');
    } catch (error) {
      toast((error as Error).message || 'עדכון תיאור הסימניה נכשל');
    } finally {
      setSavingDescription(false);
    }
  };

  const runContextMenuAction = (action: BookmarkContextMenuActionId) => {
    const bookmark = contextMenu
      ? bookmarks.find((item) => item.id === contextMenu.bookmarkId)
      : undefined;
    closeContextMenu(false);
    if (!bookmark) return;
    if (action === 'edit-description') {
      setEditingBookmark(bookmark);
      setDescriptionDraft(bookmark.description || '');
    } else {
      void deleteBookmark(bookmark.id);
    }
  };

  const menuBookmark = contextMenu
    ? bookmarks.find((item) => item.id === contextMenu.bookmarkId)
    : undefined;

  return (
    <div>
      <h2 className="mb-4 flex items-center gap-2 border-b border-outline-variant pb-3 text-lg font-semibold"><Bookmark size={20} className="text-primary" /><span>סימניות</span></h2>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="min-w-[180px] flex-1">
          <span className="sr-only">חיפוש בסימניות</span>
          <input type="search" value={bookmarkQuery} onChange={(event) => setBookmarkQuery(event.target.value)}
            placeholder="חפש בסימניות לפי ספר, מראה מקום או תיאור..." aria-label="חיפוש בסימניות"
            className="h-9 w-full rounded-lg border border-outline-variant bg-surface-1 px-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
        </label>
        <label className="flex h-9 items-center gap-2 rounded-lg border border-outline-variant bg-surface-1 px-3 text-xs text-on-variant">
          <span>מיון</span>
          <select value={bookmarkSort} onChange={(event) => setBookmarkSort(event.target.value as 'category' | 'dateAdded')}
            aria-label="מיון סימניות" className="bg-transparent text-sm text-on-surface outline-none">
            <option value="category">לפי קטגוריה ומיקום</option>
            <option value="dateAdded">החדשות ביותר תחילה</option>
          </select>
        </label>
        {(bookmarkQuery || bookmarkSort !== 'category') && (
          <button type="button" onClick={() => { setBookmarkQuery(''); setBookmarkSort('category'); }} className="rounded-lg px-2 py-1.5 text-xs text-primary hover:bg-surface-3">איפוס</button>
        )}
      </div>
      <div className="mb-2 text-xs text-on-variant">{visibleBookmarks.length} מתוך {bookmarks.length} סימניות</div>
      {bookmarks.length > 0 && visibleBookmarks.length === 0 && (
        <div className="rounded-lg border border-outline-variant bg-surface-1 px-4 py-8 text-center">
          <Search size={28} className="mx-auto mb-2 text-on-variant" />
          <div className="text-sm font-medium text-on-surface">לא נמצאו סימניות מתאימות</div>
          <div className="mt-1 text-xs text-on-variant">נסה לשנות את מילות החיפוש או לאפס את הסינון.</div>
          <button type="button" onClick={() => setBookmarkQuery('')} className="mt-3 rounded-lg px-3 py-2 text-sm font-medium text-primary hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">נקה חיפוש</button>
        </div>
      )}
      {bookmarks.length === 0 && (
        <EmptyState icon={<Bookmark size={52} />} title="אין סימניות" hint="לחצו על סמל הסימניה בסרגל הכלים של הספר כדי להוסיף סימניה" />
      )}
      {visibleBookmarkGroups.map((group) => (
        <section key={group.key} className="mb-3 overflow-hidden rounded-lg border border-outline-variant bg-surface-1">
          <button
            type="button"
            className="flex min-h-10 w-full items-center justify-between gap-3 bg-surface-2 px-3 py-2 text-start text-sm font-semibold text-on-surface hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            aria-expanded={!collapsedBookmarkGroups.has(group.key)}
            onClick={() => toggleBookmarkGroup(group.key)}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate">{group.title}</span>
              <span className="rounded-full bg-surface-3 px-2 py-0.5 text-xs text-on-variant">{group.items.length}</span>
            </span>
            <span aria-hidden="true" className="text-on-variant">{collapsedBookmarkGroups.has(group.key) ? '＋' : '−'}</span>
          </button>
          {!collapsedBookmarkGroups.has(group.key) && (
            <div className="p-2">
              {group.items.map((b) => (
        <div
          key={b.id}
          tabIndex={0}
          role="group"
          aria-label={`סימניה: ${b.bookTitle}`}
          aria-haspopup="menu"
          aria-expanded={contextMenu?.bookmarkId === b.id}
          aria-keyshortcuts="ContextMenu Shift+F10"
          onContextMenu={(event) => {
            event.preventDefault();
            clearLongPress();
            openContextMenu(b.id, event.clientX, event.clientY, event.currentTarget);
          }}
          onKeyDown={(event) => {
            if (!isReaderContextMenuShortcut(event.key, event.shiftKey)) return;
            event.preventDefault();
            const rect = event.currentTarget.getBoundingClientRect();
            openContextMenu(b.id, rect.left, rect.bottom, event.currentTarget);
          }}
          onPointerDown={(event) => startLongPress(event, b.id)}
          onPointerUp={finishLongPress}
          onPointerCancel={() => {
            clearLongPress();
            longPressTriggeredRef.current = false;
          }}
          onClickCapture={(event) => {
            if (!longPressTriggeredRef.current) return;
            event.preventDefault();
            event.stopPropagation();
            longPressTriggeredRef.current = false;
          }}
          className="mb-2 flex min-w-0 items-center gap-3 rounded-lg border border-outline-variant bg-surface-1 px-3 py-2 transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
        >
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container">
            <BookOpen size={20} strokeWidth={1.8} />
          </span>
          <button
            type="button"
            onClick={() => {
              const highlight = createBookmarkHighlight(b.lineIndex);
              if (!highlight) {
                toast('לא ניתן לפתוח את מיקום הסימנייה');
                return;
              }
              openBook({ id: b.bookId, title: b.bookTitle, categoryPath: b.category }, b.lineIndex, highlight);
            }}
            className="min-w-0 flex-1 px-1 py-2 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          >
            <div className="truncate text-base font-bold text-primary">
              {b.bookTitle} {b.heRef && <span className="text-sm font-normal text-on-variant">– {b.heRef}</span>}
            </div>
            {b.description?.trim() && (
              <div className="mt-0.5 line-clamp-2 text-sm text-on-variant">{b.description}</div>
            )}
            {b.textSnippet && <div className="mt-0.5 line-clamp-2 text-sm text-on-variant" style={{ fontFamily: '"Frank Ruhl Libre"' }}>{b.textSnippet}</div>}
            <div className="mt-0.5 text-xs text-on-variant/80">{timeAgo(b.createdAt)}</div>
          </button>
          <button
            type="button"
            data-bookmark-delete-control="true"
            onClick={() => void deleteBookmark(b.id)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-on-variant transition-colors hover:bg-surface-3 hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40 motion-reduce:transition-none"
            title="מחק"
            aria-label={`מחק סימניה של ${b.bookTitle}`}
          >
            <Trash2 size={20} />
          </button>
        </div>
              ))}
            </div>
          )}
        </section>
      ))}
      {contextMenu && menuBookmark && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[120] bg-transparent"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) closeContextMenu(false);
          }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <div
            ref={menuRef}
            role="menu"
            aria-label={`אפשרויות סימניה: ${menuBookmark.bookTitle}`}
            dir="rtl"
            className="fixed z-[121] min-w-[150px] max-w-[calc(100vw-16px)] overflow-y-auto rounded-lg bg-surface-2 py-2 text-sm text-on-surface shadow-md motion-reduce:transition-none"
            style={{
              left: menuPosition?.left ?? contextMenu.x,
              top: menuPosition?.top ?? contextMenu.y,
              maxWidth: menuPosition?.maxWidth ?? 'calc(100vw - 16px)',
              maxHeight: menuPosition?.maxHeight ?? 'calc(100vh - 16px)',
            }}
            onMouseDown={(event) => event.preventDefault()}
            onKeyDown={handleContextMenuKeyDown}
          >
            {getBookmarkContextMenuActions().map((action) => (
              <button
                key={action.id}
                type="button"
                role="menuitem"
                onClick={() => runContextMenuAction(action.id)}
                className={`flex min-h-9 w-full items-center gap-2 rounded-lg px-3 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary motion-reduce:transition-none ${action.destructive ? 'text-error hover:bg-error/10 focus:bg-error/10' : 'hover:bg-surface-3 focus:bg-surface-3'}`}
              >
                {action.id === 'edit-description' ? <PenLine size={18} /> : <Trash2 size={18} />}
                {action.label}
              </button>
            ))}
          </div>
        </div>,
        document.body,
      )}
      {editingBookmark && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/45 p-4"
          role="presentation"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget && !savingDescription) {
              setEditingBookmark(null);
              setDescriptionDraft('');
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="bookmark-description-title"
            dir="rtl"
            className="w-full max-w-md rounded-lg border border-outline-variant bg-surface p-5 shadow-2xl"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !savingDescription) {
                event.preventDefault();
                setEditingBookmark(null);
                setDescriptionDraft('');
              }
            }}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 id="bookmark-description-title" className="text-base font-semibold">עריכת תיאור סימניה</h3>
              <button
                type="button"
                onClick={() => {
                  setEditingBookmark(null);
                  setDescriptionDraft('');
                }}
                disabled={savingDescription}
                className="rounded-lg p-2 text-on-variant hover:bg-surface-3 disabled:opacity-40"
                aria-label="סגירה"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mb-3 text-sm text-on-variant">{editingBookmark.bookTitle}</p>
            <textarea
              autoFocus
              value={descriptionDraft}
              onChange={(event) => setDescriptionDraft(event.target.value)}
              maxLength={500}
              rows={4}
              aria-label="תיאור הסימניה"
              placeholder="הוסף תיאור קצר לסימניה..."
              className="w-full resize-y rounded-lg border border-outline-variant bg-surface-1 p-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
            <div className="mt-1 text-end text-xs text-on-variant">{descriptionDraft.length}/500</div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingBookmark(null);
                  setDescriptionDraft('');
                }}
                disabled={savingDescription}
                className="rounded-lg px-4 py-2 text-sm text-on-variant hover:bg-surface-3 disabled:opacity-40"
              >
                ביטול
              </button>
              <button
                type="button"
                onClick={() => void saveDescription()}
                disabled={savingDescription}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {savingDescription ? 'שומר...' : 'שמור'}
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </div>
  );
}

type NotesImportStrategy = 'merge' | 'skip' | 'keepBoth' | 'overwrite';

function downloadNotesFile(fileName: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function NotesView() {
  const { notes, deleteNote, saveNote, openBook, library, toast } = useApp();
  const [query, setQuery] = useState('');
  const [bookFilter, setBookFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState<PersonalNotesSortOrder>(() => {
    try {
      const saved = localStorage.getItem('otz_personal_notes_sort');
      return saved === 'newest' || saved === 'oldest' ? saved : 'bookLocation';
    } catch {
      return 'bookLocation';
    }
  });
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [editing, setEditing] = useState<PersonalNote | null>(null);
  const [draft, setDraft] = useState('');
  const [pendingImport, setPendingImport] = useState<PersonalNote[] | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const importInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem('otz_personal_notes_sort', sortOrder);
    } catch {
      // Sorting remains available for this session when storage is blocked.
    }
  }, [sortOrder]);

  const booksWithNotes = useMemo(() => {
    const grouped = new Map<string, { id: string; title: string; categoryPath: string; count: number }>();
    for (const note of notes) {
      const id = String(note.bookId);
      const book = library?.byId.get(id);
      const current = grouped.get(id);
      if (current) {
        current.count += 1;
      } else {
        grouped.set(id, {
          id,
          title: book?.title || id,
          categoryPath: book?.categoryPath || '',
          count: 1,
        });
      }
    }
    return Array.from(grouped.values()).sort((a, b) => a.title.localeCompare(b.title, 'he'));
  }, [notes, library]);

  const categoriesWithNotes = useMemo(() => {
    const grouped = new Map<string, { count: number; depth: number; label: string }>();
    for (const book of booksWithNotes) {
      const parts = book.categoryPath.split('/').map((part) => part.trim()).filter(Boolean);
      for (let index = 0; index < parts.length; index += 1) {
        const path = parts.slice(0, index + 1).join('/');
        const current = grouped.get(path);
        if (current) {
          current.count += book.count;
        } else {
          grouped.set(path, { count: book.count, depth: index, label: parts[index] });
        }
      }
    }
    return Array.from(grouped.entries())
      .map(([path, info]) => ({ path, ...info }))
      .sort((a, b) => a.path.localeCompare(b.path, 'he'));
  }, [booksWithNotes]);

  const visibleNotes = useMemo(
    () =>
      filterAndSortPersonalNotes(
        notes,
        (id) => {
          const book = library?.byId.get(String(id));
          return book ? { title: book.title, categoryPath: book.categoryPath } : undefined;
        },
        { query, bookId: bookFilter, categoryPath: categoryFilter, dateFrom, dateTo, sortOrder },
      ),
    [notes, library, query, bookFilter, categoryFilter, dateFrom, dateTo, sortOrder],
  );

  const clearFilters = () => {
    setQuery('');
    setBookFilter('all');
    setCategoryFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  const openNote = (note: PersonalNote) => {
    const book = library?.byId.get(String(note.bookId));
    openBook(
      { id: note.bookId, title: book?.title || String(note.bookId), categoryPath: book?.categoryPath },
      note.line,
    );
  };

  const saveEditedNote = () => {
    if (!editing) return;
    const text = draft.trim();
    if (!text) {
      toast('יש להזין תוכן להערה');
      return;
    }
    saveNote({
      id: editing.id,
      bookId: editing.bookId,
      line: editing.line,
      heRef: editing.heRef,
      text,
    });
    setEditing(null);
    setDraft('');
    toast('החידוש עודכן');
  };

  const removeNote = (note: PersonalNote) => {
    if (!window.confirm('למחוק את החידוש הזה לצמיתות?')) return;
    deleteNote(note.id);
    toast('החידוש נמחק');
  };

  const exportJson = () => {
    if (!visibleNotes.length) return;
    const payload = {
      type: 'otzaria_web_notes_backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      notes,
    };
    downloadNotesFile(
      'maim-chaim-notes-backup.json',
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    toast(`גובו ${notes.length} הערות`);
  };

  const exportText = () => {
    if (!visibleNotes.length) return;
    const content = visibleNotes
      .map(({ note, bookTitle }, index) => {
        const location = note.heRef || `שורה ${note.line + 1}`;
        return `[${index + 1}] ${bookTitle} — ${location}\nעודכן: ${new Date(note.updatedAt).toLocaleString('he-IL')}\n\n${note.text}`;
      })
      .join('\n\n------------------------------------------------------------\n\n');
    downloadNotesFile('maim-chaim-notes.txt', `חידושי תורה אישיים\n\n${content}`, 'text/plain;charset=utf-8');
    toast(`יוצאו ${visibleNotes.length} הערות לקובץ טקסט`);
  };

  const loadImportFile = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as {
        type?: unknown;
        notes?: unknown;
      };
      if (
        typeof parsed.type !== 'string' ||
        !parsed.type.startsWith('otzaria_web') ||
        !Array.isArray(parsed.notes)
      ) {
        throw new Error('זה אינו קובץ גיבוי הערות של מיים חיים');
      }

      const imported = parsed.notes.flatMap((value, index) => {
        if (!value || typeof value !== 'object') return [];
        const raw = value as Record<string, unknown>;
        const bookId = raw.bookId;
        const rawText = typeof raw.text === 'string'
          ? raw.text
          : typeof raw.noteContent === 'string'
            ? raw.noteContent
            : '';
        if ((typeof bookId !== 'string' && typeof bookId !== 'number') || !rawText.trim()) return [];
        const parsedLine = Number(raw.line ?? raw.lineIndex ?? 0);
        const updatedAt = typeof raw.updatedAt === 'string' && Number.isFinite(Date.parse(raw.updatedAt))
          ? raw.updatedAt
          : new Date().toISOString();
        return [{
          id: typeof raw.id === 'string' && raw.id ? raw.id : `import_${Date.now().toString(36)}_${index}`,
          bookId,
          line: Number.isInteger(parsedLine) && parsedLine >= 0 ? parsedLine : 0,
          heRef: typeof raw.heRef === 'string' ? raw.heRef : typeof raw.ref === 'string' ? raw.ref : undefined,
          text: rawText.trim(),
          updatedAt,
        } satisfies PersonalNote];
      });

      if (!imported.length) throw new Error('לא נמצאו בקובץ הערות תקינות לייבוא');
      setImportFileName(file.name);
      setPendingImport(imported);
    } catch (error) {
      toast(`ייבוא ההערות נכשל: ${(error as Error).message}`);
    }
  };

  const applyImport = (strategy: NotesImportStrategy) => {
    if (!pendingImport) return;
    const byId = new Map(notes.map((note) => [note.id, note]));
    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    let duplicated = 0;

    pendingImport.forEach((incoming, index) => {
      const existing = byId.get(incoming.id);
      if (!existing) {
        saveNote({
          id: incoming.id,
          bookId: incoming.bookId,
          line: incoming.line,
          heRef: incoming.heRef,
          text: incoming.text,
        });
        byId.set(incoming.id, incoming);
        inserted += 1;
        return;
      }

      if (strategy === 'skip') {
        skipped += 1;
      } else if (strategy === 'overwrite') {
        saveNote({
          id: existing.id,
          bookId: incoming.bookId,
          line: incoming.line,
          heRef: incoming.heRef,
          text: incoming.text,
        });
        updated += 1;
      } else if (strategy === 'merge') {
        const mergedText = existing.text.trim() === incoming.text.trim()
          ? existing.text
          : [existing.text.trim(), incoming.text.trim()].filter(Boolean).join('\n\n');
        saveNote({
          id: existing.id,
          bookId: existing.bookId,
          line: existing.line,
          heRef: existing.heRef,
          text: mergedText,
        });
        updated += 1;
      } else {
        const id = `${incoming.id}_copy_${Date.now().toString(36)}_${index}`;
        saveNote({
          id,
          bookId: incoming.bookId,
          line: incoming.line,
          heRef: incoming.heRef,
          text: incoming.text,
        });
        inserted += 1;
        duplicated += 1;
      }
    });

    setPendingImport(null);
    setImportFileName('');
    toast(`הייבוא הושלם: ${inserted} נוספו, ${updated} עודכנו, ${skipped} דולגו, ${duplicated} נשמרו כעותק`);
  };

  const conflicts = pendingImport?.filter((note) => notes.some((current) => current.id === note.id)).length || 0;

  return (
    <div dir="rtl" className="flex h-full min-h-0 flex-col gap-3">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-3">
        <div>
          <h2 className="text-xl font-semibold text-on-surface">הערות אישיות</h2>
          <p className="mt-1 text-xs text-on-variant">ניהול החידושים שנשמרו במהלך הלימוד</p>
        </div>
        <span className="rounded-lg border border-outline-variant bg-surface-1 px-3 py-1 text-xs font-semibold text-on-variant">
          {visibleNotes.length} מתוך {notes.length} הערות
        </span>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[190px] flex-1">
          <Search size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-variant" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="חפש בהערות..."
            aria-label="חיפוש בהערות"
            className="h-9 w-full rounded-lg border border-outline-variant bg-surface-1 pr-9 pl-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-lg p-0.5 text-on-variant hover:bg-surface-3" aria-label="נקה חיפוש">
              <X size={13} />
            </button>
          )}
        </label>

        <label className="flex h-9 items-center gap-2 rounded-lg border border-outline-variant bg-surface-1 px-3 text-xs text-on-variant">
          <span>מיון</span>
          <select
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value as PersonalNotesSortOrder)}
            className="max-w-[150px] bg-transparent text-sm text-on-surface outline-none"
            aria-label="מיון הערות"
          >
            <option value="bookLocation">לפי ספר ומיקום</option>
            <option value="newest">עודכנו לאחרונה</option>
            <option value="oldest">עודכנו מהישן לחדש</option>
          </select>
        </label>

        <button type="button" onClick={exportJson} disabled={!visibleNotes.length} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-outline-variant px-3 text-xs font-medium text-on-variant transition hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40">
          <Download size={15} /> גיבוי כל ההערות
        </button>
        <button type="button" onClick={exportText} disabled={!visibleNotes.length} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-outline-variant px-3 text-xs font-medium text-on-variant transition hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40">
          <Download size={15} /> ייצוא טקסט
        </button>
        <button type="button" onClick={() => importInput.current?.click()} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary transition hover:brightness-95">
          <Upload size={15} /> ייבוא גיבוי
        </button>
        <input
          ref={importInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void loadImportFile(file);
            event.target.value = '';
          }}
        />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="max-h-56 overflow-y-auto rounded-lg border border-outline-variant bg-surface-1 p-2 md:max-h-none">
          <button
            type="button"
            onClick={() => { setBookFilter('all'); setCategoryFilter('all'); }}
            className={`mb-2 flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition ${bookFilter === 'all' && categoryFilter === 'all' ? 'bg-sec-container font-semibold text-on-sec-container' : 'text-on-variant hover:bg-surface-3'}`}
          >
            <span className="flex items-center gap-2"><FolderOpen size={16} /> כל ההערות</span>
            <span className="text-xs">{notes.length}</span>
          </button>

          {categoriesWithNotes.length > 0 && (
            <>
              <div className="px-3 pb-1 pt-2 text-[10px] font-bold tracking-wide text-on-variant">קטגוריות</div>
              {categoriesWithNotes.map((category) => (
                <button
                  key={category.path}
                  type="button"
                  onClick={() => { setCategoryFilter(category.path); setBookFilter('all'); }}
                  style={{ paddingRight: `${12 + category.depth * 12}px` }}
                  className={`mb-0.5 flex w-full items-center justify-between rounded-lg py-2 pl-3 text-start text-xs transition ${categoryFilter === category.path ? 'bg-sec-container font-semibold text-on-sec-container' : 'text-on-variant hover:bg-surface-3'}`}
                >
                  <span className="min-w-0 truncate">{category.label}</span>
                  <span className="shrink-0 text-[10px]">{category.count}</span>
                </button>
              ))}
            </>
          )}

          <div className="px-3 pb-1 pt-3 text-[10px] font-bold tracking-wide text-on-variant">ספרים</div>
          {booksWithNotes.map((book) => (
            <button
              key={book.id}
              type="button"
              onClick={() => { setBookFilter(book.id); setCategoryFilter('all'); }}
              className={`mb-0.5 flex w-full items-center justify-between rounded-lg px-3 py-2 text-start text-xs transition ${bookFilter === book.id ? 'bg-sec-container font-semibold text-on-sec-container' : 'text-on-variant hover:bg-surface-3'}`}
            >
              <span className="min-w-0 truncate">{book.title}</span>
              <span className="shrink-0 text-[10px]">{book.count}</span>
            </button>
          ))}
        </aside>

        <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface">
          <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant bg-surface-1 px-3 py-2">
            <span className="text-xs font-semibold text-on-variant">סינון לפי תאריך עדכון</span>
            <label className="flex items-center gap-1 text-[11px] text-on-variant">
              <span>מ־</span>
              <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} className="h-7 rounded-lg border border-outline-variant bg-surface px-1.5 text-xs text-on-surface" />
            </label>
            <label className="flex items-center gap-1 text-[11px] text-on-variant">
              <span>עד</span>
              <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} className="h-7 rounded-lg border border-outline-variant bg-surface px-1.5 text-xs text-on-surface" />
            </label>
            {(query || bookFilter !== 'all' || categoryFilter !== 'all' || dateFrom || dateTo) && (
              <button type="button" onClick={clearFilters} className="mr-auto text-xs font-medium text-primary hover:underline">נקה סינון</button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {visibleNotes.length === 0 ? (
              <EmptyState
                icon={<PenLine size={44} />}
                title={notes.length ? 'לא נמצאו הערות מתאימות' : 'אין חידושים עדיין'}
                hint={notes.length ? 'נסה לשנות את החיפוש או את הסינון.' : 'בפאנל המפרשים של כל ספר אפשר להוסיף חידוש לשורה הנלמדת.'}
              />
            ) : (
              <div className="flex flex-col gap-2">
                {visibleNotes.map(({ note, bookTitle, categoryPath }) => (
                  <article key={note.id} className="group flex items-start gap-2 rounded-lg border border-outline-variant bg-surface-1 p-2 transition hover:border-primary/40 hover:bg-surface-2">
                    <button type="button" onClick={() => openNote(note)} className="min-w-0 flex-1 rounded-lg px-2 py-1 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-primary">
                        <BookOpen size={14} className="shrink-0" />
                        <span>{bookTitle}</span>
                        <span className="text-xs font-normal text-on-variant">{note.heRef || `שורה ${note.line + 1}`}</span>
                      </div>
                      {categoryPath && <div className="mt-0.5 text-[10px] text-on-variant">{categoryPath}</div>}
                      <div className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-6 text-on-surface" style={{ fontFamily: '"Frank Ruhl Libre", serif' }}>{note.text}</div>
                      <div className="mt-2 text-[10px] text-on-variant">{timeAgo(note.updatedAt)}</div>
                    </button>
                    <div className="flex shrink-0 flex-col gap-1 pt-1">
                      <button type="button" onClick={() => { setEditing(note); setDraft(note.text); }} className="rounded-lg p-2 text-on-variant transition hover:bg-surface-3 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40" title="ערוך חידוש" aria-label="ערוך חידוש">
                        <PenLine size={16} />
                      </button>
                      <button type="button" onClick={() => removeNote(note)} className="rounded-lg p-2 text-on-variant transition hover:bg-error/10 hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40" title="מחק חידוש" aria-label="מחק חידוש">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {editing && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditing(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="edit-personal-note-title" className="w-full max-w-xl overflow-hidden rounded-lg border border-outline-variant bg-surface text-on-surface shadow-2xl">
            <header className="flex items-center justify-between border-b border-outline-variant px-5 py-4">
              <div>
                <h3 id="edit-personal-note-title" className="font-semibold">עריכת חידוש תורה</h3>
                <p className="mt-1 text-xs text-on-variant">{library?.byId.get(String(editing.bookId))?.title || String(editing.bookId)} · {editing.heRef || `שורה ${editing.line + 1}`}</p>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="rounded-lg p-2 text-on-variant hover:bg-surface-3" aria-label="סגור"><X size={18} /></button>
            </header>
            <div className="p-5">
              <textarea
                autoFocus
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                rows={9}
                className="w-full resize-y rounded-lg border border-outline-variant bg-surface-1 p-3 text-base leading-7 text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                style={{ fontFamily: '"Frank Ruhl Libre", serif' }}
                aria-label="תוכן החידוש"
              />
            </div>
            <footer className="flex justify-end gap-2 border-t border-outline-variant bg-surface-1 px-5 py-3">
              <button type="button" onClick={() => setEditing(null)} className="rounded-lg px-4 py-2 text-sm text-on-variant hover:bg-surface-3">ביטול</button>
              <button type="button" onClick={saveEditedNote} disabled={!draft.trim()} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary disabled:opacity-40">
                <Check size={15} /> שמור
              </button>
            </footer>
          </section>
        </div>
      )}

      {pendingImport && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingImport(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="import-personal-notes-title" className="w-full max-w-lg overflow-hidden rounded-lg border border-outline-variant bg-surface text-on-surface shadow-2xl">
            <header className="border-b border-outline-variant px-5 py-4">
              <h3 id="import-personal-notes-title" className="font-semibold">ייבוא הערות אישיות</h3>
              <p className="mt-1 text-xs text-on-variant">{importFileName} · {pendingImport.length} הערות תקינות · {conflicts} מזהים שכבר קיימים</p>
            </header>
            <div className="p-5 text-sm leading-6 text-on-variant">
              בחר כיצד לטפל בהערות שהמזהה שלהן כבר קיים. מיזוג שומר את הטקסט הקיים ומוסיף אחריו את הטקסט החדש, אם הוא שונה.
            </div>
            <div className="grid grid-cols-1 gap-2 px-5 pb-5 sm:grid-cols-2">
              <button type="button" onClick={() => applyImport('merge')} className="rounded-lg border border-outline-variant px-3 py-2.5 text-sm hover:bg-surface-2">מזג הערות</button>
              <button type="button" onClick={() => applyImport('skip')} className="rounded-lg border border-outline-variant px-3 py-2.5 text-sm hover:bg-surface-2">דלג על כפולים</button>
              <button type="button" onClick={() => applyImport('keepBoth')} className="rounded-lg border border-outline-variant px-3 py-2.5 text-sm hover:bg-surface-2">שמור גם וגם</button>
              <button type="button" onClick={() => applyImport('overwrite')} className="rounded-lg bg-error px-3 py-2.5 text-sm font-semibold text-white hover:brightness-95">דרוס קיימות</button>
            </div>
            <div className="border-t border-outline-variant px-5 py-3 text-end">
              <button type="button" onClick={() => setPendingImport(null)} className="text-sm text-on-variant hover:underline">ביטול ייבוא</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export function HistoryView() {
  const {
    history,
    recentSearches,
    clearHistory,
    clearRecentSearches,
    openBook,
    openSearch,
    removeHistoryItem,
    removeRecentSearch,
  } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HistoryTimelineFilter>('all');
  const [workspaceFilter, setWorkspaceFilter] = useState<string | null>(null);
  const workspaceNames = useMemo(() => getHistoryWorkspaceNames(history), [history]);
  useEffect(() => {
    if (workspaceFilter && !workspaceNames.includes(workspaceFilter)) setWorkspaceFilter(null);
  }, [workspaceFilter, workspaceNames]);
  const entries = useMemo(
    () => buildHistoryTimeline(history, recentSearches, filter, query, workspaceFilter),
    [history, recentSearches, filter, query, workspaceFilter],
  );

  const clearReadingHistory = () => {
    if (history.length > 0 && window.confirm('למחוק את כל היסטוריית הקריאה?')) {
      void clearHistory();
    }
  };
  const clearSearchHistory = () => {
    if (recentSearches.length > 0 && window.confirm('למחוק את כל החיפושים האחרונים?')) {
      clearRecentSearches();
    }
  };

  const filterOptions: { value: HistoryTimelineFilter; label: string; count: number }[] = [
    { value: 'all', label: 'הכול', count: history.length + recentSearches.length },
    { value: 'books', label: 'קריאה', count: history.length },
    { value: 'searches', label: 'חיפושים', count: recentSearches.length },
  ];

  const emptyTitle = query.trim()
    ? 'לא נמצאו תוצאות'
    : filter === 'books'
      ? 'אין היסטוריית קריאה'
      : filter === 'searches'
        ? 'אין חיפושים אחרונים'
        : 'ההיסטוריה ריקה';

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-3">
        <h2 className="flex items-center gap-2 text-xl font-medium">
          <History size={20} className="text-primary" />
          היסטוריה
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {history.length > 0 && (
            <button
              type="button"
              onClick={clearReadingHistory}
              className="rounded-lg px-3 py-2 text-xs text-on-variant hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              נקה קריאה
            </button>
          )}
          {recentSearches.length > 0 && (
            <button
              type="button"
              onClick={clearSearchHistory}
              className="rounded-lg px-3 py-2 text-xs text-on-variant hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              נקה חיפושים
            </button>
          )}
        </div>
      </div>

      <div className="mb-4 space-y-3">
        <div className="relative">
          <Search size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-variant" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="חיפוש בהיסטוריית הקריאה והחיפושים..."
            aria-label="חיפוש בהיסטוריה"
            className="h-11 w-full rounded-lg border border-outline-variant bg-surface-1 pr-10 pl-10 text-sm outline-none transition focus:border-primary focus:bg-surface"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-on-variant hover:bg-surface-3"
              aria-label="נקה חיפוש"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {workspaceNames.length > 0 && (
          <div role="group" aria-label="סינון לפי שולחן עבודה" className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-on-variant">שולחן עבודה:</span>
            <button type="button" aria-pressed={workspaceFilter === null} onClick={() => setWorkspaceFilter(null)} className={`rounded-lg border px-3 py-1.5 text-xs ${workspaceFilter === null ? 'border-primary bg-primary-container text-on-primary-container' : 'border-outline-variant bg-surface-1 text-on-variant hover:bg-surface-3'}`}>הכול</button>
            {workspaceNames.map((name) => <button key={name} type="button" aria-pressed={workspaceFilter === name} onClick={() => setWorkspaceFilter((current) => current === name ? null : name)} className={`rounded-lg border px-3 py-1.5 text-xs ${workspaceFilter === name ? 'border-primary bg-primary-container text-on-primary-container' : 'border-outline-variant bg-surface-1 text-on-variant hover:bg-surface-3'}`}>{name}</button>)}
          </div>
        )}

        <div role="group" aria-label="סינון סוג ההיסטוריה" className="flex flex-wrap gap-2">
          {filterOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
              className={`rounded-lg border px-3 py-1.5 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                filter === option.value
                  ? 'border-primary bg-primary-container text-on-primary-container'
                  : 'border-outline-variant bg-surface-1 text-on-variant hover:bg-surface-3'
              }`}
            >
              {option.label} ({option.count})
            </button>
          ))}
        </div>
      </div>

      {entries.length === 0 ? (
        <EmptyState
          icon={<History size={52} />}
          title={emptyTitle}
          hint={query.trim() ? 'נסה לשנות את מילות החיפוש או את הסינון.' : 'ספרים שקראת וחיפושים שביצעת יופיעו כאן.'}
        />
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => (
            <div
              key={entry.key}
              className="flex min-w-0 items-center gap-2 rounded-lg border border-outline-variant bg-surface-1 pl-2 transition hover:bg-surface-3"
            >
              {entry.kind === 'book' ? (
                <>
                  <button
                    type="button"
                    onClick={() => openBook(
                      { id: entry.item.bookId, title: entry.item.bookTitle, categoryPath: entry.item.category },
                      entry.item.lastPosition,
                    )}
                    className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                  >
                    <BookOpen size={19} className="shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-primary">{entry.item.bookTitle}</span>
                      <span className="block truncate text-sm text-on-variant">
                        {entry.item.category ? `${entry.item.category} · ` : ''}
                        {entry.item.lastSection || `שורה ${entry.item.lastPosition ?? 1}`}
                        {' · '}
                        {timeAgo(entry.item.lastReadAt)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeHistoryItem(entry.item)}
                    className="rounded-lg p-2 text-on-variant hover:bg-surface-3 hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40"
                    title="הסר מההיסטוריה"
                    aria-label={`הסר את ${entry.item.bookTitle} מההיסטוריה`}
                  >
                    <Trash2 size={17} />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => openSearch(entry.item.query)}
                    className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                  >
                    <Search size={19} className="shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-primary">{entry.item.query}</span>
                      <span className="block text-sm text-on-variant">
                        חיפוש אחרון · {timeAgo(entry.item.searchedAt)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRecentSearch(entry.item.query)}
                    className="rounded-lg p-2 text-on-variant hover:bg-surface-3 hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40"
                    title="הסר חיפוש"
                    aria-label={`הסר את החיפוש ${entry.item.query}`}
                  >
                    <Trash2 size={17} />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Gematria() {
  const { settings, updateSettings } = useApp();
  const [text, setText] = useState('');
  const value = gematria(text, settings.gematriaMethod, settings.gematriaIncludeSofiyot);
  return (
    <div>
      <h2 className="mb-4 text-xl font-medium">מחשבון גימטריה</h2>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select
          value={settings.gematriaMethod}
          onChange={(v) => updateSettings({ gematriaMethod: v })}
          options={[
            { value: 'standard', label: 'גימטריה רגילה' },
            { value: 'small', label: 'מספר קטן' },
            { value: 'atbash', label: 'אתב"ש' },
            { value: 'albam', label: 'אלב"ם' },
          ]}
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={settings.gematriaIncludeSofiyot} onChange={(e) => updateSettings({ gematriaIncludeSofiyot: e.target.checked })} />
          אותיות סופיות (500–900)
        </label>
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="הקלידו מילה או משפט..."
        rows={4}
        className="w-full rounded-lg border border-outline bg-surface-1 p-4 text-xl outline-none focus:border-primary"
        style={{ fontFamily: '"Frank Ruhl Libre"' }}
      />
      <div className="mt-4 rounded-lg bg-primary-container p-6 text-center text-on-primary-container">
        <div className="text-sm opacity-80">ערך גימטרי</div>
        <div className="text-5xl font-bold">{value}</div>
      </div>
    </div>
  );
}

function Backup() {
  return <BackupRestorePanel />;
}

export function Feedback() {
  const { toast } = useApp();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const text = message.trim();
    if (!text) {
      toast('נא לכתוב את תוכן המשוב.');
      return;
    }
    setBusy(true);
    try {
      const result = await api.submitFeedback(text);
      toast(result.message || 'המשוב נשלח. תודה רבה!');
      setMessage('');
    } catch (e) {
      toast((e as Error).message || 'לא הצלחנו לשלוח את המשוב.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 className="mb-2 text-xl font-medium">שליחת משוב</h2>
      <p className="mb-4 text-sm text-on-variant">אפשר לדווח כאן על תקלה, להציע שיפור או לשלוח הערה. המשוב יגיע למערכת הניהול.</p>
      <div className="rounded-lg border border-outline-variant bg-surface-1 p-5">
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, 5000))}
          placeholder="כתבו כאן את המשוב..."
          rows={8}
          maxLength={5000}
          className="w-full resize-y rounded-lg border border-outline bg-surface p-4 text-base leading-relaxed outline-none focus:border-primary"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-on-variant">{message.length.toLocaleString('he-IL')} / 5,000 תווים</span>
          <Btn variant="filled" onClick={submit} disabled={busy || !message.trim()}>
            <MessageSquare size={16} /> {busy ? 'שולח…' : 'שלח משוב'}
          </Btn>
        </div>
      </div>
    </div>
  );
}

function Status() {
  const [st, setSt] = useState<ServerStatus | null>(null);
  const [health, setHealth] = useState<string>('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setErr('');
    api
      .status()
      .then(setSt)
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
    api
      .searchHealth()
      .then((h) => setHealth(`${h.status} · ${h.engine ?? ''} · ${h.indexedBooks ?? '?'} ספרים באינדקס`))
      .catch(() => setHealth('מנוע החיפוש המהיר אינו זמין (חיפוש בגיבוי SQLite)'));
  };
  useEffect(load, []);

  const rows: [string, string][] = st
    ? [
        ['מצב', st.status === 'ready' ? 'פעיל' : st.status],
        ['הודעה', st.message || ''],
        ['מספר ספרים', String(st.totalBooks)],
        ['גודל מסד נתונים', st.databaseSize || `${st.storageUsageMB} MB`],
        ['מנוע', st.databaseEngine || ''],
        ['מנוע חיפוש', health],
      ]
    : [];

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-medium">סטטוס שרת</h2>
        <Btn variant="outlined" onClick={load}>
          רענן
        </Btn>
      </div>
      {loading && <Spinner />}
      {err && <div className="rounded-lg bg-surface-2 p-4 text-error">{err}</div>}
      {st && (
        <div className="divide-y divide-outline-variant/60 overflow-hidden rounded-lg border border-outline-variant bg-surface-1">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 px-5 py-3 text-sm">
              <span className="text-on-variant">{k}</span>
              <span className="text-start font-medium">{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
