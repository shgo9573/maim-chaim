import { useMemo, useRef, useState, useEffect, useLayoutEffect, useCallback, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, ArrowUp, ChevronRight, RefreshCw, House, Search, X, Eye, EyeOff, Settings as SettingsIcon, FileSearch, CalendarDays, BookText, FileText, Folder, FolderOpen, Info, MoreVertical, ChevronLeft, BookOpen } from './fluentIcons';
import { useApp } from '../store';
import { useWindowLayout } from '../hooks/useWindowLayout';
import { Btn, EmptyState, Spinner, Otip } from './ui';
import { normalizeHe } from '../utils/text';
import { filterBookSearchEntries, normalizeBookSearchText, type BookSearchEntry } from '../utils/bookSearch';
import { api } from '../api';
import type { TocEntry } from '../types';
import { findShasTractate, parseDafString } from './TzuratHaDafModal';
import { t } from '../i18n';
import { placeReaderContextMenu } from '../utils/readerContextMenu';
import { getLibraryBookContextMenuAction, reconcileLibraryBookSelection, selectLibraryBookRange, shouldOfferTextOpenContextAction, toggleLibraryBookSelection } from '../utils/libraryContextMenu';
import type { BookItem, CategoryNode } from '../types';
import BookInfoDialog from './BookInfoDialog';
import CategoryInfoDialog from './CategoryInfoDialog';
import { calculateDafYomi, getHebrewDateString } from '../utils/hebrewCalendar';
import { resolveLibraryChromeLayout } from '../utils/libraryChromeLayout';
import { createLibraryNavigationHistory, travelLibraryPath, visitLibraryPath } from '../utils/libraryNavigationHistory';
import { getMaxVisibleLibraryActions, partitionLibraryNavigationActions } from '../utils/libraryActionBarLayout';
import { resolveLibraryHistorySwipe } from '../utils/libraryHistoryGestures';
import { formatLibraryCategoryCounts, getLibraryCategoryParentPath, pickFirstPreviewBook } from '../utils/libraryCategoryPreview';
import { getLibraryGridItemMinHeight, resolveLibraryGridMode, type LibraryGridMode } from '../utils/libraryGridLayout';

// ─── קבועים מתוך עיצוב אוצריא המקורי (lib/library/view) ────────────────────────

/// ריווח אחיד בין כרטיסי הרשת (kLibraryGridSpacing)
const GRID_SPACING = 14;
/// שולי רשת: 30 בצדדים ולמטה, 24 למעלה (_kGridPadding / _kGridTopPadding)
const GRID_PADDING_X = 30;
const GRID_PADDING_TOP = 24;
const GRID_PADDING_BOTTOM = 30;
/// גובה מינימלי לכרטיס בתצוגה צרה (kNarrowGridCardMinHeight)
const NARROW_CARD_MIN_HEIGHT = 112;
/// מכסת ספרים מוצגים לקטגוריה (_kCategoryBooksCap)
const CATEGORY_BOOKS_CAP = 500;

/// רשימת נושאי הסינון הקבועה (בסדר המקור) — הצ'יפים מוצגים בחיפוש בלבד.
const CATEGORY_TOPICS = ['תנך', 'מדרש', 'משנה', 'תלמוד בבלי', 'תלמוד ירושלמי', 'הלכה', 'משנה תורה', 'שולחן ערוך', 'חסידות', 'קבלה', 'ספרי מוסר', 'שות', 'ראשונים', 'אחרונים', 'מחברי זמננו'];

/// שטוח של כל התיקיות בעץ (לתוצאות איתור של תיקיות).
function allCategories(nodes: CategoryNode[], out: CategoryNode[] = []): CategoryNode[] {
  for (const n of nodes) {
    if (n.path) out.push(n);
    if (n.children?.length) allCategories(n.children, out);
  }
  return out;
}
/// רוחב מינימלי להצגת דף-יומי בשורה הראשית (_kDafYomiInlineMinWidth)
const DAF_YOMI_INLINE_MIN_WIDTH = 820;
/// רוחב מינימלי לכפתור התצוגה המקדימה (kLibraryPreviewMinScreenWidth)
const LIBRARY_PREVIEW_MIN_SCREEN_WIDTH = 600;
/// גבהים (AppDensity.topBarHeight / AppInputTokens.regularHeight)
const SEARCH_FIELD_MAX_WIDTH = 400;
/// גובה השורה השנייה (kSecondaryRowMaxH)

interface TocNode {
  entry: TocEntry;
  children: TocNode[];
}

interface BookContextMenuState {
  bookId: string;
  x: number;
  y: number;
}

interface LibraryCategoryNode {
  path: string;
  name: string;
  children: LibraryCategoryNode[];
  books: BookItem[];
}

function buildTocTree(entries: TocEntry[], bookTitle: string): TocNode[] {
  const cleaned = entries.filter((e, i) => !(i === 0 && e.title.trim() === bookTitle.trim() && entries[1]?.index === e.index));
  const roots: TocNode[] = [];
  const stack: { level: number; node: TocNode }[] = [];
  for (const entry of cleaned) {
    const level = entry.level ?? 1;
    const item: TocNode = { entry, children: [] };
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    if (stack.length) stack[stack.length - 1].node.children.push(item);
    else roots.push(item);
    stack.push({ level, node: item });
  }
  return roots;
}

function tocLabel(nodes: TocNode[]): string {
  const first = nodes[0]?.entry.title || '';
  const match = first.match(/^(פרק|סימן|דף|הלכה|משנה|פסוק|סעיף|מזמור|שער|מאמר|חלק|פרשת)/u);
  const labels: Record<string, string> = { פרק: 'פרקים', סימן: 'סימנים', דף: 'דפים', הלכה: 'הלכות', משנה: 'משניות', פסוק: 'פסוקים', סעיף: 'סעיפים', מזמור: 'מזמורים', שער: 'שערים', מאמר: 'מאמרים', חלק: 'חלקים', פרשת: 'פרשות' };
  return match ? labels[match[1]] || 'חלקים' : 'חלקים';
}

// ─── חישוב רשת (MyGridView) ────────────────────────────────────────────────────

function gridColumns(width: number): number {
  return Math.max(1, Math.min(Math.floor(width / 250), 5));
}

function gridAspectRatio(width: number, columns: number): number {
  if (width < 800) {
    const gridWidth = width - 2 * GRID_PADDING_X;
    const cellWidth = (gridWidth - GRID_SPACING * (columns - 1)) / columns;
    const halfHeight = cellWidth / (2 * 1.65);
    return cellWidth / Math.max(NARROW_CARD_MIN_HEIGHT, halfHeight);
  }
  const ratio = width >= 1400 ? 2.1 : width >= 1100 ? 1.95 : 1.8;
  return Math.min(2.15, Math.max(1.45, ratio));
}

function useWindowWidth(): number {
  const [w, setW] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1280));
  useEffect(() => {
    const onResize = () => setW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return w;
}

// ─── אייקוני ביקורת ────────────────────────────────────────────────────────────

function CheckIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

// ─── כפתורי סרגל (BarButton) ───────────────────────────────────────────────────

function BarIconBtn({ title, onClick, disabled, selected, children }: {
  title: string;
  onClick?: () => void;
  disabled?: boolean;
  selected?: boolean;
  children: ReactNode;
}) {
  // BarButton.icon (bar_button.dart): גודל 40, פינות 8, אייקון 20;
  // נבחר: רקע onSurface@12% (AppSurfaces.barButtonSelected) וטקסט onSecondaryContainer.
  return (
    <Otip
      type="button"
      label={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
        selected
          ? 'bg-bar-selected text-on-sec-container'
          : disabled
            ? 'text-on-variant/35'
            : 'text-on-variant hover:bg-surface-3 hover:text-on-surface'
      }`}
    >
      {children}
    </Otip>
  );
}

function BarTextBtn({ text, icon, onClick, title, disabled }: { text: string; icon: ReactNode; onClick?: () => void; title: string; disabled?: boolean }) {
  // BarButton.text (bar_button.dart FilledButton עם תווית): גובה 40, ריפוד אופקי 14,
  // גופן 14, טקסט onSurfaceVariant.
  return (
    <Otip
      type="button"
      label={title}
      onClick={onClick}
      disabled={disabled}
      className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-[14px] text-[14px] text-on-variant transition-colors hover:bg-surface-3 hover:text-on-surface disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
    >
      {icon}
      <span className="max-w-[180px] truncate">{text}</span>
    </Otip>
  );
}

// ─── ווידג'ט דף-יומי (LibraryDafYomi) ──────────────────────────────────────────

function LibraryDafYomi({ onOpenDaf, dafEnabled = true }: { onOpenDaf: () => void; dafEnabled?: boolean }) {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setToday(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const daf = useMemo(() => calculateDafYomi(today), [today]);
  const dateText = useMemo(() => getHebrewDateString(today), [today]);
  return (
    <div className="flex items-center gap-0.5">
      <BarTextBtn text={dateText} icon={<CalendarDays size={16} />} title="לוח שנה" />
      {/* במקור: dafEnabled = !isLibraryEmpty — בלי ספרייה אין דף לפתוח */}
      <BarTextBtn text={`${daf.masechet} ${daf.dafHebrew}`} icon={<BookText size={16} />} title="פתח דף יומי" onClick={onOpenDaf} disabled={!dafEnabled} />
    </div>
  );
}

// ─── כרטיס קטגוריה ברשת (CategoryGridItem) ─────────────────────────────────────

/// צ'יפי סינון נושאים בתוצאות האיתור (FilterChipsSelector במקור):
/// עוטף ממורכז, ריווח (8,4), צ'יפ M3 — גובה 32, רדיוס 8, תווית labelSmall.
function TopicChips({ items, selected, onToggle }: { items: string[]; selected: string[]; onToggle: (topic: string) => void }) {
  return (
    <div data-library-swipe-exclusion className="flex flex-wrap justify-center" style={{ padding: '4px 8px' }}>
      {items.map((topic) => {
        const isSel = selected.includes(topic);
        return (
          <button
            key={topic}
            type="button"
            onClick={() => onToggle(topic)}
            aria-pressed={isSel}
            className="mx-[3px] my-[2px] flex h-8 items-center rounded-lg border px-3 text-[11px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            style={
              isSel
                ? { backgroundColor: 'var(--c-secondary)', borderColor: 'transparent', color: 'var(--c-on-secondary)' }
                : { borderColor: 'var(--c-outline-variant)', color: 'var(--c-on-surface)' }
            }
          >
            {topic}
          </button>
        );
      })}
    </div>
  );
}

/// שורת תיקייה בתוצאות האיתור (רשימה) — לחיצה מנווטת לקטגוריה.
function CategorySearchListRow({ name, onOpen, onDoubleClick, selected }: {
  name: string;
  onOpen: () => void;
  onDoubleClick?: () => void;
  selected?: boolean;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onOpen}
      onDoubleClick={onDoubleClick}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        if (event.key === 'Enter' && selected && onDoubleClick) onDoubleClick();
        else onOpen();
      }}
      className={`my-[2px] flex w-full cursor-pointer items-center gap-[9px] rounded-lg py-2 text-start transition-colors hover:bg-surface-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${selected ? 'bg-sec-container/30 ring-1 ring-primary' : ''}`}
      style={{ paddingRight: 12, paddingLeft: 12 }}
    >
      <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg bg-sec-container text-on-sec-container">
        <Folder size={14} />
      </span>
      <span className="min-w-0 flex-1 truncate text-[16px] font-bold leading-tight text-on-surface">{name}</span>
    </div>
  );
}

// ─── כרטיס קטגוריה ברשת (CategoryGridItem) ─────────────────────────────────────
// מקור: lib/library/view/grid_items.dart — CategoryGridItem.
// כרטיס רגיל, פריסה RTL: טקסט (18px) [כפתור מידע 28×28] (4px) תיבת תיקייה 32×32.
// כרטיס דחוס (תוצאות איתור): אין מקבילה במקור — כפתור המידע ממוקם בפינה
// (גישה שהוצגה ב-881dbd2) עם ערכי הצבע המדויקים של המקור.

function CategoryGridCard({ name, onOpen, onDoubleClick, compact = false, parentPath, selected = false, onInfo }: {
  name: string;
  onOpen: () => void;
  onDoubleClick?: () => void;
  onInfo?: () => void;
  compact?: boolean;
  parentPath?: string;
  selected?: boolean;
}) {
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' && selected && onDoubleClick) {
      event.preventDefault();
      onDoubleClick();
    }
  };
  // מקור: Container 28×28, surfaceContainerHighest (--c-surface-4), radius 8,
  // אייקון info 15px onSurfaceVariant; ריחוף = השהות onSurface@8%. Tooltip עם
  // תיאור הקטגוריה מושמט — אין נתוני תיאור באתר (מתועד ב-newbottons.md).
  const infoButton = (
    <Otip
      type="button"
      data-category-action
      onClick={(e) => { e.stopPropagation(); onInfo?.(); }}
      onDoubleClick={(e) => e.stopPropagation()}
      label="מידע על הקטגוריה"
      aria-label={`מידע על הקטגוריה ${name}`}
      className={compact
        ? 'absolute left-1 top-1 z-10 flex h-7 w-7 items-center justify-center rounded-lg bg-surface-4 text-on-variant transition-colors hover:bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary'
        : 'ms-[14px] flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-4 text-on-variant transition-colors hover:bg-hover'}
    >
      <Info size={15} />
    </Otip>
  );
  if (compact) {
    // כרטיס דחוס: הכרטיס וכפתור המידע הם אחים (לא מקוננים) — HTML תקין.
    return (
      <div className="relative h-full w-full">
        <Otip
          type="button"
          data-grid-card
          aria-pressed={selected}
          onClick={onOpen}
          onDoubleClick={onDoubleClick}
          onKeyDown={onKeyDown}
          label={name}
          className={`flex h-full w-full items-center rounded-lg border text-start transition-colors hover:bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${selected ? 'border-outline-variant bg-sec-container' : 'border-outline-variant'} gap-3 bg-surface-3 px-3 py-1.5`}
        >
          <span className="flex min-w-0 flex-1 flex-col pl-8">
            <span className="min-w-0 shrink-0 truncate text-[16px] font-extrabold leading-tight text-on-surface">{name}</span>
            {parentPath ? <span className="min-w-0 flex-1 truncate text-xs text-secondary">{parentPath}</span> : <span className="flex-1" />}
          </span>
        </Otip>
        {onInfo && infoButton}
      </div>
    );
  }
  return (
    // role="button" — כפתור המידע מקונן בפנים וכפתורים מקוננים אינם תקינים ב-HTML
    <div
      role="button"
      tabIndex={0}
      data-grid-card
      aria-pressed={selected}
      title={name}
      onClick={onOpen}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
      className={`flex h-full w-full flex-1 cursor-pointer items-center rounded-lg border text-start transition-colors hover:bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
        // AppCard נבחר: רקע secondaryContainer מלא ומסגרת outlineVariant — בלי טבעת
        selected ? 'border-outline-variant bg-sec-container' : 'border-outline-variant'
      } gap-[4px] bg-surface px-[14px] py-[10px]`}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-[16px] font-bold leading-tight text-on-surface">{name}</span>
        {parentPath ? <span className="mt-[3px] truncate text-xs text-secondary">{parentPath}</span> : null}
      </span>
      {onInfo && infoButton}
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sec-container text-on-sec-container">
        <Folder size={16} />
      </span>
    </div>
  );
}

// ─── כרטיס ספר ברשת (BookGridItem) ─────────────────────────────────────────────

function BookGridCard({ b, showTopics, selected, onCardClick, onCardDoubleClick, onInfo, onMore, interactionProps }: {
  b: BookItem;
  showTopics?: boolean;
  selected: boolean;
  onCardClick: (e: ReactMouseEvent<HTMLButtonElement>) => void;
  onCardDoubleClick: (e: ReactMouseEvent<HTMLButtonElement>) => void;
  onInfo: () => void;
  onMore: (x: number, y: number, el: HTMLElement | null) => void;
  interactionProps: Record<string, unknown>;
}) {
  const onContextMenuKey = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    onMore(Math.max(8, rect.right - 220), rect.bottom, event.currentTarget);
  };
  // role="button" — כפתורים מקוננים אינם תקינים ב-HTML (כפתורי המידע/אפשרויות בפנים)
  const activate = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onCardClick(event as unknown as ReactMouseEvent<HTMLButtonElement>);
  };
  return (
    // במקור: AppCard נבחר = רקע secondaryContainer ומסגרת outlineVariant — בלי טבעת סביב
    <div className="relative min-w-0" {...interactionProps}>
      <div
        role="button"
        tabIndex={0}
        data-book-primary
        data-grid-card
        aria-pressed={selected}
        aria-keyshortcuts="ContextMenu Shift+F10"
        onClick={onCardClick as unknown as React.MouseEventHandler<HTMLDivElement>}
        onDoubleClick={onCardDoubleClick as unknown as React.MouseEventHandler<HTMLDivElement>}
        onKeyDown={(e) => { onContextMenuKey(e); activate(e); }}
        className={`flex h-full w-full cursor-pointer flex-col rounded-lg border border-outline-variant text-start transition-colors hover:bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${selected ? 'bg-sec-container' : 'bg-surface'}`}
      >
        <div className="flex min-h-0 flex-1 items-stretch gap-[18px] px-[14px] py-[10px]">
          <span className="flex min-w-0 flex-1 flex-col items-stretch">
            <span className="line-clamp-2 text-[16px] font-bold leading-[1.5] text-on-surface">{b.title}</span>
            {b.author && <span className="mt-[3px] line-clamp-2 text-xs leading-snug text-on-sec-container">{b.author}</span>}
            {showTopics && b.categoryPath && <span className="mt-auto line-clamp-2 pt-1 text-xs text-secondary">{b.categoryPath}</span>}
          </span>
          <span className="flex w-8 shrink-0 flex-col items-center justify-evenly">
            {/* מקור: BookFormatIcon → לספרי קטלוג רשמיים document_text (book_format_icon.dart) */}
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sec-container text-on-sec-container">
              <FileText size={16} />
            </span>
            {/* מקור: 28×28, surfaceContainerHighest, radius 8, אייקון 15px onSurfaceVariant;
                ריחוף = השהות onSurface@8% (InkHover) — hover:bg-hover */}
            <Otip
              type="button"
              data-book-action
              onClick={(e) => { e.stopPropagation(); onInfo(); }}
              label="מידע על הספר"
              aria-label={`מידע על הספר ${b.title}`}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-4 text-on-variant transition-colors hover:bg-hover"
            >
              <Info size={15} />
            </Otip>
            {/* מקור: AppPopupMenuButton 28×28, אייקון more_vertical 15px בצבע cs.secondary */}
            <Otip
              type="button"
              data-book-action
              onClick={(e) => { e.stopPropagation(); onMore(e.clientX, e.clientY, e.currentTarget); }}
              aria-label={`אפשרויות לספר ${b.title}`}
              aria-haspopup="menu"
              label="אפשרויות נוספות"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-hover"
            >
              <MoreVertical size={15} />
            </Otip>
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── שורות רשימה (List view) ───────────────────────────────────────────────────

function ListIconBox({ open }: { open?: boolean }) {
  return (
    <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg bg-sec-container text-on-sec-container">
      {open ? <FolderOpen size={14} /> : <Folder size={14} />}
    </span>
  );
}

function BookListIconBox() {
  return (
    <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg bg-sec-container text-on-sec-container">
      {/* מקור: BookFormatIcon → document_text לספרי קטלוג רשמיים */}
      <FileText size={14} />
    </span>
  );
}

function RowDivider() {
  return <div className="h-[1.5px] w-full shrink-0 bg-panel" />;
}

function ExpandingChevron({ expanded }: { expanded: boolean }) {
  return (
    <ChevronLeft
      size={18}
      className={`shrink-0 text-on-sec-container transition-transform duration-200 ${expanded ? '-rotate-90' : ''}`}
    />
  );
}

function CategoryHeaderRow({ title, level, expanded, onToggle }: {
  title: string;
  level: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center gap-[9px] py-2 pl-3 text-start transition-colors hover:bg-surface-1"
      style={{ paddingRight: 12 + level * 18 }}
    >
      <ListIconBox open={expanded} />
      <span className={`min-w-0 flex-1 truncate text-[16px] ${level === 0 ? 'font-bold' : 'font-semibold'} leading-tight text-on-surface`}>{title}</span>
      <ExpandingChevron expanded={expanded} />
    </button>
  );
}

function BookListRow({ b, level, style, selected, showPath, onRowClick, onRowDoubleClick, onInfo, onMore, interactionProps }: {
  b: BookItem;
  level: number;
  style: 'root' | 'grouped' | 'search';
  selected: boolean;
  showPath?: boolean;
  onRowClick: (e: ReactMouseEvent<HTMLButtonElement>) => void;
  onRowDoubleClick: (e: ReactMouseEvent<HTMLButtonElement>) => void;
  onInfo: () => void;
  onMore: (x: number, y: number, el: HTMLElement | null) => void;
  interactionProps: Record<string, unknown>;
}) {
  const grouped = style === 'grouped';
  const isSearch = style === 'search';
  const horizontal = isSearch ? 8 : 12;
  const onContextMenuKey = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    onMore(Math.max(8, rect.right - 220), rect.bottom, event.currentTarget);
  };
  const activate = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onRowClick(event as unknown as ReactMouseEvent<HTMLButtonElement>);
  };
  const inner = (
    <div
      role="button"
      tabIndex={0}
      data-book-primary
      aria-pressed={selected}
      aria-keyshortcuts="ContextMenu Shift+F10"
      onClick={onRowClick as unknown as React.MouseEventHandler<HTMLDivElement>}
      onDoubleClick={onRowDoubleClick as unknown as React.MouseEventHandler<HTMLDivElement>}
      onKeyDown={(e) => { onContextMenuKey(e); activate(e); }}
      className={`flex w-full cursor-pointer items-center gap-[9px] py-2 text-start transition-colors hover:bg-surface-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
        selected ? 'bg-sec-container/30' : ''
      }`}
      style={{ paddingRight: horizontal + (grouped ? level * 18 : level * 24), paddingLeft: horizontal }}
    >
      <BookListIconBox />
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[14px] ${grouped ? 'font-semibold' : 'font-bold'} text-on-surface`}>{b.title}</span>
        {b.author && <span className="block truncate text-[13px] text-on-sec-container">{b.author}</span>}
        {showPath && b.categoryPath && <span className="block truncate text-[13px] text-secondary">{b.categoryPath}</span>}
      </span>
      <Otip
        type="button"
        data-book-action
        onClick={(e) => { e.stopPropagation(); onInfo(); }}
        label="מידע על הספר"
        aria-label={`מידע על הספר ${b.title}`}
        className="shrink-0 rounded-lg p-1.5 text-on-variant transition-colors hover:bg-hover"
      >
        <Info size={15} />
      </Otip>
      {/* מקור: אייקון more_vertical 15px בצבע cs.secondary (BookActionsMenuButton) */}
      <Otip
        type="button"
        data-book-action
        onClick={(e) => { e.stopPropagation(); onMore(e.clientX, e.clientY, e.currentTarget); }}
        aria-label={`אפשרויות לספר ${b.title}`}
        aria-haspopup="menu"
        label="אפשרויות נוספות"
        className="shrink-0 rounded-lg p-1.5 text-secondary transition-colors hover:bg-hover"
      >
        <MoreVertical size={15} />
      </Otip>
    </div>
  );
  if (style === 'root') {
    return (
      <div className={`my-[2px] rounded-lg border border-outline-variant bg-surface ${selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface' : ''}`} {...interactionProps}>
        {inner}
      </div>
    );
  }
  return (
    <div className={selected ? 'ring-1 ring-primary' : ''} {...interactionProps}>
      {inner}
    </div>
  );
}

// ─── עץ רשימה מקונן (ExpandableCard) ───────────────────────────────────────────

function ExpandableCategory({ node, level, expandedPaths, togglePath, bookRowProps, isFirstInGroup }: {
  node: LibraryCategoryNode;
  level: number;
  expandedPaths: Set<string>;
  togglePath: (p: string) => void;
  bookRowProps: (b: BookItem, style: 'root' | 'grouped' | 'search', showPath?: boolean) => ReactNode;
  isFirstInGroup?: boolean;
}) {
  const expanded = expandedPaths.has(node.path);

  // ילדי הקטגוריה: תתי-קטגוריות ואחריהם ספרים, עם מפריד בין שורות (AppCard.sectionDivider)
  const childRows: ReactNode[] = [];
  if (expanded) {
    node.children.forEach((child) => {
      childRows.push(
        <ExpandableCategory
          key={child.path}
          node={child}
          level={level + 1}
          expandedPaths={expandedPaths}
          togglePath={togglePath}
          bookRowProps={bookRowProps}
          isFirstInGroup={childRows.length === 0}
        />,
      );
    });
    for (let i = 0; i < node.books.length && i < CATEGORY_BOOKS_CAP; i++) {
      if (childRows.length > 0) childRows.push(<RowDivider key={`d-b-${node.books[i].id}`} />);
      childRows.push(<div key={`b-${node.books[i].id}`}>{bookRowProps(node.books[i], 'grouped')}</div>);
    }
    if (node.books.length > CATEGORY_BOOKS_CAP) {
      childRows.push(
        <div
          key="show-more"
          className="cursor-pointer py-2.5 text-sm text-primary"
          style={{ paddingRight: 16 + (level + 1) * 18, paddingLeft: 16 }}
        >
          הצג עוד {node.books.length - CATEGORY_BOOKS_CAP} פריטים
        </div>,
      );
    }
  }

  if (level === 0) {
    return (
      <div className="my-[2px] overflow-hidden rounded-lg border border-outline-variant bg-surface">
        <CategoryHeaderRow title={node.name} level={0} expanded={expanded} onToggle={() => togglePath(node.path)} />
        {expanded && childRows}
      </div>
    );
  }
  return (
    <div>
      {!isFirstInGroup && <RowDivider />}
      <CategoryHeaderRow title={node.name} level={level} expanded={expanded} onToggle={() => togglePath(node.path)} />
      {expanded && childRows}
    </div>
  );
}

// ─── פירורי לחם (LibraryBreadcrumbBar) ─────────────────────────────────────────

function BreadcrumbBar({ crumbs, onNavigate, onHome }: { crumbs: string[]; onNavigate: (i: number) => void; onHome: () => void }) {
  const maxVisible = 4;
  const segments = crumbs.length <= maxVisible
    ? crumbs.map((c, i) => ({ title: c, index: i }))
    : [
        { title: crumbs[0], index: 0 },
        { title: '…', index: -1 },
        { title: crumbs[crumbs.length - 2], index: crumbs.length - 2 },
        { title: crumbs[crumbs.length - 1], index: crumbs.length - 1 },
      ];
  return (
    <div data-library-swipe-exclusion className="flex items-center overflow-x-auto whitespace-nowrap px-3 pt-1">
      <Otip type="button" onClick={onHome} label="חזרה לתיקיה הראשית" className="rounded-lg p-1.5 text-on-variant transition-colors hover:bg-surface-3 hover:text-on-surface">
        <House size={16} />
      </Otip>
      {segments.map((seg) => (
        <span key={`${seg.index}`} className="flex items-center">
          <ChevronLeft size={13} className="text-outline" />
          {seg.index < 0 ? (
            <span className="px-1.5 py-1 text-xs text-on-variant">…</span>
          ) : seg.index === crumbs.length - 1 ? (
            <span className="px-1.5 py-1 text-xs font-semibold text-primary">{seg.title}</span>
          ) : (
            <button type="button" onClick={() => onNavigate(seg.index)} className="rounded-lg px-1.5 py-1 text-xs text-on-variant transition-colors hover:bg-surface-3 hover:text-on-surface">
              {seg.title}
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

// ─── חלונית תצוגה מקדימה של קטגוריה (CategoryPreviewPanel) ─────────────────────
// מקור: lib/library/view/category_preview_panel.dart — ריפוד fromLTRB(24,20,24,12);
// שורת כותרת: אייקון תיקייה 32 בצבע onSecondaryContainer (בלי קופסה), פער 12,
// כותרת titleLarge (22px) bold עם נתיב האב מתחתיה בגופן bodyMedium (14) בצבע
// cs.secondary; כפתור 'פתח תיקייה' (ActionButton.recommended = FilledButton:
// גובה 40, ריפוד אופקי 16, רדיוס 8, primary/onPrimary, תווית labelLarge 14 w500,
// אייקון 18, פער 8, ריחוף השהות onPrimary@8%) — רק כשהתיקייה אינה הפתוחה כעת;
// שורת מונים 16px מתחת לכותרת בגופן bodyMedium בצבע onSurfaceVariant; 8px ואז
// רשימת תוכן לקריאה בלבד: שורות פשוטות (ריפוד אנכי 4) עם אייקון 16
// onSurfaceVariant, פער 10, כותרת bodyMedium והמחבר באותה שורה בצבע
// onSurfaceVariant, שורה אחת עם קיצוץ. שונה מהמקור רק: השורות לחיצות באתר
// (ריחוף onSurface@8% וגובה מגע 44 מתחת ל-lg) ושורת הסגירה בתחתית.
function CategoryPreviewPanel({ node, parentPath, onClose, onOpen, onOpenCategory, onSelectBook, onOpenBook }: {
  node: LibraryCategoryNode;
  parentPath: string;
  onClose: () => void;
  onOpen?: () => void;
  onOpenCategory: (path: string) => void;
  onSelectBook: (book: BookItem) => void;
  onOpenBook: (book: BookItem) => void;
}) {
  const counts = formatLibraryCategoryCounts(node.children.length, node.books.length);
  const itemCount = node.children.length + node.books.length;

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onDoubleClick={(event) => {
        if (event.target === event.currentTarget && onOpen) onOpen();
      }}
    >
      <div className="shrink-0 px-6 pt-5 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <Folder size={32} className="shrink-0 text-on-sec-container" />
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-[22px] font-bold leading-7 text-on-surface">{node.name}</h2>
            {parentPath && <p className="break-words text-sm text-secondary">{parentPath}</p>}
          </div>
          {onOpen && (
            <button
              type="button"
              onClick={onOpen}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-[color-mix(in_srgb,var(--c-primary)_92%,var(--c-on-primary))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            >
              <FolderOpen size={18} />
              פתח תיקייה
            </button>
          )}
        </div>
        {counts && <p className="mt-4 break-words text-sm text-on-variant">{counts}</p>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-3">
        {itemCount > 0 ? (
          <div>
            {node.children.map((child) => (
              <button
                key={child.path}
                type="button"
                onClick={() => onOpenCategory(child.path)}
                className="flex min-h-11 w-full items-center gap-[10px] py-1 text-start transition-colors hover:bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary lg:min-h-0"
              >
                <Folder size={16} className="shrink-0 text-on-variant" />
                <span className="min-w-0 flex-1 truncate text-sm text-on-surface">{child.name}</span>
              </button>
            ))}
            {node.books.map((book) => (
              <button
                key={String(book.id)}
                type="button"
                onClick={() => onSelectBook(book)}
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  onOpenBook(book);
                }}
                className="flex min-h-11 w-full items-center gap-[10px] py-1 text-start transition-colors hover:bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary lg:min-h-0"
              >
                <FileText size={16} className="shrink-0 text-on-variant" />
                <span className="min-w-0 flex-1 truncate text-sm text-on-surface">
                  {book.title}
                  {book.author?.trim() && <span className="ms-2 text-on-variant">{book.author.trim()}</span>}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="py-1 text-sm text-on-variant">אין פריטים בתיקייה זו.</p>
        )}
      </div>
      <div className="flex shrink-0 justify-end border-t border-outline-variant px-3 py-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-4 py-2 text-sm font-medium text-on-variant transition-colors hover:bg-surface-3 hover:text-on-surface"
        >
          סגור תצוגה מקדימה
        </button>
      </div>
    </div>
  );
}

// ─── תצוגת פרקים בתצוגה המקדימה ───────────────────────────────────────────────

function ChapterGrid({ label, nodes, selectedIndex, onPick, onOpen }: { label: string; nodes: TocNode[]; selectedIndex: number | null; onPick: (node: TocNode) => void; onOpen: (node: TocNode) => void }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? nodes : nodes.slice(0, 250);
  return (
    <section>
      <div className="mb-2 text-xs font-medium text-on-variant">{label} ({nodes.length})</div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {shown.map((item) => (
          <Otip
            key={item.entry.index}
            type="button"
            onClick={() => onPick(item)}
            onDoubleClick={() => onOpen(item)}
            className={`min-h-12 rounded-lg border px-2 py-2 text-sm transition ${selectedIndex === item.entry.index ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant bg-surface hover:bg-surface-3'}`}
            label={`שורה ${item.entry.index}`}
          >
            <span className="line-clamp-2">{item.entry.title.replace(/^(פרק|סימן|דף|הלכה|משנה|פסוק|סעיף)\s+/u, '')}</span>
          </Otip>
        ))}
      </div>
      {nodes.length > 250 && <button type="button" onClick={() => setShowAll(v => !v)} className="mt-2 text-xs text-primary hover:underline">{showAll ? 'הצג פחות' : `הצג עוד (${nodes.length - 250})`}</button>}
    </section>
  );
}

// ─── רשת הספרייה (MyGridView) ──────────────────────────────────────────────────

interface LibraryGridEntry {
  key: string;
  content: ReactNode;
}

function LibraryGrid({ cols, aspect, categories, books, mode }: {
  cols: number;
  aspect: number;
  categories: LibraryGridEntry[];
  books: LibraryGridEntry[];
  mode: LibraryGridMode;
}) {
  const renderGrid = (items: LibraryGridEntry[], minHeight: number, compactBand = false) => (
    <div
      className="grid"
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gap: `${GRID_SPACING}px`,
      }}
    >
      {items.map((item) => (
        <div
          key={item.key}
          className={compactBand ? 'min-w-0 flex' : 'min-w-0'}
          style={compactBand ? { minHeight } : { aspectRatio: `${aspect}`, minHeight }}
        >
          {item.content}
        </div>
      ))}
    </div>
  );

  const allItems = [...categories, ...books];
  const content = mode === 'regular'
    ? renderGrid(allItems, getLibraryGridItemMinHeight('book', mode))
    : (
      <div className="flex flex-col gap-[14px]">
        {categories.length > 0 && renderGrid(categories, getLibraryGridItemMinHeight('category', mode), true)}
        {books.length > 0 && renderGrid(books, getLibraryGridItemMinHeight('book', mode))}
      </div>
    );

  return (
    <div className="w-full" style={{ padding: `${GRID_PADDING_TOP}px ${GRID_PADDING_X}px ${GRID_PADDING_BOTTOM}px` }}>
      {content}
      {allItems.length === 0 && (
        <EmptyState icon={<Folder size={52} />} title="התיקייה ריקה" />
      )}
    </div>
  );
}

// ─── המסך הראשי ────────────────────────────────────────────────────────────────

export default function LibraryBrowser() {
  const { library, libraryLoading, libraryError, reloadLibrary, settings, updateSettings, openBook, openBooksInReadingTabs, openTzuratHaDaf, screen, setScreen, toast } = useApp();
  const [path, setPath] = useState('');
  const [libraryHistory, setLibraryHistory] = useState(() => createLibraryNavigationHistory(''));
  const libraryHistoryRef = useRef(libraryHistory);
  const [navOverflowOpen, setNavOverflowOpen] = useState(false);
  const navOverflowRef = useRef<HTMLDivElement>(null);
  const historyTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const historyWheelRef = useRef<{ dx: number; dy: number; at: number }>({ dx: 0, dy: 0, at: 0 });
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [infoBook, setInfoBook] = useState<BookItem | null>(null);
  // מקור: showCategoryDetailsDialog (category_details_dialog.dart) — האתר אינו מחזיר
  // עדיין תיאורי קטגוריה, ולכן הדיאלוג מציג את השם ונתוני הצומת בלבד (מתועד ב-newbottons.md).
  const [infoCategoryPath, setInfoCategoryPath] = useState<string | null>(null);
  const [previewBook, setPreviewBook] = useState<BookItem | null>(null);
  const [previewCategoryPath, setPreviewCategoryPath] = useState<string | null>(null);
  const [toc, setToc] = useState<TocEntry[]>([]);
  const [tocLoading, setTocLoading] = useState(false);
  const [tocPath, setTocPath] = useState<TocNode[]>([]);
  const [selectedLine, setSelectedLine] = useState(1);
  const [selectedBookIds, setSelectedBookIds] = useState<string[]>([]);
  const [selectionAnchorId, setSelectionAnchorId] = useState<string | null>(null);
  const [bookContextMenu, setBookContextMenu] = useState<BookContextMenuState | null>(null);
  const [bookContextMenuPosition, setBookContextMenuPosition] = useState<{ left: number; top: number; maxWidth: number; maxHeight: number } | null>(null);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());
  const [secondaryRowVisible, setSecondaryRowVisible] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const bookContextMenuRef = useRef<HTMLDivElement>(null);
  const bookContextMenuActionRef = useRef<HTMLButtonElement>(null);
  const bookMenuReturnFocusRef = useRef<HTMLElement | null>(null);
  const bookTouchTimerRef = useRef<number | null>(null);
  const bookTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const selectionGestureRef = useRef(false);
  const searchDebounceRef = useRef<number | null>(null);
  const scrollDebounceRef = useRef<number | null>(null);

  // ── רשת: מדידת רוחב אזור התוכן ──
  const [contentWidth, setContentWidth] = useState(0);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const measure = () => setContentWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const cols = gridColumns(contentWidth || 1000);
  const aspect = gridAspectRatio(contentWidth || 1000, cols);


  const windowWidth = useWindowWidth();
  const { topBarHeight, fieldHeight, isCompact } = useWindowLayout();
  // במקור: constraints.maxWidth של גוף הספרייה (ולא רוחב החלון כולו)
  const dafYomiInline = (contentWidth || windowWidth) >= DAF_YOMI_INLINE_MIN_WIDTH;
  // ResponsiveActionBar: מספר כפתורי הניווט המוצגים לפי רוחב המסך (כמו במקור)
  const maxNavButtons = getMaxVisibleLibraryActions(windowWidth);
  const grid = settings.libraryViewMode === 'grid';
  const lang = settings.interfaceLanguage;

  // ── חיפוש עם דיבאונס (250ms כמו במקור) ──
  useEffect(() => {
    if (searchDebounceRef.current !== null) window.clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = window.setTimeout(() => setDebouncedQuery(query), 250);
    return () => {
      if (searchDebounceRef.current !== null) window.clearTimeout(searchDebounceRef.current);
    };
  }, [query]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const atTop = e.currentTarget.scrollTop <= 8;
    if (scrollDebounceRef.current !== null) window.clearTimeout(scrollDebounceRef.current);
    scrollDebounceRef.current = window.setTimeout(() => setSecondaryRowVisible(atTop), 100);
  }, []);

  const node = library?.nodes.get(path) ?? library?.root;
  // מקור: השורש (נתיב ריק) הוא קטגוריה לכל דבר ומוצג בתצוגה המקדימה כשהוא היעד;
  // הבדיקה היא ל-null ולא לאמת כדי לאפשר גם נתיב ריק.
  const previewCategoryNode = previewCategoryPath !== null ? library?.nodes.get(previewCategoryPath) ?? null : null;
  const infoCategoryNode = infoCategoryPath ? library?.nodes.get(infoCategoryPath) ?? null : null;
  const previewCategoryParentPath = previewCategoryPath !== null ? getLibraryCategoryParentPath(previewCategoryPath) : '';
  const categoryName = path ? path.split('/').slice(-1)[0] : '';
  const chrome = resolveLibraryChromeLayout({
    topBarHeight,
    fieldHeight,
    showSecondaryRow: !dafYomiInline && secondaryRowVisible,
    showBreadcrumbs: Boolean(path && !debouncedQuery),
  });

  const results = useMemo(() => {
    const raw = debouncedQuery.trim();
    // במקור: שאילתה קצרה מ-3 תווים אינה מריצה חיפוש כלל
    if (raw.length < 3 || !library) return null;
    const words = normalizeBookSearchText(raw).split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    const normalizedQuery = words.join(' ');

    const categoryNodes: CategoryNode[] = [...library.nodes.values()]
      .filter((n) => n.path)
      .map((n) => ({ id: n.path, name: n.name, path: n.path }));
    const entries: BookSearchEntry[] = [
      ...library.books.map((b, i) => ({
        index: i,
        title: b.title,
        author: b.author || '',
        categoryPath: b.categoryPath,
        topics: b.categoryPath.split('/').filter(Boolean).join(', '),
      })),
      ...categoryNodes.map((c, i) => ({
        index: library.books.length + i,
        title: c.name,
        author: '',
        categoryPath: c.path.split('/').slice(0, -1).join('/'),
        topics: '',
      })),
    ];
    const scored = filterBookSearchEntries(entries, words, normalizedQuery);
    const books: BookItem[] = [];
    const categories: CategoryNode[] = [];
    for (const r of scored) {
      if (r.index < library.books.length) books.push(library.books[r.index]);
      else categories.push(categoryNodes[r.index - library.books.length]);
    }
    return { books, categories };
  }, [debouncedQuery, library]);

  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);

  // צ'יפים: החיתוך של רשימת הקטגוריות הקבועה עם הנושאים הקיימים בתוצאות
  const topicChips = useMemo(() => {
    if (!results) return [];
    const allTopics = new Set<string>();
    for (const b of results.books) for (const seg of b.categoryPath.split('/')) {
      const t = seg.trim();
      if (t) allTopics.add(t);
    }
    return CATEGORY_TOPICS.filter((t) => allTopics.has(t));
  }, [results]);

  // סינון מקומי (OR) של התוצאות לפי הנושאים שנבחרו — בלי חיפוש מחדש
  const filteredBooks = useMemo(() => {
    if (!results) return null;
    if (!selectedTopics.length) return results.books;
    return results.books.filter((b) =>
      selectedTopics.some((t) => b.categoryPath.split('/').map((s) => s.trim()).includes(t)));
  }, [results, selectedTopics]);

  // במקור: סינון נושאים פעיל מסתיר את קבוצת התיקיות
  const displayCategories = selectedTopics.length ? [] : (results?.categories ?? []);

  // מקור (SearchBooks ו־SelectTopics ב־library_bloc.dart): כשמתקבלות תוצאות
  // איתור נבחר הספר הראשון לתצוגה מקדימה (העדפה לספר טקסט על פני PDF), ובחירת
  // נושאים מעדכנת את התצוגה לספר הראשון ברשימה המסוננת; תוצאות ריקות מנקות
  // את תצוגת הספר. כשאין תוצאות (אין שאילתה) המצב הקיים אינו נוגע — במקור
  // previewBook אינו נוגע מחוץ לחיפוש.
  useEffect(() => {
    if (!settings.showBookPreview || !results) return;
    const list = selectedTopics.length ? (filteredBooks ?? []) : results.books;
    setPreviewBook(pickFirstPreviewBook(list));
  }, [results, filteredBooks, selectedTopics, settings.showBookPreview]);

  const navigateToPath = useCallback((nextPath: string) => {
    const nextHistory = visitLibraryPath(libraryHistoryRef.current, nextPath);
    libraryHistoryRef.current = nextHistory;
    setLibraryHistory(nextHistory);
    setPath(nextPath);
    // מקור (NavigateToCategory ב־library_bloc.dart): ניווט לקטגוריה חדשה מציג
    // אותה בתצוגה המקדימה; ניווט לאותה קטגוריה עצמה מנקה את תצוגת הקטגוריה.
    // תצוגת ספר קיימת אינה נמחקת — במקור previewBook אינו נוגע בניווט.
    if (settings.showBookPreview) {
      if (nextPath !== path) setPreviewCategoryPath(nextPath);
      else setPreviewCategoryPath(null);
    }
    inputRef.current?.focus();
  }, [settings.showBookPreview, path]);

  const selectCategory = useCallback((categoryPath: string) => {
    if (settings.showBookPreview) {
      setPreviewCategoryPath(categoryPath);
      setPreviewBook(null);
    } else {
      navigateToPath(categoryPath);
    }
  }, [settings.showBookPreview, navigateToPath]);

  const travelHistory = useCallback((direction: 'back' | 'forward') => {
    const result = travelLibraryPath(
      libraryHistoryRef.current,
      direction,
      (target) => target === '' || Boolean(library?.nodes.has(target)),
    );
    if (result.path === null) return;
    libraryHistoryRef.current = result.history;
    setLibraryHistory(result.history);
    setPath(result.path);
    // מקור: חזרה/קדימה אינן קיימות בתוכנה; מיישרות כאן לכלל NavigateToCategory —
    // יעד הניווט מוצג בתצוגה המקדימה כשהוא שונה מהנוכחי.
    if (settings.showBookPreview) {
      if (result.path !== path) setPreviewCategoryPath(result.path);
      else setPreviewCategoryPath(null);
    }
    listRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [library, settings.showBookPreview, path]);

  const goBack = useCallback(() => travelHistory('back'), [travelHistory]);
  const goForward = useCallback(() => travelHistory('forward'), [travelHistory]);

  const goUp = useCallback(() => {
    if (!path) return;
    navigateToPath(path.split('/').slice(0, -1).join('/'));
  }, [path, navigateToPath]);

  const goHome = useCallback(() => {
    // מקור (NavigateToCategory): ניווט לשורש מציג את השורש בתצוגה המקדימה
    // (דרך navigateToPath); תצוגת ספר אינה נמחקת בניווט.
    navigateToPath('');
    setQuery('');
    setExpandedPaths(new Set());
    listRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    inputRef.current?.focus();
  }, [navigateToPath]);

  // סרגל הניווט במקור (_buildOriginalOrderActions): עלייה, בית, טעינה מחדש —
  // בזה הסדר הזה. חזרה/קדימה אינן כפתורים בסרגל התוכנה; באתר הן נשמרות
  // בתפריט ⋮ (ובמחוות) כדי לא לאבד תפקוד ניווט היסטוריה.
  const navActions = [
    { id: 'up', title: 'חזרה לתיקיה הקודמת', icon: <ArrowUp size={20} />, onClick: goUp, disabled: !path },
    { id: 'home', title: 'חזרה לתיקיה הראשית', icon: <House size={20} />, onClick: goHome, disabled: !path && !query },
    { id: 'refresh', title: 'טעינה מחדש', icon: <RefreshCw size={20} />, onClick: reloadLibrary, disabled: !library },
  ];
  const menuOnlyActions = [
    { id: 'back', title: 'חזרה אחורה', icon: <ArrowLeft size={20} />, onClick: goBack, disabled: libraryHistory.back.length === 0 },
    { id: 'forward', title: 'מעבר קדימה', icon: <ArrowRight size={20} />, onClick: goForward, disabled: libraryHistory.forward.length === 0 },
  ];
  const partitioned = partitionLibraryNavigationActions(navActions, maxNavButtons);
  const visibleNavActions = partitioned.visible;
  const overflowNavActions = [...partitioned.overflow, ...menuOnlyActions];

  useEffect(() => {
    if (!navOverflowOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!navOverflowRef.current?.contains(event.target as Node)) {
        setNavOverflowOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNavOverflowOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [navOverflowOpen]);

  const togglePath = useCallback((p: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  }, []);

  // ── LibraryGridKeyNavigator: חיצים בין כרטיסי הרשת, Backspace = עלייה תיקייה ──
  const handleLibraryKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const isEditable = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

    if (event.key === 'Backspace') {
      if (isEditable) {
        // בשדה החיפוש כשהוא ריק — עלייה תיקייה (resolveLibraryBackspaceAction)
        if (target === inputRef.current && !query) {
          event.preventDefault();
          goUp();
        }
        return;
      }
      event.preventDefault();
      if (query) {
        setQuery('');
        inputRef.current?.focus();
      } else {
        goUp();
      }
      return;
    }

    if (!grid) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    if (isEditable) return;

    const cards = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[data-grid-card]') ?? []);
    if (cards.length === 0) return;
    const idx = cards.findIndex((c) => c === target || c.contains(target));
    if (idx < 0) return; // הפוקוס על כפתור אחר במסך — לא מפריעים
    event.preventDefault();

    // RTL: חץ-שמאלה מתקדם, חץ-ימינה חוזר (כמו במקור: isRtl ? 1 : -1)
    let delta = 0;
    if (event.key === 'ArrowLeft') delta = 1;
    else if (event.key === 'ArrowRight') delta = -1;
    else if (event.key === 'ArrowDown') delta = cols;
    else delta = -cols;

    let next = idx + delta;
    if (Math.abs(delta) === 1) next = Math.max(0, Math.min(cards.length - 1, next));
    if (next < 0) {
      // חץ-מעלה מהשורה הראשונה: חזרה לשדה האיתור (onExitTop)
      inputRef.current?.focus();
      inputRef.current?.select();
      return;
    }
    if (next >= cards.length || next === idx) return;
    const el = cards[next];
    el.focus();
    el.scrollIntoView({ block: 'nearest' });
  }, [grid, cols, query, goUp]);

  useEffect(() => {
    if (screen === 'library') inputRef.current?.focus();
  }, [screen]);

  // ── תצוגה מקדימה: תוכן עניינים ──
  useEffect(() => {
    let cancelled = false;
    setTocPath([]);
    if (!previewBook) {
      setToc([]);
      setTocLoading(false);
      setSelectedLine(1);
      return;
    }
    setTocLoading(true);
    api.toc(previewBook.id)
      .then((entries) => {
        if (cancelled) return;
        setToc(entries);
        setSelectedLine(entries[0]?.index ?? 1);
      })
      .catch(() => {
        if (!cancelled) setToc([]);
      })
      .finally(() => { if (!cancelled) setTocLoading(false); });
    return () => { cancelled = true; };
  }, [previewBook?.id]);

  const tocTree = useMemo(() => previewBook ? buildTocTree(toc, previewBook.title) : [], [toc, previewBook]);
  const tocLevels: { label: string; nodes: TocNode[] }[] = [];
  if (tocTree.length) {
    tocLevels.push({ label: tocLabel(tocTree), nodes: tocTree });
    let current = tocTree;
    for (const chosen of tocPath) {
      const found = current.find((item) => item.entry.index === chosen.entry.index);
      if (!found?.children.length) break;
      tocLevels.push({ label: tocLabel(found.children), nodes: found.children });
      current = found.children;
    }
  }
  const pickTocNode = (depth: number, item: TocNode) => {
    setTocPath((previous) => [...previous.slice(0, depth), item]);
    setSelectedLine(item.entry.index);
  };
  const openPreviewAt = (line: number) => {
    if (!previewBook) return;
    if (settings.talmudBavliOpenFormat === 'pdf' && findShasTractate(previewBook.title)) {
      const entry = toc.find((item) => item.index === line);
      if (entry) {
        const label = /^דף\s/u.test(entry.title.trim()) ? entry.title : `דף ${entry.title}`;
        const parsed = parseDafString(label);
        openTzuratHaDaf(previewBook, parsed.dafNum, parsed.amud, 'replace');
        return;
      }
    }
    openBook(previewBook, line);
  };

  const openDafYomiToday = () => {
    if (!library) return;
    const daf = calculateDafYomi(new Date());
    const book = library.books.find((b) =>
      b.title.includes(daf.masechet)
      && (b.categoryPath.includes('תלמוד בבלי') || b.categoryPath.includes('תלמוד'))
      && !b.categoryPath.includes('מפרשים')
      && !b.categoryPath.includes('אחרונים')
      && !b.title.includes('על'),
    );
    if (!book) {
      toast(`לא נמצאה המסכת ${daf.masechet} בספרייה`);
      return;
    }
    openTzuratHaDaf(book, daf.dafNumber, 'a', 'reuse');
  };

  // ── בחירה מרובה ──
  const selectedBooks = useMemo(
    () => selectedBookIds
      .map((id) => library?.books.find((book) => String(book.id) === id))
      .filter((book): book is BookItem => Boolean(book)),
    [selectedBookIds, library],
  );

  useEffect(() => {
    if (!library) return;
    const availableIds = library.books.map((book) => String(book.id));
    setSelectedBookIds((current) => reconcileLibraryBookSelection(current, availableIds));
    setSelectionAnchorId((current) => current && availableIds.includes(current) ? current : null);
  }, [library]);

  useEffect(() => {
    selectionGestureRef.current = selectedBookIds.length > 0;
  }, [selectedBookIds.length]);

  useEffect(() => {
    if (selectedBookIds.length === 0 || bookContextMenu) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setSelectedBookIds([]);
      setSelectionAnchorId(null);
      selectionGestureRef.current = false;
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selectedBookIds.length, bookContextMenu]);

  const closeBookContextMenu = (restoreFocus = false) => {
    setBookContextMenu(null);
    setBookContextMenuPosition(null);
    if (restoreFocus) {
      const target = bookMenuReturnFocusRef.current;
      window.requestAnimationFrame(() => {
        if (target?.isConnected) target.focus();
      });
    }
  };

  const openBookContextMenu = useCallback((book: BookItem, x: number, y: number, returnFocus: HTMLElement | null) => {
    bookMenuReturnFocusRef.current = returnFocus;
    setBookContextMenuPosition(null);
    setBookContextMenu({ bookId: String(book.id), x, y });
  }, []);

  const getVisibleBookIds = () => (filteredBooks ?? node?.books ?? []).map((book) => String(book.id));

  useLayoutEffect(() => {
    if (!bookContextMenu || !bookContextMenuRef.current) return;
    const rect = bookContextMenuRef.current.getBoundingClientRect();
    setBookContextMenuPosition(placeReaderContextMenu(
      { x: bookContextMenu.x, y: bookContextMenu.y },
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight },
    ));
  }, [bookContextMenu]);

  useEffect(() => {
    if (!bookContextMenu) return;
    const placeMenu = () => {
      const menu = bookContextMenuRef.current;
      if (!menu) return;
      const rect = menu.getBoundingClientRect();
      setBookContextMenuPosition(placeReaderContextMenu(
        { x: bookContextMenu.x, y: bookContextMenu.y },
        { width: rect.width, height: rect.height },
        { width: window.innerWidth, height: window.innerHeight },
      ));
    };
    const frame = window.requestAnimationFrame(() => {
      placeMenu();
      bookContextMenuActionRef.current?.focus();
    });
    const onPointerDown = (event: PointerEvent) => {
      if (!bookContextMenuRef.current?.contains(event.target as Node)) closeBookContextMenu(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      closeBookContextMenu(true);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', placeMenu);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', placeMenu);
    };
  }, [bookContextMenu]);

  useEffect(() => () => {
    if (bookTouchTimerRef.current !== null) window.clearTimeout(bookTouchTimerRef.current);
  }, []);

  const clearBookTouchTimer = () => {
    if (bookTouchTimerRef.current !== null) {
      window.clearTimeout(bookTouchTimerRef.current);
      bookTouchTimerRef.current = null;
    }
    bookTouchStartRef.current = null;
  };

  const handleBookContextMenu = (book: BookItem, event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const target = event.target instanceof HTMLElement ? event.target : null;
    openBookContextMenu(book, event.clientX, event.clientY, target?.closest('button') ?? null);
  };

  const handleBookPointerDown = (book: BookItem, event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch') return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest('[data-book-action]')) return;
    clearBookTouchTimer();
    bookTouchStartRef.current = { x: event.clientX, y: event.clientY };
    const returnFocus = target?.closest('button') ?? null;
    const x = event.clientX;
    const y = event.clientY;
    bookTouchTimerRef.current = window.setTimeout(() => {
      bookTouchTimerRef.current = null;
      bookTouchStartRef.current = null;
      longPressTriggeredRef.current = true;
      openBookContextMenu(book, x, y, returnFocus);
    }, 560);
  };

  const handleBookPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = bookTouchStartRef.current;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) clearBookTouchTimer();
  };

  const handleBookPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (bookTouchTimerRef.current !== null) clearBookTouchTimer();
    if (longPressTriggeredRef.current) event.preventDefault();
  };

  const handleBookClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!longPressTriggeredRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    longPressTriggeredRef.current = false;
  };

  const handleBookClick = (book: BookItem, event: ReactMouseEvent<HTMLButtonElement>) => {
    const id = String(book.id);
    const selectionActive = selectedBookIds.length > 0;
    if (selectionActive || event.shiftKey || event.ctrlKey || event.metaKey) {
      if (event.shiftKey) {
        setSelectedBookIds((current) => selectLibraryBookRange(current, getVisibleBookIds(), selectionAnchorId, id));
      } else {
        setSelectedBookIds((current) => toggleLibraryBookSelection(current, id));
      }
      setSelectionAnchorId(id);
      selectionGestureRef.current = true;
      return;
    }
    selectionGestureRef.current = false;
    setPreviewCategoryPath(null);
    if (settings.showBookPreview) setPreviewBook(book);
    else openBook(book);
  };

  const handleBookDoubleClick = (book: BookItem, event: ReactMouseEvent<HTMLButtonElement>) => {
    if (selectionGestureRef.current || selectedBookIds.length > 0) {
      event.preventDefault();
      return;
    }
    openBook(book);
  };

  const bookInteractionProps = (book: BookItem): Record<string, unknown> => ({
    onContextMenu: (event: ReactMouseEvent<HTMLDivElement>) => handleBookContextMenu(book, event),
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => handleBookPointerDown(book, event),
    onPointerMove: handleBookPointerMove,
    onPointerUp: handleBookPointerUp,
    onPointerCancel: () => {
      clearBookTouchTimer();
      longPressTriggeredRef.current = false;
    },
    onClickCapture: handleBookClickCapture,
  });

  const handleOpenSelectedBooks = () => {
    if (selectedBooks.length === 0) return;
    const booksToOpen = selectedBooks;
    setSelectedBookIds([]);
    setSelectionAnchorId(null);
    selectionGestureRef.current = false;
    openBooksInReadingTabs(booksToOpen);
  };

  const crumbs = path ? path.split('/') : [];

  const emptyMessage = debouncedQuery.trim()
    ? `אין תוצאות עבור "${debouncedQuery.trim()}"`
    : 'אין פריטים להצגה בתיקייה זו';

  const bookRowPropsFor = (b: BookItem, style: 'root' | 'grouped' | 'search', showPath?: boolean): ReactNode => (
    <BookListRow
      b={b}
      level={0}
      style={style}
      showPath={showPath}
      selected={selectedBookIds.includes(String(b.id))}
      onRowClick={(e) => handleBookClick(b, e)}
      onRowDoubleClick={(e) => handleBookDoubleClick(b, e)}
      onInfo={() => setInfoBook(b)}
      onMore={(x, y, el) => openBookContextMenu(b, x, y, el)}
      interactionProps={bookInteractionProps(b)}
    />
  );

  return (
    <div
      className="relative flex h-full flex-col bg-panel"
      onAuxClick={(event) => {
        if (event.button === 3) {
          event.preventDefault();
          goBack();
        } else if (event.button === 4) {
          event.preventDefault();
          goForward();
        }
      }}
      onTouchStart={(event) => {
        const target = event.target;
        if (target instanceof HTMLElement && target.closest('input, textarea, select, [data-library-swipe-exclusion]')) {
          historyTouchStartRef.current = null;
          return;
        }
        const touch = event.touches[0];
        if (touch) historyTouchStartRef.current = { x: touch.clientX, y: touch.clientY };
      }}
      onTouchEnd={(event) => {
        const start = historyTouchStartRef.current;
        historyTouchStartRef.current = null;
        const touch = event.changedTouches[0];
        if (!start || !touch) return;
        const direction = resolveLibraryHistorySwipe(touch.clientX - start.x, touch.clientY - start.y);
        if (!direction) return;
        event.preventDefault();
        if (direction === 'back') goBack();
        else goForward();
      }}
      onTouchCancel={() => { historyTouchStartRef.current = null; }}
      onWheel={(event) => {
        const target = event.target;
        if (target instanceof HTMLElement && target.closest('input, textarea, select, [data-library-swipe-exclusion]')) {
          historyWheelRef.current = { dx: 0, dy: 0, at: 0 };
          return;
        }
        const now = Date.now();
        const previous = historyWheelRef.current;
        const reset = now - previous.at > 250;
        const dx = (reset ? 0 : previous.dx) + event.deltaX;
        const dy = (reset ? 0 : previous.dy) + event.deltaY;
        historyWheelRef.current = { dx, dy, at: now };
        const direction = resolveLibraryHistorySwipe(dx, dy);
        if (direction) {
          historyWheelRef.current = { dx: 0, dy: 0, at: 0 };
          event.preventDefault();
          if (direction === 'back') goBack();
          else goForward();
        }
      }}
    >
      {/* ── הסרגל העליון הצף (AppTopBar) ── */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30">
        <div className="pointer-events-auto bg-topbar shadow-[0_2px_8px_rgba(0,0,0,0.22)]">
          <div className="flex items-center gap-2 px-2" style={{ height: chrome.topBarHeight }}>
            {/* פעולות ניווט (right in RTL) — מצטמצמות ברוחב צר (ResponsiveActionBar) */}
            <div ref={navOverflowRef} className="relative flex shrink-0 items-center gap-1 pl-1">
              {visibleNavActions.map((action) => (
                <BarIconBtn key={action.id} title={action.title} onClick={action.onClick} disabled={action.disabled}>
                  {action.icon}
                </BarIconBtn>
              ))}
              {overflowNavActions.length > 0 && (
                <>
                  <BarIconBtn
                    title="פעולות ניווט נוספות"
                    onClick={() => setNavOverflowOpen((open) => !open)}
                    selected={navOverflowOpen}
                  >
                    <MoreVertical size={20} />
                  </BarIconBtn>
                  {navOverflowOpen && (
                    <div
                      role="menu"
                      aria-label="פעולות ניווט נוספות"
                      className="absolute right-0 top-full z-50 mt-1 min-w-[190px] overflow-hidden rounded-lg border border-outline-variant bg-surface-2 py-1 shadow-lg"
                    >
                      {overflowNavActions.map((action) => (
                        <button
                          key={action.id}
                          type="button"
                          role="menuitem"
                          disabled={action.disabled}
                          onClick={() => {
                            setNavOverflowOpen(false);
                            action.onClick();
                          }}
                          className="flex w-full items-center gap-3 px-3 py-2 text-start text-sm text-on-surface transition-colors hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center text-on-variant">{action.icon}</span>
                          <span className="min-w-0 flex-1">{action.title}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* שדה האיתור במרכז */}
            <div className="flex min-w-0 flex-1 justify-center">
              <div className="relative w-full" style={{ maxWidth: SEARCH_FIELD_MAX_WIDTH }}>
                <Search size={20} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-variant" />
                <input
                  data-library-swipe-exclusion
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    const v = e.target.value;
                    // hidden admin entry: typing /admin jumps to the admin screen
                    if (v.trim() === '/admin') {
                      setQuery('');
                      setScreen('admin');
                      return;
                    }
                    setQuery(v);
                  }}
                  placeholder={categoryName ? `איתור ספר או מחבר ב${categoryName}` : t('איתור ספר או מחבר', lang)}
                  className="w-full rounded-lg bg-on-surface/[0.07] pr-10 pl-10 text-[16px] text-on-surface outline-none transition-colors placeholder:text-on-variant focus:bg-primary/[0.12]"
                  style={{ height: chrome.fieldHeight }}
                />
                {query && (
                  <Otip
                    type="button"
                    onClick={() => setQuery('')}
                    label="נקה"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-on-variant transition-colors hover:bg-surface-3 hover:text-on-surface"
                  >
                    <X size={18} />
                  </Otip>
                )}
              </div>
            </div>

            {/* פריטי סיום (left in RTL) — במקור: דף יומי, מפריד, עין תצוגה מקדימה (מ-600px), הגדרות.
              החלפת רשת/רשימה אינה בסרגל התוכנה — היא זמינה במסך ההגדרות. */}
            <div className="flex shrink-0 items-center gap-1 pr-1">
              {dafYomiInline && <LibraryDafYomi onOpenDaf={openDafYomiToday} dafEnabled={Boolean(library)} />}
              <span className="mx-1 h-6 w-px bg-outline-variant/50" />
              {windowWidth >= LIBRARY_PREVIEW_MIN_SCREEN_WIDTH && (
                <BarIconBtn
                  title={settings.showBookPreview ? 'הסתר תצוגה מקדימה' : 'הצג תצוגה מקדימה'}
                  selected={settings.showBookPreview}
                  onClick={() => updateSettings({ showBookPreview: !settings.showBookPreview })}
                >
                  {settings.showBookPreview ? <Eye size={20} /> : <EyeOff size={20} />}
                </BarIconBtn>
              )}
              <BarIconBtn title="הגדרות" onClick={() => setScreen('settings')}>
                <SettingsIcon size={20} />
              </BarIconBtn>
            </div>
          </div>
          {/* השורה השנייה: דף יומי ברוחב צר */}
          {!dafYomiInline && (
            <div
              className={`overflow-hidden transition-all duration-200 ${secondaryRowVisible ? 'max-h-14 opacity-100' : 'max-h-0 opacity-0'}`}
            >
              {/* במקור: Divider בצבע outline@15% */}
              <div className="h-px w-full bg-outline/15" />
              <div className="flex items-center justify-center" style={{ height: chrome.secondaryRowHeight }}>
                <LibraryDafYomi onOpenDaf={openDafYomiToday} dafEnabled={Boolean(library)} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── פירורי לחם ── */}
      {path && !debouncedQuery && (
        <div className="absolute inset-x-0 z-20 bg-panel" style={{ top: chrome.topBarHeight }}>
          <BreadcrumbBar crumbs={crumbs} onNavigate={(i) => navigateToPath(crumbs.slice(0, i + 1).join('/'))} onHome={goHome} />
        </div>
      )}

      {/* ── גוף התוכן ── */}
      <div
        className="min-h-0 flex-1 overflow-hidden"
        style={{
          paddingTop: chrome.bodyPaddingTop,
          transition: 'padding-top 200ms ease',
        }}
      >
        <div className="flex h-full flex-col lg:flex-row">
          <div ref={listRef} onScroll={handleScroll} onKeyDown={handleLibraryKeyDown} className="min-h-0 min-w-0 flex-1 overflow-y-auto pb-6">
            {libraryLoading && !library && <Spinner label="טוען את הספרייה..." />}
            {libraryError && !library && (
              <EmptyState icon={<BookText size={56} />} title="לא ניתן לטעון את הספרייה" hint={libraryError}>
                <Btn variant="filled" onClick={reloadLibrary}>
                  <RefreshCw size={16} /> נסה שוב
                </Btn>
              </EmptyState>
            )}

            {library && results && (
              <div className="fade-in">
                {filteredBooks!.length === 0 && displayCategories.length === 0 ? (
                  <div className="flex min-h-[420px] flex-col items-center justify-center">
                    <EmptyState
                      title={emptyMessage}
                      icon={<FileSearch size={64} />}
                    >
                      <div className="mt-1 flex items-center gap-2">
                        <Btn onClick={goUp}>
                          <ArrowUp size={18} /> חזור
                        </Btn>
                        <Btn onClick={goHome}>
                          <House size={18} /> בית
                        </Btn>
                      </div>
                    </EmptyState>
                  </div>
                ) : (
                  <>
                    {topicChips.length > 0 && (
                      <TopicChips
                        items={topicChips}
                        selected={selectedTopics}
                        onToggle={(topic) => {
                          setSelectedTopics((prev) => (prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]));
                          requestAnimationFrame(() => inputRef.current?.focus());
                        }}
                      />
                    )}
                    {grid ? (
                      <LibraryGrid
                        cols={cols}
                        aspect={aspect}
                        mode={resolveLibraryGridMode(isCompact, contentWidth || windowWidth, true)}
                        categories={displayCategories.map((c) => ({
                          key: `category:${c.path}`,
                          content: (
                            <CategoryGridCard
                              name={c.name}
                              onInfo={() => setInfoCategoryPath(c.path)}
                              compact
                              parentPath={c.path.split('/').slice(0, -1).join(' / ')}
                              selected={previewCategoryPath === c.path}
                              onOpen={() => { selectCategory(c.path); setSelectedTopics([]); }}
                              onDoubleClick={() => { navigateToPath(c.path); setSelectedTopics([]); }}
                            />
                          ),
                        }))}
                        books={filteredBooks!.slice(0, 100).map((b) => ({
                          key: `book:${b.id}`,
                          content: (
                            <BookGridCard
                              b={b}
                              showTopics
                              selected={selectedBookIds.includes(String(b.id))}
                              onCardClick={(e) => handleBookClick(b, e)}
                              onCardDoubleClick={(e) => handleBookDoubleClick(b, e)}
                              onInfo={() => setInfoBook(b)}
                              onMore={(x, y, el) => openBookContextMenu(b, x, y, el)}
                              interactionProps={bookInteractionProps(b)}
                            />
                          ),
                        }))}
                      />
                    ) : (
                      <div className="px-4 py-2">
                        {filteredBooks!.map((b) => (
                          <div key={String(b.id)}>{bookRowPropsFor(b, 'search', true)}</div>
                        ))}
                        {displayCategories.map((c) => (
                          <CategorySearchListRow
                            key={c.path}
                            name={c.name}
                            selected={previewCategoryPath === c.path}
                            onOpen={() => { selectCategory(c.path); setSelectedTopics([]); }}
                            onDoubleClick={() => { navigateToPath(c.path); setSelectedTopics([]); }}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {library && !results && node && (
              <div className="fade-in">
                {grid ? (
                  <LibraryGrid
                    cols={cols}
                    aspect={aspect}
                    mode={resolveLibraryGridMode(isCompact, contentWidth || windowWidth, false)}
                    categories={node.children.map((c) => ({
                      key: `category:${c.path}`,
                      content: (
                        <CategoryGridCard
                          name={c.name}
                          selected={previewCategoryPath === c.path}
                          onOpen={() => selectCategory(c.path)}
                          onDoubleClick={() => navigateToPath(c.path)}
                          onInfo={() => setInfoCategoryPath(c.path)}
                        />
                      ),
                    }))}
                    books={node.books.map((b) => ({
                      key: `book:${b.id}`,
                      content: (
                        <BookGridCard
                          b={b}
                          selected={selectedBookIds.includes(String(b.id))}
                          onCardClick={(e) => handleBookClick(b, e)}
                          onCardDoubleClick={(e) => handleBookDoubleClick(b, e)}
                          onInfo={() => setInfoBook(b)}
                          onMore={(x, y, el) => openBookContextMenu(b, x, y, el)}
                          interactionProps={bookInteractionProps(b)}
                        />
                      ),
                    }))}
                  />
                ) : (
                  <div className="px-4 py-2">
                    {node.children.map((c) => (
                      <ExpandableCategory
                        key={c.path}
                        node={c as unknown as LibraryCategoryNode}
                        level={0}
                        expandedPaths={expandedPaths}
                        togglePath={togglePath}
                        bookRowProps={bookRowPropsFor}
                      />
                    ))}
                    {node.books.map((b) => bookRowPropsFor(b, 'root'))}
                    {node.children.length === 0 && node.books.length === 0 && (
                      <EmptyState icon={<Folder size={52} />} title="התיקייה ריקה" />
                    )}
                  </div>
                )}
              </div>
            )}

            {selectedBooks.length > 0 && (
              <div className="sticky bottom-0 z-20 mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant bg-surface-2/95 px-4 py-3 shadow-[0_-4px_14px_rgba(0,0,0,0.08)] backdrop-blur motion-reduce:transition-none">
                <span role="status" aria-live="polite" className="text-sm font-medium text-on-surface">
                  {lang === 'en' ? `${selectedBooks.length} books selected` : `${selectedBooks.length} ספרים נבחרו`}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBookIds([]);
                      setSelectionAnchorId(null);
                      selectionGestureRef.current = false;
                    }}
                    className="rounded-lg px-3 py-2 text-sm text-on-variant hover:bg-surface-3"
                  >
                    {lang === 'en' ? 'Clear selection' : 'ביטול בחירה'}
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenSelectedBooks}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:brightness-95 focus-visible:ring-offset-2"
                  >
                    <BookOpen size={16} />
                    {lang === 'en' ? 'Open selected' : 'פתח נבחרים'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ── חלונית תצוגה מקדימה ── */}
          {/* מקור (calculateLibraryPreviewPaneWidths): רוחב 35% מהרוחב הפנוי בתצוגת
              רשת ו־60% בתצוגת רשימה, מינימום 280 ומקסימום פחות 230 מהרוחב הפנוי; */}
          {previewCategoryNode && settings.showBookPreview && (
            <aside className={`flex max-h-[45vh] min-h-0 w-full max-w-none shrink-0 flex-col border-t border-outline-variant bg-surface lg:max-h-none lg:min-w-[280px] lg:max-w-[calc(100%-230px)] lg:border-t-0 lg:border-r ${grid ? 'lg:w-[35%]' : 'lg:w-[60%]'}`}>
              <CategoryPreviewPanel
                node={previewCategoryNode}
                parentPath={previewCategoryParentPath}
                onClose={() => setPreviewCategoryPath(null)}
                // מקור: הכפתור מוצג רק כשהתיקייה המוצגת אינה הפתוחה כעת
                // (identical(category, currentCategory) ? null : ...)
                onOpen={previewCategoryPath !== path ? () => navigateToPath(previewCategoryNode.path) : undefined}
                onOpenCategory={navigateToPath}
                onSelectBook={(book) => { setPreviewCategoryPath(null); setPreviewBook(book); }}
                onOpenBook={openBook}
              />
            </aside>
          )}
          {previewBook && settings.showBookPreview && (
            <aside className={`flex max-h-[45vh] min-h-0 w-full max-w-none shrink-0 flex-col border-t border-outline-variant bg-surface lg:max-h-none lg:min-w-[280px] lg:max-w-[calc(100%-230px)] lg:border-t-0 lg:border-r ${grid ? 'lg:w-[35%]' : 'lg:w-[60%]'}`}>
              <div className="flex items-center gap-3 border-b border-outline-variant p-4">
                {/* מקור: אייקון הספר לפי bookFormatIcon — לספרי קטלוג רשמיים document_text */}
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sec-container text-on-sec-container"><FileText size={20} /></div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base font-bold text-on-surface">{previewBook.title}</h2>
                  <p className="truncate text-xs text-on-variant">{[previewBook.author, previewBook.categoryPath].filter(Boolean).join(' · ')}</p>
                </div>
                <Otip type="button" onClick={() => setPreviewBook(null)} className="rounded-lg p-2 text-on-variant hover:bg-surface-3 hover:text-on-surface" label="סגור"><X size={18} /></Otip>
              </div>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
                {tocLoading && <Spinner label="טוען תוכן עניינים..." />}
                {!tocLoading && tocLevels.length === 0 && <p className="text-xs text-on-variant">אין תוכן עניינים לספר זה.</p>}
                {tocLevels.map((level, depth) => (
                  <ChapterGrid
                    key={depth}
                    label={level.label}
                    nodes={level.nodes}
                    selectedIndex={tocPath[depth]?.entry.index ?? null}
                    onPick={(item) => pickTocNode(depth, item)}
                    onOpen={(item) => openPreviewAt(item.entry.index)}
                  />
                ))}
                {toc.length > 0 && (
                  <label className="block text-xs text-on-variant">
                    מספר שורה
                    <input type="number" min={1} value={selectedLine} onChange={(event) => setSelectedLine(Math.max(1, Number(event.target.value) || 1))} className="mt-1 h-9 w-full rounded-lg border border-outline-variant bg-surface px-3 text-sm outline-none focus:border-primary" />
                  </label>
                )}
              </div>
              <div className="border-t border-outline-variant p-3">
                <Btn variant="filled" className="w-full" onClick={() => openPreviewAt(selectedLine)}>פתח {tocPath.length ? tocPath[tocPath.length - 1].entry.title : 'ספר'}</Btn>
                <p className="mt-1 text-center text-[11px] text-on-variant">לחיצה אחת מציגה ראשי פרקים נוספים; לחיצה כפולה פותחת בפרק הנבחר</p>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* ── תפריט הקשר לספר ── */}
      {bookContextMenu && library && (() => {
        const contextBook = library.books.find((book) => String(book.id) === bookContextMenu.bookId);
        if (!contextBook) return null;
        const isSelected = selectedBookIds.includes(bookContextMenu.bookId);
        const action = getLibraryBookContextMenuAction(isSelected, lang === 'en' ? 'en' : 'he');
        return createPortal(
          <div
            className="fixed inset-0 z-[120] bg-transparent"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) closeBookContextMenu(false);
            }}
            onContextMenu={(event) => event.preventDefault()}
          >
            <div
              ref={bookContextMenuRef}
              role="menu"
              aria-label={lang === 'en' ? 'Book options' : 'אפשרויות ספר'}
              dir={lang === 'en' ? 'ltr' : 'rtl'}
              className="fixed z-[121] min-w-[190px] max-w-[calc(100vw-16px)] overflow-y-auto rounded-lg border border-outline-variant bg-surface-2 p-1.5 text-sm text-on-surface shadow-2xl motion-reduce:transition-none"
              style={{
                left: bookContextMenuPosition?.left ?? bookContextMenu.x,
                top: bookContextMenuPosition?.top ?? bookContextMenu.y,
                maxWidth: bookContextMenuPosition?.maxWidth ?? 'calc(100vw - 16px)',
                maxHeight: bookContextMenuPosition?.maxHeight ?? 'calc(100vh - 16px)',
              }}
              onMouseDown={(event) => event.preventDefault()}
            >
              <button
                ref={bookContextMenuActionRef}
                type="button"
                role="menuitemcheckbox"
                aria-checked={isSelected}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-start hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                onClick={() => {
                  setSelectedBookIds((current) => toggleLibraryBookSelection(current, bookContextMenu.bookId));
                  setSelectionAnchorId(bookContextMenu.bookId);
                  selectionGestureRef.current = !isSelected || selectedBookIds.length > 1;
                  closeBookContextMenu(true);
                }}
              >
                {isSelected ? <CheckIcon size={16} /> : <PlusIcon />}
                <span>{action.label}</span>
              </button>
              {shouldOfferTextOpenContextAction(contextBook) && (
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-start hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                  onClick={() => {
                    closeBookContextMenu(false);
                    openBooksInReadingTabs([contextBook]);
                  }}
                >
                  <BookOpen size={16} />
                  <span>{lang === 'en' ? 'Open as text' : 'פתיחה כטקסט'}</span>
                </button>
              )}
            </div>
          </div>,
          document.body,
        );
      })()}
      {infoCategoryNode && (
        // מקור: showCategoryDetailsDialog + DetailsInfoSection (דרך CategoryInfoDialog);
        // נתוני הצומת (נתיב/תיקיות משנה/ספרים) זמינים באתר ומוצגים כסעיפים נוספים.
        <CategoryInfoDialog
          category={{
            name: infoCategoryNode.name,
            path: infoCategoryNode.path,
            subCategoryCount: infoCategoryNode.children.length,
            bookCount: infoCategoryNode.books.length,
          }}
          onClose={() => setInfoCategoryPath(null)}
        />
      )}
      <BookInfoDialog book={infoBook} onClose={() => setInfoBook(null)} />
    </div>
  );
}
