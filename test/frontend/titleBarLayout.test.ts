import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveTabStripPlacement,
  shouldUseReaderTitleBarStyle,
} from '../../src/utils/titleBarLayout';

test('hides the tab strip outside the reading screen', () => {
  assert.equal(resolveTabStripPlacement({ screen: 'library', hasTabs: true, isMobile: false, usesSideNavigation: true }), 'none');
});

test('uses the reading title without a tab strip when no tabs are open', () => {
  assert.equal(resolveTabStripPlacement({ screen: 'reading', hasTabs: false, isMobile: false, usesSideNavigation: true }), 'none');
});

test('places tabs in the title bar on a wide desktop', () => {
  assert.equal(resolveTabStripPlacement({ screen: 'reading', hasTabs: true, isMobile: false, usesSideNavigation: true }), 'titlebar');
});

test('uses a second row in a narrow desktop window', () => {
  assert.equal(resolveTabStripPlacement({ screen: 'reading', hasTabs: true, isMobile: false, usesSideNavigation: false }), 'stacked');
});

test('places tabs in the single phone chrome row in portrait', () => {
  assert.equal(resolveTabStripPlacement({ screen: 'reading', hasTabs: true, isMobile: true, usesSideNavigation: false }), 'titlebar');
});

test('keeps tabs in the title bar on a short landscape window', () => {
  assert.equal(resolveTabStripPlacement({ screen: 'reading', hasTabs: true, isMobile: false, usesSideNavigation: true }), 'titlebar');
});

test('uses the reader surface on a narrow desktop even when tabs are stacked', () => {
  assert.equal(shouldUseReaderTitleBarStyle({ screen: 'reading', hasTabs: true }), true);
});

test('uses the reader surface for the search screen', () => {
  assert.equal(shouldUseReaderTitleBarStyle({ screen: 'search', hasTabs: false }), true);
});

test('does not use the reader surface for the library or an empty reader', () => {
  assert.equal(shouldUseReaderTitleBarStyle({ screen: 'library', hasTabs: true }), false);
  assert.equal(shouldUseReaderTitleBarStyle({ screen: 'reading', hasTabs: false }), false);
});
