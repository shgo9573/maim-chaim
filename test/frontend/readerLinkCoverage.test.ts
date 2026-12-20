import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dedupeReaderLinkRows,
  readerLinkCoverageSide,
  type ReaderLinkDirection,
} from '../../src/utils/readerLinkCoverage';

type FakeLinkRow = {
  id: number | string | null;
  direction: ReaderLinkDirection;
  label: string;
};

const row = (
  id: number | string | null,
  direction: ReaderLinkDirection,
  label: string,
): FakeLinkRow => ({ id, direction, label });

test('readerLinkCoverageSide maps the displayed side: outgoing → 0 (source side), incoming → 1 (target side)', () => {
  assert.equal(readerLinkCoverageSide('outgoing'), 0);
  assert.equal(readerLinkCoverageSide('incoming'), 1);
});

test('dedupe keeps the first row per (id, direction): the direct arm wins over the coverage arm with its own payload', () => {
  const rows = [
    row(102, 'outgoing', 'ישיר'),
    row(102, 'outgoing', 'כיסוי'),
    row(1, 'incoming', 'ישיר נכנס'),
    row(1, 'incoming', 'כיסוי נכנס'),
  ];
  assert.deepEqual(dedupeReaderLinkRows(rows), [
    row(102, 'outgoing', 'ישיר'),
    row(1, 'incoming', 'ישיר נכנס'),
  ]);
});

test('a link covered on both sides of a same-book link appears once, from the outgoing direction', () => {
  const rows = [
    row(3, 'incoming', 'נכנס ראשון'),
    row(3, 'outgoing', 'יוצא'),
    row(7, 'incoming', 'אחר נכנס'),
    row(7, 'outgoing', 'אחר יוצא'),
    row(9, 'outgoing', 'יוצא בלבד'),
  ];
  assert.deepEqual(dedupeReaderLinkRows(rows), [
    row(3, 'outgoing', 'יוצא'),
    row(7, 'outgoing', 'אחר יוצא'),
    row(9, 'outgoing', 'יוצא בלבד'),
  ]);
});

test('dedup is identity-based, not order-based: incoming rows are dropped even when they arrive first', () => {
  const rows = [
    row(5, 'incoming', 'נכנס לפני'),
    row(5, 'outgoing', 'יוצא אחרי'),
  ];
  assert.deepEqual(dedupeReaderLinkRows(rows), [row(5, 'outgoing', 'יוצא אחרי')]);
});

test('string and number ids of the same value dedup together', () => {
  const rows = [
    row('102', 'outgoing', 'מחרוזת'),
    row(102, 'outgoing', 'מספר'),
    row(104, 'incoming', 'מספר נכנס'),
    row('104', 'incoming', 'מחרוזת נכנסת'),
  ];
  assert.deepEqual(dedupeReaderLinkRows(rows), [
    row('102', 'outgoing', 'מחרוזת'),
    row(104, 'incoming', 'מספר נכנס'),
  ]);
});

test('rows without a usable id are never deduped and pass through in order', () => {
  const rows = [
    row(null, 'outgoing', 'חסר'),
    row(null, 'outgoing', 'חסר שני'),
    row('', 'incoming', 'ריק'),
    row(undefined as unknown as null, 'incoming', 'לא מוגדר'),
    row(11, 'outgoing', 'תקין'),
  ];
  assert.deepEqual(dedupeReaderLinkRows(rows), rows);
});

test('coverage-only and unique rows pass through unchanged with order preserved', () => {
  const rows = [
    row(2, 'outgoing', 'יוצא'),
    row(1, 'incoming', 'נכנס'),
    row(3, 'outgoing', 'כיסוי יוצא'),
    row(4, 'incoming', 'כיסוי נכנס'),
  ];
  assert.deepEqual(dedupeReaderLinkRows(rows), rows);
});

test('an incoming id that also exists as outgoing is dropped while other incoming rows of different links survive', () => {
  const rows = [
    row(31, 'outgoing', 'יוצא א'),
    row(32, 'incoming', 'נכנס א'),
    row(31, 'incoming', 'נכנס כפול'),
    row(33, 'incoming', 'נכנס ב'),
  ];
  assert.deepEqual(dedupeReaderLinkRows(rows), [
    row(31, 'outgoing', 'יוצא א'),
    row(32, 'incoming', 'נכנס א'),
    row(33, 'incoming', 'נכנס ב'),
  ]);
});
