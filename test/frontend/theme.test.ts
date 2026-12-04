import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyTheme, paletteFor } from '../../src/utils/theme';

test('changing the selected seed changes the complete light color palette', () => {
  const red = paletteFor('#F44336', 'light');
  const blue = paletteFor('#2196F3', 'light');

  for (const key of [
    '--c-primary',
    '--c-primary-container',
    '--c-secondary',
    '--c-surface',
    '--c-panel',
    '--c-topbar',
    '--c-card',
  ]) {
    assert.notEqual(red[key], blue[key], `expected ${key} to follow the selected seed`);
  }
});

test('changing the selected seed changes the complete dark color palette', () => {
  const red = paletteFor('#F44336', 'dark');
  const blue = paletteFor('#2196F3', 'dark');

  for (const key of [
    '--c-primary',
    '--c-primary-container',
    '--c-secondary',
    '--c-surface',
    '--c-panel',
    '--c-topbar',
    '--c-card',
  ]) {
    assert.notEqual(red[key], blue[key], `expected ${key} to follow the selected seed`);
  }
});

test('applyTheme writes the selected palette to the document root', () => {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const properties = new Map<string, string>();
  let activeTheme = '';

  const fakeDocument = {
    documentElement: {
      setAttribute: (name: string, value: string) => {
        if (name === 'data-theme') activeTheme = value;
      },
      style: {
        setProperty: (name: string, value: string) => properties.set(name, value),
        removeProperty: (name: string) => properties.delete(name),
      },
    },
  };

  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: fakeDocument,
  });

  try {
    applyTheme('light', '#F44336');
    const redPrimary = properties.get('--c-primary');
    const redSurface = properties.get('--c-surface');

    applyTheme('light', '#2196F3');
    assert.equal(activeTheme, 'light');
    assert.notEqual(properties.get('--c-primary'), redPrimary);
    assert.notEqual(properties.get('--c-surface'), redSurface);
  } finally {
    if (originalDocument) {
      Object.defineProperty(globalThis, 'document', originalDocument);
    } else {
      Reflect.deleteProperty(globalThis, 'document');
    }
  }
});
