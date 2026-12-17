import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectLinkAnchorSides,
  computeDeclaredBaseFamily,
  parseLinkAnchorSpans,
  resolveSourceDeclaredBase,
  type LinkAnchorRow,
} from '../../src/utils/readerLinkAnchorData';

test('parseLinkAnchorSpans decodes, drops malformed parts and sorts by position', () => {
  assert.deepEqual(parseLinkAnchorSpans('5:10:א;2::'), [
    { start: 2 },
    { start: 5, end: 10, label: 'א' },
  ]);
  assert.deepEqual(parseLinkAnchorSpans('7::א:ב'), [{ start: 7, label: 'א:ב' }]);
  assert.deepEqual(parseLinkAnchorSpans('3:12'), [{ start: 3, end: 12 }]);
  assert.deepEqual(parseLinkAnchorSpans(''), []);
  assert.deepEqual(parseLinkAnchorSpans(null), []);
  assert.deepEqual(parseLinkAnchorSpans(undefined), []);
});

test('parseLinkAnchorSpans skips invalid entries but keeps the valid rest', () => {
  assert.deepEqual(parseLinkAnchorSpans('x:1;;-4:2:bad;9:'), [{ start: 9 }]);
});

test('collectLinkAnchorSides groups rows by link and side with sorted spans', () => {
  const rows: LinkAnchorRow[] = [
    { linkId: 3, side: 0, charStart: 5, charEnd: 10, label: 'א', spans: '5:10:א' },
    { linkId: 3, side: 1, charStart: 2, charEnd: null, label: null, spans: '2::;9:14:ב' },
    { linkId: '7', side: 0, charStart: 1, charEnd: null, label: null, spans: '1::;4::' },
    { linkId: 8, side: 1, charStart: 4, charEnd: 6, label: 'ג', spans: null },
    { linkId: 9, side: 0, charStart: -1, charEnd: null, label: null, spans: '-1::' },
  ];
  const byLink = collectLinkAnchorSides(rows);
  assert.deepEqual(byLink.get('3')?.[0], [{ start: 5, end: 10, label: 'א' }]);
  assert.deepEqual(byLink.get('3')?.[1], [{ start: 2 }, { start: 9, end: 14, label: 'ב' }]);
  assert.deepEqual(byLink.get('7')?.[0], [{ start: 1 }, { start: 4 }]);
  assert.equal(byLink.get('7')?.[1], undefined);
  // spans חסר מתקבלים מהעוגן הראשון עצמו (charStart/charEnd/label).
  assert.deepEqual(byLink.get('8')?.[1], [{ start: 4, end: 6, label: 'ג' }]);
  // שורת עוגן פגומה (charStart שלילי) נפסלת.
  assert.equal(byLink.get('9'), undefined);
});

test('collectLinkAnchorSides treats any side other than 1 as the source side', () => {
  const byLink = collectLinkAnchorSides([
    { linkId: 1, side: 0, charStart: 3, spans: '3::' },
    { linkId: 2, side: 2, charStart: 3, spans: '3::' },
  ]);
  assert.deepEqual(byLink.get('1')?.[0], [{ start: 3 }]);
  assert.deepEqual(byLink.get('2')?.[0], [{ start: 3 }]);
  assert.equal(byLink.get('2')?.[1], undefined);
});

test('computeDeclaredBaseFamily collects bases transitively and sibling declarers, excluding self', () => {
  const edges = [
    { bookId: 2, baseId: 1 }, // רש״י על בראשית מצהיר על בראשית
    { bookId: 3, baseId: 2 }, // גור אריה על רש״י — מפרש-על-מפרש
    { bookId: 5, baseId: 1 }, // ספר אחר שמצהיר על בראשית גם כן
    { bookId: 4, baseId: 9 }, // משפחה אחרת לגמרי
  ];
  // משפחת רש״י (2): הבסיס ישירות (1) ומצהירים על אותו בסיס (5). מי שמצהיר
  // על רש״י עצמו (3) אינו במשפחה של רש״י — 2 אינו אב-קדמון של עצמו:
  const familyOfRashi = computeDeclaredBaseFamily(edges, 2);
  assert.ok(familyOfRashi.has('1'));
  assert.ok(familyOfRashi.has('5'));
  assert.ok(!familyOfRashi.has('3'));
  assert.ok(!familyOfRashi.has('2'));
  assert.ok(!familyOfRashi.has('4'));
  assert.ok(!familyOfRashi.has('9'));
  // משפחת גור אריה (3): הבסיסים הטרנזיטיביים (2,1) והאחים המצהירים עליהם (5):
  const familyOfGur = computeDeclaredBaseFamily(edges, 3);
  assert.ok(familyOfGur.has('2'));
  assert.ok(familyOfGur.has('1'));
  assert.ok(familyOfGur.has('5'));
  assert.ok(!familyOfGur.has('3'));
  assert.ok(!familyOfGur.has('4'));
});

test('computeDeclaredBaseFamily handles cycles and empty declarations', () => {
  const cyclic = [
    { bookId: 1, baseId: 2 },
    { bookId: 2, baseId: 1 },
    { bookId: 1, baseId: 3 },
  ];
  const family = computeDeclaredBaseFamily(cyclic, 1);
  assert.ok(family.has('2'));
  assert.ok(family.has('3'));
  assert.equal(computeDeclaredBaseFamily([], 1).size, 0);
  // ספר שאינו מצהיר על בסיס — משפחה ריקה:
  assert.equal(computedSize(cyclic, 7), 0);
});

function computedSize(edges: Array<{ bookId: number; baseId: number }>, bookId: number): number {
  return computeDeclaredBaseFamily(edges, bookId).size;
}

test('resolveSourceDeclaredBase mirrors _markDeclaredBaseSources', () => {
  const family = new Set(['1', '5']);
  // provenance חיובי — בסיס מוצהר ללא תלות במשפחה:
  assert.equal(resolveSourceDeclaredBase(2, undefined, '9'), true);
  assert.equal(resolveSourceDeclaredBase(1, family, '9'), true);
  // provenance 0 — הכרעה לפי המשפחה:
  assert.equal(resolveSourceDeclaredBase(0, family, '1'), true);
  assert.equal(resolveSourceDeclaredBase(0, family, '2'), false);
  // אין משפחה (הספר אינו מצהיר על בסיס) — אין הצהרה:
  assert.equal(resolveSourceDeclaredBase(0, new Set(), '1'), undefined);
  assert.equal(resolveSourceDeclaredBase(0, undefined, '1'), undefined);
  assert.equal(resolveSourceDeclaredBase(null, family, '1'), true);
});
