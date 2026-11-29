import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveTabStripPlacement } from '../../src/utils/titleBarLayout';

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
