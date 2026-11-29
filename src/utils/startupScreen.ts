export type StartupScreen = 'library' | 'reading' | 'find' | 'more' | 'settings' | 'admin';

export interface StartupScreenState {
  screen: StartupScreen;
  libraryLoading: boolean;
  hasLibrary: boolean;
}

/** מציגים את מסך הפתיחה רק בטעינת הספרייה הראשונית, ולא בפתיחה ישירה של ספר. */
export function shouldShowStartupScreen(state: StartupScreenState): boolean {
  return state.screen === 'library' && state.libraryLoading && !state.hasLibrary;
}
