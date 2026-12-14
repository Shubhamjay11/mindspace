// Real Firestore rules check for Work items and their steps.
// Run: npx firebase-tools emulators:exec --only firestore --project demo-mindspace "npx tsx scripts/work-rules.emulator.ts"
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getFirestore, serverTimestamp, writeBatch } from 'firebase/firestore';
import { buildPayloads } from '../src/services/cloudSyncService';
import { createEmptyDatabase } from '../src/services/dataService';

const PROJECT = 'demo-mindspace';
const HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const uid = 'user_rules_test';

// The master user doc, written with admin rights (rules skipped) as signup would.
await fetch(`http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents/users?documentId=${uid}`, {
  method: 'POST',
  headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields: { uid: { stringValue: uid } } }),
});

const app = initializeApp({ projectId: PROJECT, apiKey: 'test' }, 'rules-test');
const db = getFirestore(app);
connectFirestoreEmulator(db, HOST.split(':')[0], Number(HOST.split(':')[1]), {
  mockUserToken: { user_id: uid, sub: uid, email: 't@example.test', email_verified: true },
});

const base = { kind: 'task', status: 'open', date: '2026-12-14', doneAt: null, blockReason: '', carriedFrom: null, createdAt: '2026-12-14T05:00:00.000Z', updatedAt: '2026-12-14T05:00:00.000Z', archived: false } as any;
const payloadOf = (w: any) => {
  const d = createEmptyDatabase();
  d.workItems = [w];
  return buildPayloads(d, uid, new Date().toISOString()).workItems[0].payload as any;
};
const ref = (id: string, owner = uid) => doc(db, 'users', owner, 'workItems', id);
// Same calls the app makes in cloudStore.ts.
const create = (p: any, owner = uid) => {
  const b = writeBatch(db);
  b.set(ref(p.id, owner), { ...p, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return b.commit();
};
const update = (p: any) => {
  const b = writeBatch(db);
  b.update(ref(p.id), { ...p, updatedAt: serverTimestamp() });
  return b.commit();
};
const results: string[] = [];
async function expect(name: string, ok: boolean, run: () => Promise<unknown>) {
  let allowed = true;
  try {
    await run();
  } catch (e: any) {
    if (e?.code !== 'permission-denied') throw e;
    allowed = false;
  }
  results.push(`${allowed === ok ? 'PASS' : 'FAIL'}  ${name} (${allowed ? 'allowed' : 'denied'})`);
}

const steps = [{ id: 'step_1', text: 'One', done: false }, { id: 'step_2', text: 'Two', done: false }];
const withSteps = payloadOf({ ...base, id: 'work_steps', text: 'Has steps', subtasks: steps });
await expect('create a task with steps', true, () => create(withSteps));
await expect('tick one step', true, () => update({ ...withSteps, subtasks: [{ ...steps[0], done: true }, steps[1]] }));
await expect('tick last step, task done', true, () =>
  update({ ...withSteps, status: 'done', doneAt: new Date().toISOString(), subtasks: steps.map((s) => ({ ...s, done: true })) })
);
await expect('remove a step', true, () => update({ ...withSteps, subtasks: [steps[1]] }));

const old = payloadOf({ ...base, id: 'work_old', text: 'Saved before steps existed' });
delete old.subtasks;
await expect('create an old-style task with no steps field', true, () => create(old));
await expect('add steps to that old task', true, () => update({ ...old, subtasks: steps }));

await expect('31 steps is refused', false, () => create({ ...payloadOf({ ...base, id: 'work_many', text: 'Too many' }), subtasks: Array.from({ length: 31 }, (_, i) => ({ id: `s${i}`, text: 'x', done: false })) }));
await expect('steps as text is refused', false, () => create({ ...payloadOf({ ...base, id: 'work_bad', text: 'Bad' }), subtasks: 'not a list' }));
await expect("writing to another person's work is refused", false, () => create(payloadOf({ ...base, id: 'work_other', text: 'Not mine' }), 'someone_else'));

console.log(results.join('\n'));
assert.ok(results.every((r) => r.startsWith('PASS')), 'some rules checks failed');
console.log('WORK_RULES_OK');
process.exit(0);
