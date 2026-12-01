export type LibraryHistoryGestureDirection = 'back' | 'forward';

export const LIBRARY_HISTORY_SWIPE_DISTANCE = 80;
export const LIBRARY_HISTORY_SWIPE_AXIS_RATIO = 2;

/** Matches the desktop library gesture: horizontal travel of at least 80px and twice the vertical travel. */
export function resolveLibraryHistorySwipe(
  deltaX: number,
  deltaY: number,
): LibraryHistoryGestureDirection | null {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) return null;
  const horizontal = Math.abs(deltaX);
  const vertical = Math.abs(deltaY);
  if (
    horizontal < LIBRARY_HISTORY_SWIPE_DISTANCE ||
    horizontal < vertical * LIBRARY_HISTORY_SWIPE_AXIS_RATIO
  ) {
    return null;
  }
  return deltaX < 0 ? 'forward' : 'back';
}
