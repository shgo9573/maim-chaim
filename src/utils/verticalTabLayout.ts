export const DEFAULT_VERTICAL_TAB_WIDTH = 220;
export const MIN_VERTICAL_TAB_WIDTH = 180;
export const MAX_VERTICAL_TAB_WIDTH = 360;
export const COLLAPSED_VERTICAL_TAB_WIDTH = 48;

export interface VerticalTabPanelLayout {
  width: number;
  reservedWidth: number;
  visibleWidth: number;
  isFloating: boolean;
}

export function clampVerticalTabWidth(
  width: number,
  min = MIN_VERTICAL_TAB_WIDTH,
  max = MAX_VERTICAL_TAB_WIDTH,
): number {
  if (!Number.isFinite(width)) return DEFAULT_VERTICAL_TAB_WIDTH;
  const safeMin = Number.isFinite(min) ? Math.max(1, min) : MIN_VERTICAL_TAB_WIDTH;
  const safeMax = Number.isFinite(max) ? Math.max(safeMin, max) : MAX_VERTICAL_TAB_WIDTH;
  return Math.min(safeMax, Math.max(safeMin, width));
}

export function resolveVerticalTabPanelLayout(
  width: number,
  collapsed: boolean,
  hovered: boolean,
): VerticalTabPanelLayout {
  const safeWidth = clampVerticalTabWidth(width);
  const reservedWidth = collapsed ? COLLAPSED_VERTICAL_TAB_WIDTH : safeWidth;
  const isFloating = collapsed && hovered;
  return {
    width: safeWidth,
    reservedWidth,
    visibleWidth: isFloating ? safeWidth : reservedWidth,
    isFloating,
  };
}

export function getVerticalTabDropPositionAt(
  clientY: number,
  top: number,
  height: number,
): 'before' | 'after' {
  if (!Number.isFinite(clientY) || !Number.isFinite(top) || !Number.isFinite(height) || height <= 0) {
    return 'after';
  }
  return clientY < top + height / 2 ? 'before' : 'after';
}
