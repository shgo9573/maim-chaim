import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppsList, Bookmark, ChevronDown, ChevronLeft, ChevronRight, ChevronsDownUp, ChevronsLeft, ChevronsRight, ChevronsUpDown, Filter, List, MessageSquareText, MoreVertical, PanelRightClose, PanelRightOpen, Printer, Search, Type, ZoomIn, ZoomOut } from './fluentIcons';
import { api } from '../api';
import { useApp } from '../store';
import type { CommentatorsTab, TocEntry } from '../types';
import { stripTags, type TextOpts } from '../utils/text';
import { adjustCommentaryFontSize, toggleCommentaryNikud, toggleCommentatorInSelection } from '../utils/commentatorsTabActions';
import { INLINE_NOTES_COMMENTATOR_TITLE } from '../utils/inlineNotes';
import type { SuperCommentatorInfo } from '../utils/superCommentaryLinks';
import CommentaryPanel, { catLabel } from './CommentaryPanel';
import CommentarySearchPane from './CommentarySearchPane';
import { buildCommentatorsTocRows, resolveCommentatorsNavigation } from '../utils/commentatorsNavigation';
import type { CommentarySearchMatch } from '../utils/commentarySearch';
import { Spinner, Otip } from './ui';

type SideTab = 'navigation' | 'filter' | 'search';

export default function CommentatorsTabView({ tab }: { tab: CommentatorsTab }) {
  const { settings, updateSettings, updateTab, openCommentatorsInNewTab, addBookmark, toast } = useApp();
  const [line, setLine] = useState(tab.line);
  const [toc, setToc] = useState<TocEntry[] | null>(null);
  const [tocError, setTocError] = useState('');
  const [commentators, setCommentators] = useState<string[]>([]);
  // זמינות המפרש הווירטואלי «הערות» לשורה הנוכחית — מדווח מ-CommentaryPanel.
  const [inlineNotesAvailable, setInlineNotesAvailable] = useState(false);
  const [superCommentators, setSuperCommentators] = useState<SuperCommentatorInfo[]>([]);
  const [commentatorGroups, setCommentatorGroups] = useState<Array<{ category: string; names: string[] }>>([]);
  const [collapsedCommentatorGroups, setCollapsedCommentatorGroups] = useState<Set<string>>(() => new Set());
  const [sidePaneOpen, setSidePaneOpen] = useState(() => window.innerWidth >= 900);
  const [sideTab, setSideTab] = useState<SideTab>('navigation');
  const [navigationFilter, setNavigationFilter] = useState('');
  const [commentatorFilter, setCommentatorFilter] = useState('');
  const [selectedCommentators, setSelectedCommentators] = useState<string[] | null>(tab.selectedCommentators ?? null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandMode, setExpandMode] = useState<'all' | 'partial' | 'none'>('all');
  const [collapsedToc, setCollapsedToc] = useState<Set<number>>(() => new Set());
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[] | null>(null);
  const [searchMatches, setSearchMatches] = useState<CommentarySearchMatch[]>([]);
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [commentaryNikudOverride, setCommentaryNikudOverride] = useState<boolean | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  const opts: TextOpts = useMemo(() => {
    const nikud = settings.nikudPolicy === 'none' ? false : settings.showNikud;
    return {
      nikud,
      teamim: settings.showTeamim && nikud,
      punctuation: settings.showPunctuation,
      holyName: settings.holyNameReplacement,
    };
  }, [settings.nikudPolicy, settings.showNikud, settings.showTeamim, settings.showPunctuation, settings.holyNameReplacement]);
  const commentaryNikud = commentaryNikudOverride ?? opts.nikud;
  const commentaryOpts: TextOpts = useMemo(() => ({
    ...opts,
    nikud: commentaryNikud,
    teamim: commentaryNikud && settings.showTeamim,
  }), [opts, commentaryNikud, settings.showTeamim]);

  useEffect(() => {
    let cancelled = false;
    setToc(null);
    setTocError('');
    setCommentators([]);
    setInlineNotesAvailable(false);
    api.toc(tab.bookId)
      .then((items) => { if (!cancelled) setToc(items); })
      .catch((error) => { if (!cancelled) setTocError((error as Error).message || 'לא ניתן לטעון ניווט'); });
    api.commentators(tab.bookId)
      .then((result) => { if (!cancelled) setCommentators(result.commentators || []); })
      .catch(() => undefined);
    setSuperCommentators([]);
    return () => { cancelled = true; };
  }, [tab.bookId]);

  useEffect(() => {
    setLine(tab.line);
    setSelectedCommentators(tab.selectedCommentators ?? null);
    setSearchMatches([]);
    setActiveSearchIndex(0);
    setCollapsedToc(new Set());
    setSelectedCategories(null);
    setCollapsedCommentatorGroups(new Set());
    setSuperCommentators([]);
    setCommentaryNikudOverride(null);
  }, [tab.id]);

  useEffect(() => {
    setActiveSearchIndex((current) => searchMatches.length === 0 ? 0 : Math.min(current, searchMatches.length - 1));
  }, [searchMatches.length]);

  useEffect(() => {
    if (!actionsOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!actionsRef.current?.contains(event.target as Node)) setActionsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActionsOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [actionsOpen]);

  const orderedToc = useMemo(() => [...(toc || [])].sort((a, b) => a.index - b.index), [toc]);
  const navigation = useMemo(() => resolveCommentatorsNavigation(orderedToc, line), [orderedToc, line]);
  const currentToc = navigation.activeEntry;
  const previousMajor = navigation.previousMajor;
  const nextMajor = navigation.nextMajor;
  const visibleToc = useMemo(
    () => buildCommentatorsTocRows(orderedToc, navigationFilter, collapsedToc),
    [orderedToc, navigationFilter, collapsedToc],
  );
  const visibleCommentators = useMemo(() => {
    const query = commentatorFilter.trim().toLocaleLowerCase();
    const base = inlineNotesAvailable ? [...commentators, INLINE_NOTES_COMMENTATOR_TITLE] : commentators;
    return base.filter((name) => !query || name.toLocaleLowerCase().includes(query));
  }, [commentators, inlineNotesAvailable, commentatorFilter]);
  const superTitles = useMemo(() => superCommentators.map((item) => item.title), [superCommentators]);
  const superTitleSet = useMemo(() => new Set(superTitles), [superTitles]);
  const allAvailableNames = useMemo(
    () => [...commentators, ...superTitles, ...(inlineNotesAvailable ? [INLINE_NOTES_COMMENTATOR_TITLE] : [])],
    [commentators, superTitles, inlineNotesAvailable],
  );
  const visibleSuperGroups = useMemo(() => {
    const query = commentatorFilter.trim().toLocaleLowerCase();
    const groups = new Map<string, string[]>();
    for (const item of superCommentators) {
      // כמו סינון התוויות במקור: הכותרת וגם הקבוצה "על ההורה" נסרקות.
      if (query && !item.title.toLocaleLowerCase().includes(query) && !item.parent.toLocaleLowerCase().includes(query)) continue;
      const list = groups.get(item.parent) ?? [];
      list.push(item.title);
      groups.set(item.parent, list);
    }
    return Array.from(groups, ([parent, names]) => ({ parent, names }));
  }, [superCommentators, commentatorFilter]);
  const visibleCommentatorGroups = useMemo(() => {
    const visible = new Set(visibleCommentators);
    // מפרשי-על אינם נכללים בקבוצות הסוגים — הם מוצעים בקבוצות "על {הורה}" (כמו במקור).
    return commentatorGroups
      .map((group) => ({ ...group, names: group.names.filter((name) => visible.has(name) && !superTitleSet.has(name)) }))
      .filter((group) => group.names.length > 0);
  }, [commentatorGroups, visibleCommentators, superTitleSet]);
  const groupedCommentators = useMemo(
    () => new Set(visibleCommentatorGroups.flatMap((group) => group.names)),
    [visibleCommentatorGroups],
  );
  const ungroupedCommentators = visibleCommentators.filter((name) => !groupedCommentators.has(name) && !superTitleSet.has(name));

  const goToLine = (nextLine: number) => {
    const safeLine = Math.max(1, Math.floor(nextLine));
    setLine(safeLine);
    setActiveSearchIndex(0);
    updateTab(tab.id, { line: safeLine });
  };
  const toggleCommentatorGroup = (category: string) => {
    setCollapsedCommentatorGroups((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  };
  const toggleTocNode = (index: number) => {
    setCollapsedToc((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };
  const toggleCategory = (category: string) => {
    const current = new Set(selectedCategories ?? availableCategories);
    if (current.has(category)) current.delete(category);
    else current.add(category);
    setSelectedCategories(
      availableCategories.length > 0 && availableCategories.every((item) => current.has(item))
        ? null
        : Array.from(current),
    );
  };
  const changeSearchQuery = (query: string) => {
    setSearchQuery(query);
    setActiveSearchIndex(0);
  };
  const selectSearchMatch = (index: number) => {
    if (index < 0 || index >= searchMatches.length) return;
    setActiveSearchIndex(index);
  };
  const previousSearchMatch = () => selectSearchMatch(activeSearchIndex - 1);
  const nextSearchMatch = () => selectSearchMatch(activeSearchIndex + 1);
  const changeCommentaryFontSize = (delta: number) => {
    updateSettings({ commentaryFontSize: adjustCommentaryFontSize(settings.commentaryFontSize, delta) });
  };
  const saveCurrentBookmark = async () => {
    setActionsOpen(false);
    try {
      const response = await api.content(tab.bookId, line, line);
      const currentLine = response.lines.find((item) => item.lineIndex === line) ?? response.lines[0];
      await addBookmark({
        bookId: tab.bookId,
        bookTitle: tab.bookTitle,
        lineIndex: line,
        textSnippet: stripTags(currentLine?.content || '').slice(0, 120),
        heRef: currentLine?.heRef || '',
        category: tab.category || '',
      });
      toast('הסימנייה נשמרה');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'לא ניתן לשמור סימנייה');
    }
  };
  const selectSideTab = (next: SideTab) => {
    setSideTab(next);
    setSidePaneOpen(true);
  };
  const toggleCommentator = (name: string) => {
    // הבחירה פועלת על כל השמות הזמינים (כולל מפרשי-על) כדי שבחירת מפרש-על
    // לא תשוט בשקט ולא תסתיר את שאר המפרשים-על בבחירה מפורשת.
    const selected = toggleCommentatorInSelection(selectedCommentators, name, allAvailableNames);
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
        <Otip
          type="button"
          onClick={() => setSidePaneOpen((open) => !open)}
          label={sidePaneOpen ? 'הסתר ניווט' : 'הצג ניווט'}
          aria-label={sidePaneOpen ? 'הסתר חלונית ניווט' : 'הצג חלונית ניווט'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3"
        >
          {sidePaneOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
        </Otip>
        <Otip type="button" disabled={previousMajor === undefined} onClick={() => previousMajor !== undefined && goToLine(previousMajor)} label="הפרק הקודם" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3 disabled:opacity-35">
          <ChevronsLeft size={18} />
        </Otip>
        <Otip type="button" disabled={line <= 1} onClick={() => goToLine(line - 1)} label="הקטע הקודם" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3 disabled:opacity-35">
          <ChevronLeft size={18} />
        </Otip>
        <div className="min-w-0 flex-1 px-2 text-center">
          <div className="truncate text-sm font-medium">מפרשים על {currentToc?.title || tab.bookTitle}</div>
          <div className="truncate text-[10px] text-on-variant">{tab.bookTitle}</div>
        </div>
        <Otip type="button" onClick={() => goToLine(line + 1)} label="הקטע הבא" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3">
          <ChevronRight size={18} />
        </Otip>
        <Otip type="button" disabled={nextMajor === undefined} onClick={() => nextMajor !== undefined && goToLine(nextMajor)} label="הפרק הבא" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3 disabled:opacity-35">
          <ChevronsRight size={18} />
        </Otip>
        <Otip type="button" onClick={() => selectSideTab('filter')} label="סינון מפרשים" aria-label="סינון מפרשים" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3">
          <Filter size={17} />
        </Otip>
        <Otip type="button" onClick={() => selectSideTab('search')} label="חיפוש במפרשים" aria-label="חיפוש במפרשים" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3">
          <Search size={17} />
        </Otip>
        <Otip type="button" onClick={() => setExpandMode((mode) => mode === 'all' ? 'none' : 'all')} label={expandMode === 'all' ? 'כווץ את כל המפרשים' : 'הרחב את כל המפרשים'} aria-label={expandMode === 'all' ? 'כווץ את כל המפרשים' : 'הרחב את כל המפרשים'} aria-pressed={expandMode === 'all'} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3">
          {expandMode === 'all' ? <ChevronsDownUp size={17} /> : <ChevronsUpDown size={17} />}
        </Otip>
        <Otip type="button" onClick={() => openCommentatorsInNewTab({ id: tab.bookId, title: tab.bookTitle, categoryPath: tab.category }, line, selectedCommentators)} label="פתח כרטיסיית מפרשים נוספת" aria-label="פתח כרטיסיית מפרשים נוספת" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3">
          <MessageSquareText size={17} />
        </Otip>
        <div className="relative shrink-0" ref={actionsRef}>
          <Otip
            type="button"
            onClick={() => setActionsOpen((open) => !open)}
            label="פעולות נוספות"
            aria-label="פעולות נוספות"
            aria-haspopup="menu"
            aria-expanded={actionsOpen}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-on-variant hover:bg-surface-3"
          >
            <MoreVertical size={17} />
          </Otip>
          {actionsOpen && (
            <div role="menu" aria-label="פעולות כרטיסיית מפרשים" className="absolute left-0 top-full z-50 mt-1 w-48 rounded-xl border border-outline-variant bg-surface-1 p-1.5 shadow-xl">
              <button type="button" role="menuitem" onClick={() => setCommentaryNikudOverride((current) => toggleCommentaryNikud(current, opts.nikud))} aria-pressed={commentaryNikud} className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-start text-sm text-on-surface hover:bg-surface-3">
                <Type size={16} className="text-on-variant" /> {commentaryNikud ? 'הסר ניקוד מהמפרשים' : 'הצג ניקוד במפרשים'}
              </button>
              <button type="button" role="menuitem" onClick={saveCurrentBookmark} className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-start text-sm text-on-surface hover:bg-surface-3">
                <Bookmark size={16} className="text-on-variant" /> שמור סימנייה לקטע
              </button>
              <button type="button" role="menuitem" onClick={() => { setActionsOpen(false); window.print(); }} className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-start text-sm text-on-surface hover:bg-surface-3">
                <Printer size={16} className="text-on-variant" /> הדפסה
              </button>
              <div className="my-1 border-t border-outline-variant" />
              <div className="flex items-center justify-between gap-2 px-2.5 py-1 text-xs text-on-variant">
                <span>גודל גופן מפרשים</span>
                <span className="tabular-nums">{settings.commentaryFontSize || 18}px</span>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" role="menuitem" disabled={(settings.commentaryFontSize || 18) <= 10} onClick={() => changeCommentaryFontSize(-1)} aria-label="הקטן גופן מפרשים" className="flex h-8 flex-1 items-center justify-center rounded-lg text-on-surface hover:bg-surface-3 disabled:opacity-35">
                  <ZoomOut size={16} />
                </button>
                <button type="button" role="menuitem" disabled={(settings.commentaryFontSize || 18) >= 40} onClick={() => changeCommentaryFontSize(1)} aria-label="הגדל גופן מפרשים" className="flex h-8 flex-1 items-center justify-center rounded-lg text-on-surface hover:bg-surface-3 disabled:opacity-35">
                  <ZoomIn size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {sidePaneOpen && <button type="button" tabIndex={-1} aria-label="סגור חלונית מפרשים" onClick={() => setSidePaneOpen(false)} className="absolute inset-0 z-10 cursor-default bg-black/30 md:hidden" />}
        {sidePaneOpen && (
          <aside className="absolute inset-y-0 right-0 z-20 flex w-[min(320px,88vw)] shrink-0 flex-col border-l border-outline-variant bg-surface-1 shadow-xl md:relative md:inset-auto md:z-0 md:w-[320px] md:shadow-none">
            <div role="tablist" aria-label="חלונית מפרשים" className="flex h-11 shrink-0 border-b border-outline-variant">
              {tabButton('navigation', 'ניווט', <List size={16} filled={sideTab === 'navigation'} />)}
              {tabButton('filter', 'סינון מפרשים', <AppsList size={16} filled={sideTab === 'filter'} />)}
              {tabButton('search', 'חיפוש', <Search size={16} filled={sideTab === 'search'} />)}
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
                    <div key={entry.index} className="flex min-h-9 items-center gap-1 rounded-lg hover:bg-surface-3">
                      {entry.hasChildren ? (
                        <button
                          type="button"
                          onClick={() => toggleTocNode(entry.index)}
                          aria-label={entry.expanded ? `כווץ ${entry.title}` : `הרחב ${entry.title}`}
                          aria-expanded={entry.expanded}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-on-variant hover:bg-surface-3"
                        >
                          <ChevronDown size={15} className={entry.expanded ? '' : '-rotate-90'} />
                        </button>
                      ) : <span className="h-8 w-8 shrink-0" />}
                      <button
                        type="button"
                        onClick={() => goToLine(entry.index)}
                        aria-current={currentToc?.index === entry.index ? 'location' : undefined}
                        style={{ paddingInlineStart: `${entry.depth * 14}px` }}
                        className={`min-w-0 flex-1 rounded-lg px-2 py-1.5 text-start text-sm ${currentToc?.index === entry.index ? 'bg-sec-container text-on-sec-container' : 'text-on-surface'}`}
                      >
                        <span className="block truncate">{entry.title}</span>
                      </button>
                    </div>
                  ))}
                  {toc && visibleToc.length === 0 && <div className="p-3 text-center text-xs text-on-variant">לא נמצאו פרקים</div>}
                </div>
              </>
            )}
            {sideTab === 'filter' && (
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {availableCategories.length > 0 && (
                  <section className="mb-3 border-b border-outline-variant pb-3">
                    <div className="mb-2 flex items-center justify-between text-xs font-medium text-on-variant">
                      <span>סוגי מפרשים</span>
                      <button type="button" onClick={() => setSelectedCategories(null)} className="text-primary hover:underline">הצג את כל הסוגים</button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {availableCategories.map((category) => {
                        const selected = selectedCategories === null || selectedCategories.includes(category);
                        return (
                          <button
                            key={category}
                            type="button"
                            onClick={() => toggleCategory(category)}
                            aria-pressed={selected}
                            className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${selected ? 'border-transparent bg-sec-container text-on-sec-container' : 'border-outline-variant text-on-variant hover:bg-surface-3'}`}
                          >
                            {catLabel(category)}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
                <div className="mb-2 flex items-center justify-between gap-2 text-xs text-on-variant">
                  <span>מפרשים זמינים ({commentators.length + (inlineNotesAvailable ? 1 : 0)})</span>
                  <span className="flex items-center gap-2">
                    <button type="button" onClick={() => { setSelectedCommentators(null); updateTab(tab.id, { selectedCommentators: null }); }} className="text-primary hover:underline">הצג הכל</button>
                    <button type="button" onClick={() => { setSelectedCommentators([]); updateTab(tab.id, { selectedCommentators: [] }); }} className="text-primary hover:underline">נקה</button>
                  </span>
                </div>
                <input value={commentatorFilter} onChange={(event) => setCommentatorFilter(event.target.value)} placeholder="חיפוש מפרש" aria-label="חיפוש מפרש" className="mb-2 h-9 w-full rounded-lg border border-outline-variant bg-surface px-3 text-sm outline-none focus:border-primary" />
                {visibleCommentatorGroups.map((group) => (
                  <section key={group.category} className="mb-2">
                    <button
                      type="button"
                      onClick={() => toggleCommentatorGroup(group.category)}
                      aria-expanded={!collapsedCommentatorGroups.has(group.category)}
                      className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-start text-xs font-semibold text-on-variant hover:bg-surface-3"
                    >
                      <ChevronDown size={14} className={collapsedCommentatorGroups.has(group.category) ? '-rotate-90' : ''} />
                      <span className="min-w-0 flex-1">{catLabel(group.category)}</span>
                      <span className="tabular-nums">{group.names.length}</span>
                    </button>
                    {!collapsedCommentatorGroups.has(group.category) && group.names.map((name) => (
                      <label key={name} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg py-1 pe-2 ps-6 text-sm hover:bg-surface-3">
                        <input type="checkbox" checked={selectedCommentators === null || selectedCommentators.includes(name)} onChange={() => toggleCommentator(name)} />
                        <span className="min-w-0 flex-1 truncate">{name}</span>
                      </label>
                    ))}
                  </section>
                ))}
                {ungroupedCommentators.length > 0 && (
                  <section className="mb-2">
                    <div className="px-2 py-2 text-xs font-semibold text-on-variant">מפרשים נוספים</div>
                    {ungroupedCommentators.map((name) => (
                      <label key={name} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-surface-3">
                        <input type="checkbox" checked={selectedCommentators === null || selectedCommentators.includes(name)} onChange={() => toggleCommentator(name)} />
                        <span className="min-w-0 flex-1 truncate">{name}</span>
                      </label>
                    ))}
                  </section>
                )}
                {/* מפרשי-על אחרי קבוצות הסוגים, מקובצים לפי המפרש שעליו הם מפרשים — כמו "על {parent}" במקור. */}
                {visibleSuperGroups.length > 0 && (
                  <section className="mb-2">
                    <div className="px-2 py-2 text-xs font-semibold text-on-variant">מפרשי-על ({superTitles.length})</div>
                    {visibleSuperGroups.map((group) => (
                      <div key={group.parent} className="mb-1">
                        <div className="px-2 py-1.5 text-[11px] text-on-variant">על {group.parent}</div>
                        {group.names.map((name) => (
                          <label key={name} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg py-1 pe-2 ps-6 text-sm hover:bg-surface-3">
                            <input type="checkbox" checked={selectedCommentators === null || selectedCommentators.includes(name)} onChange={() => toggleCommentator(name)} />
                            <span className="min-w-0 flex-1 truncate">{name}</span>
                          </label>
                        ))}
                      </div>
                    ))}
                  </section>
                )}
                {commentators.length === 0 && superCommentators.length === 0 && !inlineNotesAvailable && <div className="p-3 text-center text-xs text-on-variant">לא נמצאו מפרשים לספר זה</div>}
                {(commentators.length > 0 || inlineNotesAvailable) && visibleCommentators.length === 0 && visibleSuperGroups.length === 0 && <div className="p-3 text-center text-xs text-on-variant">לא נמצאו תוצאות לסינון</div>}
              </div>
            )}
            {sideTab === 'search' && (
              <CommentarySearchPane
                query={searchQuery}
                matches={searchMatches}
                activeIndex={activeSearchIndex}
                onQueryChange={changeSearchQuery}
                onPrevious={previousSearchMatch}
                onNext={nextSearchMatch}
                onSelect={selectSearchMatch}
                autoFocus
              />
            )}
          </aside>
        )}
        <main className="min-w-0 flex-1">
          <CommentaryPanel
            bookId={tab.bookId}
            bookTitle={tab.bookTitle}
            line={line}
            heRef={currentToc?.title}
            opts={commentaryOpts}
            allowedCommentators={selectedCommentators}
            allowedCategories={selectedCategories}
            onAvailableCategoriesChange={setAvailableCategories}
            onCommentatorCategoriesChange={setCommentatorGroups}
            onInlineNotesAvailabilityChange={setInlineNotesAvailable}
            onSuperCommentatorsChange={(items) => setSuperCommentators([...items])}
            onSearchMatchesChange={setSearchMatches}
            selectedSearchMatchId={searchMatches[activeSearchIndex]?.id ?? null}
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
