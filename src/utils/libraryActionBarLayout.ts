export interface LibraryNavigationActionIdentity {
  id: string;
}

export interface LibraryNavigationActionPartition<T extends LibraryNavigationActionIdentity> {
  visible: T[];
  overflow: T[];
}

export function getMaxVisibleLibraryActions(width: number): number {
  if (!Number.isFinite(width) || width < 0) return 4;
  if (width < 400) return 2;
  if (width < 600) return 3;
  if (width < 800) return 4;
  return 6;
}

/** Preserves source action order while moving only the tail into the overflow menu. */
export function partitionLibraryNavigationActions<T extends LibraryNavigationActionIdentity>(
  actions: readonly T[],
  maxVisible: number,
): LibraryNavigationActionPartition<T> {
  const count = Number.isFinite(maxVisible) ? Math.max(0, Math.floor(maxVisible)) : actions.length;
  return {
    visible: actions.slice(0, count),
    overflow: actions.slice(count),
  };
}
