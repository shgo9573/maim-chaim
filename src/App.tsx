import { useCallback, useEffect, useState } from 'react';
import { AppProvider, useApp } from './store';
import NavRail from './components/NavRail';
import LibraryBrowser from './components/LibraryBrowser';
import ReadingScreen from './components/ReadingScreen';
import MoreScreen from './components/MoreScreen';
import SettingsScreen from './components/SettingsScreen';
import FindScreen from './components/FindScreen';
import AdminStats from './components/AdminStats';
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
  const { screen, dialog, toastMsg, setScreen, setDialog, library, libraryLoading, tabs, activeTabId } = useApp();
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
  return (
    <div className="flex h-full flex-col bg-surface text-on-surface">
      <DailyNotifications />
      {screen !== 'admin' && <AppTitleBar />}
      <div className={`flex min-h-0 flex-1 ${usesSideNavigation ? 'flex-row' : 'flex-col-reverse'}`}>
      {screen !== 'admin' && <NavRail />}
      <main className="relative min-h-0 min-w-0 flex-1">
        <div className={show('library')}>
          <LibraryBrowser />
        </div>
        <div className={show('reading')}>
          <ReadingScreen onInitialContentReady={onInitialContentReady} />
        </div>
        <div className={show('find')}>{screen === 'find' && <FindScreen />}</div>
        <div className={show('more')}>{screen === 'more' && <MoreScreen />}</div>
        <div className={show('settings')}>{screen === 'settings' && <SettingsScreen />}</div>
        <div className={show('admin')}>{screen === 'admin' && <AdminStats />}</div>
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
        <div className="fade-in fixed bottom-20 right-1/2 z-[60] translate-x-1/2 rounded-xl bg-on-surface px-5 py-3 text-sm text-surface shadow-lg md:bottom-6">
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
        className="fixed bottom-3 left-3 z-[65] inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-white shadow-lg hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
        aria-label="שליחת משוב"
        dir="rtl"
      >
        משוב
      </button>
      {showStartupScreen && <StartupScreen />}
      {showFeedback && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="שליחת משוב" dir="rtl">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-surface p-4 shadow-2xl md:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">שליחת משוב</h2>
              <button type="button" onClick={() => setShowFeedback(false)} className="rounded-full px-3 py-2 text-sm hover:bg-surface-2" aria-label="סגירה">סגירה ✕</button>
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
