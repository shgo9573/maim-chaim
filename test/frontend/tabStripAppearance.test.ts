import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');

test('active reading tab has both lower background flares', () => {
  assert.match(css, /\.reader-tab\[data-active="true"\]::before/);
  assert.match(css, /\.reader-tab\[data-active="true"\]::after/);
  assert.match(css, /left:\s*-15px/);
  assert.match(css, /right:\s*-15px/);
  assert.match(css, /clip-path:\s*circle\(15px at 100% 100%\)/);
  assert.match(css, /clip-path:\s*circle\(15px at 0 100%\)/);
});

test('active tab flares use the same reader surface as the tab body', () => {
  assert.match(css, /\.reader-tab\[data-active="true"\]\s*\{[\s\S]*?background-color:\s*var\(--c-surface\)/);
  assert.match(css, /background:\s*var\(--c-surface\)/);
});
