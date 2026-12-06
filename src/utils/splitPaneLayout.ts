export type SplitAxis = 'horizontal' | 'vertical';
export type SplitDirection = 'rtl' | 'ltr';

export const DEFAULT_SPLIT_RATIO = 0.5;
export const MIN_SPLIT_RATIO = 0.2;
export const MAX_SPLIT_RATIO = 0.8;

export function clampSplitRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return DEFAULT_SPLIT_RATIO;
  return Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, ratio));
}

export function getSplitRatioAfterDrag(
  startRatio: number,
  delta: number,
  extent: number,
  axis: SplitAxis,
  direction: SplitDirection,
): number {
  if (!Number.isFinite(delta) || !Number.isFinite(extent) || extent <= 0) {
    return clampSplitRatio(startRatio);
  }
  const logicalDelta = axis === 'vertical'
    ? delta
    : direction === 'rtl' ? -delta : delta;
  return clampSplitRatio(startRatio + logicalDelta / extent);
}


export function getSplitDropOrderAt(
  sourceId: string,
  targetId: string,
  coordinate: number,
  start: number,
  extent: number,
  direction: SplitDirection,
  axis: SplitAxis = 'horizontal',
): { firstId: string; secondId: string } | null {
  if (
    !sourceId ||
    !targetId ||
    sourceId === targetId ||
    !Number.isFinite(coordinate) ||
    !Number.isFinite(start) ||
    !Number.isFinite(extent) ||
    extent <= 0
  ) {
    return null;
  }
  const beforeMidpoint = coordinate < start + extent / 2;
  const sourceIsFirst = axis === 'vertical'
    ? beforeMidpoint
    : direction === 'rtl' ? !beforeMidpoint : beforeMidpoint;
  return sourceIsFirst
    ? { firstId: sourceId, secondId: targetId }
    : { firstId: targetId, secondId: sourceId };
}

/** Swaps the two visible panes while preserving each pane's allocated space. */
export function swapSplitPaneOrder<T extends { firstId: string; secondId: string; ratio: number }>(
  split: T,
): T {
  return {
    ...split,
    firstId: split.secondId,
    secondId: split.firstId,
    ratio: clampSplitRatio(1 - split.ratio),
  };
}
