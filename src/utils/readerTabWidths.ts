export interface ReadingTabWidths {
  selected: number;
  unselected: number;
}

/** Match Otzaria's title-bar rule: tabs share the available width up to 140px.
 * When the strip is crowded, only the active tab keeps a 60px target; the
 * remaining tabs divide the rest instead of forcing a horizontal overflow. */
export function computeReadingTabWidths(
  availableWidth: number,
  count: number,
  selectedIndex: number,
): number[] {
  const available = Number.isFinite(availableWidth) ? Math.max(0, availableWidth) : 0;
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (safeCount === 0) return [];

  const ideal = available / safeCount;
  const uniform = Math.min(ideal, 140);
  if (safeCount === 1 || uniform >= 60) {
    return Array.from({ length: safeCount }, () => uniform);
  }

  const activeIndex = selectedIndex >= 0 && selectedIndex < safeCount ? selectedIndex : 0;
  const selected = Math.min(60, available / 2);
  const unselected = Math.max(0, (available - selected) / (safeCount - 1));

  return Array.from({ length: safeCount }, (_, index) =>
    index === activeIndex ? selected : unselected,
  );
}
