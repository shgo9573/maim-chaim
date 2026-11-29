import { Library, FileSearch, BookOpen, Search, LayoutGrid, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../store';

// ─── סרגל הניווט הצדי — שחזור NavRailItem/NavRailColumn (lib/widgets/navigation) ───
// רוחב 74 (navRailWidth); פריט: ריפוד אנכי 4 (spaceXS), אינדיקטור-pill בגובה
// 25 ורוחב מינימלי 56 עם פינות 8 שנצבע secondaryContainer כשנבחר, אייקון 24
// (onSecondaryContainer נבחר / onSurfaceVariant), רווח 2 ותווית labelSmall
// (11px) מתחת. למעלה: ספרייה, איתור, עיון, חיפוש, כלים; למטה (Spacer):
// הגדרות בלבד — כמו במקור.

interface Item {
  key: string;
  label: string;
  icon: ReactNode;
  tip: string;
  selected: boolean;
  onClick: () => void;
}

const ICON_SIZE = 24;
const PILL_HEIGHT = 25;
const PILL_MIN_WIDTH = 56;
const RAIL_WIDTH = 74;

export default function NavRail() {
  const { screen, setScreen, openSearch, toggleToolsLauncher } = useApp();

  const top: Item[] = [
    { key: 'library', label: 'ספרייה', icon: <Library size={ICON_SIZE} />, tip: 'Ctrl+L', selected: screen === 'library', onClick: () => setScreen('library') },
    { key: 'find', label: 'איתור', icon: <FileSearch size={ICON_SIZE} />, tip: 'Ctrl+O', selected: screen === 'find', onClick: () => setScreen('find') },
    { key: 'reading', label: 'עיון', icon: <BookOpen size={ICON_SIZE} />, tip: '', selected: screen === 'reading', onClick: () => setScreen('reading') },
    { key: 'search', label: 'חיפוש', icon: <Search size={ICON_SIZE} />, tip: 'Ctrl+Q', selected: false, onClick: () => openSearch() },
    { key: 'tools', label: 'כלים', icon: <LayoutGrid size={ICON_SIZE} />, tip: 'Ctrl+M', selected: screen === 'more', onClick: () => { setScreen('reading'); toggleToolsLauncher(); } },
  ];
  const bottom: Item[] = [
    { key: 'settings', label: 'הגדרות', icon: <Settings size={ICON_SIZE} />, tip: 'Ctrl+,', selected: screen === 'settings', onClick: () => setScreen('settings') },
  ];

  const render = (it: Item) => (
    <button
      key={it.key}
      onClick={it.onClick}
      title={it.tip || undefined}
      aria-label={it.label}
      aria-current={it.selected ? 'page' : undefined}
      className="flex w-full flex-col items-center"
      style={{ padding: `4px 0`, width: RAIL_WIDTH }}
    >
      {/* אינדיקטור הבחירה (ה-pill) */}
      <span
        className={`flex items-center justify-center rounded-lg transition-colors ${
          it.selected ? 'bg-sec-container text-on-sec-container' : 'text-on-variant hover:bg-on-surface/10'
        }`}
        style={{ height: PILL_HEIGHT, minWidth: PILL_MIN_WIDTH }}
      >
        {it.icon}
      </span>
      {/* תווית מתחת לאייקון */}
      <span
        className={`mt-0.5 truncate text-center text-[11px] leading-[14px] ${
          it.selected ? 'text-on-sec-container' : 'text-on-variant'
        }`}
        style={{ maxWidth: RAIL_WIDTH - 8 }}
      >
        {it.label}
      </span>
    </button>
  );

  return (
    <>
      {/* מובייל: סרגל תחתון אופקי (NavigationBar) */}
      <nav
        className="flex shrink-0 flex-row items-center justify-around overflow-x-auto border-t border-outline-variant bg-topbar px-1 py-1 md:hidden"
        aria-label="ניווט ראשי"
      >
        {[...top, ...bottom].map((it) => (
          <button
            key={it.key}
            onClick={it.onClick}
            title={it.tip || undefined}
            aria-label={it.label}
            className="flex min-w-[56px] flex-col items-center px-1 py-1"
          >
            <span
              className={`flex h-[25px] w-[56px] items-center justify-center rounded-lg ${
                it.selected ? 'bg-sec-container text-on-sec-container' : 'text-on-variant'
              }`}
            >
              {it.icon}
            </span>
            <span className={`mt-0.5 text-[11px] leading-[14px] ${it.selected ? 'text-on-sec-container' : 'text-on-variant'}`}>
              {it.label}
            </span>
          </button>
        ))}
      </nav>

      {/* דסקטופ: עמודת סרגל צדדית (NavRailColumn: items, Spacer, settings) */}
      <nav
        className="hidden shrink-0 flex-col items-center overflow-y-auto bg-topbar py-1 md:flex"
        style={{ width: RAIL_WIDTH, borderInlineEnd: '1px solid color-mix(in srgb, var(--c-outline-variant) 70%, transparent)' }}
        aria-label="ניווט ראשי"
      >
        {top.map(render)}
        <div className="flex-1" />
        {bottom.map(render)}
      </nav>
    </>
  );
}
