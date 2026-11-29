import { Library, FileSearch, BookOpen, Search, LayoutGrid, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../store';
import { useWindowLayout } from '../hooks/useWindowLayout';

// ─── מסילת הניווט — מידות קומפקטיות/רגילות לפי AppDensity במקור ───
interface Item {
  key: string;
  label: string;
  icon: ReactNode;
  tip: string;
  selected: boolean;
  onClick: () => void;
}

export default function NavRail() {
  const { screen, setScreen, openSearch, toggleToolsLauncher } = useApp();
  const { usesSideNavigation, isCompact, navRailWidth, bottomNavigationBarHeight } = useWindowLayout();
  const iconSize = isCompact ? 20 : 24;
  const pillHeight = isCompact ? 24 : 25;
  const pillMinWidth = isCompact ? 40 : 56;

  const top: Item[] = [
    { key: 'library', label: 'ספרייה', icon: <Library size={iconSize} />, tip: 'Ctrl+L', selected: screen === 'library', onClick: () => setScreen('library') },
    { key: 'find', label: 'איתור', icon: <FileSearch size={iconSize} />, tip: 'Ctrl+O', selected: screen === 'find', onClick: () => setScreen('find') },
    { key: 'reading', label: 'עיון', icon: <BookOpen size={iconSize} />, tip: '', selected: screen === 'reading', onClick: () => setScreen('reading') },
    { key: 'search', label: 'חיפוש', icon: <Search size={iconSize} />, tip: 'Ctrl+Q', selected: false, onClick: () => openSearch() },
    { key: 'tools', label: 'כלים', icon: <LayoutGrid size={iconSize} />, tip: 'Ctrl+M', selected: screen === 'more', onClick: () => { setScreen('reading'); toggleToolsLauncher(); } },
  ];
  const bottom: Item[] = [
    { key: 'settings', label: 'הגדרות', icon: <Settings size={iconSize} />, tip: 'Ctrl+,', selected: screen === 'settings', onClick: () => setScreen('settings') },
  ];

  const renderSide = (item: Item) => (
    <button
      key={item.key}
      type="button"
      onClick={item.onClick}
      title={item.tip || item.label}
      aria-label={item.label}
      aria-current={item.selected ? 'page' : undefined}
      className="flex w-full flex-col items-center"
      style={{ padding: isCompact ? '2px 0' : '4px 0', width: navRailWidth }}
    >
      <span
        className={`flex items-center justify-center rounded-lg transition-colors ${
          item.selected ? 'bg-sec-container text-on-sec-container' : 'text-on-variant hover:bg-on-surface/10'
        }`}
        style={{ height: pillHeight, minWidth: pillMinWidth }}
      >
        {item.icon}
      </span>
      {!isCompact && (
        <span
          className={`mt-0.5 truncate text-center text-[11px] leading-[14px] ${
            item.selected ? 'text-on-sec-container' : 'text-on-variant'
          }`}
          style={{ maxWidth: navRailWidth - 8 }}
        >
          {item.label}
        </span>
      )}
    </button>
  );

  return (
    <>
      {!usesSideNavigation && (
        <nav
          className="flex shrink-0 flex-row items-center justify-around overflow-x-auto border-t border-outline-variant bg-topbar px-1"
          style={{ height: bottomNavigationBarHeight }}
          aria-label="ניווט ראשי"
        >
          {[...top, ...bottom].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              title={item.tip || item.label}
              aria-label={item.label}
              aria-current={item.selected ? 'page' : undefined}
              className="flex h-full min-w-[56px] flex-1 flex-col items-center justify-center px-1"
            >
              <span
                className={`flex items-center justify-center rounded-lg ${
                  item.selected ? 'bg-sec-container text-on-sec-container' : 'text-on-variant'
                }`}
                style={{ height: pillHeight, minWidth: pillMinWidth }}
              >
                {item.icon}
              </span>
              {!isCompact && (
                <span className={`mt-0.5 text-[11px] leading-[14px] ${item.selected ? 'text-on-sec-container' : 'text-on-variant'}`}>
                  {item.label}
                </span>
              )}
            </button>
          ))}
        </nav>
      )}

      {usesSideNavigation && (
        <nav
          className="flex shrink-0 flex-col items-center overflow-y-auto bg-topbar py-1"
          style={{ width: navRailWidth, borderInlineEnd: '1px solid color-mix(in srgb, var(--c-outline-variant) 70%, transparent)' }}
          aria-label="ניווט ראשי"
        >
          {top.map(renderSide)}
          <div className="flex-1" />
          {bottom.map(renderSide)}
        </nav>
      )}
    </>
  );
}
