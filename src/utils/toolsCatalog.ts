// ── קטלוג הכלים המובנים — שחזור kBuiltInToolsCatalog ──
//
// מקור סמכותי יחיד למזהה, תווית, סדר ואייקונים. מסך ההגדרות ומשגר הכלים
// צורכים אותו ישירות; סדר התצוגה נקבע לפי `order`.
import {
  CalendarDays,
  Bookmark,
  StickyNote,
  Ruler,
  ScrollText,
  Calculator,
  Languages,
  Type,
  User,
} from 'lucide-react';

export interface BuiltInToolMeta {
  toolId: string;
  label: string;
  order: number;
  icon: typeof CalendarDays;
}

/** קטלוג הכלים המובנים — בסדר ההצהרה של המקור */
export const kBuiltInToolsCatalog: BuiltInToolMeta[] = [
  { toolId: 'builtin.calendar', label: 'לוח שנה', order: 10, icon: CalendarDays },
  { toolId: 'builtin.shamor_zachor', label: 'שמור וזכור', order: 20, icon: Bookmark },
  { toolId: 'builtin.notes', label: 'הערות אישיות', order: 25, icon: StickyNote },
  { toolId: 'builtin.measurements', label: 'מדות ושיעורים', order: 30, icon: Ruler },
  { toolId: 'builtin.tikkun_korim', label: 'תיקון קוראים', order: 40, icon: ScrollText },
  { toolId: 'builtin.gematria', label: 'גימטריה', order: 50, icon: Calculator },
  { toolId: 'builtin.aramaic_dictionary', label: 'מילון ארמי-עברי', order: 60, icon: Languages },
  { toolId: 'builtin.acronyms_dictionary', label: 'ראשי תיבות', order: 70, icon: Type },
  { toolId: 'builtin.biographies', label: 'ביוגרפיות', order: 80, icon: User },
];

const byId = new Map(kBuiltInToolsCatalog.map((t) => [t.toolId, t]));

/** הקטלוג לפי סדר התצוגה (order) — הבסיס לכל סידור */
export function orderedBuiltInTools(customOrder?: string[]): BuiltInToolMeta[] {
  const base = [...kBuiltInToolsCatalog].sort((a, b) => a.order - b.order);
  if (!customOrder?.length) return base;
  const map = new Map(base.map((t) => [t.toolId, t]));
  const ordered: BuiltInToolMeta[] = [];
  const seen = new Set<string>();
  for (const id of customOrder) {
    const meta = map.get(id);
    if (meta && seen.add(id)) ordered.push(meta);
  }
  for (const meta of base) if (!seen.has(meta.toolId)) ordered.push(meta);
  return ordered;
}

export function toolLabelById(toolId: string): string | undefined {
  return byId.get(toolId)?.label;
}

export function toolMetaById(toolId: string): BuiltInToolMeta | undefined {
  return byId.get(toolId);
}

/** הכלים שיש להם מימוש פעיל באתר; השאר יוצגו אך יודיעו שאינם זמינים עדיין */
export const AVAILABLE_TOOL_IDS = new Set([
  'builtin.calendar',
  'builtin.shamor_zachor',
  'builtin.notes',
  'builtin.measurements',
  'builtin.tikkun_korim',
  'builtin.gematria',
  'builtin.aramaic_dictionary',
  'builtin.acronyms_dictionary',
  'builtin.biographies',
]);
