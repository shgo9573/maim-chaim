export function getLibraryCategoryParentPath(path: string): string {
  return path.split('/').filter(Boolean).slice(0, -1).join(' / ');
}

export function formatLibraryCategoryCounts(subCategories: number, books: number): string | null {
  const parts = [
    ...(subCategories === 1 ? ['תיקייה אחת'] : subCategories > 1 ? [`${subCategories} תיקיות`] : []),
    ...(books === 1 ? ['ספר אחד'] : books > 1 ? [`${books} ספרים`] : []),
  ];
  return parts.length > 0 ? parts.join(' · ') : null;
}
