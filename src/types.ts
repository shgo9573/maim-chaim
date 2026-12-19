import type { AlternativeWordsMap, CustomSpacingMap, SearchOptionsMap } from './utils/searchQueryBuilder';

export type ID = number | string;

/** אפשרויות חיפוש שהורכבו בחלון החיפוש (SearchWindow) — זהות למבנה באפליקציה */
export interface ComposedSearchOptions {
  mode: 'advanced' | 'exact' | 'phrase' | 'fuzzy';
  category: string;
  limit: number;
  sortBy: 'catalogue' | 'relevance' | 'generation';
  gematria: boolean;
  slop: number;
  proximityScope: 'wordDistance' | 'sameParagraph' | 'sameSection';
  grouping: 'none' | 'sameSection' | 'identicalText' | 'byBook';
  // עץ ספרים (facets): נתיבי קטגוריות נבחרות + ספרים שנבחרו באופן פרטני
  categories: string[];
  bookIds: number[];
  // אפשרויות פר-מילה (מפתח `${word}_${i}`), מילים חלופיות ומרווחים מותאמים — זהים לאפליקציה
  wordOptions: SearchOptionsMap;
  alternativeWords: AlternativeWordsMap;
  customSpacing: CustomSpacingMap;
  /** שאילתת החרגה ("ללא") מחלון החיפוש — תוצאות שמכילות את המילים האלו לא יופיעו */
  negativeQuery?: string;
  /** שמור על סדר המילים המקורי (false = כל סדר) — כמו בתוכנה */
  anyOrder?: boolean;
}

export interface BookItem {
  id: ID;
  title: string;
  categoryPath: string;
  author?: string;
  heCategories?: string;
  heEra?: string;
  fileType?: string;
  order?: number;
  hasToc?: boolean;
  hasLinks?: boolean;
  heDesc?: string;
  pubDate?: string;
  pubPlace?: string;
  compDate?: string;
  compPlace?: string;
}

export interface CategoryNode {
  id: string;
  name: string;
  path: string;
  children?: CategoryNode[];
  books?: BookItem[];
}

export interface CatalogData {
  categories: CategoryNode[];
  books: BookItem[];
  /** IDs hidden by the backend because they are mapped to restricted sources. */
  excludedBookIds?: Array<string | number>;
}

export interface ContentLineNote {
  noteIndex: number;
  charPos: number;
  hasMarker: boolean;
  body: string;
}

export interface ContentLine {
  lineIndex: number;
  content: string;
  heRef?: string;
  /** Database-backed footnotes, in noteIndex order; absent for older APIs. */
  notes?: ContentLineNote[];
}

export interface ContentResponse {
  id: ID;
  title: string;
  lines: ContentLine[];
  totalLines: number;
}

export interface TocEntry {
  title: string;
  index: number;
  level?: number;
}

export interface CommentaryLink {
  targetBookId?: ID;
  sourceBook: string;
  category: string;
  line: number;
  text: string;
  dibburHamatchil?: string;
  isLineMatch?: boolean;
  /** עוגן-מילה בשורה המוצגת מטבלת link_anchor — אופסט תווים-גלויים, הסוף אקסקלוסיבי. */
  anchorStart?: number;
  anchorEnd?: number;
  anchorLabel?: string;
  /** כל עוגני הקישור בשורה המוצגת, ממוינים לפי מיקום (מקביל Link.anchorSpans). */
  anchorSpans?: Array<{ start: number; end?: number; label?: string }>;
  /** עוגן בצד המקושר — הטווח המצוטט בתוך קטע היעד. */
  linkedAnchorStart?: number;
  linkedAnchorEnd?: number;
  /** עדות לקשר SOURCE (מקביל Link.declaredBase): false = יעד מחוץ למשפחת הבסיס המוצהרת. */
  declaredBase?: boolean;
  /** כתובת שורת סוף הטווח של היעד מטבלת link_range (מקביל Link.heRefEnd במקור). */
  heRefEnd?: string;
  /** אינדקס שורת סוף הטווח של היעד, באותו בסיס של line (מקביל Link.index2End במקור). */
  lineEnd?: number;
}

export interface LinksResponse {
  id: ID;
  line: number;
  dafLabel?: string;
  links: CommentaryLink[];
  allLinks?: CommentaryLink[];
  references?: CommentaryLink[];
  /** מקורות השורה (SOURCE) — הקפיצה מספר מפרש אל הטקסט הבסיסי, כמו sourceLinkForLine במקור. */
  sources?: CommentaryLink[];
  availableCommentators?: string[];
}

export interface SearchResultItem {
  bookId: ID;
  bookTitle: string;
  categoryPath: string;
  lineIndex: number;
  snippet: string;
  reference?: string;
}

export interface SearchResponse {
  query: string;
  resultsCount: number;
  totalBooks?: number;
  /** Number of raw API rows consumed before the client-side exclusions. */
  scannedCount?: number;
  results: SearchResultItem[];
}

export interface RecentSearchItem {
  query: string;
  searchedAt: string;
}

export interface ServerStatus {
  status: string;
  mode?: string;
  message?: string;
  totalBooks: number;
  storageUsageMB: number;
  databaseSize?: string;
  databaseEngine?: string;
  lastUpdated?: string;
}

export interface BookmarkItem {
  id: string;
  bookId: ID;
  bookTitle: string;
  lineIndex: number;
  textSnippet: string;
  description?: string;
  category?: string;
  heRef?: string;
  createdAt: string;
}

export interface ReadingHistoryItem {
  id: string;
  bookId: ID;
  bookTitle: string;
  category?: string;
  lastPosition?: number;
  lastSection?: string;
  lastReadAt: string;
  /** Workspace active when this book was last opened; absent on legacy entries. */
  workspaceName?: string;
}

export interface ShamorZachorUnit {
  id: string;
  label: string;
  /** One-based content line used to reopen this unit in the reader. */
  lineIndex: number;
}

export interface ShamorZachorColumn {
  id: string;
  label: string;
}

export interface ShamorZachorTrackedBook {
  bookId: ID;
  title: string;
  categoryPath: string;
  units: ShamorZachorUnit[];
  columns: ShamorZachorColumn[];
  /** Column ID -> completed unit IDs. */
  progress: Record<string, string[]>;
  lastTouchedUnitId?: string;
  updatedAt: string;
}

export interface ShamorZachorState {
  version: 1;
  books: Record<string, ShamorZachorTrackedBook>;
}

export type CalendarEventRecurrence = 'none' | 'weekly' | 'monthlyGregorian' | 'annualGregorian';

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  /** Local Gregorian date in YYYY-MM-DD format. */
  startDate: string;
  /** Inclusive final date of the first occurrence. */
  endDate?: string;
  /** Local HH:mm values; omitted means an all-day event. */
  startTime?: string;
  endTime?: string;
  recurrence: CalendarEventRecurrence;
  /** JS weekday numbers: Sunday=0 through Saturday=6. */
  weeklyDays?: number[];
  /** Inclusive final date on which a recurring occurrence may begin. */
  recurrenceUntil?: string;
  createdAt: string;
}

export interface ReaderPaneShortcutSettings {
  navigation: string;
  commentary: string;
}

export interface ReaderSettings {
  fontFamily: string;
  fontSize: number;
  commentaryFontFamily: string;
  commentaryFontSize: number;
  theme: 'light' | 'sepia' | 'dark';
  lineHeight: number;
  textMaxWidth: '70%' | '80%' | '90%' | '100%';
  continuousReadingMode: boolean;
  showNikud: boolean;
  nikudPolicy: 'all' | 'none' | 'tanakh_only';
  showTeamim: boolean;
  /** טעמי המקרא "כמו הניקוד" (TeamimVisibility.followNikud בתוכנה) */
  teamimFollowNikud: boolean;
  showPunctuation: boolean;
  /** שמות הקודש — מתג משותף לשם הוי״ה ולשאר השמות (popupTiles) */
  holyNamesShown: boolean;
  holyNameReplacement: string;
  showCommentaryMarkers: boolean;
  commentaryViewMode: 'auto' | 'side_panel' | 'inline';
  copyIncludeHeader: 'always' | 'never' | 'ask';
  copyHeaderFormat: 'title_and_ref' | 'title_only' | 'full_path';
  libraryViewMode: 'list' | 'grid';
  showBookPreview: boolean;
  gematriaMethod: 'standard' | 'small' | 'atbash' | 'albam';
  gematriaIncludeSofiyot: boolean;
  perBookSettingsEnabled: boolean;
  rollingBackupsEnabled: boolean;
  commentaryFiltersByBook?: Record<string, { hidden: string[]; category: string }>;
  personalNotes?: PersonalNote[];
  hiddenHistoryIds?: string[];
  seedColor?: string;
  uiBrightness?: number;
  /** show the source reference (heRef) above each line in the reader – off by default */
  showLineRefs?: boolean;
  /** default reader panel widths are percentages of the available reader width */
  commentaryPanelWidth?: number;
  navigationPanelWidth?: number;
  /** Global reading TOC expansion depth: 0 = all, 1 = collapsed, null = source default. */
  tocExpansionLevel?: number | null;
  /** Automatically open the current reading path in the TOC. */
  tocAutoExpand?: boolean;
  commentaryOpenByDefault?: boolean;
  /** User-configurable shortcuts for the two reader side panes. */
  readerPaneShortcuts?: Partial<ReaderPaneShortcutSettings>;
  /** optional per-book overrides, used only when perBookSettingsEnabled is on */
  perBookLayoutSettings?: Record<string, {
    commentaryPanelWidth?: number;
    navigationPanelWidth?: number;
    commentaryOpen?: boolean;
  }>;
  calendarLocation?: string;
  zmanimMethod?: 'gra' | 'mga' | 'baal_hatanya';
  /** User calendar events, stored with the existing settings profile. */
  calendarEvents?: CalendarEvent[];
  dailyStudyTracks?: Record<string, boolean>;
  dailyStudyOrder?: string[];
  interfaceLanguage?: 'he' | 'en';
  halachaYomitScheduleType?: 'dirshu_mishna_berura' | 'shulchan_aruch' | 'kitzur_shulchan_aruch' | 'rambam_halacha';
  chofetzChaimScheduleType?: 'world_three_times' | 'world_biannual';
  customStudies?: CustomStudy[];
  studyProgress?: Record<string, { done: string[]; unit: number; updatedAt: string }>;
  /** Per-user reading and review tracking for the built-in Shamor Vezachor tool. */
  shamorZachor?: ShamorZachorState;
  dailyNotificationsEnabled?: boolean;
  dailyNotificationTime?: string;

  // ── כלים: הגדרות לוח השנה (CalendarSettingsTab) ──
  /** סוג לוח השנה: עברי / משולב / לועזי */
  calendarType?: 'hebrew' | 'combined' | 'gregorian';
  /** מעבר יום: השעה בה מתחלף היום בלוח */
  calendarDayTransition?: 'sunset' | 'tzais' | 'rabbeinuTam' | 'midnight';
  /** הצגת הזמנים בפורמט 12 שעות (AM/PM) */
  calendarTwelveHour?: boolean;
  /** מצב התראות על אירועים: צליל / שקט / כבוי */
  calendarNotificationMode?: 'sound' | 'silent' | 'off';

  // ── כלים: הגדרות חיפוש הגימטריה (GematriaSettingsTab) ──
  gematriaMaxResults?: number;
  gematriaFilterDuplicates?: boolean;
  gematriaWholeVerseOnly?: boolean;
  gematriaTorahOnly?: boolean;
  gematriaUseSmall?: boolean;
  gematriaUseKolel?: boolean;

  // ── כלים: הגדרות תיקון קוראים (TikkunKorimSettingsTab) ──
  tikkunVavKetia?: string;
  tikkunStartupMode?: 'parasha' | 'lastPosition';
  tikkunNusach?: 'ashkenaz' | 'sephard';
  tikkunNusachLand?: 'israel' | 'diaspora';
  tikkunHideDivineName?: boolean;
  [key: string]: unknown;
}

export const DEFAULT_SETTINGS: ReaderSettings = {
  fontFamily: 'FrankRuhlCLM',
  fontSize: 25,
  commentaryFontFamily: 'NotoRashiHebrew',
  commentaryFontSize: 17,
  theme: 'light',
  lineHeight: 1.7,
  textMaxWidth: '100%',
  continuousReadingMode: false,
  showNikud: true,
  nikudPolicy: 'all',
  showTeamim: true,
  teamimFollowNikud: true,
  showPunctuation: true,
  holyNamesShown: true,
  holyNameReplacement: 'יהוה',
  showCommentaryMarkers: true,
  commentaryViewMode: 'auto',
  copyIncludeHeader: 'never',
  copyHeaderFormat: 'title_and_ref',
  libraryViewMode: 'grid',
  showBookPreview: true,
  gematriaMethod: 'standard',
  gematriaIncludeSofiyot: false,
  perBookSettingsEnabled: false,
  rollingBackupsEnabled: true,
  dailyNotificationsEnabled: false,
  dailyNotificationTime: '08:00',
  interfaceLanguage: 'he',
  dailyStudyOrder: ['dafYomi', 'chofetzChaim', 'mishnaYomi', 'rambam', 'halachaYomit', 'parasha'],
  chofetzChaimScheduleType: 'world_three_times',
  commentaryPanelWidth: 19,
  navigationPanelWidth: 16,
  tocExpansionLevel: null,
  tocAutoExpand: true,
  commentaryOpenByDefault: true,
  readerPaneShortcuts: { navigation: 'ctrl+shift+l', commentary: 'ctrl+shift+c' },
  showLineRefs: false,
  shamorZachor: { version: 1, books: {} },
};

export interface Highlight {
  text?: string;
  line?: number;
  from?: number;
  to?: number;
  /** every matching line in this book, for in-book result navigation */
  matches?: number[];
  /** Highlights the full line when opened from a bookmark or native direct link. */
  wholeLine?: boolean;
  /** Selects the target line and opens its commentary panel when requested by a direct link. */
  selectLine?: boolean;
  /** Exact native link range in zero-based grapheme offsets (end exclusive). */
  graphemeRange?: { startLine: number; endLine: number; startOffset: number; endOffset: number };
  /** Quoted range of an anchored link (link_anchor on the linked side): visible-char offsets (HTML tags excluded, entity = one char, end exclusive) inside the target line — the source link_anchor convention. */
  linkedAnchor?: { line: number; start: number; end: number };
  /** Changes on each bookmark open so the target-line flash can restart. */
  flashId?: number;
}

export interface ReaderNavigationHistory {
  back: number[];
  forward: number[];
}

export interface BookTab {
  id: string;
  isPinned?: boolean;
  kind: 'book';
  bookId: ID;
  title: string;
  category?: string;
  line: number;
  navigationHistory?: ReaderNavigationHistory;
  jump?: { line: number; n: number };
  highlight?: Highlight;
}

export interface CustomStudy {
  id: string;
  title: string;
  bookId: ID;
  bookTitle: string;
  /** TOC level used as the unit (0 = top level, 1 = second level ...) */
  level: number;
  levelLabel: string;
  unitsPerDay: number;
  /** line indexes of every unit, in order */
  units: { title: string; index: number }[];
  current: number;
  startDate: string;
  active: boolean;
}

export interface PersonalNote {
  id: string;
  bookId: ID;
  line: number;
  heRef?: string;
  text: string;
  /** Zero-based inclusive word range within the source line, when created from a single-line selection. */
  anchorFrom?: number;
  anchorTo?: number;
  /** Original selected phrase, retained for recovery if the line changes. */
  anchorText?: string;
  updatedAt: string;
}

export interface SearchTab {
  id: string;
  isPinned?: boolean;
  kind: 'search';
  title: string;
  query: string;
  /** אפשרויות שהורכבו בחלון החיפוש — מיושמות בריצה האוטומטית של הלשונית החדשה */
  searchOpts?: ComposedSearchOptions;
}

export interface TzuratHaDafTab {
  id: string;
  isPinned?: boolean;
  kind: 'tzurat-hadaf';
  title: string;
  bookId: ID;
  tractate: string;
  daf: number;
  amud: 'a' | 'b';
}

/** לשונית כלי מובנה — נפתחת ממשגר הכלים (openToolTab) */
export interface ToolTab {
  id: string;
  isPinned?: boolean;
  kind: 'tool';
  toolId: string;
  title: string;
  /** One-shot query supplied by a reader context-menu action. */
  initialQuery?: string;
  /** Unique token prevents duplicate auto-searches and allows repeating the same query. */
  initialQueryId?: string;
}

/** לשונית מפרשים עצמאית, עם מיקום ובחירת מפרשים שאינם תלויים בלשונית הספר. */
export interface CommentatorsTab {
  id: string;
  isPinned?: boolean;
  kind: 'commentators';
  title: string;
  bookId: ID;
  bookTitle: string;
  category?: string;
  line: number;
  /** null/undefined = כל המפרשים; מערך = בחירה מפורשת, גם אם ריק. */
  selectedCommentators?: string[] | null;
}

export type Tab = BookTab | SearchTab | TzuratHaDafTab | ToolTab | CommentatorsTab;

export interface Workspace {
  id: string;
  name: string;
  tabs: Tab[];
  activeTabId: string | null;
  isPinned: boolean;
}

export type Screen = 'library' | 'find' | 'reading' | 'more' | 'settings' | 'admin';

/** תוצאת איתור מקורות (DbReferenceResult במקור) */
export interface FindRefResult {
  title: string;
  reference: string;
  segment: number;
  bookId: number;
  bookPath: string;
  tocLevel: number;
}
