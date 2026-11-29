// ── משגר הכלים (ToolsLauncherPanel) — פאנל שכבה-על 440, ריחוף elevation 3 ──
//
// שחזור מדויק: AppDialogHeader 'כלים ותוספים' (compact), שדה חיפוש
// 'חיפוש כלי או תוסף' + כפתור סדר (arrow_sort), רשת קוביות 88 עם
// columns = floor(width/88).clamp(2,5), רווח 8, קוביית AppCard ריבועית —
// אייקון עד 36 + תווית 11px בשתי שורות; סימון ✓ לכלי שנפתח.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutGrid, X, ArrowUpDown, Search } from 'lucide-react';
import { useApp } from '../store';
import { AVAILABLE_TOOL_IDS, orderedBuiltInTools, type BuiltInToolMeta } from '../utils/toolsCatalog';

const GUTTER = 14; // kToolGridScrollbarGutter
const TILE_TARGET = 88; // kToolTileTargetWidth

export function gridColumns(width: number): number {
  return Math.max(2, Math.min(5, Math.floor(width / TILE_TARGET)));
}

export const kBuiltInToolsGroupLabel = 'כלים';

export default function ToolsLauncher() {
  const { settings, tabs, openToolTab, closeToolsLauncher, toast } = useApp();
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<'personal' | 'alphabetical'>('personal');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeToolsLauncher();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeToolsLauncher]);

  const hidden = Array.isArray(settings.hiddenBuiltInToolIds) ? (settings.hiddenBuiltInToolIds as string[]) : [];

  const openToolIds = useMemo(
    () => new Set(tabs.filter((t) => t.kind === 'tool').map((t) => (t as { toolId: string }).toolId)),
    [tabs],
  );

  const tools = useMemo(() => {
    let list = orderedBuiltInTools().filter((t) => !hidden.includes(t.toolId));
    const nq = query.trim().toLowerCase();
    if (nq) list = list.filter((t) => t.label.toLowerCase().includes(nq));
    if (sortMode === 'alphabetical') {
      list = [...list].sort((a, b) => a.label.localeCompare(b.label, 'he'));
    }
    return list;
  }, [hidden, query, sortMode]);

  const [cols, setCols] = useState(4);

  useEffect(() => {
    const measure = () => {
      if (panelRef.current) setCols(gridColumns(panelRef.current.clientWidth - 24 - GUTTER));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const activate = (tool: BuiltInToolMeta) => {
    if (!AVAILABLE_TOOL_IDS.has(tool.toolId)) {
      toast('הכלי אינו זמין עדיין באתר זה');
      return;
    }
    openToolTab(tool.toolId);
  };

  return (
    <div
      className="absolute inset-0 z-[70]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeToolsLauncher();
      }}
    >
      {/* וילון (ContextOverlayPanel) — barrier 0x22 */}
      <div className="absolute inset-0 bg-black/[0.13]" onClick={closeToolsLauncher} />

      {/* הפאנל — 440, מיושר להתחלה וממורכז אנכית */}
      <div
        ref={panelRef}
        className="slide-panel absolute top-1/2 -translate-y-1/2 start-0 flex max-h-[calc(100%-24px)] w-[440px] flex-col overflow-hidden rounded-lg border border-outline-variant bg-topbar shadow-[0_3px_8px_rgba(0,0,0,0.16)]"
        role="dialog"
        aria-label="כלים ותוספים"
      >
        {/* AppDialogHeader compact */}
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-outline-variant px-3">
          <LayoutGrid size={20} className="text-on-variant" />
          <div className="flex-1 truncate text-[14px] font-bold text-on-surface">כלים ותוספים</div>
          <button
            type="button"
            onClick={closeToolsLauncher}
            title="סגור"
            aria-label="סגור"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-on-variant hover:bg-hover"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col p-3">
          {/* חיפוש + סדר */}
          <div className="flex items-center gap-1">
            <div className="relative flex-1">
              <Search size={15} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-on-variant" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="חיפוש כלי או תוסף"
                autoFocus
                className="h-9 w-full rounded-lg border-none bg-[var(--c-hover)] ps-8 pe-3 text-[13px] text-on-surface outline-none placeholder:text-on-variant focus:bg-primary/10"
              />
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => setSortMenuOpen((o) => !o)}
                title="סדר הכלים"
                aria-label="סדר הכלים"
                className={`flex h-9 w-9 items-center justify-center rounded-lg ${sortMode === 'alphabetical' ? 'bg-primary/10 text-primary' : 'text-on-variant hover:bg-hover'}`}
              >
                <ArrowUpDown size={18} />
              </button>
              {sortMenuOpen && (
                <div className="menu-panel absolute end-0 top-full z-10 mt-1 w-56 overflow-hidden rounded-lg border border-outline-variant bg-topbar py-1 shadow-[0_3px_8px_rgba(0,0,0,0.16)]">
                  <button
                    type="button"
                    onClick={() => { setSortMode('personal'); setSortMenuOpen(false); }}
                    className="flex w-full flex-col items-start px-4 py-2 text-start hover:bg-hover"
                  >
                    <span className="flex w-full items-center justify-between text-[14px] text-on-surface">
                      סדר אישי
                      {sortMode === 'personal' && <span className="text-primary">✓</span>}
                    </span>
                    <span className="text-xs text-on-variant">מאפשר גרירה והזזה של הכלים</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSortMode('alphabetical'); setSortMenuOpen(false); }}
                    className="flex w-full items-center justify-between px-4 py-2 text-start text-[14px] text-on-surface hover:bg-hover"
                  >
                    א–ב
                    {sortMode === 'alphabetical' && <span className="text-primary">✓</span>}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* הרשת */}
          <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-[14px] scrollbar-thin" style={{ scrollbarGutter: 'stable' }}>
            {tools.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
                <Search size={64} className="text-on-surface/30" />
                <div className="text-[18px] text-on-surface/60">לא נמצאו תוצאות</div>
              </div>
            ) : (
              <>
                <div className="pb-2 pe-0 pt-2 text-[14px] font-bold text-secondary">{kBuiltInToolsGroupLabel}</div>
                <div
                  className="grid gap-2"
                  style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
                >
                  {tools.map((tool) => {
                    const Icon = tool.icon;
                    const isOpen = openToolIds.has(tool.toolId);
                    return (
                      <button
                        key={tool.toolId}
                        type="button"
                        onClick={() => activate(tool)}
                        className="group relative flex aspect-square flex-col items-center justify-center rounded-lg border border-outline-variant bg-card p-1 transition-colors hover:bg-hover focus-visible:bg-sec-container focus-visible:outline-none"
                        title={tool.label}
                      >
                        <Icon size={36} strokeWidth={1.5} className="text-on-surface" />
                        <div className="mt-1 line-clamp-2 text-center text-[11px] font-semibold leading-[1.2] text-on-surface">
                          {tool.label}
                        </div>
                        {isOpen && (
                          <span className="absolute start-1 top-1 text-primary" title="פתוח">
                            <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M8 16A8 8 0 1 0 8 0a8 8 0 0 0 0 16Zm3.68-10.34a.75.75 0 0 1 .03 1.06l-4.25 4.5a.75.75 0 0 1-1.08 0L4.28 8.97a.75.75 0 1 1 1.08-1.04l1.57 1.65 3.7-3.93a.75.75 0 0 1 1.05-.01Z" /></svg>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="h-12" />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
