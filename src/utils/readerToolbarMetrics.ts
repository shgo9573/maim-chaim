export interface ReaderToolbarMetrics {
  height: number;
  buttonSize: number;
  verticalPadding: number;
}

export function resolveReaderToolbarMetrics(
  compact: boolean,
  touch: boolean,
): ReaderToolbarMetrics {
  const height = compact ? 44 : 56;
  const buttonSize = touch ? 48 : compact ? 36 : 40;

  return {
    height,
    buttonSize,
    verticalPadding: Math.max(0, (height - buttonSize) / 2),
  };
}
