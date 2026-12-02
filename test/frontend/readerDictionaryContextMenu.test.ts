import assert from 'node:assert/strict';
import test from 'node:test';
import { getReaderDictionaryLookupQuery } from '../../src/utils/readerDictionaryContextMenu';

test('a selected phrase takes precedence over the word under the pointer', () => {
  assert.equal(
    getReaderDictionaryLookupQuery('  מִן הַדִּין  ', 'דין'),
    'מִן הַדִּין',
  );
});

test('when there is no selection, the word under the pointer is used', () => {
  assert.equal(getReaderDictionaryLookupQuery('   ', '  ארעא  '), 'ארעא');
});

test('empty selection and empty pointer word produce no dictionary action', () => {
  assert.equal(getReaderDictionaryLookupQuery('', '  '), '');
  assert.equal(getReaderDictionaryLookupQuery(null, undefined), '');
});

test('multi-word selections remain intact for lexicon phrase search', () => {
  assert.equal(
    getReaderDictionaryLookupQuery('  מאן דאמר  ', 'מאן'),
    'מאן דאמר',
  );
});
