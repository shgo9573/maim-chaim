import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAdvancedQuery,
  calculateMaxExpansions,
  createSearchPattern,
  generateFullPartialSpellingVariations,
  getMaxCustomSpacing,
  prepareQueryParams,
  toSubscript,
} from '../../src/utils/searchQueryBuilder';

test('ברירת מחדל — מילה בודדת עוטפת escape בלבד', () => {
  assert.equal(createSearchPattern('חכמה'), 'חכמה');
  assert.equal(createSearchPattern('רמב"ם'), 'רמב"ם');
});

test('קידומות דקדוקיות — התבנית זהה למקור אוצריא', () => {
  const p = createSearchPattern('חכמה', { hasGrammaticalPrefixes: true });
  assert.equal(p, '(ו|מ|דא|א|כש|כ|ב|ש|ל|ה|ד)?(כ|ב|ש|ל|ה|ד)?(ה)?חכמה');
});

test('סיומות דקדוקיות — מקור + קבוצת הסיומות', () => {
  const p = createSearchPattern('ספר', { hasGrammaticalSuffixes: true });
  assert.equal(p, 'ספר(ותי|ותיך|ותיו|ותיה|ותינו|ותיכם|ותיכן|ותיהם|ותיהן|יי|יך|יו|יה|ינו|יכם|יכן|יהם|יהן|י|ך|ו|ה|נו|כם|כן|ם|ן|ים|ות)?');
});

test('קידומות+סיומות רגילות = חלק ממילה (סדר העדיפויות כמו במקור)', () => {
  const p = createSearchPattern('ירושלים', { hasPrefix: true, hasSuffix: true });
  assert.equal(p, '.{0,2}ירושלים.{0,2}');
});

test('חלק ממילה לפי אורך המילה', () => {
  assert.equal(createSearchPattern('אמת', { hasPartialWord: true }), '.{0,3}אמת.{0,3}');
  assert.equal(createSearchPattern('משלי שלמה'.split(' ')[1], { hasPartialWord: true }), '.{0,2}שלמה.{0,2}');
});

test('קידומות רגילות לפי אורך המילה', () => {
  assert.equal(createSearchPattern('ב', { hasPrefix: true }), '.{1,5}ב');
  assert.equal(createSearchPattern('אברהם', { hasPrefix: true }), '.*אברהם');
});

test('כתיב מלא/חסר — וריאציות על י ו וגרשיים עם עיגון לטוקן', () => {
  const variations = generateFullPartialSpellingVariations('קול');
  assert.ok(variations.includes('קול'));
  assert.ok(variations.includes('קל'));
  const p = createSearchPattern('קול', { hasFullPartialSpelling: true });
  assert.ok(p.startsWith('^(?:') && p.endsWith(')$'));
  for (const v of variations) assert.ok(p.includes(v));
});

test('כתיב מלא/חסר + קידומות דקדוקיות — ללא עיגון', () => {
  const p = createSearchPattern('חכמה', { hasFullPartialSpelling: true, hasGrammaticalPrefixes: true });
  assert.ok(p.startsWith('('));
  assert.ok(p.includes('(ו|מ|דא|א|כש|כ|ב|ש|ל|ה|ד)?(כ|ב|ש|ל|ה|ד)?(ה)?'));
  assert.ok(!p.includes('^'));
});

test('buildAdvancedQuery — מילים חלופיות מצטרפות כוריאציות', () => {
  const terms = buildAdvancedQuery(['מאימתי', 'קורין'], { 0: ['מאימתיי'] }, undefined);
  assert.equal(terms.length, 2);
  assert.equal(terms[0], '(מאימתי|מאימתיי)');
  assert.equal(terms[1], 'קורין');
});

test('buildAdvancedQuery — אפשרויות פר-מילה לפי מפתח word_i', () => {
  const terms = buildAdvancedQuery(['חכמה'], undefined, { 'חכמה_0': { 'קידומות דקדוקיות': true } });
  assert.equal(terms[0], '(ו|מ|דא|א|כש|כ|ב|ש|ל|ה|ד)?(כ|ב|ש|ל|ה|ד)?(ה)?חכמה');
});

test('getMaxCustomSpacing — המקסימום מכל המרווחים המותאמים', () => {
  assert.equal(getMaxCustomSpacing({ '0-1': '3', '1-2': '5' }, 3), 5);
  assert.equal(getMaxCustomSpacing({}, 2), 0);
});

test('prepareQueryParams — חיפוש רגיל: מילה בודדת slop 0', () => {
  const p = prepareQueryParams('חכמה', false, 0);
  assert.deepEqual(p, { regexTerms: ['חכמה'], effectiveSlop: 0, maxExpansions: 10 });
});

test('prepareQueryParams — כמה מילים: slop המרווח הכללי', () => {
  const p = prepareQueryParams('חכמה בינה', false, 2);
  assert.deepEqual(p, { regexTerms: ['חכמה', 'בינה'], effectiveSlop: 2, maxExpansions: 100 });
});

test('prepareQueryParams — מקורב: maxExpansions 50', () => {
  const p = prepareQueryParams('חכמה', true, 2);
  assert.deepEqual(p, { regexTerms: ['חכמה'], effectiveSlop: 2, maxExpansions: 50 });
});

test('prepareQueryParams — אפשרויות פר-מילה מחייבות regex ו-slop 0 ללא מרווח מותאם', () => {
  const p = prepareQueryParams('חכמה בינה', false, 2, undefined, undefined, { 'חכמה_0': { 'סיומות': true } });
  assert.equal(p.effectiveSlop, 0);
  assert.equal(p.regexTerms[0], 'חכמה.*');
  assert.equal(p.regexTerms[1], 'בינה');
});

test('prepareQueryParams — מרווח מותאם קובע את ה-slop האפקטיבי', () => {
  const p = prepareQueryParams('א ב ג', false, 2, { '0-1': '3', '1-2': '1' });
  assert.equal(p.effectiveSlop, 3);
});

test('calculateMaxExpansions — לפי אורך המילה הקצרה עם סיומות', () => {
  assert.equal(calculateMaxExpansions(false, 1, { searchOptions: { 'ב_0': { 'סיומות': true } }, words: ['ב'] }), 2000);
  assert.equal(calculateMaxExpansions(false, 1, { searchOptions: { 'אברהם_0': { 'סיומות': true } }, words: ['אברהם'] }), 5000);
  assert.equal(calculateMaxExpansions(false, 1), 10);
  assert.equal(calculateMaxExpansions(true, 1), 50);
});

test('toSubscript — ספרות כתת-כתב', () => {
  assert.equal(toSubscript('12'), '₁₂');
});
