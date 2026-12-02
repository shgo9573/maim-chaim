import { normalizeCalendarEvents } from './calendarEvents';
export type UserBackupMode = 'merge' | 'replace';

export const MAX_USER_BACKUP_FILE_BYTES = 50 * 1024 * 1024;

const BACKUP_TYPE = 'otzaria_web_user_backup';
const BACKUP_SECTIONS = ['bookmarks', 'history', 'searches', 'notes', 'settings', 'workspaces'] as const;
type BackupSection = typeof BACKUP_SECTIONS[number];

export interface UserBackupCounts {
  bookmarks: number;
  history: number;
  searches: number;
  notes: number;
  personalNotes: number;
  customStudies: number;
  calendarEvents: number;
  workspaces: number;
  total: number;
}

export interface UserBackupSummary {
  version: string;
  exportedAt: string | null;
  isLegacy: boolean;
  missingSections: BackupSection[];
  counts: UserBackupCounts;
}

export type UserBackupInspection =
  | { valid: true; summary: UserBackupSummary }
  | { valid: false; error: string };

type BackupRecord = Record<string, unknown>;

function isRecord(value: unknown): value is BackupRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasBookId(value: unknown): boolean {
  return (typeof value === 'string' && value.trim().length > 0) ||
    (typeof value === 'number' && Number.isFinite(value));
}


function validateWorkspaceTab(value: unknown, workspaceIndex: number, tabIndex: number): string | null {
  if (!isRecord(value) || !hasText(value.id) || !hasText(value.title)) {
    return `הלשונית ${tabIndex + 1} בשולחן העבודה ${workspaceIndex + 1} אינה תקינה.`;
  }
  if (value.kind === 'book') {
    if (!hasBookId(value.bookId) ||
        (value.line !== undefined && (!Number.isInteger(value.line) || Number(value.line) < 0))) {
      return `לשונית הספר ${tabIndex + 1} חסרה מזהה ספר או מיקום תקין.`;
    }
    return null;
  }
  if (value.kind === 'search') {
    return typeof value.query === 'string' ? null : `לשונית החיפוש ${tabIndex + 1} חסרה שאילתה תקינה.`;
  }
  if (value.kind === 'tzurat-hadaf') {
    if (!hasBookId(value.bookId) || !hasText(value.tractate) ||
        !Number.isInteger(value.daf) || Number(value.daf) < 1 ||
        (value.amud !== 'a' && value.amud !== 'b')) {
      return `לשונית צורת הדף ${tabIndex + 1} חסרה מסכת, דף או עמוד תקינים.`;
    }
    return null;
  }
  if (value.kind === 'tool') {
    return hasText(value.toolId) ? null : `לשונית הכלי ${tabIndex + 1} חסרה מזהה כלי.`;
  }
  return `סוג הלשונית ${tabIndex + 1} בשולחן העבודה אינו נתמך.`;
}

function validateWorkspaceRows(value: unknown): string | null {
  if (!Array.isArray(value)) return 'מקטע שולחנות העבודה חייב להיות רשימה.';
  if (value.length === 0) return 'קובץ הגיבוי חייב לכלול לפחות שולחן עבודה אחד.';

  const workspaceIds = new Set<string>();
  for (let workspaceIndex = 0; workspaceIndex < value.length; workspaceIndex += 1) {
    const workspace = value[workspaceIndex];
    if (!isRecord(workspace) || !hasText(workspace.id) || !hasText(workspace.name) ||
        workspace.name.trim().length > 60 || !Array.isArray(workspace.tabs) ||
        (workspace.isPinned !== undefined && typeof workspace.isPinned !== 'boolean')) {
      return `שולחן העבודה ${workspaceIndex + 1} חסר מזהה, שם או רשימת לשוניות תקינים.`;
    }
    if (workspaceIds.has(workspace.id)) return `מזהה שולחן העבודה ${workspaceIndex + 1} מופיע יותר מפעם אחת.`;
    workspaceIds.add(workspace.id);

    const tabIds = new Set<string>();
    for (let tabIndex = 0; tabIndex < workspace.tabs.length; tabIndex += 1) {
      const tab = workspace.tabs[tabIndex];
      const error = validateWorkspaceTab(tab, workspaceIndex, tabIndex);
      if (error) return error;
      const tabId = (tab as BackupRecord).id as string;
      if (tabIds.has(tabId)) return `מזהה לשונית כפול בשולחן העבודה ${workspaceIndex + 1}.`;
      tabIds.add(tabId);
    }
    if (workspace.activeTabId !== undefined && workspace.activeTabId !== null &&
        (typeof workspace.activeTabId !== 'string' || !tabIds.has(workspace.activeTabId))) {
      return `הלשונית הפעילה בשולחן העבודה ${workspaceIndex + 1} אינה קיימת בו.`;
    }
  }
  return null;
}

function validateRows(section: Exclude<BackupSection, 'settings'>, value: unknown): string | null {
  if (section === 'workspaces') return validateWorkspaceRows(value);
  if (!Array.isArray(value)) return `המקטע "${section}" חייב להיות רשימה.`;

  for (let index = 0; index < value.length; index += 1) {
    const row = value[index];
    if (!isRecord(row)) return `הרשומה ${index + 1} במקטע "${section}" אינה תקינה.`;

    if (section === 'bookmarks') {
      if (!hasBookId(row.bookId) || !hasText(row.bookTitle) ||
          !Number.isInteger(row.lineIndex) || Number(row.lineIndex) < 0) {
        return `הסימנייה ${index + 1} חסרה מזהה ספר, כותרת או מספר שורה תקין.`;
      }
    } else if (section === 'history') {
      if (!hasBookId(row.bookId) || !hasText(row.bookTitle)) {
        return `רשומת ההיסטוריה ${index + 1} חסרה מזהה ספר או כותרת.`;
      }
    } else if (section === 'searches') {
      if (!hasText(row.query)) return `החיפוש ${index + 1} אינו מכיל שאילתה.`;
    } else if (section === 'notes') {
      if (!hasBookId(row.bookId) || !hasText(row.noteContent)) {
        return `ההערה ${index + 1} חסרה מזהה ספר או תוכן.`;
      }
    }
  }

  return null;
}

function validateSettings(value: unknown): string | null {
  if (!isRecord(value)) return 'מקטע ההגדרות חייב להיות אובייקט.';

  for (const key of ['personalNotes', 'customStudies'] as const) {
    if (value[key] === undefined) continue;
    if (!Array.isArray(value[key]) || value[key].some((item) => !isRecord(item))) {
      return `רשימת "${key}" בהגדרות אינה תקינה.`;
    }
  }

  if (value.hiddenHistoryIds !== undefined &&
      (!Array.isArray(value.hiddenHistoryIds) ||
       value.hiddenHistoryIds.some((item) => typeof item !== 'string'))) {
    return 'רשימת מזהי ההיסטוריה המוסתרים אינה תקינה.';
  }

  if (value.calendarEvents !== undefined) {
    if (!Array.isArray(value.calendarEvents) ||
        normalizeCalendarEvents(value.calendarEvents).length !== value.calendarEvents.length) {
      return 'רשימת אירועי לוח השנה בהגדרות אינה תקינה.';
    }
  }

  return null;
}

export function inspectUserBackup(input: unknown): UserBackupInspection {
  if (!isRecord(input)) {
    return { valid: false, error: 'קובץ הגיבוי חייב להכיל אובייקט JSON.' };
  }

  if (input.includes !== undefined || input.origin !== undefined ||
      input.plugins !== undefined || input.userBooks !== undefined) {
    return {
      valid: false,
      error: 'זהו גיבוי של תוכנת אוצריא השולחנית. שחזור גיבוי שולחני אינו נתמך באתר כרגע; הנתונים המקומיים לא שונו.',
    };
  }

  if (input.type !== undefined && input.type !== BACKUP_TYPE) {
    return { valid: false, error: 'סוג הקובץ אינו גיבוי של אוצריא Web.' };
  }

  const version = typeof input.version === 'string' ? input.version.trim() : '';
  const versionMatch = /^([12])\.\d+(?:\.\d+)?$/.exec(version);
  if (!versionMatch) {
    return { valid: false, error: 'גרסת הגיבוי חסרה או אינה נתמכת.' };
  }

  const isLegacy = input.type === undefined;
  const hasSection = BACKUP_SECTIONS.some((section) =>
    Object.prototype.hasOwnProperty.call(input, section),
  );
  if (!hasSection) {
    return { valid: false, error: 'לא נמצאו בקובץ נתוני גיבוי מוכרים.' };
  }

  for (const section of BACKUP_SECTIONS) {
    if (!Object.prototype.hasOwnProperty.call(input, section)) continue;
    if (section === 'settings') {
      const error = validateSettings(input.settings);
      if (error) return { valid: false, error };
    } else {
      const error = validateRows(section, input[section]);
      if (error) return { valid: false, error };
    }
  }

  if (input.currentWorkspace !== undefined && input.currentWorkspace !== null) {
    const workspaceIds = Array.isArray(input.workspaces)
      ? input.workspaces.filter(isRecord).map((workspace) => workspace.id)
      : [];
    if (typeof input.currentWorkspace !== 'string' || !workspaceIds.includes(input.currentWorkspace)) {
      return { valid: false, error: 'השולחן הפעיל אינו קיים ברשימת שולחנות העבודה בגיבוי.' };
    }
  }

  const settings = isRecord(input.settings) ? input.settings : {};
  const counts = {
    bookmarks: Array.isArray(input.bookmarks) ? input.bookmarks.length : 0,
    history: Array.isArray(input.history) ? input.history.length : 0,
    searches: Array.isArray(input.searches) ? input.searches.length : 0,
    notes: Array.isArray(input.notes) ? input.notes.length : 0,
    personalNotes: Array.isArray(settings.personalNotes) ? settings.personalNotes.length : 0,
    customStudies: Array.isArray(settings.customStudies) ? settings.customStudies.length : 0,
    calendarEvents: Array.isArray(settings.calendarEvents) ? settings.calendarEvents.length : 0,
    workspaces: Array.isArray(input.workspaces) ? input.workspaces.length : 0,
    total: 0,
  };
  counts.total = counts.bookmarks + counts.history + counts.searches + counts.notes +
    counts.personalNotes + counts.customStudies + counts.calendarEvents + counts.workspaces;

  return {
    valid: true,
    summary: {
      version,
      exportedAt: typeof input.exportedAt === 'string' && Number.isFinite(Date.parse(input.exportedAt))
        ? input.exportedAt
        : null,
      isLegacy,
      missingSections: BACKUP_SECTIONS.filter((section) =>
        !Object.prototype.hasOwnProperty.call(input, section),
      ),
      counts,
    },
  };
}

export function validateUserBackup(
  input: unknown,
  mode: UserBackupMode,
): UserBackupInspection {
  if (mode !== 'merge' && mode !== 'replace') {
    return { valid: false, error: 'אופן השחזור אינו תקין.' };
  }

  const inspection = inspectUserBackup(input);
  if (!inspection.valid) return inspection;

  if (mode === 'replace' && inspection.summary.missingSections.length > 0) {
    const missing = inspection.summary.missingSections.join(', ');
    return {
      valid: false,
      error: `הגיבוי חלקי וחסרים בו המקטעים: ${missing}. כדי למנוע מחיקת נתונים, אפשר לשחזר אותו במצב מיזוג בלבד.`,
    };
  }

  return inspection;
}
