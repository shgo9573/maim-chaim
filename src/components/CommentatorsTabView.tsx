import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronsUpDown, ChevronsDownUp, Filter, List, MessageSquareText, PanelRightClose, PanelRightOpen, Search } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store';
import type { CommentatorsTab, TocEntry } from '../types';
import { type TextOpts } from '../utils/text';
import CommentaryPanel from './CommentaryPanel';
import { Spinner } from './ui';

type SideTab = 'navigation' | 'filter' | 'search';

export default function CommentatorsTabView({ tab }: { tab: CommentatorsTab }) {
  const { settings, updateTab, openCommentatorsInNewTab } = useApp();
  const [line, setLine] = useState(tab.line);
  const [toc, setToc] = useState<TocEntry[] | null>(null);
  const [tocError, setTocError] = useState('');
  const [commentators, setCommentators] = useState<string[]>([]);
  const [sidePaneOpen, setSidePaneOpen] = useState(() => window.innerWidth >= 900);
  const [sideTab, setSideTab] = useState<SideTab>('navigation');
  const [navigationFilter, setNavigationFilter] = useState('');
  const [commentatorFilter, setCommentatorFilter] = useState('');
  const [selectedCommentators, setSelectedCommentators] = useState<string[] | null>(tab.selectedCommentators ?? null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandMode, setExpandMode] = useState<'all' | 'partial' | 'none'>('all');

  const opts: TextOpts = useMemo(() => {
    const nikud = settings.nikudPolicy === 'none' ? false : settings.showNikud;
    return {
      nikud,
      teamim: settings.showTeamim && nikud,
      punctuation: settings.showPunctuation,
      holyName: settings.holyNameReplacement,
    };
  }, [settings.nikudPolicy, settings.showNikud, settings.showTeamim, settings.showPunctuation, settings.holyNameReplacement]);

  useEffect(() => {
    let cancelled = false;
    setToc(null);
    setTocError('');
    setCommentators([]);
    api.toc(tab.bookId)
      .then((items) => { if (!cancelled) setToc(items); })
      .catch((error) => { if (!cancelled) setTocError((error as Error).message || 'לא ניתן לטעון ניווט'); });
    api.commentators(tab.bookId)
      .then((result) => { if (!cancelled) setCommentators(result.commentators || []); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [tab.bookId]);

  useEffect(() => {
    setLine(tab.line);
    setSelectedCommentators(tab.selectedCommentators ?? null);
  }, [tab.id]);

  const orderedToc = useMemo(() => [...(toc || [])].sort((a, b) => a.index - b.index), [toc]);
  const currentToc = useMemo(
    () => [...orderedToc].reverse().find((entry) => entry.index <= line),
    [orderedToc, line],
  );
  const previousMajor = useMemo(
    () => [...orderedToc].reverse().find((entry) => entry.index < line)?.index,
    [orderedToc, line],
  );
  const nextMajor = useMemo(
    () => orderedToc.find((entry) => entry.index > line)?.index,
    [orderedToc, line],
  );
  const visibleToc = useMemo(() => {
    const query = navigationFilter.trim().toLocaleLowerCase();
    return orderedToc.filter((entry) => !query || entry.title.toLocaleLowerCase().includes(query));
  }, [orderedToc, navigationFilter]);
  const visibleCommentators = useMemo(() => {
    const query = commentatorFilter.trim().toLocaleLowerCase();
    return commentators.filter((name) => !query || name.toLocaleLowerCase().includes(query));
  }, [commentators, commentatorFilter]);

  const goToLine = (nextLine: number) => {
    const safeLine = Math.max(1, Math.floor(nextLine));
    setLine(safeLine);
    updateTab(tab.id, { line: safeLine });
  };
  const selectSideTab = (next: SideTab) => {
    setSideTab(next);
    setSidePaneOpen(true);
  };
  const toggleCommentator = (name: string) => {
    const next = new Set(selectedCommentators ?? commentators);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    const selected = next.size === commentators.length ? null : commentators.filter((item) => next.has(item));
    setSelectedCommentators(selected);
    updateTab(tab.id, { selectedCommentators: selected });
  };

  const tabButton = (key: SideTab, label: string, icon: ReactNode) => (
    <button
      key={key}
      type="button"
      role="tab"
      aria-selected={sideTab === key}
      onClick={() => setSideTab(key)}
      className={`relative flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 px-2 text-xs font-medium transition-colors ${sideTab === key ? 'text-primary' : 'text-on-variant hover:bg-surface-3'}`}
    >
      {icon}
      <span className="truncate">{label}</span>
      {sideTab === key && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-t-full bg-primary" />}
    </button>
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface" dir="rtl">
      <header className="flex h-11 shrink-0 items-center gap-1 border-b border-outline-variant bg-surface px-2">
        <button
          type="button"
          onClick={() => setSidePaneOpen((open) => !open)}
          title={sidePaneOpen ? 'הסתר ניווט' : 'הצג ניווט'}
          aria-label={sidePaneOpen ? 'הסתר חלונית ניווט' : 'הצג חלונית ניווט'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {sidePaneOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
        </button>
        <button type="button" disabled={previousMajor === undefined} onClick={() => previousMajor !== undefined && goToLine(previousMajor)} title="הפרק הקודם" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3 disabled:opacity-35">
          <ChevronsLeft size={18} />
        </button>
        <button type="button" disabled={line <= 1} onClick={() => goToLine(line - 1)} title="הקטע הקודם" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3 disabled:opacity-35">
          <ChevronLeft size={18} />
        </button>
        <div className="min-w-0 flex-1 px-2 text-center">
          <div className="truncate text-sm font-medium">מפרשים על {currentToc?.title || tab.bookTitle}</div>
          <div className="truncate text-[10px] text-on-variant">{tab.bookTitle}</div>
        </div>
        <button type="button" onClick={() => goToLine(line + 1)} title="הקטע הבא" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3">
          <ChevronRight size={18} />
        </button>
        <button type="button" disabled={nextMajor === undefined} onClick={() => nextMajor !== undefined && goToLine(nextMajor)} title="הפרק הבא" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3 disabled:opacity-35">
          <ChevronsRight size={18} />
        </button>
        <button type="button" onClick={() => selectSideTab('filter')} title="סינון מפרשים" aria-label="סינון מפרשים" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3">
          <Filter size={17} />
        </button>
        <button type="button" onClick={() => selectSideTab('search')} title="חיפוש במפרשים" aria-label="חיפוש במפרשים" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3">
          <Search size={17} />
        </button>
        <button type="button" onClick={() => setExpandMode((mode) => mode === 'all' ? 'none' : 'all')} title={expandMode === 'all' ? 'כווץ את כל המפרשים' : 'הרחב את כל המפרשים'} aria-label={expandMode === 'all' ? 'כווץ את כל המפרשים' : 'הרחב את כל המפרשים'} aria-pressed={expandMode === 'all'} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3">
          {expandMode === 'all' ? <ChevronsDownUp size={17} /> : <ChevronsUpDown size={17} />}
        </button>
        <button type="button" onClick={() => openCommentatorsInNewTab({ id: tab.bookId, title: tab.bookTitle, categoryPath: tab.category }, line, selectedCommentators)} title="פתח כרטיסיית מפרשים נוספת" aria-label="פתח כרטיסיית מפרשים נוספת" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3">
          <MessageSquareText size={17} />
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {sidePaneOpen && <button type="button" tabIndex={-1} aria-label="סגור חלונית מפרשים" onClick={() => setSidePaneOpen(false)} className="absolute inset-0 z-10 cursor-default bg-black/30 md:hidden" />}
        {sidePaneOpen && (
          <aside className="absolute inset-y-0 right-0 z-20 flex w-[min(320px,88vw)] shrink-0 flex-col border-l border-outline-variant bg-surface-1 shadow-xl md:relative md:inset-auto md:z-0 md:w-[300px] md:shadow-none">
            <div role="tablist" aria-label="חלונית מפרשים" className="flex h-11 shrink-0 border-b border-outline-variant">
              {tabButton('navigation', 'ניווט', <List size={15} />)}
              {tabButton('filter', 'סינון מפרשים', <Filter size={15} />)}
              {tabButton('search', 'חיפוש', <Search size={15} />)}
            </div>
            {sideTab === 'navigation' && (
              <>
                <div className="border-b border-outline-variant p-2">
                  <input value={navigationFilter} onChange={(event) => setNavigationFilter(event.target.value)} placeholder="סינון פרקים" aria-label="סינון פרקים" className="h-9 w-full rounded-lg border border-outline-variant bg-surface px-3 text-sm outline-none focus:border-primary" />
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
                  {!toc && !tocError && <Spinner />}
                  {tocError && <div className="p-3 text-sm text-error">{tocError}</div>}
                  {toc && visibleToc.map((entry) => (
                    <button key={entry.index} type="button" onClick={() => goToLine(entry.index)} aria-current={currentToc?.index === entry.index ? 'location' : undefined} className={`flex min-h-9 w-full items-center rounded-lg px-3 text-start text-sm hover:bg-surface-3 ${currentToc?.index === entry.index ? 'bg-sec-container text-on-sec-container' : 'text-on-surface'}`}>
                      <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                    </button>
                  ))}
                  {toc && visibleToc.length === 0 && <div className="p-3 text-center text-xs text-on-variant">לא נמצאו פרקים</div>}
                </div>
              </>
            )}
            {sideTab === 'filter' && (
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs text-on-variant">
                  <span>מפרשים זמינים ({commentators.length})</span>
                  <span className="flex items-center gap-2">
                    <button type="button" onClick={() => { setSelectedCommentators(null); updateTab(tab.id, { selectedCommentators: null }); }} className="text-primary hover:underline">הצג הכל</button>
                    <button type="button" onClick={() => { setSelectedCommentators([]); updateTab(tab.id, { selectedCommentators: [] }); }} className="text-primary hover:underline">נקה</button>
                  </span>
                </div>
                <input value={commentatorFilter} onChange={(event) => setCommentatorFilter(event.target.value)} placeholder="חיפוש מפרש" aria-label="חיפוש מפרש" className="mb-2 h-9 w-full rounded-lg border border-outline-variant bg-surface px-3 text-sm outline-none focus:border-primary" />
                {visibleCommentators.map((name) => (
                  <label key={name} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-surface-3">
                    <input type="checkbox" checked={selectedCommentators === null || selectedCommentators.includes(name)} onChange={() => toggleCommentator(name)} />
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                  </label>
                ))}
                {commentators.length === 0 && <div className="p-3 text-center text-xs text-on-variant">לא נמצאו מפרשים לספר זה</div>}
              </div>
            )}
            {sideTab === 'search' && (
              <div className="p-2">
                <label htmlFor={`commentators-search-${tab.id}`} className="mb-2 block text-xs font-medium text-on-variant">חיפוש במפרשים המוצגים</label>
                <div className="relative">
                  <Search size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-variant" />
                  <input id={`commentators-search-${tab.id}`} value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="מילה או ביטוי" className="h-9 w-full rounded-lg border border-outline-variant bg-surface pr-9 pl-3 text-sm outline-none focus:border-primary" />
                </div>
                <p className="mt-2 text-xs text-on-variant">החיפוש מסנן את פירושי השורה המוצגת</p>
              </div>
            )}
          </aside>
        )}
        <main className="min-w-0 flex-1">
          <CommentaryPanel
            bookId={tab.bookId}
            bookTitle={tab.bookTitle}
            line={line}
            heRef={currentToc?.title}
            opts={opts}
            allowedCommentators={selectedCommentators}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            expandMode={expandMode}
            onExpandModeChange={setExpandMode}
            showToolbar={false}
          />
        </main>
      </div>
    </div>
  );
}
