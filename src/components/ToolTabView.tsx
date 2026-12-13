// ── תצוגת לשונית כלי (ToolTab) — מרכזת את מסכי הכלים המובנים ──
import React, { useCallback, useMemo, useState } from 'react';
import { PenLine, Search, Trash2 } from './fluentIcons';
import { useApp } from '../store';
import type { ToolTab } from '../types';
import CalendarZmanim from './CalendarZmanim';
import ShamorZachor from './ShamorZachor';
import MeasurementConverter from './MeasurementConverter';
import GematriaSearch from './GematriaSearch';
import TikkunKorim from './TikkunKorim';
import LexiconSearchTool, { ARAMAIC_CONFIG, ACRONYMS_CONFIG, BIOGRAPHIES_CONFIG } from './LexiconSearchTool';
import { filterAndSortPersonalNotes } from '../utils/personalNotes';
import { Otip } from './ui';

export default function ToolTabView({ tab }: { tab: ToolTab }) {
  const { updateTab } = useApp();
  const consumeInitialQuery = useCallback(
    () => updateTab(tab.id, { initialQuery: undefined, initialQueryId: undefined }),
    [tab.id, updateTab],
  );

  switch (tab.toolId) {
    case 'builtin.calendar':
      return <CalendarZmanim />;
    case 'builtin.shamor_zachor':
      return <ShamorZachor />;
    case 'builtin.measurements':
      return <MeasurementConverter />;
    case 'builtin.gematria':
      return <GematriaSearch />;
    case 'builtin.notes':
      return <NotesTool />;
    case 'builtin.tikkun_korim':
      return <TikkunKorim />;
    case 'builtin.aramaic_dictionary':
      return (
        <LexiconSearchTool
          config={ARAMAIC_CONFIG}
          initialQuery={tab.initialQuery}
          initialQueryId={tab.initialQueryId}
          onInitialQueryConsumed={consumeInitialQuery}
        />
      );
    case 'builtin.acronyms_dictionary':
      return (
        <LexiconSearchTool
          config={ACRONYMS_CONFIG}
          initialQuery={tab.initialQuery}
          initialQueryId={tab.initialQueryId}
          onInitialQueryConsumed={consumeInitialQuery}
        />
      );
    case 'builtin.biographies':
      return (
        <LexiconSearchTool
          config={BIOGRAPHIES_CONFIG}
          initialQuery={tab.initialQuery}
          initialQueryId={tab.initialQueryId}
          onInitialQueryConsumed={consumeInitialQuery}
        />
      );
    default:
      return (
        <div className="flex h-full items-center justify-center bg-panel text-on-variant">
          הכלי אינו זמין עדיין באתר זה
        </div>
      );
  }
}

/** הערות אישיות — הכלי המובנה (builtin.notes): חיפוש, עריכה ומחיקה */
function NotesTool() {
  const { notes, saveNote, deleteNote, openBook, library } = useApp();
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const visible = useMemo(() => {
    const q = query.trim();
    return filterAndSortPersonalNotes(
      notes,
      () => undefined,
      { query: q, sortOrder: 'newest' },
    );
  }, [notes, query]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel" dir="rtl">
      <div className="flex shrink-0 items-center gap-2 border-b border-outline-variant bg-topbar px-4 py-2.5" style={{ minHeight: 52 }}>
        <div className="relative min-w-0 max-w-[420px] flex-1">
          <Search size={15} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-on-variant" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חיפוש בהערות"
            className="h-9 w-full rounded-lg border-none bg-[var(--c-hover)] ps-8 pe-3 text-[13px] text-on-surface outline-none placeholder:text-on-variant focus:bg-primary/10"
          />
        </div>
        <span className="text-[13px] text-on-variant">{notes.length} הערות</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="mx-auto flex max-w-[860px] flex-col gap-2">
          {visible.length === 0 ? (
            <div className="p-8 text-center text-sm text-on-variant">
              {query ? 'לא נמצאו הערות' : 'אין הערות אישיות עדיין'}
            </div>
          ) : (
            visible.map((item) => {
              const n = item.note;
              const book = library?.byId.get(String(n.bookId));
              return (
                <div key={n.id} className="rounded-lg border border-outline-variant bg-card px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openBook({ id: n.bookId, title: book?.title || String(n.bookId) }, n.line)}
                      className="min-w-0 flex-1 truncate text-start text-[14px] font-bold text-primary hover:underline"
                    >
                      {n.heRef ? `${book?.title || n.bookId} — ${n.heRef}` : book?.title || n.bookId}
                    </button>
                    <Otip
                      type="button"
                      onClick={() => { setEditingId(editingId === n.id ? null : n.id); setDraft(n.text); }}
                      label="ערוך"
                      aria-label="ערוך"
                      className="rounded-lg p-1.5 text-on-variant hover:bg-hover"
                    >
                      <PenLine size={16} />
                    </Otip>
                    <Otip
                      type="button"
                      onClick={() => deleteNote(n.id)}
                      label="מחק"
                      aria-label="מחק"
                      className="rounded-lg p-1.5 text-on-variant hover:bg-error/10 hover:text-error"
                    >
                      <Trash2 size={16} />
                    </Otip>
                  </div>
                  {editingId === n.id ? (
                    <div className="mt-2 flex flex-col gap-2">
                      <textarea
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        rows={3}
                        className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-[15px] text-on-surface outline-none focus:border-primary"
                      />
                      <div className="flex justify-start gap-2">
                        <button
                          type="button"
                          onClick={() => { saveNote({ bookId: n.bookId, line: n.line, heRef: n.heRef, text: draft, id: n.id }); setEditingId(null); }}
                          className="rounded-lg bg-primary px-4 py-1.5 text-[13px] font-medium text-on-primary hover:brightness-95"
                        >
                          שמור
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-outline px-4 py-1.5 text-[13px] text-primary hover:bg-hover"
                        >
                          ביטול
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-on-surface">{n.text}</div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
