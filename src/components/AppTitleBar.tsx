import { Bookmark, History, Maximize2, Minimize2, SquarePlus } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../store';
import TabSearch from './TabSearch';
import type { Screen } from '../types';

// ─── שורת הכותרת העליונה — שחזור CustomTitleBar (lib/navigation/view/custom_title_bar.dart) ───
// גובה 40 (_kTopBarHeight); בצד התחלה (ימין ב-RTL) כפתורי פעולה קבועים
// (_kAppBarControlsWidth = 105): היסטוריה, סימניות, החלפת שולחן עבודה —
// אייקונים 18px בכפתורי 32×32 פינות-8; במרכז כותרת המסך (16 מודגש,
// onSurfaceVariant); בצד השני: שחזור-טאבים, מסך-מלא והלוגו.

const TOP_BAR_HEIGHT = 40;

/// כותרת המסך (Screen => title, כמו _buildStandardTitle; 'אוצריא' הוא הברירת
/// מחדל במקור — אצלנו 'עיון' למסך הקריאה)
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
      className="flex h-8 w-8 items-center justify-center rounded-lg text-on-variant transition-colors hover:bg-surface-3 hover:text-on-surface"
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
  const lang = settings.interfaceLanguage || 'he';
  const isBetaDeployment = typeof window !== 'undefined' && (window.location.pathname === '/beta' || window.location.pathname.startsWith('/beta/'));
  const searchActive = screen === 'reading' && tabs.find((t) => t.id === activeTabId)?.kind === 'search';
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
      className="hidden shrink-0 items-center bg-surface-2 md:flex"
      style={{ height: TOP_BAR_HEIGHT, borderBottom: '1px solid color-mix(in srgb, var(--c-outline-variant) 60%, transparent)' }}
    >
      {/* כפתורי הפעולה — תמיד מוצגים (_buildActionButtons) */}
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

      {/* תוכן הכותרת (_buildPanelTitle: 16px bold ממורכז) */}
      <div className="flex min-w-0 flex-1 items-center justify-center">
        <span className="truncate text-[16px] font-bold leading-tight text-on-variant">
          {screenTitle(screen, searchActive)}
        </span>
      </div>

      {/* צד הסיום: שחזור טאבים, מסך-מלא, לוגו (במקור: כפתורי חלון) */}
      <div className="flex h-full shrink-0 items-center justify-end gap-1 pl-2">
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
        <CaptionButton onClick={toggleFullscreen} title={isFullscreen ? 'צא ממסך מלא' : 'מסך מלא'}>
          {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </CaptionButton>
        <button
          type="button"
          onClick={() => setScreen('library')}
          title="מיים חיים"
          aria-label={lang === 'en' ? 'Mayim Chaim home' : 'דף הבית מיים חיים'}
          className="flex items-center gap-2 rounded-lg py-1 pe-1 ps-2 hover:bg-surface-3"
        >
          {isBetaDeployment && (
            <span className="rounded-full border border-amber-500/50 bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              BETA
            </span>
          )}
          <img src="./icon.svg?v=20261012-goldbook" alt="" className="h-6 w-6 rounded-md object-contain" />
          <span className="text-[13px] font-bold leading-tight text-primary">{lang === 'en' ? 'Mayim Chaim' : 'מיים חיים'}</span>
        </button>
      </div>
    </div>
  );
}
