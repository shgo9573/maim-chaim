import assert from 'node:assert/strict';
import test from 'node:test';
import type { ComposedSearchOptions, SearchTab } from '../../src/types';
import { prepareQueryParams } from '../../src/utils/searchQueryBuilder';
import { cloneWorkspaceTabs } from '../../src/utils/workspaces';

// ── חלון החיפוש (SearchWindow) — האפשרויות שהורכבו בחלון זהות למבנה באפליקציה ──

const composed: ComposedSearchOptions = {
  mode: 'advanced',
  category: 'all',
  limit: 100,
  sortBy: 'relevance',
  gematria: false,
  slop: 0,
  proximityScope: 'wordDistance',
  grouping: 'none',
  categories: [],
  bookIds: [],
  // המשתמש סימן "קידומות דקדוקיות" למילה הראשונה ו"סיומות" לשנייה, הוסיף מילה חלופית ומרווח 2
  wordOptions: {
    'חסד_0': { 'קידומות דקדוקיות': true },
    'ואמת_1': { 'סיומות': true },
  },
  alternativeWords: { 1: ['אמת', 'נאמנה'] },
  customSpacing: { '0-1': '2' },
};

test('a search tab carries the options composed in the search window', () => {
  const tab: SearchTab = { id: 'search-1', kind: 'search', title: 'חיפוש', query: 'חסד ואמת', searchOpts: composed };
  assert.equal(tab.searchOpts?.mode, 'advanced');
  assert.equal(tab.searchOpts?.wordOptions['חסד_0']['קידומות דקדוקיות'], true);
  assert.deepEqual(tab.searchOpts?.alternativeWords[1], ['אמת', 'נאמנה']);
  assert.equal(tab.searchOpts?.customSpacing['0-1'], '2');
});

test('composed options survive workspace snapshot cloning', () => {
  const tab: SearchTab = { id: 'search-1', kind: 'search', title: 'חיפוש', query: 'חסד ואמת', searchOpts: composed };
  const cloned = cloneWorkspaceTabs([tab]) as SearchTab[];
  assert.deepEqual(cloned[0].searchOpts, composed);
  assert.notEqual(cloned[0].searchOpts, tab.searchOpts);
  assert.notEqual(cloned[0].searchOpts?.wordOptions, tab.searchOpts?.wordOptions);
});

test('composed per-word options produce the advanced regex query path', () => {
  const params = prepareQueryParams('חסד ואמת', false, composed.slop, composed.customSpacing, composed.alternativeWords, composed.wordOptions);
  // בעלות אפשרויות פר-מילה נשלח regexTerms + effectiveSlop + maxExpansions — הנתיב המתקדם
  assert.ok(Array.isArray(params.regexTerms) && params.regexTerms.length > 0, 'regexTerms should be non-empty');
  assert.equal(typeof params.effectiveSlop, 'number');
  assert.equal(typeof params.maxExpansions, 'number');
  // מרווח מותאם 2 בין שתי המילים → slop אפקטיבי 2
  assert.equal(params.effectiveSlop, 2);
});

test('a composed search without per-word options stays on the plain fast path', () => {
  const plain: ComposedSearchOptions = { ...composed, wordOptions: {}, alternativeWords: {}, customSpacing: {} };
  const params = prepareQueryParams('חסד ואמת', false, plain.slop, plain.customSpacing, plain.alternativeWords, plain.wordOptions);
  // prepareQueryParams תמיד מחזיר רשימת מונחים (ברירת מחדל: המילים עצמן), אבל
  // SearchTabView מצרף regexTerms לבקשה רק כשיש אפשרויות פר-מילה/חלופיות/מרווחים:
  assert.deepEqual(params.regexTerms, ['חסד', 'ואמת']);
  const shouldAttachAdvancedParams =
    Object.keys(plain.wordOptions).length > 0 ||
    Object.keys(plain.alternativeWords).length > 0 ||
    Object.keys(plain.customSpacing).length > 0;
  assert.equal(shouldAttachAdvancedParams, false);
});
