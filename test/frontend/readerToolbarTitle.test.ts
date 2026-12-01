import assert from 'node:assert/strict';
import test from 'node:test';
import { formatReaderToolbarTitle } from '../../src/utils/readerToolbarTitle';

test('reader title combines book name and current reference', () => {
  assert.deepEqual(formatReaderToolbarTitle('בראשית', 'פרק א, פסוק ב', 'רש״י'), {
    primary: 'בראשית, פרק א, פסוק ב',
    secondary: 'רש״י',
    tooltip: 'בראשית, פרק א, פסוק ב\nרש״י',
  });
});

test('reader title keeps the book name when no current reference exists', () => {
  assert.deepEqual(formatReaderToolbarTitle('משנה תורה', '', 'הרמב״ם'), {
    primary: 'משנה תורה',
    secondary: 'הרמב״ם',
    tooltip: 'משנה תורה\nהרמב״ם',
  });
});

test('reader title falls back to the reference when the book title is empty', () => {
  assert.equal(formatReaderToolbarTitle('  ', 'דף ב ע״א').primary, 'דף ב ע״א');
});

test('reader title omits a blank author subtitle', () => {
  const title = formatReaderToolbarTitle('ברכות', 'דף ב ע״א', '  ');
  assert.equal(title.secondary, '');
  assert.equal(title.tooltip, 'ברכות, דף ב ע״א');
});
