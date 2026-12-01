export type ReaderSidebarMode = 'push' | 'overlay';

export interface ReaderSidebarLayout {
  mode: ReaderSidebarMode;
  paneWidth: number;
  occupiedWidth: number;
  overlayWidth: number;
}

export function resolveReaderSidebarLayout(
  availableWidth: number,
  requestedWidthPercent: number,
): ReaderSidebarLayout {
  const width = Number.isFinite(availableWidth) ? Math.max(0, availableWidth) : 0;
  const percent = Number.isFinite(requestedWidthPercent)
    ? Math.min(60, Math.max(0, requestedWidthPercent))
    : 16;
  const paneWidth = Math.min(600, Math.max(200, width * percent / 100));
  const occupiedWidth = paneWidth + 22;
  const mode = width >= occupiedWidth + 520 ? 'push' : 'overlay';

  return {
    mode,
    paneWidth,
    occupiedWidth,
    overlayWidth: Math.min(paneWidth, Math.max(0, width - 20)),
  };
}
