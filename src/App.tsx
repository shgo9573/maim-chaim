import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { AppProvider, useApp } from './store';
import NavRail from './components/NavRail';
import LibraryBrowser from './components/LibraryBrowser';
import ReadingScreen from './components/ReadingScreen';
import MoreScreen from './components/MoreScreen';
import SettingsScreen from './components/SettingsScreen';
import FindScreen from './components/FindScreen';
import AdminStats from './components/AdminStats';
import ToolsLauncher from './components/ToolsLauncher';
import SearchWindow from './components/SearchWindow';
import { AboutDialog } from './components/Dialogs';
import AppTitleBar from './components/AppTitleBar';
import { Bookmarks, HistoryView } from './components/MoreScreen';
import WorkspaceManager from './components/WorkspaceManager';
import { Modal } from './components/ui';
import DailyNotifications from './components/DailyNotifications';
import { Feedback } from './components/MoreScreen';
import { useWindowLayout } from './hooks/useWindowLayout';
import TzuratHaDafPage from './components/TzuratHaDafPage';
import StartupScreen from './components/StartupScreen';
import { shouldShowStartupScreen } from './utils/startupScreen';

function Shell() {
  const { screen, dialog, toastMsg, setScreen, setDialog, toolsLauncherOpen, searchWindowOpen, library, libraryLoading, tabs, activeTabId } = useApp();
  const [initialReaderTabId] = useState<string | null>(() => {
    if (screen !== 'reading') return null;
    return tabs.find((tab) => tab.id === activeTabId)?.id ?? tabs[0]?.id ?? null;
  });
  const [initialReaderReady, setInitialReaderReady] = useState(false);
  const initialReaderTab = initialReaderTabId
    ? tabs.find((tab) => tab.id === initialReaderTabId)
    : undefined;
  const initialReaderPending = initialReaderTab?.kind === 'book' && !initialReaderReady;
  const onInitialContentReady = useCallback(() => setInitialReaderReady(true), []);
  const showStartupScreen = shouldShowStartupScreen({
    screen,
    libraryLoading,
    hasLibrary: Boolean(library),
    initialReaderPending,
  });
  const { usesSideNavigation } = useWindowLayout();
  const [showVerticalTabs, setShowVerticalTabs] = useState(false);
  const [showDevNotice, setShowDevNotice] = useState(true);
  const [showFeedback, setShowFeedback] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowDevNotice(false), 20_000);
    return () => window.clearTimeout(timer);
  }, []);

  // typing /admin in the address bar (back/forward included) opens the hidden admin screen
  useEffect(() => {
    const onAdminPath = () => {
      try {
        const onAdmin = (window.location.pathname || '').replace(/\/$/, '').endsWith('/admin');
        if (onAdmin) setScreen('admin');
        else if ((window as unknown as { __lastScreen?: string }).__lastScreen === 'admin') setScreen('library');
      } catch { /* ignore */ }
    };
    onAdminPath();
    window.addEventListener('popstate', onAdminPath);
    return () => window.removeEventListener('popstate', onAdminPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try { (window as unknown as { __lastScreen?: string }).__lastScreen = screen; } catch { /* ignore */ }
  }, [screen]);

  // keep screens mounted so state (scroll positions, search text) is preserved
  const show = (s: string) => (screen === s ? 'h-full' : 'hidden');
  // ── מעברי מסך (PageView slide) — AppMotion: animPanelSlide 300ms easeInOut ──
  // במנוחה המסך הפעיל סטטי והשאר display:none; בזמן מעבר בלבד שני המסכים
  // מותקנים אבסולוטיים ומחליקים (בכיוון RTL: אינדקס גבוה נכנס משמאל).
  const SCREEN_ORDER: Record<string, number> = { library: 0, find: 1, reading: 2, more: 3, settings: 4 };
  const currentIdx = SCREEN_ORDER[screen] ?? 0;
  const [slide, setSlide] = useState<{ from: string; fromIdx: number } | null>(null);
  const prevScreenRef = useRef(screen);
  useEffect(() => {
    if (prevScreenRef.current !== screen) {
      const from = prevScreenRef.current;
      prevScreenRef.current = screen;
      setSlide({ from, fromIdx: SCREEN_ORDER[from] ?? 0 });
      const t = window.setTimeout(() => setSlide(null), 320);
      return () => window.clearTimeout(t);
    }
  }, [screen]);
  const screenSlide = (s: string): { style?: CSSProperties; className: string } => {
    const idx = SCREEN_ORDER[s];
    if (idx === undefined) return { className: show(s) };
    if (!slide) return { className: screen === s ? 'h-full' : 'hidden' };
    if (s === screen) {
      return {
        className: 'absolute inset-0',
        style: { transform: idx > slide.fromIdx ? 'translateX(-100%)' : 'translateX(100%)', transition: 'none' },
      };
    }
    if (s === slide.from) {
      return {
        className: 'absolute inset-0 z-10',
        style: {
          transform: slide.fromIdx > idx ? 'translateX(-100%)' : 'translateX(100%)',
          transition: 'transform 300ms ease',
        },
      };
    }
    return { className: 'hidden' };
  };
  const slLibrary = screenSlide('library');
  const slReading = screenSlide('reading');
  const slFind = screenSlide('find');
  const slMore = screenSlide('more');
  const slSettings = screenSlide('settings');
  return (
    <div className="flex h-full flex-col bg-surface text-on-surface">
      <DailyNotifications />
      {screen !== 'admin' && (
        <AppTitleBar
          showVerticalTabs={showVerticalTabs}
          onToggleVerticalTabs={() => setShowVerticalTabs((value) => !value)}
        />
      )}
      <div className={`flex min-h-0 flex-1 ${usesSideNavigation ? 'flex-row' : 'flex-col-reverse'}`}>
      {screen !== 'admin' && <NavRail />}
      <main className="relative min-h-0 min-w-0 flex-1">
        <div style={slLibrary.style} className={slLibrary.className}>
          <LibraryBrowser />
        </div>
        <div style={slReading.style} className={slReading.className}>
          <ReadingScreen showVerticalTabs={showVerticalTabs} onInitialContentReady={onInitialContentReady} />
        </div>
        <div style={slFind.style} className={slFind.className}>
          <FindScreen />
        </div>
        <div style={slMore.style} className={slMore.className}>
          <MoreScreen />
        </div>
        <div style={slSettings.style} className={slSettings.className}>
          <SettingsScreen />
        </div>
        <div className={show('admin')}>{screen === 'admin' && <AdminStats />}</div>
        {toolsLauncherOpen && <ToolsLauncher />}
        {searchWindowOpen && <SearchWindow />}
      </main>
      </div>
      {dialog === 'about' && <AboutDialog />}
      {dialog === 'history' && (
        <Modal title="היסטוריה" onClose={() => setDialog(null)} width="max-w-2xl">
          <div className="max-h-[70vh] overflow-y-auto px-2 pb-4"><HistoryView /></div>
        </Modal>
      )}
      {dialog === 'bookmarks' && (
        <Modal title="סימניות" onClose={() => setDialog(null)} width="max-w-2xl">
          <div className="max-h-[70vh] overflow-y-auto px-2 pb-4"><Bookmarks /></div>
        </Modal>
      )}
      {dialog === 'workspace' && <WorkspaceManager onClose={() => setDialog(null)} />}
      {toastMsg && (
        <div className="fade-in fixed bottom-20 right-1/2 z-[60] translate-x-1/2 rounded-lg bg-on-surface px-5 py-3 text-sm text-surface shadow-lg md:bottom-6">
          {toastMsg}
        </div>
      )}
      {showDevNotice && (
        <div
          className="pointer-events-none fixed bottom-16 right-3 z-[55] max-w-[calc(100vw-1.5rem)] rounded-lg border border-black/10 bg-white/95 px-3 py-1.5 text-[11px] leading-4 text-gray-700 shadow-md backdrop-blur md:bottom-3 dark:border-white/15 dark:bg-gray-900/95 dark:text-gray-200"
          role="status"
          aria-label="הודעת מצב האתר"
          dir="rtl"
        >
          האתר בפיתוח, ייתכנו שיבושים
        </div>
      )}
      <button
        type="button"
        onClick={() => setShowFeedback(true)}
        className="fixed bottom-3 left-3 z-[65] inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white shadow-lg hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
        aria-label="שליחת משוב"
        dir="rtl"
      >
        משוב
      </button>
      {showStartupScreen && <StartupScreen />}
      {showFeedback && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="שליחת משוב" dir="rtl">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-surface p-4 shadow-2xl md:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">שליחת משוב</h2>
              <button type="button" onClick={() => setShowFeedback(false)} className="rounded-lg px-3 py-2 text-sm hover:bg-surface-2" aria-label="סגירה">סגירה ✕</button>
            </div>
            <Feedback />
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const isTzuratHaDaf = typeof window !== 'undefined' && (() => {
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    const isBetaDeployment = currentPath === '/beta' || currentPath.startsWith('/beta/');
    const basePath = isBetaDeployment ? '/beta' : import.meta.env.BASE_URL.replace(/\/+$/, '');
    const appPath = basePath
      ? currentPath.startsWith(`${basePath}/`)
        ? currentPath.slice(basePath.length)
        : currentPath === basePath ? '/' : currentPath
      : currentPath;
    return appPath === '/tzuratadaf';
  })();
  return (
    <AppProvider>
      {isTzuratHaDaf ? <TzuratHaDafPage /> : <Shell />}
    </AppProvider>
  );
}
