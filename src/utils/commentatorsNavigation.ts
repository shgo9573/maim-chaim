import type { TocEntry } from '../types';

export interface CommentatorsTocRow extends TocEntry {
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
}

export interface CommentatorsNavigation {
  activeEntry?: TocEntry;
  currentMajor?: TocEntry;
  previousMajor?: number;
  nextMajor?: number;
}

function levelOf(entry: TocEntry): number {
  return Number.isFinite(entry.level) ? Math.max(0, Math.floor(entry.level ?? 0)) : 0;
}

export function resolveCommentatorsNavigation(
  entries: readonly TocEntry[],
  line: number,
): CommentatorsNavigation {
  const ordered = [...entries].sort((a, b) => a.index - b.index);
  if (ordered.length === 0) return {};

  const minimumLevel = Math.min(...ordered.map(levelOf));
  const majorEntries = ordered.filter((entry) => levelOf(entry) === minimumLevel);
  const activeEntry = [...ordered].reverse().find((entry) => entry.index <= line);
  const currentMajor = [...majorEntries].reverse().find((entry) => entry.index <= line);
  const previousMajor = currentMajor
    ? [...majorEntries].reverse().find((entry) => entry.index < currentMajor.index)?.index
    : undefined;
  const nextMajor = majorEntries.find((entry) => entry.index > (currentMajor?.index ?? line))?.index;

  return { activeEntry, currentMajor, previousMajor, nextMajor };
}

/**
 * Flattens the source TOC into visible rows while retaining its hierarchy.
 * A search reveals matching rows and their ancestors even inside collapsed groups.
 */
export function buildCommentatorsTocRows(
  entries: readonly TocEntry[],
  query: string,
  collapsedIndexes: ReadonlySet<number> = new Set<number>(),
): CommentatorsTocRow[] {
  const ordered = [...entries].sort((a, b) => a.index - b.index);
  if (ordered.length === 0) return [];

  const minimumLevel = Math.min(...ordered.map(levelOf));
  const parents = new Map<number, number | undefined>();
  const children = new Set<number>();
  const depths = new Map<number, number>();
  const stack: TocEntry[] = [];

  for (const entry of ordered) {
    const depth = Math.max(0, levelOf(entry) - minimumLevel);
    stack.length = depth;
    const parent = depth > 0 ? stack[depth - 1] : undefined;
    parents.set(entry.index, parent?.index);
    if (parent) children.add(parent.index);
    depths.set(entry.index, depth);
    stack[depth] = entry;
  }

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const included = new Set<number>();
  if (normalizedQuery) {
    for (const entry of ordered) {
      if (!entry.title.toLocaleLowerCase().includes(normalizedQuery)) continue;
      let current: number | undefined = entry.index;
      while (current !== undefined && !included.has(current)) {
        included.add(current);
        current = parents.get(current);
      }
    }
  }

  return ordered.flatMap((entry) => {
    if (normalizedQuery && !included.has(entry.index)) return [];

    if (!normalizedQuery) {
      let parent = parents.get(entry.index);
      while (parent !== undefined) {
        if (collapsedIndexes.has(parent)) return [];
        parent = parents.get(parent);
      }
    }

    return [{
      ...entry,
      depth: depths.get(entry.index) ?? 0,
      hasChildren: children.has(entry.index),
      expanded: normalizedQuery.length > 0 || !collapsedIndexes.has(entry.index),
    }];
  });
}
