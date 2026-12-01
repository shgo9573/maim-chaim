export function getVerticalTabKeyboardTargetIndex(
  tabCount: number,
  currentIndex: number,
  key: string,
): number | null {
  if (!Number.isFinite(tabCount) || tabCount <= 0) return null;
  const count = Math.floor(tabCount);
  const current = Number.isFinite(currentIndex) ? Math.trunc(currentIndex) : -1;

  switch (key) {
    case 'ArrowDown':
      return Math.min(current + 1, count - 1);
    case 'ArrowUp':
      return Math.max(current - 1, 0);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
