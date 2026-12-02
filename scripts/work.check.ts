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
