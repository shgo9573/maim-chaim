export interface LibraryNavigationHistory {
  back: string[];
  forward: string[];
  current: string | null;
  maxDepth: number;
}

export type LibraryHistoryDirection = 'back' | 'forward';

export interface LibraryHistoryTravelResult {
  history: LibraryNavigationHistory;
  path: string | null;
}

export function createLibraryNavigationHistory(
  initialPath: string | null = '',
  maxDepth = 50,
): LibraryNavigationHistory {
  const safeMaxDepth = Number.isFinite(maxDepth) ? Math.max(1, Math.floor(maxDepth)) : 50;
  return { back: [], forward: [], current: initialPath, maxDepth: safeMaxDepth };
}

function pushPath(stack: string[], path: string, maxDepth: number): string[] {
  if (stack.at(-1) === path) return stack;
  const next = [...stack, path];
  if (next.length > maxDepth) next.splice(0, next.length - maxDepth);
  return next;
}

/** A new folder visit clears the forward route, like browser history. */
export function visitLibraryPath(
  history: LibraryNavigationHistory,
  path: string,
): LibraryNavigationHistory {
  if (history.current === path) return history;
  if (history.current === null) return { ...history, current: path };
  return {
    ...history,
    current: path,
    back: pushPath(history.back, history.current, history.maxDepth),
    forward: [],
  };
}

/** Travels to the most recent still-available path in the requested direction. */
export function travelLibraryPath(
  history: LibraryNavigationHistory,
  direction: LibraryHistoryDirection,
  isAvailable: (path: string) => boolean = () => true,
): LibraryHistoryTravelResult {
  const from = [...history[direction]];
  const toDirection: LibraryHistoryDirection = direction === 'back' ? 'forward' : 'back';
  const to = [...history[toDirection]];

  while (from.length > 0) {
    const target = from.pop()!;
    if (target === history.current || !isAvailable(target)) continue;
    const nextTo = history.current === null ? to : pushPath(to, history.current, history.maxDepth);
    const nextHistory: LibraryNavigationHistory = {
      ...history,
      current: target,
      [direction]: from,
      [toDirection]: nextTo,
    };
    return { history: nextHistory, path: target };
  }

  return {
    history: { ...history, [direction]: from },
    path: null,
  };
}
