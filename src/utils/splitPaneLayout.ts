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
