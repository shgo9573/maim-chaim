export type ReadingTabNavigationKey = 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End';

export function getNextReadingTabId(
  tabs: Array<{ id: string }>,
  currentId: string,
  key: ReadingTabNavigationKey,
  language: 'he' | 'en',
): string | null {
  if (tabs.length === 0) return null;
  if (key === 'Home') return tabs[0].id;
  if (key === 'End') return tabs[tabs.length - 1].id;

  const currentIndex = tabs.findIndex((tab) => tab.id === currentId);
  const index = currentIndex < 0 ? 0 : currentIndex;
  const forward = language === 'en' ? key === 'ArrowRight' : key === 'ArrowLeft';
  const nextIndex = (index + (forward ? 1 : -1) + tabs.length) % tabs.length;
  return tabs[nextIndex].id;
}
