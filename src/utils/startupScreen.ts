export type StartupScreen = 'library' | 'reading' | 'find' | 'more' | 'settings' | 'admin';

export interface StartupScreenState {
  screen: StartupScreen;
  libraryLoading: boolean;
  hasLibrary: boolean;
  /** The initially active book tab is still loading its first readable page. */
  initialReaderPending?: boolean;
}

/** Keep the splash over the initial catalogue load and, for a direct book launch,
 * until the first reader page has actually been laid out. */
export function shouldShowStartupScreen(state: StartupScreenState): boolean {
  if (state.screen === 'admin') return false;
  if (state.libraryLoading && !state.hasLibrary) return true;
  return state.screen === 'reading' && Boolean(state.initialReaderPending);
}
