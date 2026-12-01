export interface ReaderNavLayout {
  arrowsInBar: boolean;
  compactButtons: boolean;
  navButtonsWidth: number;
  titleWidth: number;
}

export function resolveReaderNavLayout(
  centerWidth: number,
  compact: boolean,
  touch = false,
): ReaderNavLayout {
  const available = Number.isFinite(centerWidth) ? Math.max(0, centerWidth) : 0;
  const compactButtons = compact || available < 240;
  const buttonWidth = Math.max(compactButtons ? 36 : 40, touch ? 48 : 0) + 4;
  const navButtonsWidth = buttonWidth * 4 + 8;
  const arrowsInBar = available >= navButtonsWidth;

  return {
    arrowsInBar,
    compactButtons,
    navButtonsWidth,
    titleWidth: Math.min(340, Math.max(0, available - (arrowsInBar ? navButtonsWidth : 0))),
  };
}
