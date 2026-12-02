import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectUserBackup, validateUserBackup } from '../../src/utils/userBackup';

const workspace = {
  id: 'workspace-1',
  name: 'לימוד',
  tabs: [
    { id: 'book-1', kind: 'book', bookId: 7, title: 'בראשית', line: 12 },
    { id: 'tool-1', kind: 'tool', toolId: 'builtin.gematria', title: 'מחשבון גימטריה' },
  ],
  activeTabId: 'book-1',
  isPinned: false,
};

function backup(overrides: Record<string, unknown> = {}) {
  return {
    type: 'otzaria_web_user_backup',
    version: '2.0.0',
    exportedAt: '2026-12-02T14:00:00.000Z',
    bookmarks: [],
    history: [],
    searches: [],
    notes: [],
    settings: {},
    workspaces: [workspace],
    currentWorkspace: 'workspace-1',
    ...overrides,
  };
}

test('backup inspection counts workspaces and accepts all persisted tab kinds', () => {
  const result = inspectUserBackup(backup());
  assert.equal(result.valid, true);
  if (!result.valid) return;
  assert.equal(result.summary.counts.workspaces, 1);
  assert.equal(result.summary.counts.total, 1);
  assert.deepEqual(result.summary.missingSections, []);
});

test('backup validation rejects malformed workspace tabs and invalid active workspace references', () => {
  const malformed = backup({
    workspaces: [{ ...workspace, tabs: [{ id: 'bad', kind: 'tool', title: 'כלי' }] }],
  });
  assert.equal(inspectUserBackup(malformed).valid, false);
  assert.equal(inspectUserBackup(backup({ currentWorkspace: 'missing' })).valid, false);
  assert.equal(inspectUserBackup(backup({
    workspaces: [{ ...workspace, activeTabId: 'missing' }],
  })).valid, false);
});

test('a legacy web backup without workspaces can merge but cannot replace local data', () => {
  const legacy = backup();
  delete (legacy as Record<string, unknown>).workspaces;
  delete (legacy as Record<string, unknown>).currentWorkspace;

  const inspection = inspectUserBackup(legacy);
  assert.equal(inspection.valid, true);
  if (!inspection.valid) return;
  assert.ok(inspection.summary.missingSections.includes('workspaces'));
  assert.equal(validateUserBackup(legacy, 'merge').valid, true);
  assert.equal(validateUserBackup(legacy, 'replace').valid, false);
});
