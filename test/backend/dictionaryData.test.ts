import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  normalizeDictionaryTerm,
  rankAramaicEntries,
  searchAcronyms,
  PESHITA_DICTIONARY,
} from '../../src/services/dictionaryData.js';

test('normalizeDictionaryTerm strips nikud, gershayim and folds spaces', () => {
  assert.equal(normalizeDictionaryTerm('רַבִּי מֵאִיר'), 'רבי מאיר');
  assert.equal(normalizeDictionaryTerm('רשב"י'), 'רשבי');
  assert.equal(normalizeDictionaryTerm('רשב״י'), 'רשבי');
  assert.equal(normalizeDictionaryTerm("בעל עקרי׳"), 'בעל עקרי');
  assert.equal(normalizeDictionaryTerm('  א־ב   ג  '), 'אב ג'); // מקף (U+05BE) מוסר כמו בפיצול המילים בתוכנה
});

test('rankAramaicEntries orders exact before prefix before contains, peshita first on ties', () => {
  const dictMap = {
    [PESHITA_DICTIONARY]: [
      { 'פשיטא בדבר': 'מכיל' },
      { 'איפשיטא לן': 'מכיל אחר' },
      { 'פשיטא': 'מדויק' },
    ],
    'מילון שיח ישראל': [
      { 'פשיטא': 'מדויק שיח' },
      { 'פשיטאי': 'מתחיל' },
    ],
  };
  const ranked = rankAramaicEntries(dictMap, 'פשיטא');
  assert.deepEqual(
    ranked.map((r) => `${r.aramaic}|${r.dictionary}`),
    [
      'פשיטא|מילון פשיטא',
      'פשיטא|מילון שיח ישראל',
      'פשיטא בדבר|מילון פשיטא',
      'פשיטאי|מילון שיח ישראל',
      'איפשיטא לן|מילון פשיטא',
    ],
  );
});

test('rankAramaicEntries keeps input order for equal keys', () => {
  const dictMap = {
    [PESHITA_DICTIONARY]: [
      { 'אא"ב': 'ראשון' },
      { 'אאב': 'שני' },
    ],
  };
  const ranked = rankAramaicEntries(dictMap, 'אא"ב');
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].hebrew, 'ראשון');
  assert.equal(ranked[1].hebrew, 'שני');
});

test('rankAramaicEntries returns empty for empty query', () => {
  assert.deepEqual(rankAramaicEntries({ [PESHITA_DICTIONARY]: [{ א: 'ב' }] }, '   '), []);
});

test('searchAcronyms groups exact, starts-with and contains', () => {
  const acronyms = {
    'רשב"י': ['רבי שמעון בן יוחאי'],
    'רשבי"ם': ['רשימת בני יוחאי מעלה'],
    'מרשב"י': ['לא התחלה'],
  };
  const results = searchAcronyms(acronyms, 'רשב"י');
  assert.deepEqual(results.map((r) => r.acronym), ['רשב"י', 'רשבי"ם', 'מרשב"י']);
  assert.deepEqual(results[0].meanings, ['רבי שמעון בן יוחאי']);
});

test('searchAcronyms returns empty for empty query', () => {
  assert.deepEqual(searchAcronyms({ א: ['ב'] }, ''), []);
});
