import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_READER_PANE_SHORTCUTS,
  formatReaderPaneShortcut,
  getReaderPaneShortcutAction,
  getReaderPaneShortcutFromEvent,
  isReaderPaneShortcutConflict,
  normalizeReaderPaneShortcut,
  type ReaderPaneShortcutEvent,
} from '../../src/utils/readerPaneShortcuts';

function keyEvent(overrides: Partial<ReaderPaneShortcutEvent> = {}): ReaderPaneShortcutEvent {
  return {
    key: 'c',
    code: 'KeyC',
    ctrlKey: true,
    metaKey: false,
    shiftKey: true,
    altKey: false,
    defaultPrevented: false,
    repeat: false,
    ...overrides,
  };
}

test('native defaults toggle the navigation and commentary panes', () => {
  assert.equal(getReaderPaneShortcutAction(keyEvent({ key: 'l', code: 'KeyL' })), 'toggle-navigation');
  assert.equal(getReaderPaneShortcutAction(keyEvent()), 'toggle-commentary');
  assert.equal(DEFAULT_READER_PANE_SHORTCUTS.navigation, 'ctrl+shift+l');
  assert.equal(DEFAULT_READER_PANE_SHORTCUTS.commentary, 'ctrl+shift+c');
});

test('custom shortcuts are used instead of the native defaults', () => {
  const shortcuts = { navigation: 'alt+n', commentary: 'ctrl+alt+m' };
  assert.equal(
    getReaderPaneShortcutAction(keyEvent({ key: 'n', code: 'KeyN', altKey: true, shiftKey: false, ctrlKey: false }), shortcuts),
    'toggle-navigation',
  );
  assert.equal(
    getReaderPaneShortcutAction(keyEvent({ key: 'm', code: 'KeyM', altKey: true, shiftKey: false }), shortcuts),
    'toggle-commentary',
  );
  assert.equal(getReaderPaneShortcutAction(keyEvent(), shortcuts), null);
});

test('Meta is treated as the cross-platform equivalent of Ctrl', () => {
  assert.equal(
    getReaderPaneShortcutAction(keyEvent({ ctrlKey: false, metaKey: true })),
    'toggle-commentary',
  );
  assert.equal(
    getReaderPaneShortcutAction(keyEvent({ key: 'l', code: 'KeyL', ctrlKey: false, metaKey: true })),
    'toggle-navigation',
  );
});

test('physical key codes preserve Latin shortcuts under Hebrew keyboard layouts', () => {
  assert.equal(
    getReaderPaneShortcutFromEvent(keyEvent({ key: 'כ', code: 'KeyL' })),
    'ctrl+shift+l',
  );
  assert.equal(
    getReaderPaneShortcutFromEvent(keyEvent({ key: ' ', code: 'Space' })),
    'ctrl+shift+space',
  );
});

test('modifier combinations must match exactly', () => {
  assert.equal(getReaderPaneShortcutAction(keyEvent({ shiftKey: false })), null);
  assert.equal(getReaderPaneShortcutAction(keyEvent({ altKey: true })), null);
  assert.equal(getReaderPaneShortcutAction(keyEvent({ ctrlKey: false, metaKey: false })), null);
  assert.equal(getReaderPaneShortcutAction(keyEvent({ key: 'x', code: 'KeyX' })), null);
  assert.equal(getReaderPaneShortcutAction(keyEvent({ defaultPrevented: true })), null);
  assert.equal(getReaderPaneShortcutAction(keyEvent({ repeat: true })), null);
});

test('malformed and unmodified shortcuts are rejected', () => {
  assert.equal(normalizeReaderPaneShortcut('shift+l'), null);
  assert.equal(normalizeReaderPaneShortcut('ctrl+ctrl+l'), null);
  assert.equal(normalizeReaderPaneShortcut('ctrl+shift+l+x'), null);
  assert.equal(normalizeReaderPaneShortcut('ctrl+shift+כ'), null);
  assert.equal(normalizeReaderPaneShortcut('ctrl++l'), null);
  assert.equal(normalizeReaderPaneShortcut(''), '');
  assert.equal(normalizeReaderPaneShortcut('meta+shift+l'), 'ctrl+shift+l');
});

test('conflicts are detected after normalization and disabled shortcuts do not conflict', () => {
  assert.equal(isReaderPaneShortcutConflict('Ctrl+Shift+L', 'ctrl+shift+l'), true);
  assert.equal(isReaderPaneShortcutConflict('ctrl+shift+l', 'ctrl+shift+c'), false);
  assert.equal(isReaderPaneShortcutConflict('', 'ctrl+shift+l'), false);
});

test('duplicate pane shortcuts never trigger two actions at once', () => {
  assert.equal(
    getReaderPaneShortcutAction(keyEvent({ key: 'l', code: 'KeyL' }), {
      navigation: 'ctrl+shift+l',
      commentary: 'ctrl+shift+l',
    }),
    null,
  );
});

test('shortcut labels use the native modifier for each platform', () => {
  assert.equal(formatReaderPaneShortcut('ctrl+shift+l'), 'Ctrl+Shift+L');
  assert.equal(formatReaderPaneShortcut('ctrl+shift+l', true), '⌘+⇧+L');
  assert.equal(formatReaderPaneShortcut(''), 'ללא קיצור');
});
