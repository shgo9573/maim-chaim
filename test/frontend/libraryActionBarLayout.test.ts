import assert from 'node:assert/strict';
import test from 'node:test';
import { getMaxVisibleLibraryActions, partitionLibraryNavigationActions } from '../../src/utils/libraryActionBarLayout';

const actions = ['back', 'up', 'forward', 'home'].map(id => ({ id }));

test('compact widths retain back and up, moving the rest to overflow', () => {
  assert.equal(getMaxVisibleLibraryActions(390), 2);
  const split = partitionLibraryNavigationActions(actions, getMaxVisibleLibraryActions(390));
  assert.deepEqual(split.visible.map(x => x.id), ['back', 'up']);
  assert.deepEqual(split.overflow.map(x => x.id), ['forward', 'home']);
});

test('medium widths expose forward but keep home in overflow', () => {
  assert.equal(getMaxVisibleLibraryActions(500), 3);
  const split = partitionLibraryNavigationActions(actions, getMaxVisibleLibraryActions(500));
  assert.deepEqual(split.visible.map(x => x.id), ['back', 'up', 'forward']);
  assert.deepEqual(split.overflow.map(x => x.id), ['home']);
});

test('wide widths show all available navigation actions', () => {
  const split = partitionLibraryNavigationActions(actions, getMaxVisibleLibraryActions(1280));
  assert.deepEqual(split.visible, actions);
  assert.deepEqual(split.overflow, []);
});

test('the 400, 600 and 800 pixel breakpoints are stable', () => {
  assert.equal(getMaxVisibleLibraryActions(399), 2);
  assert.equal(getMaxVisibleLibraryActions(400), 3);
  assert.equal(getMaxVisibleLibraryActions(599), 3);
  assert.equal(getMaxVisibleLibraryActions(600), 4);
  assert.equal(getMaxVisibleLibraryActions(799), 4);
  assert.equal(getMaxVisibleLibraryActions(800), 5);
});

test('invalid max-visible values cannot produce a negative visible slice', () => {
  const split = partitionLibraryNavigationActions(actions, -3);
  assert.deepEqual(split.visible, []);
  assert.deepEqual(split.overflow, actions);
});
