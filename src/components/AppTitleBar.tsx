import {
  Bookmark,
  History,
  Maximize2,
  Minimize2,
  MoreVertical,
  PanelLeft,
  Settings,
  SquarePlus,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../store';
import { useWindowLayout } from '../hooks/useWindowLayout';
import {
  resolveTabStripPlacement,
  shouldUseReaderTitleBarStyle,
} from '../utils/titleBarLayout';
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

interface AppTitleBarProps {
  showVerticalTabs?: boolean;
  onToggleVerticalTabs?: () => void;
}

export default function AppTitleBar({ showVerticalTabs = false, onToggleVerticalTabs }: AppTitleBarProps) {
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
  const showTabsInTitleBar = tabPlacement === 'titlebar' && (!showVerticalTabs || isMobile);
  const readerStyle = shouldUseReaderTitleBarStyle({ screen, hasTabs: tabs.length > 0 });
  // The phone reading row replaces the three fixed desktop actions with one
  // overflow menu, while tablets and narrow desktop windows retain the actions.
  const showPhoneReadingChrome = isMobile && !usesSideNavigation && screen === 'reading';
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!mobileMenuRef.current?.contains(event.target as Node)) setMobileMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setMobileMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  };

  const mobileMenuItems = [
    { id: 'history', label: lang === 'en' ? 'History' : 'היסטוריה', icon: <History size={16} />, action: () => setDialog('history') },
    { id: 'bookmarks', label: lang === 'en' ? 'Bookmarks' : 'סימניות', icon: <Bookmark size={16} />, action: () => setDialog('bookmarks') },
    { id: 'workspace', label: lang === 'en' ? 'Switch workspace' : 'החלף שולחן עבודה', icon: <SquarePlus size={16} />, action: () => setDialog('workspace') },
    { id: 'settings', label: lang === 'en' ? 'Settings' : 'הגדרות', icon: <Settings size={16} />, action: () => setScreen('settings') },
    {
      id: 'fullscreen',
      label: isFullscreen ? (lang === 'en' ? 'Exit full screen' : 'צא ממסך מלא') : (lang === 'en' ? 'Full screen' : 'מסך מלא'),
      icon: isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />,
      action: toggleFullscreen,
    },
  ];

  const runMobileMenuAction = (action: () => void) => {
    setMobileMenuOpen(false);
    action();
  };

  return (
    <div
      dir="rtl"
      className={`relative flex min-h-0 shrink-0 items-center ${readerStyle ? 'bg-surface' : 'bg-surface-2'}`}
      style={{
        height: captionHeight,
        borderBottom: '1px solid color-mix(in srgb, var(--c-outline-variant) 60%, transparent)',
      }}
    >
      {!showPhoneReadingChrome && (
        <div className={`flex h-full ${screen === 'reading' && tabs.length > 0 && !isMobile && onToggleVerticalTabs ? 'w-[140px]' : 'w-[105px]'} shrink-0 items-center justify-center gap-0.5`}>
          <CaptionButton onClick={() => setDialog('history')} title="הצג היסטוריה">
            <History size={18} />
          </CaptionButton>
          <CaptionButton onClick={() => setDialog('bookmarks')} title="הצג סימניות">
            <Bookmark size={18} />
          </CaptionButton>
          <CaptionButton onClick={() => setDialog('workspace')} title="החלף שולחן עבודה">
            <SquarePlus size={18} />
          </CaptionButton>
          {screen === 'reading' && tabs.length > 0 && !isMobile && onToggleVerticalTabs && (
            <CaptionButton
              onClick={onToggleVerticalTabs}
              title={showVerticalTabs ? (lang === 'en' ? 'Show tabs across the top' : 'הצג כרטיסיות למעלה') : (lang === 'en' ? 'Show tabs in a side column' : 'הצג כרטיסיות בעמודה צדדית')}
            >
              <PanelLeft size={18} />
            </CaptionButton>
          )}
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
        {showPhoneReadingChrome && (
          <div ref={mobileMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              title={lang === 'en' ? 'More actions' : 'עוד פעולות'}
              aria-label={lang === 'en' ? 'More actions' : 'עוד פעולות'}
              aria-haspopup="menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="app-mobile-more-menu"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant transition-colors hover:bg-surface-3 hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <MoreVertical size={18} />
            </button>
            {mobileMenuOpen && (
              <div
                id="app-mobile-more-menu"
                role="menu"
                aria-label={lang === 'en' ? 'More reading actions' : 'פעולות נוספות לקריאה'}
                dir={lang === 'en' ? 'ltr' : 'rtl'}
                className="absolute end-0 top-full z-[110] mt-1 min-w-52 overflow-hidden rounded-xl border border-outline-variant bg-surface p-1.5 text-on-surface shadow-2xl"
              >
                {mobileMenuItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => runMobileMenuAction(item.action)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start text-sm transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="shrink-0 text-on-variant">{item.icon}</span>
                    <span className="min-w-0 flex-1">{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {!showPhoneReadingChrome && (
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
