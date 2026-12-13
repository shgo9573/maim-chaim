import { useEffect } from 'react';
import { FileText, Folder, BookOpen, FolderTree, Library, X } from './fluentIcons';

// ─── אודות הקטגוריה ────────────────────────────────────────────────────────────
// מקור: lib/library/view/category_details_dialog.dart (showCategoryDetailsDialog)
// + lib/widgets/dialogs/details_info_section.dart.
// מבנה: דיאלוג ברוחב 450, כותרת 'אודות הקטגוריה', כפתור בודד 'סגור',
// סעיפי פרטים: שתי עמודות ביחס 4:6, מרווח ביניהן 16, ריפוד אנכי 12 לסעיף,
// תווית בגופן 14 בצבע onSurfaceVariant עם אייקון 16, ערך בגופן 14 w600 בצבע
// onSurface. התווית מוצגת בלי נקודתיים (DetailsInfoSection מסיר אותן).
// סעיפי המקור: שם הקטגוריה, תיאור קצר, תיאור מורחב.
// הערה: האתר אינו מחזיר עדיין תיאורי קטגוריה — 'תיאור קצר' ו'תיאור מורחב'
// יוצגו אוטומטית כשהנתונים יהיו זמינים. כסעיפים נוספים מוצגים נתוני הצומת
// הזמינים באתר (נתיב, תיקיות משנה, ספרים) — תוספת מקומית מתועדת
// ב-newbottons.md.

export interface CategoryInfo {
  name: string;
  shortDescription?: string;
  description?: string;
  /** נתיב הקטגוריה בעץ (ריק = תיקייה ראשית) — נתון אתר */
  path?: string;
  /** מספר תיקיות המשנה — נתון אתר */
  subCategoryCount?: number;
  /** מספר הספרים ישירות בתיקייה — נתון אתר */
  bookCount?: number;
}

export default function CategoryInfoDialog({
  category,
  onClose,
}: {
  category: CategoryInfo | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!category) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [category, onClose]);

  if (!category) return null;

  const sections: { label: string; value: string; icon: React.ReactNode }[] = [
    { label: 'שם הקטגוריה', value: category.name, icon: <Folder size={16} /> },
    ...(category.shortDescription?.trim() ? [{ label: 'תיאור קצר', value: category.shortDescription.trim(), icon: <BookOpen size={16} /> }] : []),
    ...(category.description?.trim() ? [{ label: 'תיאור מורחב', value: category.description.trim(), icon: <FileText size={16} /> }] : []),
    // סעיפי נתוני אתר (אין להם מקבילה במקור — הקטלוג באתר מספק אותם)
    { label: 'נתיב', value: category.path?.trim() ? category.path : 'תיקייה ראשית', icon: <FolderTree size={16} /> },
    ...(category.subCategoryCount !== undefined ? [{ label: 'תיקיות משנה', value: String(category.subCategoryCount), icon: <Folder size={16} /> }] : []),
    ...(category.bookCount !== undefined ? [{ label: 'ספרים', value: String(category.bookCount), icon: <Library size={16} /> }] : []),
  ];

  return (
    <div className="dialog-backdrop fixed inset-0 z-[12000] flex items-center justify-center bg-black/13 p-3 sm:p-5" role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="category-info-title" dir="rtl"
        className="dialog-card flex max-h-[85dvh] w-full max-w-[450px] flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface text-on-surface shadow-2xl">
        <header className="flex shrink-0 items-start gap-3 border-b border-outline-variant px-4 py-3.5 sm:px-5">
          <div className="mt-0.5 rounded-lg bg-primary-container p-2 text-on-primary-container"><Folder size={21} /></div>
          <div className="min-w-0 flex-1">
            <h2 id="category-info-title" className="text-base font-semibold">אודות הקטגוריה</h2>
            <p className="mt-1 break-words text-sm text-on-variant">{category.name}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="סגור אודות הקטגוריה" className="rounded-lg p-2 text-on-variant hover:bg-surface-3"><X size={19} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {sections.map((section) => (
            // מקור DetailsInfoSection: תווית 4 : ערך 6, מרווח 16, ריפוד אנכי 12
            <div key={section.label} className="grid grid-cols-[4fr_6fr] gap-x-4 py-[12px] text-[14px]">
              <div className="flex min-w-0 items-center gap-2 text-on-variant">
                {section.icon}
                <span className="truncate">{section.label}</span>
              </div>
              <div className="min-w-0 whitespace-pre-wrap break-words font-semibold text-on-surface">{section.value}</div>
            </div>
          ))}
          {!category.shortDescription?.trim() && !category.description?.trim() && (
            <p className="mt-2 text-xs leading-5 text-on-variant">הקטלוג הזמין באתר אינו מספק תיאור מילולי לקטגוריה זו; מוצגים כאן הפרטים הקיימים בלבד.</p>
          )}
        </div>
        <footer className="flex shrink-0 justify-end border-t border-outline-variant px-4 py-3">
          <button type="button" onClick={onClose} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90">סגור</button>
        </footer>
      </section>
    </div>
  );
}
