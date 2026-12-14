import assert from 'node:assert/strict';
import { buildStandup, tagsOf, stripTags } from '../src/utils/work.ts';
const base = { kind: 'task', doneAt: null, blockReason: '', carriedFrom: null, createdAt: '', updatedAt: '', archived: false } as const;
const items: any[] = [
  { ...base, id: '1', date: '2026-11-27', text: 'Ship login #auth', status: 'done' }, // Friday
  { ...base, id: '2', date: '2026-11-30', text: 'Fix sync', status: 'open' },
  { ...base, id: '3', date: '2026-11-30', text: 'Review PR', status: 'blocked', blockReason: 'waiting on design' },
  { ...base, id: '4', date: '2026-11-30', text: 'idea', status: 'open', kind: 'note' },
];
const s = buildStandup(items, '2026-11-30');
assert.match(s, /^Fri.*27.*:\n• Ship login\n/); // Monday standup picks up Friday
assert.match(s, /Today:\n• Fix sync\n/);
assert.ok(!s.includes('idea'), 'notes stay out of standup');
assert.match(s, /Blockers:\n• Review PR \(waiting on design\)$/);
assert.deepEqual(tagsOf('a #Infra b #team-x'), ['infra', 'team-x']);
assert.equal(stripTags('fix bug #infra now'), 'fix bug now');
console.log('WORK_CHECKS_OK');

// Steps: the task finishes itself when the last step is ticked, and reopens if a step is unticked.
{
  const { withSteps } = await import('../src/utils/work');
  const t = { id: 'w', text: 'Ship', kind: 'task', status: 'open', date: '2026-12-14', doneAt: null, blockReason: '', carriedFrom: null, createdAt: '', updatedAt: '', archived: false } as any;
  const a = { id: 'a', text: 'A', done: true }, b = { id: 'b', text: 'B', done: false };
  assert.deepEqual(withSteps(t, [a, b]), { subtasks: [a, b] });
  const fin = withSteps(t, [a, { ...b, done: true }], 'NOW');
  assert.equal(fin.status, 'done'); assert.equal(fin.doneAt, 'NOW');
  const back = withSteps({ ...t, status: 'done', doneAt: 'NOW' }, [a, b]);
  assert.equal(back.status, 'open'); assert.equal(back.doneAt, null);
  assert.deepEqual(withSteps({ ...t, status: 'blocked' }, [a, b]), { subtasks: [a, b] });
  console.log('STEP_CHECKS_OK');
}
