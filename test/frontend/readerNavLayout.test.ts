import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveReaderNavLayout } from '../../src/utils/readerNavLayout';

test('compact reader navigation keeps all four arrows together at 168px', () => {
  const layout = resolveReaderNavLayout(168, false, false);
  assert.equal(layout.compactButtons, true);
  assert.equal(layout.navButtonsWidth, 168);
  assert.equal(layout.arrowsInBar, true);
  assert.equal(layout.titleWidth, 0);
});

test('compact reader navigation moves all arrows to overflow below its width', () => {
  const layout = resolveReaderNavLayout(167, false, false);
  assert.equal(layout.arrowsInBar, false);
  assert.equal(layout.titleWidth, 167);
});

test('regular density uses the full 184px navigation group when width allows', () => {
  const layout = resolveReaderNavLayout(240, false, false);
  assert.equal(layout.compactButtons, false);
  assert.equal(layout.navButtonsWidth, 184);
  assert.equal(layout.arrowsInBar, true);
  assert.equal(layout.titleWidth, 56);
});

test('touch navigation reserves 48px targets and moves all arrows together', () => {
  assert.equal(resolveReaderNavLayout(215, false, true).arrowsInBar, false);
  const layout = resolveReaderNavLayout(216, false, true);
  assert.equal(layout.navButtonsWidth, 216);
  assert.equal(layout.arrowsInBar, true);
});

test('reader title is capped at 340px in a wide toolbar', () => {
  const layout = resolveReaderNavLayout(900, false, false);
  assert.equal(layout.titleWidth, 340);
});

test('invalid widths collapse safely to a zero-width title', () => {
  const layout = resolveReaderNavLayout(Number.NaN, false, false);
  assert.equal(layout.arrowsInBar, false);
  assert.equal(layout.titleWidth, 0);
});
