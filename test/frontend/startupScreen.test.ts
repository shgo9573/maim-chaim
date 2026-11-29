import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldShowStartupScreen } from '../../src/utils/startupScreen';

test('shows the splash during the initial catalogue load', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'library', libraryLoading: true, hasLibrary: false }), true);
});

test('keeps the splash over a direct book launch while the catalogue loads', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'reading', libraryLoading: true, hasLibrary: false, initialReaderPending: true }), true);
});

test('keeps the splash until the initial book page is ready after the catalogue loads', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'reading', libraryLoading: false, hasLibrary: true, initialReaderPending: true }), true);
});

test('reveals the initial reader after its first page is laid out', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'reading', libraryLoading: false, hasLibrary: true, initialReaderPending: false }), false);
});

test('does not cover a loaded library during a later refresh', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'library', libraryLoading: true, hasLibrary: true }), false);
});

test('does not replace the library error state after loading fails', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'library', libraryLoading: false, hasLibrary: false }), false);
});

test('never covers the hidden administration screen', () => {
  assert.equal(shouldShowStartupScreen({ screen: 'admin', libraryLoading: true, hasLibrary: false, initialReaderPending: true }), false);
});
