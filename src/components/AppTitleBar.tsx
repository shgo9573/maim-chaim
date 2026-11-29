import { Bookmark, History, Maximize2, Minimize2, SquarePlus } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../store';
import { useWindowLayout } from '../hooks/useWindowLayout';
import { resolveTabStripPlacement } from '../utils/titleBarLayout';
import TabSearch from './TabSearch';
import type { Screen } from '../types';

function screenTitle(screen: Screen, searchActive: boolean): string {
  switch (screen) {
    case 'library': return 'ספרייה';
    case 'find': return 'איתור';
    case 'reading': return searchActive ? 'חיפוש' : 'עיון';
    case 'more': return 'כלים';
    case 'settings': return 'הגדרות';
    case 'admin': return 'ניהול';
    default: return 'אוצריא';
  }
}

function CaptionButton({ onClick, title, children }: { onClick: () => void; title: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant transition-colors hover:bg-surface-3 hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {children}
    </button>
  );
}

export default function AppTitleBar() {
  const {
    screen, tabs, activeTabId, setActiveTab, closeTab, recentlyClosedTabs,
    restoreClosedTab, clearRecentlyClosedTabs, setDialog, setScreen,
    settings,
  } = useApp();
  const { isMobile, captionHeight, usesSideNavigation } = useWindowLayout();
  const lang = settings.interfaceLanguage || 'he';
  const isBetaDeployment = typeof window !== 'undefined' && (window.location.pathname === '/beta' || window.location.pathname.startsWith('/beta/'));
  const searchActive = screen === 'reading' && tabs.find((t) => t.id === activeTabId)?.kind === 'search';
  const tabPlacement = resolveTabStripPlacement({
    screen,
    hasTabs: tabs.length > 0,
    isMobile,
    usesSideNavigation,
  });
  const showTabsInTitleBar = tabPlacement === 'titlebar';
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  };

  return (
    <div
      dir="rtl"
      className={`flex min-h-0 shrink-0 items-center ${showTabsInTitleBar ? 'bg-surface' : 'bg-surface-2'}`}
      style={{
        height: captionHeight,
        borderBottom: '1px solid color-mix(in srgb, var(--c-outline-variant) 60%, transparent)',
      }}
    >
      {!isMobile && (
        <div className="flex h-full w-[105px] shrink-0 items-center justify-center gap-0.5">
          <CaptionButton onClick={() => setDialog('history')} title="הצג היסטוריה">
            <History size={18} />
          </CaptionButton>
          <CaptionButton onClick={() => setDialog('bookmarks')} title="הצג סימניות">
            <Bookmark size={18} />
          </CaptionButton>
          <CaptionButton onClick={() => setDialog('workspace')} title="החלף שולחן עבודה">
            <SquarePlus size={18} />
          </CaptionButton>
        </div>
      )}

      <div className={`flex h-full min-w-0 flex-1 items-center ${showTabsInTitleBar ? 'justify-start' : 'justify-center'}`}>
        {showTabsInTitleBar ? (
          <div
            id="app-titlebar-tabs"
            aria-label={lang === 'en' ? 'Open reading tabs' : 'כרטיסיות קריאה פתוחות'}
            className="h-full min-w-0 flex-1"
          />
        ) : (
          <span className="truncate px-2 text-[16px] font-bold leading-tight text-on-variant">
            {screenTitle(screen, searchActive)}
          </span>
        )}
      </div>

      <div className="flex h-full shrink-0 items-center justify-end gap-1 pe-2">
        {screen !== 'reading' && recentlyClosedTabs.length > 0 && (
          <TabSearch
            tabs={tabs}
            recentlyClosedTabs={recentlyClosedTabs}
            activeTabId={activeTabId}
            language={lang}
            onSelect={setActiveTab}
            onClose={closeTab}
            onRestoreClosed={restoreClosedTab}
            onClearRecentlyClosed={clearRecentlyClosedTabs}
          />
        )}
        {!isMobile && (
          <CaptionButton onClick={toggleFullscreen} title={isFullscreen ? 'צא ממסך מלא' : 'מסך מלא'}>
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </CaptionButton>
        )}
        {!(isMobile && showTabsInTitleBar) && (
          <button
            type="button"
            onClick={() => setScreen('library')}
            title="מיים חיים"
            aria-label={lang === 'en' ? 'Mayim Chaim home' : 'דף הבית מיים חיים'}
            className="flex shrink-0 items-center gap-2 rounded-lg py-1 pe-1 ps-2 hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {isBetaDeployment && (
              <span className="rounded-full border border-amber-500/50 bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                BETA
              </span>
            )}
            <img src="./icon.svg?v=20261012-goldbook" alt="" className="h-6 w-6 rounded-md object-contain" />
            {!isMobile && <span className="text-[13px] font-bold leading-tight text-primary">{lang === 'en' ? 'Mayim Chaim' : 'מיים חיים'}</span>}
          </button>
        )}
      </div>
    </div>
  );
}
