import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveWindowLayout } from '../../src/hooks/useWindowLayout';

test('phone portrait uses compact bottom navigation and compact caption', () => {
  const layout = resolveWindowLayout(390, 844, true);
  assert.equal(layout.isCompact, true);
  assert.equal(layout.usesSideNavigation, false);
  assert.equal(layout.captionHeight, 32);
  assert.equal(layout.topBarHeight, 44);
  assert.equal(layout.fieldHeight, 36);
  assert.equal(layout.tabBodyHeight, 26);
  assert.equal(layout.tabShapeHeight, 29);
  assert.equal(layout.bottomNavigationBarHeight, 48);
  assert.equal(layout.navRailWidth, 52);
});

test('tablet and desktop use the side navigation rail', () => {
  const tablet = resolveWindowLayout(800, 1024, true);
  const desktop = resolveWindowLayout(1280, 720, false);
  assert.equal(tablet.usesSideNavigation, true);
  assert.equal(tablet.isCompact, false);
  assert.equal(tablet.navRailWidth, 74);
  assert.equal(desktop.usesSideNavigation, true);
  assert.equal(desktop.captionHeight, 40);
  assert.equal(desktop.tabShapeHeight, 36);
  assert.equal(desktop.topBarHeight, 56);
  assert.equal(desktop.fieldHeight, 48);
});

test('a short narrow window switches to side navigation', () => {
  const layout = resolveWindowLayout(568, 320, false);
  assert.equal(layout.isShort, true);
  assert.equal(layout.isCompact, true);
  assert.equal(layout.usesSideNavigation, true);
  assert.equal(layout.navRailWidth, 52);
  assert.equal(layout.topBarHeight, 44);
  assert.equal(layout.fieldHeight, 36);
});

test('a zoomed desktop viewport remains regular above the named breakpoints', () => {
  const layout = resolveWindowLayout(1093, 566, false);
  assert.equal(layout.isCompact, false);
  assert.equal(layout.usesSideNavigation, true);
  assert.equal(layout.captionHeight, 40);
});
