import type { ReaderSettings } from '../types';

/**
 * Merge settings returned by the server without rolling back a color explicitly
 * selected on this browser. The browser preference is marked as explicit when
 * the user picks a seed color, and remains the source of truth across reloads.
 */
export function mergeRemoteReaderSettings(
  current: ReaderSettings,
  remote: Partial<ReaderSettings>,
  preserveLocalSeedColor: boolean,
): ReaderSettings {
  const merged = { ...current, ...remote } as ReaderSettings;

  if (preserveLocalSeedColor && typeof current.seedColor === 'string') {
    merged.seedColor = current.seedColor;
  }

  return merged;
}
