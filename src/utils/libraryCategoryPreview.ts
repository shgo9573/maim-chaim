// ערכים מדויקים מהמקור (Otzaria/otzaria:dev, לקריאה בלבד):
// - getLibraryCategoryParentPath ⇔ categoryParentPath (lib/library/view/library_browser.dart):
//   הנתיב מחובר ב־', ' בדיוק כמו במקור ('תנך, ראשונים').
// - formatLibraryCategoryCounts ⇔ categoryContentCountsText
//   (lib/library/view/category_preview_panel.dart): 'תיקייה אחת' / 'n תיקיות' /
//   'ספר אחד' / 'n ספרים', מופרדים ב־' · '.
// - pickFirstPreviewBook ⇔ בחירת הספר הראשון מתוצאות החיפוש
//   (lib/library/bloc/library_bloc.dart, SearchBooks ו־SelectTopics):
//   העדפה לספר טקסט על פני PDF, ואחרת הראשון ברשימה.

export function getLibraryCategoryParentPath(path: string): string {
  return path.split('/').filter(Boolean).slice(0, -1).join(', ');
}

export function formatLibraryCategoryCounts(subCategories: number, books: number): string | null {
  const parts = [
    ...(subCategories === 1 ? ['תיקייה אחת'] : subCategories > 1 ? [`${subCategories} תיקיות`] : []),
    ...(books === 1 ? ['ספר אחד'] : books > 1 ? [`${books} ספרים`] : []),
  ];
  return parts.length > 0 ? parts.join(' · ') : null;
}

export interface PreviewBookCandidate {
  fileType?: string;
}

/** בוחר את הספר הראשון לתצוגה מקדימה: ספר טקסט לפני PDF, כמו במקור. */
export function pickFirstPreviewBook<T extends PreviewBookCandidate>(books: readonly T[]): T | null {
  return books.find((b) => b.fileType !== 'pdf') ?? books[0] ?? null;
}
