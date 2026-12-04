import type { ReaderSettings } from '../types';

const LEGACY_FORCED_GREEN_SEED = '#4CAF50';

/**
 * Merge settings returned by the server without rolling back a color explicitly
 * selected on this browser. The previous release accidentally wrote its forced
 * green default into user profiles; ignore that legacy value unless the user
 * explicitly selected green in the current color-preference system.
 */
export function mergeRemoteReaderSettings(
  current: ReaderSettings,
  remote: Partial<ReaderSettings>,
  preserveLocalSeedColor: boolean,
): ReaderSettings {
  const merged = { ...current, ...remote } as ReaderSettings;

  if (preserveLocalSeedColor) {
    if (typeof current.seedColor === 'string') {
      merged.seedColor = current.seedColor;
    } else {
      delete merged.seedColor;
    }
  } else if (
    typeof remote.seedColor === 'string' &&
    remote.seedColor.toUpperCase() === LEGACY_FORCED_GREEN_SEED &&
    typeof current.seedColor !== 'string'
  ) {
    delete merged.seedColor;
  }

  return merged;
}
