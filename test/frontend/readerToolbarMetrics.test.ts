import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveReaderToolbarMetrics } from '../../src/utils/readerToolbarMetrics';

test('compact desktop reader toolbar uses 36px controls and 4px vertical padding', () => {
  assert.deepEqual(resolveReaderToolbarMetrics(true, false), {
    height: 44,
    buttonSize: 36,
    verticalPadding: 4,
  });
});

test('regular desktop reader toolbar uses 40px controls and 8px vertical padding', () => {
  assert.deepEqual(resolveReaderToolbarMetrics(false, false), {
    height: 56,
    buttonSize: 40,
    verticalPadding: 8,
  });
});

test('touch reader toolbar reserves 48px targets without adding compact padding', () => {
  assert.deepEqual(resolveReaderToolbarMetrics(true, true), {
    height: 44,
    buttonSize: 48,
    verticalPadding: 0,
  });
});

test('regular touch reader toolbar uses 48px targets and 4px vertical padding', () => {
  assert.deepEqual(resolveReaderToolbarMetrics(false, true), {
    height: 56,
    buttonSize: 48,
    verticalPadding: 4,
  });
});
