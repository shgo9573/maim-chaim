export type TabStripPlacement = 'titlebar' | 'stacked' | 'none';

export interface TabStripLayoutInput {
  screen: string;
  hasTabs: boolean;
  isMobile: boolean;
  usesSideNavigation: boolean;
}

/** ממקם טאבים בכותרת במסך רחב ובטלפון, ובשורה שנייה בחלון צר במחשב. */
export function resolveTabStripPlacement(input: TabStripLayoutInput): TabStripPlacement {
  if (input.screen !== 'reading' || !input.hasTabs) return 'none';
  return input.isMobile || input.usesSideNavigation ? 'titlebar' : 'stacked';
}

/** Reader chrome remains on the reader surface even when narrow desktop tabs
 * are rendered in a second row. This mirrors Otzaria's titleBarUsesReaderStyle. */
export function shouldUseReaderTitleBarStyle(input: { screen: string; hasTabs: boolean }): boolean {
  return input.screen === 'search' || (input.screen === 'reading' && input.hasTabs);
}
