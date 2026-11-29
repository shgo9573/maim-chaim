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
