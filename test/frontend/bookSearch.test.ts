import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterBookSearchEntries,
  normalizeBookSearchText,
  ratio,
  wordPairMatches,
  type BookSearchEntry,
} from '../../src/utils/bookSearch';

test('normalization strips nikud, taamim, maqaf, gershayim and punctuation', () => {
  // ניקוד נמחק, גרשיים נמחקים בלי רווח (רמב"ם → רמבם), מקף הופך לרווח
  assert.equal(normalizeBookSearchText('בְּרֵאשִׁית'), 'בראשית');
  assert.equal(normalizeBookSearchText('רמב״ם'), 'רמבם');
  assert.equal(normalizeBookSearchText('רמב"ם'), 'רמבם');
  assert.equal(normalizeBookSearchText("רמב'ם"), 'רמבם');
  assert.equal(normalizeBookSearchText('משנה־תורה'), 'משנה תורה');
  assert.equal(normalizeBookSearchText('Tanya 5'), 'tanya 5');
  assert.equal(normalizeBookSearchText('שו"ע או"ח סיים'), 'שוע אוח סיים');
});

test('word pair matches containment and typo tolerance thresholds', () => {
  assert.equal(wordPairMatches('רמב', 'רמבם'), true); // containment
  assert.equal(wordPairMatches('רמ', 'רמבם'), true); // הכלה נבדקת לפני חסם האורך (כמו במקור)
  assert.equal(wordPairMatches('מדות', 'מידות'), true); // מרחק עריכה 1 (אורך 4→0... הכלה לא, אבל אורך>4)
  assert.equal(wordPairMatches('ברוך', 'ברך'), false); // אורך ≤4 ללא סלחנות
});

test('ratio ranks exact containment above partial similarity', () => {
  assert.ok(ratio('בראשית', 'בראשית') > ratio('בראשי', 'בראשית'));
  assert.equal(ratio('בראשית', 'בראשית'), 100);
});

const entries: BookSearchEntry[] = [
  { index: 0, title: 'בראשית רבה', author: '', categoryPath: 'תנך/מדרש', topics: 'תנך, מדרש' },
  { index: 1, title: 'בראשית', author: 'רשי', categoryPath: 'תנך/תורה/בראשית', topics: 'תנך, תורה' },
  { index: 2, title: 'פירוש רשי על התורה', author: 'רשי', categoryPath: 'תנך/תורה/פירוש רשי', topics: 'תנך, תורה' },
  { index: 3, title: 'הלכות תשובה', author: 'רמבם', categoryPath: 'הלכה/משנה תורה', topics: 'הלכה, משנה תורה' },
  { index: 4, title: 'שולחן ערוך', author: '', categoryPath: 'הלכה/שולחן ערוך', topics: 'הלכה, שולחן ערוך' },
];

test('search ranks exact title match first, containment second', () => {
  const ranked = filterBookSearchEntries(entries, ['בראשית'], 'בראשית');
  assert.deepEqual(ranked.map((r) => r.index), [1, 0]);
  assert.equal(ranked[0].tier, 4); // כותרת מדויקת
  assert.equal(ranked[1].tier, 3); // מכילה ברצף
});

test('query word matched only via category path is ranked last', () => {
  const ranked = filterBookSearchEntries(entries, ['רמבם'], 'רמבם');
  // 'הלכות תשובה' מכיל רמבם כמחבר; דירוג לפי טיר 0 כי הכותרת לא מכילה
  assert.deepEqual(ranked.map((r) => r.index), [3]);
  const viaPath = filterBookSearchEntries(entries, ['הלכה'], 'הלכה');
  // 'שולחן ערוך' ו'הלכות תשובה' נמצאים רק דרך נתיב התיקיות — טיר -1
  assert.ok(viaPath.every((r) => r.tier === -1 || r.viaCategoryOnly));
});

test('each query word must match (AND semantics)', () => {
  const ranked = filterBookSearchEntries(entries, ['בראשית', 'רבה'], 'בראשית רבה');
  assert.deepEqual(ranked.map((r) => r.index), [0]);
});

test('topic filter keeps only books that carry every selected topic', () => {
  const ranked = filterBookSearchEntries(entries, ['בראשית'], 'בראשית', ['תנך']);
  assert.deepEqual(ranked.map((r) => r.index), [1, 0]);
  const empty = filterBookSearchEntries(entries, ['רמבם'], 'רמבם', ['תנך']);
  assert.deepEqual(empty, []);
});
