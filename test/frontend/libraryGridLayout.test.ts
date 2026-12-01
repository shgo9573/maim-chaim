import assert from 'node:assert/strict';
import test from 'node:test';
import { getLibraryGridItemMinHeight, resolveLibraryGridMode } from '../../src/utils/libraryGridLayout';

test('small phone library uses a short category band before regular book cards', () => {
  const mode = resolveLibraryGridMode(true, 390, false);
  assert.equal(mode, 'narrow');
  assert.equal(getLibraryGridItemMinHeight('category', mode), 64);
  assert.equal(getLibraryGridItemMinHeight('book', mode), 112);
});

test('the narrow category band stops at the exact 800px breakpoint', () => {
  assert.equal(resolveLibraryGridMode(true, 799, false), 'narrow');
  assert.equal(resolveLibraryGridMode(true, 800, false), 'regular');
});

test('a regular window does not use short category cards even when content is narrow', () => {
  assert.equal(resolveLibraryGridMode(false, 390, false), 'regular');
});

test('search categories use the compact shelf height at every window size', () => {
  const mode = resolveLibraryGridMode(false, 1440, true);
  assert.equal(mode, 'search');
  assert.equal(getLibraryGridItemMinHeight('category', mode), 40);
  assert.equal(getLibraryGridItemMinHeight('book', mode), 112);
});

test('invalid width falls back to regular layout instead of compacting unexpectedly', () => {
  assert.equal(resolveLibraryGridMode(true, Number.NaN, false), 'regular');
});
