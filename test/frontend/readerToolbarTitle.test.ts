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

test('reader title does not duplicate a reference already prefixed by the book', () => {
  assert.equal(formatReaderToolbarTitle('בכורות', 'בכורות, דף ב').primary, 'בכורות, דף ב');
});

test('reader title recognizes significant book words already present in a reference', () => {
  assert.equal(formatReaderToolbarTitle('חברותא - בכורות', 'חברותא על בכורות').primary, 'חברותא על בכורות');
});

test('reader title replaces a shortened location with the full book title when it is a prefix', () => {
  assert.equal(
    formatReaderToolbarTitle('בית מאיר על שו״ע אורח חיים', 'בית מאיר אורח חיים').primary,
    'בית מאיר על שו״ע אורח חיים',
  );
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
