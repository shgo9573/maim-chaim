import assert from 'node:assert/strict';
import test from 'node:test';
import { sysLogger } from '../../src/services/logger';

test('LoggerService.warn records a structured warning', () => {
  const originalWarn = console.warn;
  console.warn = () => undefined;
  try {
    const entry = sysLogger.warn('Database', 'optional note table unavailable', { bookId: 12 });
    assert.equal(entry.level, 'warn');
    assert.equal(entry.category, 'Database');
    assert.equal(entry.message, 'optional note table unavailable');
    assert.equal(sysLogger.getLogs()[0].id, entry.id);
  } finally {
    console.warn = originalWarn;
  }
});
