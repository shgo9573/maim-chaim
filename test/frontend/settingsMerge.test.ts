import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SETTINGS } from '../../src/types';
import { mergeRemoteReaderSettings } from '../../src/utils/settingsMerge';

const settingsWithSeed = (seedColor?: string) => ({
  ...DEFAULT_SETTINGS,
  ...(seedColor ? { seedColor } : {}),
});

test('a stale server color cannot overwrite a color selected on this browser', () => {
  const local = settingsWithSeed('#2196F3');
  const merged = mergeRemoteReaderSettings(
    local,
    { seedColor: '#4CAF50', fontSize: 18 },
    true,
  );

  assert.equal(merged.seedColor, '#2196F3');
  assert.equal(merged.fontSize, 18);
});

test('server color is loaded when this browser has no explicit color choice', () => {
  const local = settingsWithSeed();
  const merged = mergeRemoteReaderSettings(
    local,
    { seedColor: '#F44336' },
    false,
  );

  assert.equal(merged.seedColor, '#F44336');
});

test('legacy forced green from the previous release is ignored', () => {
  const local = settingsWithSeed();
  const merged = mergeRemoteReaderSettings(
    local,
    { seedColor: '#4CAF50' },
    false,
  );

  assert.equal(merged.seedColor, undefined);
});

test('an explicitly selected green color is protected from stale server data', () => {
  const local = settingsWithSeed('#4CAF50');
  const merged = mergeRemoteReaderSettings(
    local,
    { seedColor: '#2196F3' },
    true,
  );

  assert.equal(merged.seedColor, '#4CAF50');
});

test('reset state without a seed does not import an old server color', () => {
  const local = settingsWithSeed();
  const merged = mergeRemoteReaderSettings(
    local,
    { seedColor: '#2196F3' },
    true,
  );

  assert.equal(merged.seedColor, undefined);
});
