// Run: npx tsx scripts/check-cloud-store.ts
import assert from 'node:assert/strict';
import { diffWorkspace, withDeviceRecords } from '../src/services/cloudStore';
import { createEmptyDatabase } from '../src/services/dataService';
import type { MindSpaceDatabase, Note } from '../src/types/mindspace';

const note = (id: string, title: string, updatedAt: string): Note =>
  ({ id, title, content: '', tags: [], pinned: false, projectId: null, isJournalEntry: false, journalDate: null,
     createdAt: updatedAt, updatedAt, archived: false }) as Note;
const db = (notes: Note[]): MindSpaceDatabase => ({ ...createEmptyDatabase(), notes });
const ids = (s?: Set<string>) => [...(s || [])].sort();
const T1 = '2026-11-20T10:00:00Z', T2 = '2026-11-21T10:00:00Z';

// A save writes only what it changed: edited + added docs, deleted ids, nothing else.
{
  const prev = db([note('a', 'A', T1), note('b', 'B', T1), note('c', 'C', T1)]);
  const next = db([note('a', 'A edited', T2), note('b', 'B', T1), note('d', 'D', T2)]);
  const { upload, remove } = diffWorkspace(prev, next);
  assert.deepEqual(ids(upload.notes), ['a', 'd']);
  assert.deepEqual(ids(remove.notes), ['c']);
  assert.equal(upload.tasks, undefined);
  assert.equal(upload.settings, undefined);
}

// Synced settings changes upload the settings doc; device-only ones don't.
{
  const prev = db([]);
  const next = { ...prev, settings: { ...prev.settings, storageMode: 'cloud' as const } };
  assert.equal(diffWorkspace(prev, next).upload.settings, undefined);
  const named = { ...prev, settings: { ...prev.settings, userName: 'Sam' } };
  assert.deepEqual(ids(diffWorkspace(prev, named).upload.settings), ['settings_default']);
}

// Moving a device's own copy into the cloud never drops or downgrades cloud data.
{
  const cloud = db([note('a', 'A cloud new', T2), note('b', 'B cloud', T1)]);
  const device = db([note('a', 'A device old', T1), note('p', 'P device', T1)]);
  const merged = withDeviceRecords(cloud, device);
  assert.deepEqual(merged.notes.map((n) => n.title).sort(), ['A cloud new', 'B cloud', 'P device']);
  assert.deepEqual(ids(diffWorkspace(cloud, merged).remove.notes), []);
  const newer = withDeviceRecords(cloud, db([note('b', 'B device newer', T2)]));
  assert.equal(newer.notes.find((n) => n.id === 'b')?.title, 'B device newer');
}

console.log('cloud store: all checks passed');
process.exit(0);
