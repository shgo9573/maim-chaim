import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLexiconSearchPlan } from '../../src/utils/lexiconSearch';

test('trims the query and removes duplicate or invalid book ids', () => {
  assert.deepEqual(
    buildLexiconSearchPlan('  ארעא  ', [12, 12, 0, -1, 4, Number.NaN, 2.5]),
    { query: 'ארעא', bookIds: [12, 4] },
  );
});

test('an empty query does not produce a search plan', () => {
  assert.equal(buildLexiconSearchPlan('   ', [12]), null);
});

test('missing dictionary books never produce an unscoped search plan', () => {
  assert.equal(buildLexiconSearchPlan('ארעא', []), null);
  assert.equal(buildLexiconSearchPlan('ארעא', [0, -4, Number.POSITIVE_INFINITY]), null);
});

test('a valid phrase remains a single search query', () => {
  assert.deepEqual(
    buildLexiconSearchPlan('מאן דאמר', [7]),
    { query: 'מאן דאמר', bookIds: [7] },
  );
});
