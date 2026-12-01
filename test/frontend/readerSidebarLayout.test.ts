import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveReaderSidebarLayout } from '../../src/utils/readerSidebarLayout';

test('navigation pane pushes the reader only when the 520px reading area still fits', () => {
  assert.equal(resolveReaderSidebarLayout(741, 16).mode, 'overlay');
  const layout = resolveReaderSidebarLayout(742, 16);
  assert.equal(layout.mode, 'push');
  assert.equal(layout.occupiedWidth, 222);
});

test('navigation pane width is clamped to the source minimum and maximum', () => {
  assert.equal(resolveReaderSidebarLayout(1000, 5).paneWidth, 200);
  assert.equal(resolveReaderSidebarLayout(1000, 80).paneWidth, 600);
});

test('a requested percentage maps to a pixel pane width before the layout decision', () => {
  const layout = resolveReaderSidebarLayout(1000, 30);
  assert.equal(layout.paneWidth, 300);
  assert.equal(layout.mode, 'push');
});

test('narrow overlay preserves ten-pixel side margins', () => {
  const layout = resolveReaderSidebarLayout(500, 80);
  assert.equal(layout.mode, 'overlay');
  assert.equal(layout.overlayWidth, 480);
});

test('invalid width and percentage values fall back safely', () => {
  const layout = resolveReaderSidebarLayout(Number.NaN, Number.NaN);
  assert.equal(layout.mode, 'overlay');
  assert.equal(layout.overlayWidth, 0);
  assert.equal(layout.paneWidth, 200);
});
