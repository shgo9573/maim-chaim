export type ReaderPaneShortcutAction = 'toggle-navigation' | 'toggle-commentary';

export interface ReaderPaneShortcutEvent {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
  repeat: boolean;
}

export interface ReaderPaneShortcutSettings {
  navigation: string;
  commentary: string;
}

export const DEFAULT_READER_PANE_SHORTCUTS: ReaderPaneShortcutSettings = {
  navigation: 'ctrl+shift+l',
  commentary: 'ctrl+shift+c',
};

const MODIFIER_KEYS = new Set(['control', 'shift', 'alt', 'meta']);
const KEY_CODE_ALIASES: Record<string, string> = {
  Space: 'space',
  Enter: 'enter',
  Escape: 'escape',
  Tab: 'tab',
  Backspace: 'backspace',
  Delete: 'delete',
  Home: 'home',
  End: 'end',
  PageUp: 'pageup',
  PageDown: 'pagedown',
  ArrowUp: 'arrowup',
  ArrowDown: 'arrowdown',
  ArrowLeft: 'arrowleft',
  ArrowRight: 'arrowright',
  Comma: 'comma',
  Period: 'period',
  Slash: 'slash',
  Backslash: 'backslash',
  Semicolon: 'semicolon',
  Quote: 'quote',
  BracketLeft: 'bracketleft',
  BracketRight: 'bracketright',
  Minus: 'minus',
  Equal: 'equal',
  Backquote: 'backquote',
};

function normalizeMainKey(value: string): string | null {
  const key = value === ' ' ? ' ' : value.trim().toLowerCase();
  const aliases: Record<string, string> = {
    ' ': 'space',
    ',': 'comma',
    '.': 'period',
    '/': 'slash',
    '\\': 'backslash',
    ';': 'semicolon',
    "'": 'quote',
    '[': 'bracketleft',
    ']': 'bracketright',
    '-': 'minus',
    '=': 'equal',
  };
  const normalized = aliases[key] || key;
  if (/^[a-z0-9]$/.test(normalized)) return normalized;
  if (/^f([1-9]|1[0-2])$/.test(normalized)) return normalized;
  if (/^numpad[0-9]$/.test(normalized)) return normalized;
  const namedKeys = new Set([
    'space', 'enter', 'escape', 'tab', 'backspace', 'delete', 'home', 'end',
    'pageup', 'pagedown', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
    'comma', 'period', 'slash', 'backslash', 'semicolon', 'quote',
    'bracketleft', 'bracketright', 'minus', 'equal', 'backquote',
  ]);
  return namedKeys.has(normalized) ? normalized : null;
}

/** Converts stored shortcuts to a stable, platform-neutral representation. */
export function normalizeReaderPaneShortcut(value: string): string | null {
  const raw = value.trim().toLowerCase();
  if (!raw) return '';

  const tokens = raw.split('+').map((part) => part.trim());
  if (tokens.some((token) => !token)) return null;

  const modifiers = new Set<string>();
  let mainKey: string | null = null;
  for (const token of tokens) {
    const alias = ['control', 'cmd', 'command', 'meta'].includes(token) ? 'ctrl' : token;
    if (['ctrl', 'meta', 'alt', 'shift'].includes(alias)) {
      if (modifiers.has(alias)) return null;
      modifiers.add(alias);
      continue;
    }
    if (mainKey !== null) return null;
    mainKey = normalizeMainKey(alias);
    if (!mainKey) return null;
  }

  if (!mainKey || !(modifiers.has('ctrl') || modifiers.has('meta') || modifiers.has('alt'))) {
    return null;
  }

  const ordered = ['ctrl', 'meta', 'alt', 'shift'].filter((modifier) => modifiers.has(modifier));
  return [...ordered, mainKey].join('+');
}

/** Converts a captured browser key event into the stored shortcut format. */
export function getReaderPaneShortcutFromEvent(
  event: ReaderPaneShortcutEvent,
): string | null {
  if (event.defaultPrevented || event.repeat) return null;

  const code = event.code || '';
  let mainKey: string | null = null;
  if (/^Key[A-Z]$/.test(code)) mainKey = code.slice(3).toLowerCase();
  else if (/^Digit[0-9]$/.test(code)) mainKey = code.slice(5);
  else if (/^Numpad[0-9]$/.test(code)) mainKey = code.toLowerCase();
  else mainKey = KEY_CODE_ALIASES[code] || normalizeMainKey(event.key);

  if (!mainKey || MODIFIER_KEYS.has(event.key.toLowerCase())) return null;

  const hasCtrl = event.ctrlKey || event.metaKey;
  if (!hasCtrl && !event.altKey) return null;

  const modifiers: string[] = [];
  if (hasCtrl) modifiers.push('ctrl');
  if (event.altKey) modifiers.push('alt');
  if (event.shiftKey) modifiers.push('shift');
  return [...modifiers, mainKey].join('+');
}

/** True when two non-empty shortcut settings resolve to the same key chord. */
export function isReaderPaneShortcutConflict(first: string, second: string): boolean {
  const normalizedFirst = normalizeReaderPaneShortcut(first);
  const normalizedSecond = normalizeReaderPaneShortcut(second);
  return Boolean(normalizedFirst && normalizedSecond && normalizedFirst === normalizedSecond);
}

export function formatReaderPaneShortcut(value: string, isMac = false): string {
  const normalized = normalizeReaderPaneShortcut(value);
  if (normalized === '') return 'ללא קיצור';
  if (!normalized) return 'קיצור לא תקין';

  return normalized.split('+').map((token) => {
    if (token === 'ctrl') return isMac ? '⌘' : 'Ctrl';
    if (token === 'meta') return '⌘';
    if (token === 'alt') return isMac ? '⌥' : 'Alt';
    if (token === 'shift') return isMac ? '⇧' : 'Shift';
    if (token === 'space') return 'Space';
    if (token.startsWith('arrow')) return 'Arrow' + token.slice(5, 6).toUpperCase() + token.slice(6);
    if (token.startsWith('page')) return token === 'pageup' ? 'PageUp' : 'PageDown';
    return token.toUpperCase();
  }).join('+');
}

/** Resolve the configured reader pane shortcut for the active reader. */
export function getReaderPaneShortcutAction(
  event: ReaderPaneShortcutEvent,
  shortcuts: Partial<ReaderPaneShortcutSettings> = {},
): ReaderPaneShortcutAction | null {
  const actual = getReaderPaneShortcutFromEvent(event);
  if (!actual) return null;

  const navigation = normalizeReaderPaneShortcut(
    shortcuts.navigation ?? DEFAULT_READER_PANE_SHORTCUTS.navigation,
  );
  const commentary = normalizeReaderPaneShortcut(
    shortcuts.commentary ?? DEFAULT_READER_PANE_SHORTCUTS.commentary,
  );
  const navigationMatches = Boolean(navigation && navigation === actual);
  const commentaryMatches = Boolean(commentary && commentary === actual);

  if (navigationMatches === commentaryMatches) return null;
  return navigationMatches ? 'toggle-navigation' : 'toggle-commentary';
}
