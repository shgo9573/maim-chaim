import assert from 'node:assert/strict';
import test from 'node:test';
import { createLibraryNavigationHistory, travelLibraryPath, visitLibraryPath } from '../../src/utils/libraryNavigationHistory';

test('the initial library path is not pushed into back history', () => {
  const history = createLibraryNavigationHistory('');
  assert.equal(history.current, '');
  assert.deepEqual(history.back, []);
  assert.deepEqual(history.forward, []);
});

test('visiting a new folder records the previous folder and avoids duplicate visits', () => {
  const first = visitLibraryPath(createLibraryNavigationHistory(''), 'תלמוד');
  const second = visitLibraryPath(first, 'תלמוד/בבלי');
  const duplicate = visitLibraryPath(second, 'תלמוד/בבלי');
  assert.deepEqual(second.back, ['', 'תלמוד']);
  assert.equal(duplicate, second);
});

test('back and forward travel between the same folder paths', () => {
  let history = visitLibraryPath(createLibraryNavigationHistory(''), 'תלמוד');
  history = visitLibraryPath(history, 'תלמוד/בבלי');
  const back = travelLibraryPath(history, 'back');
  assert.equal(back.path, 'תלמוד');
  assert.deepEqual(back.history.forward, ['תלמוד/בבלי']);
  const forward = travelLibraryPath(back.history, 'forward');
  assert.equal(forward.path, 'תלמוד/בבלי');
  assert.deepEqual(forward.history.back, ['', 'תלמוד']);
});

test('a new visit after going back clears forward history', () => {
  let history = visitLibraryPath(createLibraryNavigationHistory(''), 'תלמוד');
  history = visitLibraryPath(history, 'תלמוד/בבלי');
  history = travelLibraryPath(history, 'back').history;
  history = visitLibraryPath(history, 'משנה');
  assert.deepEqual(history.forward, []);
  assert.equal(history.current, 'משנה');
});

test('unavailable paths are skipped and older valid paths remain reachable', () => {
  let history = visitLibraryPath(createLibraryNavigationHistory(''), 'תלמוד');
  history = visitLibraryPath(history, 'תלמוד/בבלי');
  history = visitLibraryPath(history, 'תלמוד/ירושלמי');
  const result = travelLibraryPath(history, 'back', path => path !== 'תלמוד' && path !== 'תלמוד/בבלי');
  assert.equal(result.path, '');
});

test('history respects its maximum depth', () => {
  let history = createLibraryNavigationHistory('', 2);
  history = visitLibraryPath(history, 'א');
  history = visitLibraryPath(history, 'ב');
  history = visitLibraryPath(history, 'ג');
  assert.deepEqual(history.back, ['א', 'ב']);
});
