// Run: npx tsx scripts/check-insights.ts
import assert from 'node:assert/strict';
import { createEmptyDatabase } from '../src/services/dataService';
import { goalProgress, goalStatus, habitStreak, habitWeekCount } from '../src/utils/insights';
import { Goal, Habit, Project, Task } from '../src/types/mindspace';

const today = '2026-11-21';
const base = { createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z', archived: false };
const db = createEmptyDatabase();
const goal: Goal = { ...base, id: 'g1', name: 'Gain 5 kg', why: '', targetDate: null, status: 'Active' };
db.goals = [goal];

// Nothing linked: no activity.
assert.equal(goalStatus(goal, db, today).status, 'no activity');

// Habit: 3x a week, ticked today and the 2 days before.
const gym: Habit = { ...base, id: 'h1', name: 'Gym', timesPerWeek: 3, goalId: 'g1', checkins: ['2026-11-19', '2026-11-20', '2026-11-21'] };
db.habits = [gym];
assert.equal(habitWeekCount(gym, today), 3);
assert.equal(habitStreak(gym, today), 3);
assert.equal(habitStreak(gym, '2026-11-22'), 3, 'unticked today keeps yesterday’s streak');
assert.equal(goalStatus(goal, db, today).status, 'on track');

// Overdue linked task makes it behind.
const project: Project = { ...base, id: 'p1', name: 'Bulk', description: '', status: 'Active', startDate: null, targetDate: null, tags: [], milestones: [], goalId: 'g1' };
const task = (id: string, status: Task['status'], dueDate: string | null, completedAt: string | null): Task => ({
  ...base, id, title: id, description: '', priority: 'Medium', status, dueDate, reminderAt: null, projectId: 'p1', tags: [],
  estimatedMinutes: null, postponeCount: 0, completedAt, sourceBrainDumpId: null,
});
db.projects = [project];
db.tasks = [task('meal plan', 'To Do', '2026-11-18', null), task('buy oats', 'Done', null, '2026-11-20T10:00:00Z')];
const s = goalStatus(goal, db, today);
assert.equal(s.status, 'behind');
assert.match(s.reason, /meal plan/);

// Progress: 1 of 2 tasks (50%) and gym 3 of 12 in 4 weeks (25%) -> 38%.
assert.equal(goalProgress(goal, db, today).percent, 38);

// A habit under half its target is behind even with no overdue tasks.
db.tasks = [task('buy oats', 'Done', null, '2026-11-20T10:00:00Z')];
db.habits = [{ ...gym, timesPerWeek: 7, checkins: ['2026-11-21'] }];
assert.equal(goalStatus(goal, db, today).status, 'behind');

console.log('insights: all checks passed');

// Ask answers for a period are corrected against the real records.
{
  const { fixAskAnswer } = await import('../src/utils/insights');
  const records = [
    { id: 'a', type: 'task', title: 'Buy a water bottle', status: 'Done', completedAt: '2026-11-01' },
    { id: 'b', type: 'task', title: 'Interview users', status: 'Done', completedAt: '2026-11-04' },
    { id: 'c', type: 'task', title: 'Review copy', status: 'Done', completedAt: '2026-11-16' },
    { id: 'n', type: 'note', title: 'Some note', createdAt: '2026-11-03' },
  ] as any;
  const fixed = fixAskAnswer(
    'You finished these: - Interview users (2026-11-04) - Review copy (2026-11-16)',
    [{ id: 'b', type: 'task', title: 'Interview users' }, { id: 'c', type: 'task', title: 'Review copy' }],
    records,
    '2026-11-01',
    '2026-11-15'
  );
  assert.deepEqual(fixed.sources.map((s) => s.id), ['a', 'b'], 'drops out-of-range, adds missed of same kind, not notes');
  assert.equal(fixed.answer, 'You finished these:\n- Buy a water bottle (2026-11-01)\n- Interview users (2026-11-04)');
  const plain = fixAskAnswer('Found it.', [{ id: 'n', type: 'note', title: 'Some note' }], records);
  assert.equal(plain.answer, 'Found it.\n- Some note');
  const habit = fixAskAnswer('Gym 8 times this month.', [{ id: 'h', type: 'habit', title: 'Gym' }], [...records, { id: 'h', type: 'habit', title: 'Gym', checkins: [] }], '2026-11-01', '2026-11-30');
  assert.equal(habit.answer, 'Gym 8 times this month.', 'undated records keep the model answer');
  console.log('ask fix: all checks passed');
}
