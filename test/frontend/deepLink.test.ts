import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDeepLinkFromHref, parseDeepLinkFromHref } from '../../src/utils/text';

test('copied selection deep links preserve deployment path, book, line, word range and Hebrew text', () => {
  const href = buildDeepLinkFromHref({
    book: '8154',
    title: 'בראשית',
    line: 27,
    from: 3,
    to: 5,
    text: 'בְּרֵאשִׁית בָּרָא אֱלֹהִים',
  }, 'https://example.test/beta/?session=discard-me#old');
  const url = new URL(href);
  assert.equal(url.pathname, '/beta/');
  assert.equal(url.search, '');
  assert.deepEqual(parseDeepLinkFromHref(href), {
    book: '8154',
    title: 'בראשית',
    line: 27,
    from: 3,
    to: 5,
    text: 'בְּרֵאשִׁית בָּרָא אֱלֹהִים',
  });
});

test('row-only deep links round-trip without adding a selection range', () => {
  const href = buildDeepLinkFromHref({
    book: '42',
    title: 'ברכות',
    line: 1,
  }, 'https://example.test/new/');
  assert.deepEqual(parseDeepLinkFromHref(href), {
    book: '42',
    title: 'ברכות',
    line: 1,
  });
});

test('legacy query and hash-router deep links remain readable', () => {
  assert.deepEqual(
    parseDeepLinkFromHref('https://example.test/?book=7&line=12'),
    { book: '7', line: 12 },
  );
  assert.deepEqual(
    parseDeepLinkFromHref('https://example.test/#/?book=7&line=12'),
    { book: '7', line: 12 },
  );
});

test('malformed locations and unsafe line values are rejected', () => {
  for (const href of [
    'not a URL',
    'https://example.test/#book=',
    'https://example.test/#book=7&line=0',
    'https://example.test/#book=7&line=-1',
    'https://example.test/#book=7&line=1.5',
    'https://example.test/#book=7&line=9007199254740992',
  ]) {
    assert.equal(parseDeepLinkFromHref(href), null, href);
  }
});

test('invalid word ranges are ignored while a copied text fallback is retained', () => {
  assert.deepEqual(
    parseDeepLinkFromHref('https://example.test/#book=7&line=9&w=8-3&text=%D7%91%D7%A8%D7%90%D7%A9%D7%99%D7%AA'),
    { book: '7', line: 9, text: 'בראשית' },
  );
});

test('deep link builder rejects missing books and invalid line numbers', () => {
  assert.throws(() => buildDeepLinkFromHref({ book: '', line: 1 }, 'https://example.test/'));
  assert.throws(() => buildDeepLinkFromHref({ book: '7', line: 0 }, 'https://example.test/'));
});
