import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendHeRefRangeSuffix,
  pickLinkRangeEnd,
  readerLinkRangeEndSide,
  type LinkRangeRow,
} from '../../src/utils/readerLinkRange';

const rangeRow = (
  linkId: number | string,
  side: number,
  heRef: string | null,
  endLineIndex: number | null,
): LinkRangeRow => ({ linkId, side, heRef, endLineIndex });

test('readerLinkRangeEndSide mirrors the source panelSide: the range end sits on the destination side', () => {
  assert.equal(readerLinkRangeEndSide('outgoing'), 1);
  assert.equal(readerLinkRangeEndSide('incoming'), 0);
});

test('pickLinkRangeEnd matches by linkId (string or number) and destination side only', () => {
  const rows = [
    rangeRow(1, 1, 'רש"י על בראשית, פרק א, ב,', 2),
    rangeRow(1, 0, 'בראשית, פרק א, א,', 1),
    rangeRow(2, 1, 'אחר, א,', 4),
  ];
  assert.deepEqual(
    pickLinkRangeEnd(rows, 1, readerLinkRangeEndSide('outgoing')),
    { heRef: 'רש"י על בראשית, פרק א, ב,', lineEnd: 2 },
  );
  assert.deepEqual(
    pickLinkRangeEnd(rows, 1, readerLinkRangeEndSide('incoming')),
    { heRef: 'בראשית, פרק א, א,', lineEnd: 1 },
  );
  assert.deepEqual(pickLinkRangeEnd(rows, '2', 1), { heRef: 'אחר, א,', lineEnd: 4 });
  assert.equal(pickLinkRangeEnd(rows, 3, 1), null);
  assert.equal(pickLinkRangeEnd(rows, 2, 0), null);
});

test('pickLinkRangeEnd keeps the latest end on duplicate rows and tolerates missing values', () => {
  const rows = [
    rangeRow(1, 1, 'ראשון, א,', 2),
    rangeRow(1, 1, 'מאוחר, א,', 5),
    rangeRow(1, 1, 'שווה, א,', 5),
  ];
  assert.deepEqual(pickLinkRangeEnd(rows, 1, 1), { heRef: 'מאוחר, א,', lineEnd: 5 });
  assert.deepEqual(pickLinkRangeEnd([rangeRow(1, 1, 'רק כתובת, א,', null)], 1, 1), { heRef: 'רק כתובת, א,' });
  assert.deepEqual(pickLinkRangeEnd([rangeRow(1, 1, null, 3), rangeRow(1, 1, 'כתובת', null)], 1, 1), { lineEnd: 3 });
  assert.deepEqual(pickLinkRangeEnd([rangeRow(1, 1, '  רווח, א,  ', 4)], 1, 1), { heRef: 'רווח, א,', lineEnd: 4 });
  assert.equal(pickLinkRangeEnd([rangeRow(1, 1, null, null)], 1, 1), null);
  assert.equal(pickLinkRangeEnd([], 1, 1), null);
});

test('appendHeRefRangeSuffix appends the shared-prefix tail like _rangeDisplaySuffix', () => {
  // רק הרכיב האחרון שונה — «–קצה»:
  assert.equal(
    appendHeRefRangeSuffix('משנה ברורה, יח, י, ב', 'משנה ברורה, יח, י, ג'),
    'משנה ברורה, יח, י, ב–ג',
  );
  // תחילית משותפת עם רכיב סוף כולל פסיק נגרר — בדיוק כאלגוריתם המקור:
  assert.equal(
    appendHeRefRangeSuffix('בראשית, פרק א, ג,', 'בראשית, פרק א, ה,'),
    'בראשית, פרק א, ג,–ה,',
  );
  // כתובות שונות לגמרי — « – כתובת מלאה»:
  assert.equal(appendHeRefRangeSuffix('ברכות ב', 'עירית ג'), 'ברכות ב – עירית ג');
  // שם הספר שונה אבל שני רכיבים — אין תחילית משותפת אחרי הפסיק הראשון:
  assert.equal(
    appendHeRefRangeSuffix('שולחן ערוך, אורח חיים', 'משנה ברורה, אורח חיים'),
    'שולחן ערוך, אורח חיים – משנה ברורה, אורח חיים',
  );
});

test('appendHeRefRangeSuffix has no suffix for missing, equal or empty refs', () => {
  assert.equal(appendHeRefRangeSuffix('בראשית, פרק א, ג,', undefined), 'בראשית, פרק א, ג,');
  assert.equal(appendHeRefRangeSuffix('בראשית, פרק א, ג,', null), 'בראשית, פרק א, ג,');
  assert.equal(appendHeRefRangeSuffix('בראשית, פרק א, ג,', 'בראשית, פרק א, ג,'), 'בראשית, פרק א, ג,');
  assert.equal(appendHeRefRangeSuffix('  ברכות ב ', null), 'ברכות ב');
  // התחלה ריקה — אין סיומת טווח (הקורא נופל לתווית «שורה N» שלו):
  assert.equal(appendHeRefRangeSuffix('', 'בראשית, פרק א, ה,'), '');
});
