import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldShowStartupScreen } from '../../src/utils/startupScreen';

test('shows the startup screen while the initial library is loading', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'library', libraryLoading: true, hasLibrary: false }), true);
});

test('does not cover an already loaded library during refresh', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'library', libraryLoading: true, hasLibrary: true }), false);
});

test('does not delay a direct reading link while the catalogue loads in the background', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'reading', libraryLoading: true, hasLibrary: false }), false);
});

test('does not replace the library error state after loading fails', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'library', libraryLoading: false, hasLibrary: false }), false);
});

test('never covers the hidden administration screen', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'admin', libraryLoading: true, hasLibrary: false }), false);
});
