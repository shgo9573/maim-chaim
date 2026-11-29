import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const readingScreen = readFileSync(new URL('../../src/components/ReadingScreen.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');
const tabSearch = readFileSync(new URL('../../src/components/TabSearch.tsx', import.meta.url), 'utf8');
const readerTabWidths = readFileSync(new URL('../../src/utils/readerTabWidths.ts', import.meta.url), 'utf8');

test('רצועת הטאבים שומרת על מידות ואייקונים הקרובים למקור אוצריא', () => {
  assert.match(readingScreen, /computeReadingTabWidths\(/);
  assert.match(readerTabWidths, /Math\.min\(ideal, 140\)/);
  assert.match(readerTabWidths, /Math\.min\(60, available \/ 2\)/);
  assert.match(readingScreen, /rounded-t-lg/);
  assert.match(readingScreen, /Pin size=\{14\}/);
  assert.match(readingScreen, /SearchIcon size=\{14\}/);
  assert.match(readingScreen, /X size=\{12\}/);
  assert.match(readingScreen, /bg-sec-container text-on-sec-container/);
});

test('כותרת חיפוש מציגה את השאילתה לצד אייקון החיפוש, בלי קידומת כפולה', () => {
  assert.match(readingScreen, /const displayTitle = t\.kind === 'search'/);
  assert.match(readingScreen, /title=\{displayTitle\}/);
});

test('כפתור הסגירה מתאים לריחוף, מיקוד, מגע ורוחב צר', () => {
  assert.match(styles, /\.reader-tab-close/);
  assert.match(styles, /@container \(min-width: 80px\)/);
  assert.match(styles, /\.reader-tab\[data-active="true"\] \.reader-tab-close/);
  assert.match(styles, /prefers-reduced-motion/);
  assert.match(styles, /color-mix\(in srgb, var\(--c-on-surface\) 8%, transparent\)/);
  assert.match(readingScreen, /style=\{\{ height: captionHeight \}\}/);
  assert.match(readingScreen, /data-active=\{isActive\}/);
  assert.match(readingScreen, /data-selected=\{isSelected\}/);
  assert.match(tabSearch, /className="shrink-0"/);
  assert.doesNotMatch(tabSearch, /className="mb-1 shrink-0"/);
});
