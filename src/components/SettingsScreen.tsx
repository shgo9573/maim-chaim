import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Paintbrush, BookText, Library, LayoutGrid, Keyboard, Settings as SettingsIcon, Users, Search, X, Info, Moon, Sun, SunMedium, MonitorSmartphone, Palette, Copy, Type, RotateCcw, DatabaseBackup, Calculator, CalendarDays, Bell, Wifi, Clock, MapPin, Filter, BookOpenText, ScrollText, Languages, StickyNote } from './fluentIcons';
import { useApp } from '../store';
import type { ReaderSettings } from '../types';
import { OTZARIA_FONTS } from '../utils/fontHelper';
import { applyTheme, isValidHex, APP_SEED_COLORS, swatchOf, DEFAULT_SEED } from '../utils/theme';
import ReaderPaneShortcutEditor from './ReaderPaneShortcutEditor';
import {
  DEFAULT_READER_PANE_SHORTCUTS,
  formatReaderPaneShortcut,
  isReaderPaneShortcutConflict,
} from '../utils/readerPaneShortcuts';
import { Otip } from './ui';

// ─── מסך ההגדרות — שחזור MySettingsScreen (lib/settings/view/settings_screen.dart) ───
// דסקטופ: sidebar רחב 210 (רקע לוח, ריפוד 10/28, כותרת headlineSmall מודגש
// ו-SidebarNavItem אייקון-20 + תווית-14, נבחר = selectedRow + מודגש) ואזור
// תוכן עם כותרת-לשונית ושדה חיפוש; מובייל: תפריט קבוצות. הכרטיסים
// (SettingsCard) עם כותרת-מקטע ואריחים: מתג, מפולח, בורר וטקסט+פעולה.

type TabKey = 'design' | 'text' | 'library' | 'tools' | 'shortcuts' | 'system' | 'about';

const TABS: { key: TabKey; label: string; icon: ReactNode; desktopOnly: boolean }[] = [
  { key: 'design', label: 'מראה', icon: <Paintbrush size={20} />, desktopOnly: false },
  { key: 'text', label: 'כתב', icon: <BookText size={20} />, desktopOnly: false },
  { key: 'library', label: 'ספרייה', icon: <Library size={20} />, desktopOnly: false },
  { key: 'tools', label: 'כלים', icon: <LayoutGrid size={20} />, desktopOnly: false },
  { key: 'shortcuts', label: 'קיצורי מקשים', icon: <Keyboard size={20} />, desktopOnly: true },
  { key: 'system', label: 'מערכת', icon: <SettingsIcon size={20} />, desktopOnly: false },
  { key: 'about', label: 'אודות', icon: <Users size={20} />, desktopOnly: false },
];

const MOBILE_GROUPS: { label: string; keys: TabKey[] }[] = [
  { label: 'תצוגה ותוכן', keys: ['design', 'text', 'library'] },
  { label: 'כלים', keys: ['tools'] },
  { label: 'מערכת', keys: ['shortcuts', 'system', 'about'] },
];

/** גובה מקסימלי לתוכן ההגדרות (panelContentMaxWidth) */
const CONTENT_MAX_WIDTH = 860;

// ── רישום חיפוש ההגדרות (SettingsSearchEntry) ──
interface SearchEntry { title: string; subtitle: string; tab: TabKey; keywords: string }
const SEARCH_INDEX: SearchEntry[] = [
  { title: 'שפת ההגדרות', subtitle: 'שפת התצוגה של מסך ההגדרות בלבד', tab: 'design', keywords: 'שפה אנגלית עברית language' },
  { title: 'מצב ערכת נושא', subtitle: 'מעבר בין מצב בהיר למצב כהה', tab: 'design', keywords: 'ערכת נושא בהיר אפל dark מערכת' },
  { title: 'צבע בסיס', subtitle: 'צבע ראשי של ערכת הנושא', tab: 'design', keywords: 'צבע ערכת נושא seed' },
  { title: 'צפיפות ממשק', subtitle: 'הצגת פריטים קומפקטית או מרווחת', tab: 'design', keywords: 'קומפקטי צפוף צפיפות' },
  { title: 'בהירות', subtitle: 'התאמה מדויקת של בהירות הממשק', tab: 'design', keywords: 'בהירות בהיר כהה brightness' },
  { title: 'פורמט פתיחת תלמוד בבלי', subtitle: 'פתיחת מסכתות בטקסט או בדף PDF', tab: 'design', keywords: 'תלמוד שס צורת הדף pdf דף' },
  { title: 'גודל גופן הספר', subtitle: 'גודל גופן גוף הספר בקריאה', tab: 'text', keywords: 'גודל גופן טקסט כתב' },
  { title: 'מרווח בין שורות', subtitle: 'ריווח אנכי בין שורות הטקסט', tab: 'text', keywords: 'ריווח שורות מרווח' },
  { title: 'מצב קריאה בתנ"ך ובתלמוד', subtitle: 'רצף או שורות בודדות', tab: 'text', keywords: 'רצף רציף שורות קריאה' },
  { title: 'תצוגת הטקסט', subtitle: 'ניקוד, טעמים, פיסוק, שם הוי"ה וציוני המפרשים', tab: 'text', keywords: 'ניקוד טעמים פיסוק שם השם מפרשים' },
  { title: 'העתקת כותרות ופרקים', subtitle: 'העתקת הכותרת בעת העתקת טקסט', tab: 'text', keywords: 'העתקה כותרת' },
  { title: 'תצוגת ספרייה', subtitle: 'רשת או רשימה', tab: 'library', keywords: 'תצוגה רשת רשימה ספרייה' },
  { title: 'תצוגה מקדימה', subtitle: 'הצגת תוכן עניינים בבחירת ספר', tab: 'library', keywords: 'תצוגה מקדימה עיון מקדים' },
  { title: 'כלים מובנים', subtitle: 'הצגה או הסתרה של כלים במסך הכלים', tab: 'tools', keywords: 'כלים הסתר הצג' },
  { title: 'סוג לוח שנה', subtitle: 'עברי, לועזי או משולב', tab: 'tools', keywords: 'לוח שנה עברי לועזי משולב calendar' },
  { title: 'מעבר יום', subtitle: 'השעה בה מתחלף היום בלוח השנה', tab: 'tools', keywords: 'מעבר יום שקיעה צאת הכוכבים רבינו תם' },
  { title: 'שעון 12 שעות', subtitle: 'הצגת הזמנים בפורמט AM/PM', tab: 'tools', keywords: 'שעון 12 אמ PM זמנים' },
  { title: 'עיר נבחרת', subtitle: 'בחירת עיר לחישובי זמני היום והלוח', tab: 'tools', keywords: 'עיר מיקום זמנים ירושלים' },
  { title: 'התראות', subtitle: 'מצב התראות על אירועים: צליל, שקט או כבוי', tab: 'tools', keywords: 'התראות צליל שקט כבוי בדיקה' },
  { title: 'מספר תוצאות גימטריה', subtitle: 'כמות התוצאות המקסימלית להצגה', tab: 'tools', keywords: 'גימטריה תוצאות מקסימום' },
  { title: 'סינון תוצאות כפולות', subtitle: 'הסרת תוצאות כפולות בגימטריה', tab: 'tools', keywords: 'גימטריה כפולים סינון' },
  { title: 'חיפוש פסוק שלם בלבד', subtitle: 'חיפוש גימטריה רק בפסוקים שלמים', tab: 'tools', keywords: 'גימטריה פסוק שלם' },
  { title: 'חיפוש בתורה בלבד', subtitle: 'חיפוש גימטריה רק בחמישה חומשי תורה', tab: 'tools', keywords: 'גימטריה תורה חומש' },
  { title: 'גימטריה קטנה', subtitle: 'כל אות מחושבת לפי ספרה אחת', tab: 'tools', keywords: 'גימטריה קטנה מקטנת' },
  { title: 'אותיות סופיות שונות', subtitle: 'מנצפ"ך בערכים שונים', tab: 'tools', keywords: 'סופיות מנצפך גימטריה' },
  { title: 'עם הכולל', subtitle: 'הוספת מספר האותיות לסכום הגימטריה', tab: 'tools', keywords: 'גימטריה כולל' },
  { title: 'וי״ו קטיעא', subtitle: 'בתיבת שלום; בגופני סת״ם, אשורית וכתר', tab: 'tools', keywords: 'תיקון קוראים ויו קטיעא מסורת' },
  { title: 'פתיחה בהפעלה', subtitle: 'פרשת השבוע או המיקום האחרון', tab: 'tools', keywords: 'תיקון קוראים פתיחה פרשה' },
  { title: 'נוסח הפטרה', subtitle: 'אשכנז או ספרדי', tab: 'tools', keywords: 'תיקון קוראים הפטרה נוסח' },
  { title: 'מנהג לקריאות חגים ומועדים', subtitle: 'ארץ ישראל או חוץ לארץ', tab: 'tools', keywords: 'תיקון קוראים מנהג חגים ארץ ישראל' },
  { title: 'הסתרת שם השם', subtitle: 'שם השם יוצג בכינוי בתיקון קוראים', tab: 'tools', keywords: 'תיקון קוראים שם השם הסתרה' },
  { title: 'קיצורי מקשים', subtitle: 'רשימת קיצורי המקלדת', tab: 'shortcuts', keywords: 'קיצורים מקלדת shortcuts' },
  { title: 'גרסת תוכנה', subtitle: 'הגרסה המותקנת ומספר הספרים', tab: 'system', keywords: 'גרסה ספרים מערכת' },
  { title: 'גימטריה', subtitle: 'שיטת חישוב וסופיות', tab: 'system', keywords: 'גימטריה סופיות חישוב' },
  { title: 'איפוס הגדרות', subtitle: 'מחיקת כל ההגדרות וחזרה למצב ההתחלתי', tab: 'system', keywords: 'איפוס מחיקת הגדרות reset' },
];

// ── אריחים (SettingsActionTile) ──────────────────────────────────────────────

function TileIcon({ children }: { children: ReactNode }) {
  return (
    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-variant">
      {children}
    </span>
  );
}

// מתג M3: מסילה 52×32, ידית 16→24, כמו SwitchTheme של Flutter
function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-[52px] shrink-0 rounded-full border-2 transition-colors ${
        checked ? 'border-primary bg-primary' : 'border-outline bg-surface-4'
      }`}
      aria-label="מתג"
    >
      <span
        className={`absolute top-1/2 -translate-y-1/2 rounded-full transition-all ${
          checked ? 'h-6 w-6 bg-on-primary' : 'h-4 w-4 bg-outline'
        }`}
        style={checked ? { left: 3 } : { left: 7 }}
      />
    </button>
  );
}

function SwitchTile({ icon, title, subtitle, value, onChange }: {
  icon?: ReactNode; title: string; subtitle?: string; value: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      {icon && <TileIcon>{icon}</TileIcon>}
      <div className="min-w-0 flex-1">
        <div className="text-[16px] text-on-surface">{title}</div>
        {subtitle && <div className="mt-0.5 text-[13px] leading-snug text-on-variant">{subtitle}</div>}
      </div>
      <Switch checked={value} onChange={onChange} />
    </div>
  );
}

// בורר מקטעים (AppSegmentedControl): מקטע נבחר = secondaryContainer,
// לא נבחר = surface עם onSurfaceVariant, פינות 8, תווית labelLarge 14
function SegmentedTile<T extends string | number | boolean>({ icon, title, options, value, onChange }: {
  icon?: ReactNode;
  title: string;
  options: { value: T; label: string; subtitle?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="px-4 py-3">
      <div className="mb-2 flex items-center gap-3">
        {icon && <TileIcon>{icon}</TileIcon>}
        <div className="text-[16px] text-on-surface">{title}</div>
      </div>
      <div className="flex flex-wrap items-stretch gap-1.5">
        {options.map((opt) => {
          const sel = opt.value === value;
          return (
            <Otip
              key={String(opt.value)}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`min-w-[88px] flex-1 rounded-lg border px-3 py-2.5 text-center transition-colors ${
                sel
                  ? 'border-transparent bg-sec-container text-on-sec-container'
                  : 'border-outline-variant bg-surface text-on-variant hover:bg-hover'
              }`}
              label={opt.subtitle}
            >
              <span className={`block text-sm ${sel ? 'font-medium' : ''}`}>{opt.label}</span>
              {opt.subtitle && <span className="mt-0.5 block text-[11px] leading-tight opacity-80">{opt.subtitle}</span>}
            </Otip>
          );
        })}
      </div>
    </div>
  );
}

function DropdownTile<T extends string>({ icon, title, subtitle, value, options, onChange }: {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      {icon && <TileIcon>{icon}</TileIcon>}
      <div className="min-w-0 flex-1">
        <div className="text-[16px] text-on-surface">{title}</div>
        {subtitle && <div className="mt-0.5 text-[13px] leading-snug text-on-variant">{subtitle}</div>}
      </div>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-9 max-w-[220px] shrink-0 rounded-lg border border-outline-variant bg-surface px-2 text-[13px] text-on-surface outline-none focus:border-primary"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

function SliderTile({ icon, label, value, min, max, step = 1, onChange }: {
  icon?: ReactNode; label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void;
}) {
  const [exact, setExact] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      {icon && <TileIcon>{icon}</TileIcon>}
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-[16px] text-on-surface">{label}</span>
          <input
            type="number"
            inputMode="decimal"
            min={min}
            max={max}
            step={step}
            value={exact ?? String(step < 1 ? value.toFixed(1) : value)}
            onChange={(e) => {
              const v = Number(e.target.value);
              setExact(e.target.value);
              if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
            }}
            onBlur={() => setExact(null)}
            className="w-16 rounded-lg bg-surface-2 px-2 py-0.5 text-end text-xs tabular-nums text-on-variant outline-none focus:bg-surface-3"
            aria-label={`${label} — הזנה מדויקת`}
          />
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => { setExact(null); onChange(Number(e.target.value)); }}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-on-surface/20 accent-[var(--c-primary)]"
        />
      </div>
    </div>
  );
}

function TextTile({ icon, title, subtitle, action }: {
  icon?: ReactNode; title: string; subtitle?: string; action?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      {icon && <TileIcon>{icon}</TileIcon>}
      <div className="min-w-0 flex-1">
        <div className="text-[16px] text-on-surface">{title}</div>
        {subtitle && <div className="mt-0.5 text-[13px] leading-snug text-on-variant">{subtitle}</div>}
      </div>
      {action}
    </div>
  );
}

function ActionBtn({ onClick, children, primary }: { onClick: () => void; children: ReactNode; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] transition-colors ${
        primary ? 'bg-primary text-on-primary hover:opacity-90' : 'text-on-variant hover:bg-hover hover:text-on-surface'
      }`}
    >
      {children}
    </button>
  );
}

// ── כרטיס (SettingsCard): כותרת מעל הכרטיס (AppSectionLabel, titleMedium
// בצבע primary) ואז AppCard.section — פינות 8, מסגרת outlineVariant, בלי
// מפרידים; רווח 1.5px בין שורות (AppCard.sectionSpacing) ──
function SettingsCard({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section>
      {title && (
        <div className="pb-3 pe-4 ps-4 pt-6">
          <h3 className="text-[16px] font-bold leading-tight text-primary">{title}</h3>
        </div>
      )}
      <div className="overflow-hidden rounded-lg border border-outline-variant bg-card">
        <div className="flex flex-col gap-[1.5px]">{children}</div>
      </div>
    </section>
  );
}

// בין מקטעים — sectionGap 24 (AppTokens.sectionGap)
const CARD_GAP = <div className="h-6" />;

// ── צבעי הבסיס הרשמיים (AppSeedColors.options, כולל swatchOf) ──

function ColorPickerTile({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  return (
    <div className="px-4 py-3">
      <div className="mb-2 flex items-center gap-3">
        <TileIcon><Palette size={20} /></TileIcon>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] text-on-surface">צבע בסיס</div>
          <div className="mt-0.5 text-[13px] text-on-variant">צבע ראשי של ערכת הנושא</div>
        </div>
        <input
          type="color"
          value={isValidHex(value) ? (value.startsWith('#') ? value : `#${value}`) : DEFAULT_SEED}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-14 cursor-pointer rounded-lg border border-outline-variant bg-surface p-0.5"
          aria-label="בחירת צבע בסיס"
        />
      </div>
      <div className="flex flex-wrap justify-end gap-1.5 ps-11">
        {APP_SEED_COLORS.map((c) => {
          const swatch = swatchOf(c.hex);
          const sel = value.toUpperCase() === c.hex.toUpperCase();
          return (
            <button
              key={c.hex}
              type="button"
              title={c.name}
              aria-label={`צבע בסיס ${c.name}`}
              onClick={() => onChange(c.hex)}
              className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-105 ${
                sel ? 'border-primary' : 'border-transparent'
              }`}
              style={{ backgroundColor: swatch }}
            />
          );
        })}
      </div>
    </div>
  );
}

// ── רכיבי משנה לגופנים (FontDropdown עם מתג הדגשה) ──
const BOOK_FONT_OPTIONS = ['FrankRuhlCLM', 'TaameyDavidCLM', 'TaameyAshkenaz', 'KeterYG', 'NotoSerifHebrew', 'Shofar', 'Tinos', 'Heebo'];
const COMMENTARY_FONT_OPTIONS = ['NotoRashiHebrew', 'FrankRuhlCLM', 'TaameyDavidCLM', 'KeterYG', 'Shofar', 'Heebo'];

function fontLabel(id: string): string {
  const f = OTZARIA_FONTS.find((x) => x.id === id);
  if (!f) return id;
  return f.nameHe.replace(/\s*\([^)]*\)\s*$/, '');
}

function FontDropdown({ label, value, bold, onBoldChange, options, onChange }: {
  label: string; value: string; bold?: boolean; onBoldChange?: (v: boolean) => void;
  options: string[]; onChange: (v: string) => void;
}) {
  return (
    <div className="flex min-w-[260px] flex-1 flex-col gap-1 px-4 py-3">
      <div className="text-[14px] text-on-surface">{label}</div>
      <div className="flex items-center gap-2">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface px-2 text-[13px] text-on-surface outline-none focus:border-primary"
        >
          {options.map((f) => <option key={f} value={f}>{fontLabel(f)}</option>)}
        </select>
        {onBoldChange && (
          <Otip
            type="button"
            onClick={() => onBoldChange(!bold)}
            label={bold ? 'ביטול הדגשה' : 'הדגשה'}
            aria-pressed={Boolean(bold)}
            className={`h-9 w-9 shrink-0 rounded-lg border text-[15px] font-bold transition-colors ${
              bold ? 'border-primary bg-sec-container text-on-sec-container' : 'border-outline-variant bg-surface text-on-variant hover:bg-hover'
            }`}
          >
            ד
          </Otip>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════ לשוניות ═══════════════════════════

function DesignTab({ s, set }: { s: ReaderSettings; set: <K extends keyof ReaderSettings>(k: K, v: ReaderSettings[K]) => void }) {
  const followSystem = Boolean(s.followSystemTheme);
  const themeMode = followSystem ? 'system' : s.theme === 'dark' ? 'dark' : 'light';
  return (
    <>
      <SettingsCard title="שפת ההגדרות">
        <DropdownTile
          icon={<span className="text-[15px] font-bold">אא</span>}
          title="שפת ההגדרות"
          subtitle="שפת התצוגה של מסך ההגדרות בלבד; שאר התוכנה נשארת בעברית"
          value={(String(s.interfaceLanguage || 'he'))}
          options={[{ value: 'he', label: 'עברית' }, { value: 'en', label: 'English' }]}
          onChange={(v) => set('interfaceLanguage', v as 'he' | 'en')}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="ערכת נושא">
        <SegmentedTile
          icon={<Sun size={20} />}
          title="מצב ערכת נושא"
          options={[
            { value: 'light', label: 'בהיר', subtitle: 'התוכנה תשתמש בצבעים בהירים' },
            { value: 'system', label: 'מערכת', subtitle: 'התאמה אוטומטית להגדרות מערכת ההפעלה' },
            { value: 'dark', label: 'כהה', subtitle: 'התוכנה תשתמש בצבעים כהים' },
          ]}
          value={themeMode}
          onChange={(mode) => {
            if (mode === 'system') {
              const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
              set('followSystemTheme', true as unknown as never);
              set('theme', dark ? 'dark' : 'light');
            } else {
              set('followSystemTheme', false as unknown as never);
              set('theme', mode as 'light' | 'dark');
            }
          }}
        />
        <ColorPickerTile value={String(s.seedColor || DEFAULT_SEED)} onChange={(hex) => set('seedColor', hex)} />
        {/* בהירות הממשק — הזזה מדויקת של בהירות המשטחים (פיצ'ר מקומי מקורי;
            0 = מדויק לחלוטין לפלטה של המקור) */}
        <SliderTile
          icon={<SunMedium size={20} />}
          label="בהירות"
          value={Number(s.uiBrightness ?? 0)}
          min={0}
          max={100}
          onChange={(v) => set('uiBrightness', v as unknown as never)}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="תצוגה">
        <SegmentedTile
          icon={<MonitorSmartphone size={20} />}
          title="צפיפות ממשק"
          options={[
            { value: 'roomy', label: 'מרווח', subtitle: 'הצג פריטים במרווחים נוחים ללחיצה' },
            { value: 'compact', label: 'מצומצם', subtitle: 'הצג יותר תוכן על ידי הקטנת המרווחים' },
          ]}
          value={s.compactMenuMode ? 'compact' : 'roomy'}
          onChange={(v) => set('compactMenuMode', v === 'compact' as unknown as never)}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="תצוגת PDF">
        <SegmentedTile
          icon={<BookText size={20} />}
          title="פורמט פתיחת תלמוד בבלי"
          options={[
            { value: 'text', label: 'טקסט', subtitle: 'מסכתות הבבלי ייפתחו במהדורת הטקסט (מהספרייה, מתוצאות חיפוש, מאיתור מקורות ומקישורים)' },
            { value: 'pdf', label: 'PDF', subtitle: 'מסכתות הבבלי ייפתחו במהדורת ה-PDF בדף המתאים, גם בפתיחה מהספרייה ובתצוגה המקדימה' },
          ]}
          value={(String(s.talmudBavliOpenFormat || 'text') as 'text' | 'pdf')}
          onChange={(v) => set('talmudBavliOpenFormat', v as unknown as never)}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="פאנלים">
        <SwitchTile
          title="פתיחת פאנל המפרשים בפתיחת ספר"
          subtitle={s.commentaryOpenByDefault ? 'פאנל המפרשים ייפתח אוטומטית כשיש מפרשים נבחרים' : 'פאנל המפרשים לא ייפתח אוטומטית בפתיחת ספר'}
          value={Boolean(s.commentaryOpenByDefault)}
          onChange={(v) => set('commentaryOpenByDefault', v)}
        />
        <SwitchTile
          title="הצגת המפרשים בחלונית בצד"
          subtitle={s.commentaryViewMode !== 'inline' ? 'המפרשים יוצגו בחלונית מפוצלת' : 'המפרשים יוצגו בתוך הטקסט'}
          value={s.commentaryViewMode !== 'inline'}
          onChange={(v) => set('commentaryViewMode', v ? 'auto' : 'inline')}
        />
      </SettingsCard>
    </>
  );
}

function TextTab({ s, set }: { s: ReaderSettings; set: <K extends keyof ReaderSettings>(k: K, v: ReaderSettings[K]) => void }) {
  return (
    <>
      <SettingsCard title="הגדרות גופן ועיצוב">
        <div className="flex flex-wrap items-stretch">
          <div className="min-w-[260px] flex-1">
            <SliderTile
              icon={<span className="text-[13px] font-bold">א<br />א</span>}
              label="גודל גופן הספר"
              value={Math.min(60, Math.max(15, Number(s.fontSize) || 22))}
              min={15}
              max={60}
              onChange={(v) => set('fontSize', v)}
            />
          </div>
          <FontDropdown
            label="גופן טקסט"
            value={String(s.fontFamily || 'FrankRuhlCLM')}
            options={BOOK_FONT_OPTIONS}
            onChange={(v) => set('fontFamily', v)}
          />
        </div>
        <div className="flex flex-wrap items-stretch border-t border-outline-variant/60">
          <div className="min-w-[260px] flex-1">
            <SliderTile
              icon={<span className="text-[13px] font-bold">ב<br />א</span>}
              label="גודל גופן מפרשים"
              value={Math.min(40, Math.max(10, Number(s.commentaryFontSize) || 17))}
              min={10}
              max={40}
              onChange={(v) => set('commentaryFontSize', v)}
            />
          </div>
          <FontDropdown
            label="גופן מפרשים"
            value={String(s.commentaryFontFamily || 'NotoRashiHebrew')}
            options={COMMENTARY_FONT_OPTIONS}
            onChange={(v) => set('commentaryFontFamily', v)}
          />
        </div>
        <div className="border-t border-outline-variant/60">
          <SliderTile
            icon={<Type size={20} />}
            label="מרווח בין שורות"
            value={Math.min(3, Math.max(1, Number(s.lineHeight) || 1.7))}
            min={1}
            max={3}
            step={0.1}
            onChange={(v) => set('lineHeight', v)}
          />
        </div>
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title='מצב קריאה בתנ"ך ובתלמוד'>
        <SegmentedTile
          title="מצב קריאה בתנ&quot;ך ובתלמוד"
          options={[
            { value: 'cont', label: 'רצף', subtitle: 'הטקסט יוצג ברצף, ללא הפרדה לשורות' },
            { value: 'lines', label: 'שורות בודדות', subtitle: 'הטקסט יוצג שורה-שורה, כמו בספר הדפוס' },
          ]}
          value={s.continuousReadingMode ? 'cont' : 'lines'}
          onChange={(v) => set('continuousReadingMode', v === 'cont')}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="תצוגת הטקסט">
        <DropdownTile
          title="תצוגת ניקוד"
          subtitle="הצגת ניקוד בספרים"
          value={String(s.nikudPolicy || 'all')}
          options={[
            { value: 'all', label: 'הצג תמיד' },
            { value: 'tanakh_only', label: 'הצג בתנ"ך' },
            { value: 'none', label: 'אל תציג' },
          ]}
          onChange={(v) => set('nikudPolicy', v as ReaderSettings['nikudPolicy'])}
        />
        <SwitchTile
          title="הצגת סימני פיסוק"
          subtitle="הצג / הסתר סימני פיסוק בכל הספרים"
          value={s.showPunctuation !== false}
          onChange={(v) => set('showPunctuation', v)}
        />
        <DropdownTile
          title="הצגת שם הקודש"
          subtitle="הסתרת שם השם משיקולי קדושה"
          value={String(s.holyNameReplacement || "ה'")}
          options={[
            { value: "ה'", label: "ה'" },
            { value: 'יהוה', label: 'יהוה' },
            { value: 'יקוק', label: 'יקוק' },
            { value: 'אדוני', label: 'אדוני' },
          ]}
          onChange={(v) => set('holyNameReplacement', v)}
        />
        <SwitchTile
          title="הצגת טעמי המקרא"
          subtitle="הצג טעמים בתנ&quot;ך"
          value={s.showTeamim !== false}
          onChange={(v) => set('showTeamim', v)}
        />
        <SwitchTile
          title="הצגת סימני מפרשים"
          subtitle="הצגת דיבור המתחיל של המפרשים בפאנל"
          value={s.showCommentaryMarkers !== false}
          onChange={(v) => set('showCommentaryMarkers', v)}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="העתקת כותרות ופרקים">
        <DropdownTile
          icon={<Copy size={20} />}
          title="העתקת הכותרת"
          subtitle="האם להעתיק את כותרת המקור יחד עם הטקסט"
          value={String(s.copyIncludeHeader || 'never')}
          options={[
            { value: 'always', label: 'תמיד' },
            { value: 'ask', label: 'שאל בכל העתקה' },
            { value: 'never', label: 'לעולם לא' },
          ]}
          onChange={(v) => set('copyIncludeHeader', v as ReaderSettings['copyIncludeHeader'])}
        />
        <DropdownTile
          title="עיצוב כותרות"
          subtitle="איך תיראה הכותרת בהעתקה"
          value={String(s.copyHeaderFormat || 'title_and_ref')}
          options={[
            { value: 'title_and_ref', label: 'שם הספר והמקום בסוגריים' },
            { value: 'title_only', label: 'שם הספר בלבד' },
            { value: 'full_path', label: 'הנתיב המלא' },
          ]}
          onChange={(v) => set('copyHeaderFormat', v as ReaderSettings['copyHeaderFormat'])}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="הגדרות לפי ספר">
        <SwitchTile
          title="הפעלת הגדרות לפי ספר"
          subtitle="אפשרות לשמור רוחבי פאנלים ופתיחת מפרשים עבור כל ספר בנפרד"
          value={Boolean(s.perBookSettingsEnabled)}
          onChange={(v) => set('perBookSettingsEnabled', v)}
        />
      </SettingsCard>
    </>
  );
}

function LibraryTab({ s, set, reloadLibrary, serverUrl, bookCount }: {
  s: ReaderSettings;
  set: <K extends keyof ReaderSettings>(k: K, v: ReaderSettings[K]) => void;
  reloadLibrary: () => void;
  serverUrl: string;
  bookCount: number | null;
}) {
  return (
    <>
      <SettingsCard title="תצוגה ותוכן">
        <SegmentedTile
          icon={<Library size={20} />}
          title="תצוגת ספרייה"
          options={[
            { value: 'grid', label: 'רשת', subtitle: 'כרטיסים עם אייקון תיקייה או ספר' },
            { value: 'list', label: 'רשימה', subtitle: 'שורות מתרחבות לפי קטגוריה' },
          ]}
          value={s.libraryViewMode === 'list' ? 'list' : 'grid'}
          onChange={(v) => set('libraryViewMode', v === 'list' ? 'list' : 'grid')}
        />
        <SwitchTile
          title="תצוגה מקדימה"
          subtitle="הצגת תוכן העניינים של הספר הנבחר בצד הספרייה"
          value={s.showBookPreview !== false}
          onChange={(v) => set('showBookPreview', v)}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="מיקום הספרייה והאינדקס">
        <TextTile
          icon={<Library size={20} />}
          title="מיקום הספרייה"
          subtitle={serverUrl}
        />
        <TextTile
          icon={<Info size={20} />}
          title="מאגר הספרים"
          subtitle={bookCount === null ? 'טוען...' : `${bookCount.toLocaleString('he-IL')} ספרים בספרייה`}
          action={
            <ActionBtn onClick={reloadLibrary}>
              <Wifi size={15} /> רענון
            </ActionBtn>
          }
        />
      </SettingsCard>
    </>
  );
}

const BUILTIN_TOOLS = [
  { id: 'builtin.calendar', label: 'לוח שנה' },
  { id: 'builtin.shamor_zachor', label: 'שמור וזכור' },
  { id: 'builtin.notes', label: 'הערות אישיות' },
  { id: 'builtin.measurements', label: 'מדות ושיעורים' },
  { id: 'builtin.tikkun_korim', label: 'תיקון קוראים' },
  { id: 'builtin.gematria', label: 'גימטריה' },
  { id: 'builtin.aramaic_dictionary', label: 'מילון ארמי-עברי' },
  { id: 'builtin.acronyms_dictionary', label: 'ראשי תיבות' },
  { id: 'builtin.biographies', label: 'ביוגרפיות' },
];

const CALENDAR_CITIES: { value: string; label: string }[] = [
  { value: 'jerusalem', label: 'ירושלים' },
  { value: 'telaviv', label: 'תל אביב' },
  { value: 'haifa', label: 'חיפה' },
  { value: 'beersheva', label: 'באר שבע' },
  { value: 'bneibrak', label: 'בני ברק' },
  { value: 'tsfat', label: 'צפת' },
  { value: 'newyork', label: 'ניו יורק' },
  { value: 'london', label: 'לונדון' },
  { value: 'losangeles', label: 'לוס אנג׳לס' },
  { value: 'paris', label: 'פריז' },
];

const VAV_KETIA_OPTIONS: { value: string; label: string }[] = [
  { value: 'auto', label: 'לפי המסורת' },
  { value: 'regular', label: 'רגילה — ללא שינוי' },
  { value: 'small', label: 'זעירא — כל האות קטנה' },
  { value: 'yod', label: 'כעין יו״ד' },
  { value: 'short', label: 'ראש רגיל ורגל מקוצרת' },
  { value: 'split', label: 'הפסק ישר באמצע' },
  { value: 'splitDiagonal', label: 'הפסק אלכסוני' },
  { value: 'splitHigh', label: 'הפסק גבוה' },
  { value: 'shortTail', label: 'רגל מקוצרת וזנב' },
  { value: 'smallTail', label: 'זעירא עם זנב' },
  { value: 'bridge', label: 'גשר' },
  { value: 'bridgeDiagonal', label: 'גשר אלכסוני' },
  { value: 'insetDiagonal', label: 'אלכסון פנימי' },
];

function ToolsTab({ s, set }: { s: ReaderSettings; set: <K extends keyof ReaderSettings>(k: K, v: ReaderSettings[K]) => void }) {
  const { toast } = useApp();
  const hidden = Array.isArray(s.hiddenBuiltInToolIds) ? s.hiddenBuiltInToolIds as string[] : [];
  const toggle = (id: string, show: boolean) => {
    const next = show ? hidden.filter((h) => h !== id) : [...hidden, id];
    set('hiddenBuiltInToolIds', next as unknown as never);
  };
  const sendTestNotification = async () => {
    try {
      if (!('Notification' in window)) { toast('התראות אינן נתמכות בדפדפן זה'); return; }
      const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (perm !== 'granted') { toast('נדרש אישור התראות בדפדפן'); return; }
      new Notification('אוצריא', { body: 'זוהי התראת בדיקה מלוח השנה' });
      toast('התראת בדיקה נשלחה');
    } catch {
      toast('שליחת התראת הבדיקה נכשלה');
    }
  };
  return (
    <>
      <SettingsCard title="כלים מובנים">
        {BUILTIN_TOOLS.map((t) => (
          <SwitchTile
            key={t.id}
            title={t.label}
            subtitle={hidden.includes(t.id) ? 'הכלי מוסתר ממסך הכלים' : 'הכלי מוצג במסך הכלים'}
            value={!hidden.includes(t.id)}
            onChange={(v) => toggle(t.id, v)}
          />
        ))}
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="לוח שנה">
        <SegmentedTile
          title="סוג לוח שנה"
          options={[
            { value: 'hebrew', label: 'עברי', subtitle: 'יוצג לוח השנה העברי בלבד' },
            { value: 'combined', label: 'משולב', subtitle: 'יוצגו תאריכים מהלוח העברי והלועזי יחד' },
            { value: 'gregorian', label: 'לועזי', subtitle: 'יוצג לוח השנה הלועזי בלבד' },
          ]}
          value={String(s.calendarType || 'hebrew')}
          onChange={(v) => set('calendarType', v as ReaderSettings['calendarType'])}
        />
        <DropdownTile
          icon={<Clock size={20} />}
          title="מעבר יום"
          subtitle="בחירת השעה בה מתחלף היום בלוח השנה"
          value={String(s.calendarDayTransition || 'sunset')}
          options={[
            { value: 'sunset', label: 'שקיעה' },
            { value: 'tzais', label: 'צאה"כ' },
            { value: 'rabbeinuTam', label: 'רבינו תם' },
            { value: 'midnight', label: '12 בלילה' },
          ]}
          onChange={(v) => set('calendarDayTransition', v as ReaderSettings['calendarDayTransition'])}
        />
        <SwitchTile
          icon={<Clock size={20} />}
          title="שעון 12 שעות"
          subtitle="הצגת הזמנים בפורמט AM/PM"
          value={Boolean(s.calendarTwelveHour)}
          onChange={(v) => set('calendarTwelveHour', v)}
        />
        <DropdownTile
          icon={<MapPin size={20} />}
          title="עיר נבחרת"
          subtitle="בחירת עיר לחישובי זמני היום והלוח"
          value={String(s.calendarLocation || 'jerusalem')}
          options={CALENDAR_CITIES}
          onChange={(v) => set('calendarLocation', v as ReaderSettings['calendarLocation'])}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="אירועים ותזכורות">
        <SegmentedTile
          title="התראות"
          options={[
            { value: 'sound', label: 'צליל', subtitle: 'הצג התראות על המסך והשמע את צליל המערכת' },
            { value: 'silent', label: 'שקט', subtitle: 'הצג התראות על המסך ללא השמעת צליל' },
            { value: 'off', label: 'כבוי', subtitle: 'אל תציג התראות עבור אירועים בלוח השנה' },
          ]}
          value={String(s.calendarNotificationMode || 'sound')}
          onChange={(v) => set('calendarNotificationMode', v as ReaderSettings['calendarNotificationMode'])}
        />
        <TextTile
          icon={<Bell size={20} />}
          title="בדיקת התראות"
          subtitle="שליחת התראת ניסיון כדי לוודא שהתראות המערכת פועלות"
          action={<ActionBtn onClick={() => { void sendTestNotification(); }}>שלח התראת בדיקה</ActionBtn>}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="חיפוש גימטריה">
        <DropdownTile
          icon={<Calculator size={20} />}
          title="מספר תוצאות"
          subtitle="כמות התוצאות המקסימלית להצגה"
          value={String(s.gematriaMaxResults ?? 100)}
          options={[
            { value: '50', label: '50' },
            { value: '100', label: '100' },
            { value: '200', label: '200' },
            { value: '500', label: '500' },
            { value: '1000', label: '1000' },
          ]}
          onChange={(v) => set('gematriaMaxResults', Number(v) as unknown as never)}
        />
        <SwitchTile
          icon={<Filter size={20} />}
          title="סינון תוצאות כפולות"
          subtitle={s.gematriaFilterDuplicates ? 'תוצאות זהות יוצגו פעם אחת בלבד' : 'כל התוצאות יוצגו'}
          value={Boolean(s.gematriaFilterDuplicates)}
          onChange={(v) => set('gematriaFilterDuplicates', v)}
        />
        <SwitchTile
          title="חיפוש פסוק שלם בלבד"
          subtitle={s.gematriaWholeVerseOnly ? 'חיפוש רק בפסוקים שלמים' : 'חיפוש גם בחלקי פסוקים'}
          value={Boolean(s.gematriaWholeVerseOnly)}
          onChange={(v) => set('gematriaWholeVerseOnly', v)}
        />
        <SwitchTile
          title="חיפוש בתורה בלבד"
          subtitle={s.gematriaTorahOnly ? 'חיפוש רק בחמישה חומשי תורה' : 'חיפוש בכל הספרים'}
          value={Boolean(s.gematriaTorahOnly)}
          onChange={(v) => set('gematriaTorahOnly', v)}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="שיטת חישוב גימטריה">
        <SwitchTile
          title="גימטריה קטנה"
          subtitle="כל אות מחושבת לפי ספרה אחת"
          value={Boolean(s.gematriaUseSmall)}
          onChange={(v) => {
            set('gematriaUseSmall', v);
            if (v) set('gematriaIncludeSofiyot', false);
          }}
        />
        <SwitchTile
          title="אותיות סופיות שונות"
          subtitle={'מנצפ"ך בערכים שונים'}
          value={Boolean(s.gematriaIncludeSofiyot)}
          onChange={(v) => {
            set('gematriaIncludeSofiyot', v);
            if (v) set('gematriaUseSmall', false);
          }}
        />
        <SwitchTile
          title="עם הכולל"
          subtitle="הוספת מספר האותיות לסכום"
          value={Boolean(s.gematriaUseKolel)}
          onChange={(v) => set('gematriaUseKolel', v)}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="תיקון קוראים">
        <DropdownTile
          title="וי״ו קטיעא"
          subtitle="בתיבת שלום; בגופני סת״ם, אשורית וכתר"
          value={String(s.tikkunVavKetia || 'auto')}
          options={VAV_KETIA_OPTIONS}
          onChange={(v) => set('tikkunVavKetia', v)}
        />
        <SegmentedTile
          icon={<BookOpenText size={20} />}
          title="פתיחה בהפעלה"
          options={[
            { value: 'parasha', label: 'פרשת השבוע' },
            { value: 'lastPosition', label: 'מיקום אחרון' },
          ]}
          value={String(s.tikkunStartupMode || 'parasha')}
          onChange={(v) => set('tikkunStartupMode', v as ReaderSettings['tikkunStartupMode'])}
        />
        <SegmentedTile
          icon={<ScrollText size={20} />}
          title="נוסח הפטרה"
          options={[
            { value: 'ashkenaz', label: 'אשכנז' },
            { value: 'sephard', label: 'ספרדי' },
          ]}
          value={String(s.tikkunNusach || 'ashkenaz')}
          onChange={(v) => set('tikkunNusach', v as ReaderSettings['tikkunNusach'])}
        />
        <SegmentedTile
          title="מנהג לקריאות חגים ומועדים"
          options={[
            { value: 'israel', label: 'ארץ ישראל' },
            { value: 'diaspora', label: 'חוץ לארץ' },
          ]}
          value={String(s.tikkunNusachLand || 'israel')}
          onChange={(v) => set('tikkunNusachLand', v as ReaderSettings['tikkunNusachLand'])}
        />
        <SwitchTile
          title="הסתרת שם השם"
          subtitle={s.tikkunHideDivineName ? 'י-ה-ו-ה יוצג כ-י-ק-ו-ק' : 'שם השם יוצג ככתבו'}
          value={Boolean(s.tikkunHideDivineName)}
          onChange={(v) => set('tikkunHideDivineName', v)}
        />
      </SettingsCard>
    </>
  );
}

function ShortcutsTab() {
  const { settings, updateSettings, toast } = useApp();
  const [editingShortcut, setEditingShortcut] = useState<'navigation' | 'commentary' | null>(null);
  const shortcuts = { ...DEFAULT_READER_PANE_SHORTCUTS, ...settings.readerPaneShortcuts };
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  const saveShortcut = (value: string) => {
    if (!editingShortcut) return;
    const otherShortcut = editingShortcut === 'navigation' ? shortcuts.commentary : shortcuts.navigation;
    if (isReaderPaneShortcutConflict(value, otherShortcut)) {
      toast('הקיצור כבר משויך לחלונית האחרת');
      return;
    }
    updateSettings({
      readerPaneShortcuts: { ...shortcuts, [editingShortcut]: value },
    });
    toast('קיצור המקשים נשמר');
    setEditingShortcut(null);
  };

  const editingLabel = editingShortcut === 'navigation'
    ? 'פתיחה וסגירה של חלונית הניווט'
    : 'פתיחה וסגירה של חלונית המפרשים';

  const SHORTCUTS = [
    { keys: 'Ctrl+L', label: 'פתיחת מסך הספרייה' },
    { keys: 'Ctrl+O', label: 'פתיחת מסך האיתור' },
    { keys: 'Ctrl+Q', label: 'פתיחת חיפוש חדש' },
    { keys: 'Ctrl+M', label: 'פתיחת מסך הכלים' },
    { keys: 'Ctrl+,', label: 'פתיחת ההגדרות' },
    { keys: 'Ctrl+Home', label: 'מעבר לתחילת הספר' },
    { keys: 'Ctrl+End', label: 'מעבר לסוף הספר' },
    { keys: 'Ctrl+F', label: 'חיפוש בתוך הספר' },
  ];
  return (
    <>
      <SettingsCard title="קיצורי מקשים">
        {SHORTCUTS.map((sc) => (
          <div key={sc.keys} className="flex items-center gap-3 px-4 py-3">
            <kbd className="min-w-[86px] shrink-0 rounded-lg border border-outline-variant bg-surface-2 px-2 py-1 text-center font-mono text-xs text-on-surface" dir="ltr">
              {sc.keys}
            </kbd>
            <span className="text-[14px] text-on-surface">{sc.label}</span>
          </div>
        ))}
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="קיצורי חלוניות הקורא">
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="text-[14px] text-on-surface">קיצור לפתיחה/סגירה של חלונית הניווט</div>
          </div>
          <kbd className="rounded-lg border border-outline-variant bg-surface-2 px-2 py-1 font-mono text-xs text-on-surface" dir="ltr">{formatReaderPaneShortcut(shortcuts.navigation, isMac)}</kbd>
          <ActionBtn onClick={() => setEditingShortcut('navigation')}>שנה</ActionBtn>
        </div>
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="text-[14px] text-on-surface">קיצור לפתיחה/סגירה של חלונית המפרשים</div>
          </div>
          <kbd className="rounded-lg border border-outline-variant bg-surface-2 px-2 py-1 font-mono text-xs text-on-surface" dir="ltr">{formatReaderPaneShortcut(shortcuts.commentary, isMac)}</kbd>
          <ActionBtn onClick={() => setEditingShortcut('commentary')}>שנה</ActionBtn>
        </div>
        <div className="px-4 py-2 text-xs leading-relaxed text-on-variant">
          הקיצורים פועלים כשהקורא הפעיל בפוקוס. במחשבי Mac מקש Ctrl שהוקלט מתורגם ל־⌘.
        </div>
      </SettingsCard>
      {editingShortcut && (
        <ReaderPaneShortcutEditor
          actionLabel={editingLabel}
          currentValue={shortcuts[editingShortcut]}
          defaultValue={DEFAULT_READER_PANE_SHORTCUTS[editingShortcut]}
          otherShortcut={editingShortcut === 'navigation' ? shortcuts.commentary : shortcuts.navigation}
          onSave={saveShortcut}
          onClose={() => setEditingShortcut(null)}
        />
      )}
    </>
  );
}

function SystemTab({ s, set, version, bookCount, library }: {
  s: ReaderSettings; set: <K extends keyof ReaderSettings>(k: K, v: ReaderSettings[K]) => void;
  version: string; bookCount: number | null; library: unknown;
}) {
  const resetSettings = () => {
    if (!window.confirm('איפוס הגדרות?\nכל ההגדרות האישיות שלך ימחקו.\nפעולה זו אינה הפיכה!')) return;
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key?.startsWith('otz_')) localStorage.removeItem(key);
      }
      sessionStorage.clear();
    } catch { /* ignore */ }
    window.location.reload();
  };
  return (
    <>
      <SettingsCard title="מערכת אוצריא">
        <TextTile
          icon={<Info size={20} />}
          title="גרסת תוכנה"
          subtitle={version}
        />
        <TextTile
          icon={<Library size={20} />}
          title={bookCount === null ? 'גרסת ספרייה' : 'גרסת ספרייה'}
          subtitle={bookCount === null ? 'טוען...' : `${bookCount.toLocaleString('he-IL')} ספרים`}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="גימטריה">
        <DropdownTile
          icon={<Calculator size={20} />}
          title="שיטת חישוב הגימטריה"
          value={String(s.gematriaMethod || 'standard')}
          options={[
            { value: 'standard', label: 'רגיל' },
            { value: 'small', label: 'גימטריה קטנה' },
            { value: 'atbash', label: 'אתבש׳' },
            { value: 'albam', label: 'אלבם' },
          ]}
          onChange={(v) => set('gematriaMethod', v as ReaderSettings['gematriaMethod'])}
        />
        <SwitchTile
          title="כולל סופיות"
          subtitle="חישוב ערך האותיות הסופיות כמו הרגילות"
          value={Boolean(s.gematriaIncludeSofiyot)}
          onChange={(v) => set('gematriaIncludeSofiyot', v)}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="גיבוי ושחזור">
        <SwitchTile
          icon={<DatabaseBackup size={20} />}
          title="גיבוי מתגלגל"
          subtitle="שמירת גיבוי אוטומטי של הסימניות, ההיסטוריה וההערות"
          value={s.rollingBackupsEnabled !== false}
          onChange={(v) => set('rollingBackupsEnabled', v)}
        />
      </SettingsCard>
      {CARD_GAP}
      <SettingsCard title="איפוס">
        <TextTile
          icon={<RotateCcw size={20} />}
          title="איפוס הגדרות"
          subtitle="מחיקת כל ההגדרות וחזרה למצב ההתחלתי"
          action={
            <ActionBtn onClick={resetSettings}>
              <RotateCcw size={15} /> אפס הגדרות
            </ActionBtn>
          }
        />
      </SettingsCard>
      {Boolean(library) && CARD_GAP}
    </>
  );
}

function AboutTab({ version, bookCount }: { version: string; bookCount: number | null }) {
  return (
    <>
      <SettingsCard title="אודות">
        <div className="px-4 py-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-primary text-3xl font-black text-on-primary">מ</div>
            <div>
              <div className="text-xl font-bold text-on-surface">מיים חיים</div>
              <div className="text-sm text-on-variant">מאגר ספרים תורני מקוון – מבוסס על אוצריא</div>
            </div>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-on-surface">
            האתר מבוסס על תוכנת <b>אוצריא</b> – תוכנה חופשית ופתוחה שמטרתה להנגיש את הספרייה היהודית לכולם בממשק מודרני ונוח. התוכנה חינמית ותישאר חינמית לעד.
          </p>
          <p className="mt-2 text-sm text-on-variant">
            {bookCount !== null && <>בספרייה זו {bookCount.toLocaleString('he-IL')} ספרים. </>}
            גרסה {version}.
          </p>
          <a href="https://github.com/otzaria/otzaria" target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm text-primary underline">
            github.com/otzaria/otzaria
          </a>
        </div>
      </SettingsCard>
    </>
  );
}

// ═══════════════════════════ המסך ═══════════════════════════

export default function SettingsScreen() {
  const { settings: s, updateSettings, reloadLibrary, library } = useApp();
  const [selected, setSelected] = useState<TabKey>('design');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const contentRef = useRef<HTMLDivElement>(null);
  const lang = s.interfaceLanguage === 'en' ? 'en' : 'he';

  const set = <K extends keyof ReaderSettings>(k: K, v: ReaderSettings[K]) => {
    // Apply a chosen color in the same user interaction, instead of waiting
    // for the provider effect; this keeps the entire palette in sync with the picker.
    if (k === 'seedColor' && typeof v === 'string') {
      applyTheme(s.theme, v, Number(s.uiBrightness) || 0);
    }
    updateSettings({ [k]: v } as Partial<ReaderSettings>);
  };

  const serverUrl = typeof window !== 'undefined' ? window.location.host : '';
  const bookCount = library ? library.books.length : null;
  const version = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_APP_VERSION || '1.0.0';

  // מעקב אחר צבע המערכת כשבחר "מערכת"
  useEffect(() => {
    if (!s.followSystemTheme) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => updateSettings({ theme: mq.matches ? 'dark' : 'light' });
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [s.followSystemTheme, updateSettings]);

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [selected]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    const nq = q.toLowerCase();
    return SEARCH_INDEX.filter((e) => e.title.includes(q) || e.subtitle.includes(q) || e.keywords.toLowerCase().includes(nq));
  }, [searchQuery]);

  const tabContent = (key: TabKey) => {
    switch (key) {
      case 'design': return <DesignTab s={s} set={set} />;
      case 'text': return <TextTab s={s} set={set} />;
      case 'library': return <LibraryTab s={s} set={set} reloadLibrary={reloadLibrary} serverUrl={serverUrl} bookCount={bookCount} />;
      case 'tools': return <ToolsTab s={s} set={set} />;
      case 'shortcuts': return <ShortcutsTab />;
      case 'system': return <SystemTab s={s} set={set} version={version} bookCount={bookCount} library={library} />;
      case 'about': return <AboutTab version={version} bookCount={bookCount} />;
    }
  };

  const tabLabel = (key: TabKey) => TABS.find((t) => t.key === key)?.label || '';
  const activeLabel = searchQuery.trim() ? 'תוצאות חיפוש' : tabLabel(selected);

  const SidebarNav = (
    <button
      type="button"
      onClick={() => { setSelected(selected); setSearchQuery(''); }}
      className={`flex w-full items-center gap-2.5 rounded-lg px-[14px] py-2.5 text-start text-[14px] transition-colors ${
        false ? 'bg-sec-container font-bold text-on-sec-container' : 'text-on-variant hover:bg-hover'
      }`}
    />
  );
  void SidebarNav;

  // ── מובייל ──
  if (window.innerWidth < 768) {
    if (!mobileMenuOpen) {
      return (
        <div className="flex h-full min-h-0 flex-col bg-panel">
          <div className="flex shrink-0 items-center gap-2 bg-panel px-4 py-3">
            <button type="button" onClick={() => setMobileMenuOpen(true)} className="rounded-lg p-2 text-on-variant hover:bg-hover" aria-label="חזור">
              <X size={20} className="rotate-180" />
            </button>
            <h1 className="text-[18px] font-bold text-on-surface">{activeLabel}</h1>
          </div>
          <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto p-3">
            <div className="mx-auto flex flex-col gap-6" style={{ maxWidth: CONTENT_MAX_WIDTH }}>
              {searchQuery.trim() ? (
                searchResults.length ? searchResults.map((r) => (
                  <button key={r.title} type="button" onClick={() => { setSelected(r.tab); setSearchQuery(''); }} className="rounded-lg px-3 py-2 text-start hover:bg-hover">
                    <div className="text-[14px] text-on-surface">{r.title}</div>
                    <div className="text-xs text-on-variant">{r.subtitle}</div>
                  </button>
                )) : <div className="p-6 text-center text-sm text-on-variant">לא נמצאו הגדרות עבור "{searchQuery}"</div>
              ) : tabContent(selected)}
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="h-full overflow-y-auto bg-panel">
        <div className="mx-auto max-w-3xl px-4 py-6">
          <h1 className="mb-5 text-2xl font-bold text-on-surface">הגדרות</h1>
          {MOBILE_GROUPS.map((group) => (
            <div key={group.label} className="mb-5">
              <div className="mb-1.5 text-[13px] font-bold text-on-variant">{group.label}</div>
              <div className="overflow-hidden rounded-lg border border-outline-variant bg-card">
                {group.keys.map((key) => {
                  const tab = TABS.find((t) => t.key === key)!;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => { setSelected(key); setMobileMenuOpen(false); setSearchQuery(''); }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-start text-[14px] text-on-surface last:border-b-0 hover:bg-hover"
                    >
                      <span className="text-on-variant">{tab.icon}</span>
                      <span className="flex-1">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="mt-6">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-on-variant" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="חיפוש בהגדרות"
                className="h-11 w-full rounded-lg border border-outline-variant bg-surface ps-10 pe-4 text-sm outline-none focus:border-primary"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── דסקטופ ──
  return (
    <div className="flex h-full min-h-0" dir="rtl">
      {/* Sidebar — 210, ריפוד 10/28, כותרת headlineSmall bold, SidebarNavItem */}
      <aside
        className="flex w-[210px] shrink-0 flex-col overflow-y-auto bg-panel"
        style={{ padding: '28px 10px' }}
      >
        <h1 className="mb-5 px-3 text-[22px] font-bold leading-tight text-on-surface">הגדרות</h1>
        <div className="flex flex-col gap-0.5">
          {TABS.map((tab) => {
            const sel = !searchQuery.trim() && selected === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => { setSelected(tab.key); setSearchQuery(''); }}
                aria-current={sel ? 'page' : undefined}
                className={`flex items-center gap-2.5 rounded-lg px-[14px] py-2.5 text-start text-[14px] transition-colors ${
                  sel
                    ? 'bg-sec-container font-bold text-on-sec-container'
                    : 'text-on-variant hover:bg-hover'
                }`}
              >
                <span className={sel ? 'text-on-sec-container' : 'text-on-variant'}>{tab.icon}</span>
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* אזור תוכן — כותרת headlineMedium bold + שדה חיפוש 260, תוכן עד 860 */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-panel">
        <div className="mx-auto flex w-full shrink-0 items-center gap-3 px-4 pb-1 pt-7" style={{ maxWidth: CONTENT_MAX_WIDTH }}>
          <h2 className="flex-1 text-[28px] font-bold leading-tight text-on-surface">{activeLabel}</h2>
          <div className="relative ms-auto w-full max-w-[260px]">
            <Search size={15} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-on-variant" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="חיפוש בהגדרות"
              className="h-9 w-full rounded-lg border-none bg-[var(--c-hover)] ps-9 pe-8 text-[13px] text-on-surface outline-none placeholder:text-on-variant focus:bg-primary/10"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="נקה" className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-on-variant hover:bg-hover">
                <X size={14} />
              </button>
            )}
          </div>
        </div>
        <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex flex-col gap-6 px-4 pb-6" style={{ maxWidth: CONTENT_MAX_WIDTH }}>
            {searchQuery.trim() ? (
              searchResults.length ? (
                <SettingsCard title="תוצאות חיפוש">
                  {searchResults.map((r) => (
                    <button
                      key={r.title + r.tab}
                      type="button"
                      onClick={() => { setSelected(r.tab); setSearchQuery(''); }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-hover"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] text-on-surface">{r.title}</span>
                        <span className="block text-xs text-on-variant">{r.subtitle} — {tabLabel(r.tab)}</span>
                      </span>
                    </button>
                  ))}
                </SettingsCard>
              ) : (
                <div className="p-8 text-center text-sm text-on-variant">לא נמצאו הגדרות עבור "{searchQuery}"</div>
              )
            ) : (
              tabContent(selected)
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
