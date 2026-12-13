import { useEffect, useRef, useState, type DragEvent as ReactDragEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, FileText, MessageSquareText, Pin, Search, Wrench, X } from './fluentIcons';
import type { Language } from '../i18n';
import type { Tab } from '../types';
import { createPortal } from 'react-dom';
import { Otip } from './ui';
import TabSearch from './TabSearch';
import { getVerticalTabAutoScrollDelta, getVerticalTabDropPositionAt, resolveVerticalTabPanelLayout, clampVerticalTabWidth, VERTICAL_TAB_HOVER_DELAY_MS } from '../utils/verticalTabLayout';
import { getVerticalTabKeyboardTargetIndex } from '../utils/verticalTabNavigation';

interface Props {
  tabs: Tab[];
  recentlyClosedTabs: Tab[];
  activeTabId: string | null;
  selectedTabIds: string[];
  language: Language;
  onSelect: (id: string) => void;
  onTabClick: (id: string, event: ReactMouseEvent<HTMLButtonElement>) => void;
  onClose: (id: string) => void;
  onTogglePin: (id: string) => void;
  onReorder: (sourceId: string, targetId: string, position: 'before' | 'after') => void;
  onContextMenu: (id: string, x: number, y: number, returnFocus: HTMLElement | null) => void;
  onRestoreClosed: (id: string) => void;
  onClearRecentlyClosed: () => void;
  onRequestCloseAll: () => void;
  canCloseAll: boolean;
}

type DropTarget = { id: string; position: 'before' | 'after' };

function tabLabel(tab: Tab, language: Language): string {
  if (tab.kind === 'search') return tab.query || (language === 'en' ? 'Search' : 'חיפוש');
  return tab.title;
}

function tabIcon(tab: Tab) {
  if (tab.kind === 'search') return Search;
  if (tab.kind === 'tool') return Wrench;
  if (tab.kind === 'tzurat-hadaf') return FileText;
  if (tab.kind === 'commentators') return MessageSquareText;
  return BookOpen;
}

export default function VerticalReadingTabs({
  tabs,
  recentlyClosedTabs,
  activeTabId,
  selectedTabIds,
  language,
  onSelect,
  onTabClick,
  onClose,
  onTogglePin,
  onReorder,
  onContextMenu,
  onRestoreClosed,
  onClearRecentlyClosed,
  onRequestCloseAll,
  canCloseAll,
}: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [hoverExpanded, setHoverExpanded] = useState(false);
  const [width, setWidth] = useState(220);
  const [hoveredTabId, setHoveredTabId] = useState<string | null>(null);
  // ד4 — מיניאטורת טאב: תצוגה מקדימה ברפרוף על לשונית, אחרי hoverPreviewDelay 280ms
  const [tabPreview, setTabPreview] = useState<{ id: string; top: number; left: number } | null>(null);
  const tabPreviewTimerRef = useRef<number | null>(null);
  const tabPreviewForRef = useRef<string | null>(null);
  const cancelTabPreview = () => {
    if (tabPreviewTimerRef.current !== null) {
      window.clearTimeout(tabPreviewTimerRef.current);
      tabPreviewTimerRef.current = null;
    }
    tabPreviewForRef.current = null;
  };
  useEffect(() => () => {
    if (tabPreviewTimerRef.current !== null) window.clearTimeout(tabPreviewTimerRef.current);
  }, []);
  const scheduleTabPreview = (id: string, element: HTMLElement) => {
    cancelTabPreview();
    tabPreviewForRef.current = id;
    tabPreviewTimerRef.current = window.setTimeout(() => {
      tabPreviewTimerRef.current = null;
      const rect = element.getBoundingClientRect();
      const rtl = (element.closest('[dir="rtl"]') ?? document.documentElement).getAttribute('dir') === 'rtl';
      setTabPreview({ id, top: rect.top + rect.height / 2, left: rtl ? rect.left - 8 : rect.right + 8 });
    }, 280);
  };
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const resizeStart = useRef<{ x: number; width: number } | null>(null);
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());
  // ה2 — labelFits (TextPainter): תווית שאינה נכנסת ברוחב הלשונית מוחלפת באייקון בלבד
  const [iconOnlyLabels, setIconOnlyLabels] = useState<ReadonlySet<string>>(() => new Set());
  const collapseButtonRef = useRef<HTMLButtonElement>(null);
  const activeTabIdRef = useRef(activeTabId);
  const hoverTimerRef = useRef<number | null>(null);
  activeTabIdRef.current = activeTabId;
  const listRef = useRef<HTMLDivElement>(null);
  const dragSourceRef = useRef<string | null>(null);
  const english = language === 'en';
  const visuallyCollapsed = collapsed && !hoverExpanded;
  const layout = resolveVerticalTabPanelLayout(width, collapsed, hoverExpanded);

  // ה2 — מדידת labelFits: אחרי כל שינוי רוחב/תווית בודקים איזה תווית אינה נכנסת
  const labelFitKey = tabs.map((tab) => `${tab.id}:${tabLabel(tab, language)}`).join('|') +
    `|${visuallyCollapsed}|${layout.reservedWidth}x${layout.visibleWidth}|${hoveredTabId}|${activeTabId}`;
  useEffect(() => {
    if (visuallyCollapsed) {
      setIconOnlyLabels((prev) => (prev.size ? new Set() : prev));
      return;
    }
    const raf = requestAnimationFrame(() => {
      const next = new Set<string>();
      for (const [id, element] of rowRefs.current) {
        const span = element.querySelector<HTMLElement>('[data-tab-label]');
        if (span && span.scrollWidth > span.clientWidth + 1) next.add(id);
      }
      setIconOnlyLabels((prev) => {
        const same = prev.size === next.size && Array.from(next).every((id) => prev.has(id));
        return same ? prev : next;
      });
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelFitKey, visuallyCollapsed]);

  const cancelHoverTimer = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const closeTabAndRestoreFocus = (tabId: string) => {
    onClose(tabId);
    window.requestAnimationFrame(() => {
      const activeRow = activeTabIdRef.current ? rowRefs.current.get(activeTabIdRef.current) : null;
      (activeRow ?? collapseButtonRef.current)?.focus();
    });
  };

  useEffect(() => () => cancelHoverTimer(), []);

  const finishDrag = () => {
    dragSourceRef.current = null;
    setDropTarget(null);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, tabId: string) => {
    const index = tabs.findIndex((tab) => tab.id === tabId);
    if (index < 0) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      closeTabAndRestoreFocus(tabId);
      return;
    }

    const nextIndex = getVerticalTabKeyboardTargetIndex(tabs.length, index, event.key);
    if (nextIndex === null || nextIndex === index) return;

    event.preventDefault();
    const next = tabs[nextIndex];
    onSelect(next.id);
    requestAnimationFrame(() => rowRefs.current.get(next.id)?.focus());
  };

  const beginResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    resizeStart.current = { x: event.clientX, width };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = resizeStart.current;
    if (!start) return;
    const delta = event.clientX - start.x;
    const logicalDelta = english ? delta : -delta;
    setWidth(clampVerticalTabWidth(start.width + logicalDelta));
  };

  const endResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    resizeStart.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleDragOver = (event: ReactDragEvent<HTMLDivElement>, tabId: string) => {
    const sourceId = event.dataTransfer.getData('text/plain') || dragSourceRef.current;
    if (!sourceId || sourceId === tabId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const rect = event.currentTarget.getBoundingClientRect();
    setDropTarget({
      id: tabId,
      position: getVerticalTabDropPositionAt(event.clientY, rect.top, rect.height),
    });
    const list = listRef.current;
    if (list) {
      const listRect = list.getBoundingClientRect();
      const scrollDelta = getVerticalTabAutoScrollDelta(event.clientY, listRect.top, listRect.height);
      if (scrollDelta !== 0) list.scrollBy({ top: scrollDelta, behavior: 'auto' });
    }
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>, tabId: string) => {
    const sourceId = event.dataTransfer.getData('text/plain') || dragSourceRef.current;
    if (!sourceId || sourceId === tabId) {
      finishDrag();
      return;
    }
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    onReorder(sourceId, tabId, getVerticalTabDropPositionAt(event.clientY, rect.top, rect.height));
    finishDrag();
  };

  return (
    <aside
      dir={english ? 'ltr' : 'rtl'}
      aria-label={english ? 'Vertical reading tabs' : 'כרטיסיות עיון אנכיות'}
      className="relative h-full shrink-0"
      style={{ width: layout.reservedWidth }}
      onMouseEnter={() => {
        if (!collapsed) return;
        cancelHoverTimer();
        hoverTimerRef.current = window.setTimeout(() => {
          setHoverExpanded(true);
          hoverTimerRef.current = null;
        }, VERTICAL_TAB_HOVER_DELAY_MS);
      }}
      onMouseLeave={() => {
        cancelHoverTimer();
        setHoverExpanded(false);
        setHoveredTabId(null);
      }}
    >
      <div
        className="absolute inset-y-0 flex flex-col border-e border-outline-variant bg-surface shadow-sm"
        style={{ width: layout.visibleWidth, insetInlineStart: 0, zIndex: layout.isFloating ? 40 : 0 }}
      >
        <header className={"flex shrink-0 items-center gap-1 border-b border-outline-variant " + (visuallyCollapsed ? 'flex-col py-1' : 'h-9 justify-between px-1.5')}>
          <Otip
            ref={collapseButtonRef}
            type="button"
            onClick={() => {
              cancelHoverTimer();
              setCollapsed((value) => !value);
              setHoverExpanded(false);
            }}
            label={visuallyCollapsed
              ? (english ? 'Expand tab column' : 'הרחב את עמודת הכרטיסיות')
              : (english ? 'Collapse tab column' : 'כווץ את עמודת הכרטיסיות')}
            aria-label={visuallyCollapsed
              ? (english ? 'Expand tab column' : 'הרחב את עמודת הכרטיסיות')
              : (english ? 'Collapse tab column' : 'כווץ את עמודת הכרטיסיות')}
            aria-expanded={!visuallyCollapsed}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-on-variant hover:bg-surface-2"
          >
            {english
              ? (visuallyCollapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />)
              : (visuallyCollapsed ? <ChevronLeft size={17} /> : <ChevronRight size={17} />)}
          </Otip>
          {!visuallyCollapsed && (
            <span className="min-w-0 flex-1 truncate px-1 text-xs font-semibold text-on-variant">
              {english ? 'Reading tabs' : 'כרטיסיות עיון'}
            </span>
          )}
          <TabSearch
            tabs={tabs}
            recentlyClosedTabs={recentlyClosedTabs}
            activeTabId={activeTabId}
            language={language}
            onSelect={onSelect}
            onClose={closeTabAndRestoreFocus}
            onRestoreClosed={onRestoreClosed}
            onClearRecentlyClosed={onClearRecentlyClosed}
          />
          {canCloseAll && (
            <Otip
              type="button"
              onClick={onRequestCloseAll}
              label={english ? 'Close all unpinned tabs' : 'סגור את כל הכרטיסיות שאינן מוצמדות'}
              aria-label={english ? 'Close all unpinned tabs' : 'סגור את כל הכרטיסיות שאינן מוצמדות'}
              data-tab-control
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-on-variant hover:bg-surface-2"
            >
              <X size={14} />
            </Otip>
          )}
        </header>

        <div
          ref={listRef}
          role="tablist"
          aria-label={english ? 'Open reading tabs' : 'כרטיסיות עיון פתוחות'}
          aria-orientation="vertical"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1"
        >
          {tabs.map((tab) => {
            const active = tab.id === activeTabId;
            const selected = selectedTabIds.includes(tab.id);
            const hovered = hoveredTabId === tab.id;
            const Icon = tabIcon(tab);
            const label = tabLabel(tab, language);
            const dropBefore = dropTarget?.id === tab.id && dropTarget.position === 'before';
            const dropAfter = dropTarget?.id === tab.id && dropTarget.position === 'after';
            const showClose = visuallyCollapsed ? hovered : (active || hovered);
            return (
              <div
                key={tab.id}
                data-tab={tab.id}
                draggable
                onDragStart={(event) => {
                  if ((event.target as HTMLElement).closest('[data-tab-control]')) {
                    event.preventDefault();
                    return;
                  }
                  dragSourceRef.current = tab.id;
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', tab.id);
                  setDropTarget(null);
                }}
                onDragOver={(event) => handleDragOver(event, tab.id)}
                onDragLeave={(event) => {
                  if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
                    setDropTarget((current) => current?.id === tab.id ? null : current);
                  }
                }}
                onDrop={(event) => handleDrop(event, tab.id)}
                onDragEnd={finishDrag}
                onContextMenu={(event) => {
                  event.preventDefault();
                  const focus = event.currentTarget.querySelector<HTMLButtonElement>('[role="tab"]');
                  onContextMenu(tab.id, event.clientX, event.clientY, focus);
                }}
                onMouseEnter={(event) => {
                  setHoveredTabId(tab.id);
                  scheduleTabPreview(tab.id, event.currentTarget);
                }}
                onMouseLeave={() => {
                  setHoveredTabId((current) => (current === tab.id ? null : current));
                  cancelTabPreview();
                  setTabPreview(null);
                }}
                className={"relative mx-1 my-0.5 flex min-h-[38px] items-center gap-1 rounded-md px-1 transition-colors " +
                  (active ? 'bg-surface-2 text-on-surface font-semibold' : 'text-on-variant hover:bg-surface-2') +
                  (selected ? ' ring-1 ring-inset ring-primary' : '') +
                  (dropBefore ? ' border-t-2 border-primary' : '') +
                  (dropAfter ? ' border-b-2 border-primary' : '')}
              >
                <button
                  ref={(element) => {
                    if (element) rowRefs.current.set(tab.id, element);
                    else rowRefs.current.delete(tab.id);
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={label}
                  tabIndex={active ? 0 : -1}
                  onClick={(event) => onTabClick(tab.id, event)}
                  onKeyDown={(event) => handleKeyDown(event, tab.id)}
                  className={"flex min-h-[34px] min-w-0 flex-1 items-center gap-2 rounded-sm px-1 text-start text-sm " +
                    (visuallyCollapsed || iconOnlyLabels.has(tab.id) ? 'justify-center' : '')}
                >
                  <Icon size={16} className="shrink-0" aria-hidden="true" />
                  {!visuallyCollapsed && !iconOnlyLabels.has(tab.id) && <span data-tab-label className="min-w-0 flex-1 truncate">{label}</span>}
                </button>
                {!visuallyCollapsed && tab.isPinned && (
                  <Otip
                    type="button"
                    data-tab-control
                    onClick={() => onTogglePin(tab.id)}
                    label={english ? 'Unpin tab' : 'בטל הצמדת כרטיסייה'}
                    aria-label={english ? 'Unpin tab' : 'בטל הצמדת כרטיסייה'}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-primary hover:bg-surface-3"
                  >
                    <Pin size={12} fill="currentColor" />
                  </Otip>
                )}
                {showClose && (
                  <Otip
                    type="button"
                    data-tab-control
                    onClick={() => closeTabAndRestoreFocus(tab.id)}
                    label={(english ? 'Close ' : 'סגור ') + label}
                    aria-label={(english ? 'Close ' : 'סגור ') + label}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-on-variant hover:bg-surface-3"
                  >
                    <X size={13} />
                  </Otip>
                )}
              </div>
            );
          })}
          {tabs.length === 0 && (
            <p className="px-3 py-4 text-center text-xs text-on-variant">
              {english ? 'No open tabs' : 'אין כרטיסיות פתוחות'}
            </p>
          )}
        </div>

        {!collapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={english ? 'Resize tab column' : 'שנה את רוחב עמודת הכרטיסיות'}
            onPointerDown={beginResize}
            onPointerMove={moveResize}
            onPointerUp={endResize}
            onPointerCancel={endResize}
            className="absolute inset-y-0 end-0 z-10 w-1 cursor-col-resize touch-none hover:bg-primary/25"
          />
        )}
      </div>
      {createPortal(
        (() => {
          if (!tabPreview) return null;
          const previewTabData = tabs.find((candidate) => candidate.id === tabPreview.id);
          if (!previewTabData) return null;
          const extra =
            previewTabData.kind === 'book' && previewTabData.category
              ? previewTabData.category
              : english
                ? 'Open tab'
                : 'כרטיסייה פתוחה';
          return (
            <div
              role="tooltip"
              className="tab-preview-card fixed z-[120] w-56 rounded-lg border border-outline-variant bg-surface-2 p-3 shadow-[0_3px_8px_rgba(0,0,0,0.22)]"
              style={{ top: tabPreview.top, left: tabPreview.left, transform: 'translate(-50%, -50%)' }}
            >
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-primary">{(() => { const PreviewIcon = tabIcon(previewTabData); return <PreviewIcon size={20} />; })()}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-on-surface">{previewTabData.title}</span>
              </div>
              <div className="mt-1 truncate text-xs text-on-variant">{extra}</div>
              {previewTabData.kind === 'book' && (
                <div className="mt-0.5 truncate text-xs text-on-variant">{english ? `Line ${previewTabData.line}` : `שורה ${previewTabData.line}`}</div>
              )}
            </div>
          );
        })(),
        document.body,
      )}
    </aside>
  );
}
