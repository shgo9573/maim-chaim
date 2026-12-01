export interface LibraryChromeLayoutInput {
  topBarHeight: number;
  fieldHeight: number;
  showSecondaryRow: boolean;
  showBreadcrumbs: boolean;
}

export interface LibraryChromeLayout {
  topBarHeight: number;
  fieldHeight: number;
  secondaryRowHeight: number;
  breadcrumbHeight: number;
  bodyPaddingTop: number;
}

export const LIBRARY_SECONDARY_ROW_HEIGHT = 52;
export const LIBRARY_BREADCRUMB_HEIGHT = 40;

function normalizeHeight(value: number, fallback: number): number {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

/** Keeps the visible library chrome and its content offset on one measurement source. */
export function resolveLibraryChromeLayout(input: LibraryChromeLayoutInput): LibraryChromeLayout {
  const topBarHeight = normalizeHeight(input.topBarHeight, 56);
  const fieldHeight = normalizeHeight(input.fieldHeight, 48);
  const secondaryRowHeight = LIBRARY_SECONDARY_ROW_HEIGHT;
  const breadcrumbHeight = LIBRARY_BREADCRUMB_HEIGHT;

  return {
    topBarHeight,
    fieldHeight,
    secondaryRowHeight,
    breadcrumbHeight,
    bodyPaddingTop:
      topBarHeight +
      (input.showSecondaryRow ? secondaryRowHeight : 0) +
      (input.showBreadcrumbs ? breadcrumbHeight : 0),
  };
}
