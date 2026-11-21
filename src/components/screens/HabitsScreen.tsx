import React, { useEffect, useState } from 'react';
import { Check, Flame, Pencil, Plus, Repeat } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Habit } from '../../types/mindspace';
import { addDaysToDateKey, getLocalDateKey } from '../../utils/date';
import { habitStreak, habitWeekCount } from '../../utils/insights';
import { BottomSheet } from '../ui/BottomSheet';
import { Chip } from './GoalsScreen';

const field = 'w-full min-h-[48px] px-3.5 rounded-2xl bg-subtle text-[16px] text-ink focus:outline-none focus:ring-2 focus:ring-accent/40';
const primaryBtn =
  'min-h-[48px] px-5 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-40 text-white text-[15px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none';

export const frequencyLabel = (n: number) => (n >= 7 ? 'Every day' : `${n}× a week`);

export const HabitsScreen: React.FC = () => {
  const { db } = useApp();
  const [editing, setEditing] = useState<Habit | 'new' | null>(null);
  const habits = db.habits.filter((h) => !h.archived);

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button type="button" onClick={() => setEditing('new')} className={primaryBtn}>
          <Plus className="w-5 h-5" /> New habit
        </button>
      </div>

      {habits.length === 0 ? (
        <div className="card p-8 text-center space-y-2">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-health-soft text-health-ink">
            <Repeat className="w-6 h-6" />
          </span>
          <p className="font-display text-[18px] font-extrabold text-ink">Something you want to do regularly?</p>
          <p className="text-[15px] text-ink-2 max-w-md mx-auto">
            Add a habit like "Gym, 3 times a week". Then just tell MindSpace "went to the gym" and it will suggest ticking it.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {habits.map((h) => (
            <HabitRow key={h.id} habit={h} onEdit={() => setEditing(h)} />
          ))}
        </ul>
      )}

      <HabitEditor habit={editing} onClose={() => setEditing(null)} />
    </div>
  );
};

const HabitRow: React.FC<{ habit: Habit; onEdit: () => void }> = ({ habit, onEdit }) => {
  const { db, toggleHabitCheckin } = useApp();
  const todayKey = getLocalDateKey();
  const week = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(todayKey, i - 6));
  const count = habitWeekCount(habit, todayKey);
  const streak = habitStreak(habit, todayKey);
  const goal = db.goals.find((g) => g.id === habit.goalId);

  return (
    <li className="card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-[18px] font-extrabold text-ink">{habit.name}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-2">
            <span>{frequencyLabel(habit.timesPerWeek)}</span>
            <span className="tabular-nums font-semibold">
              {count} of {Math.min(habit.timesPerWeek, 7)} this week
            </span>
            {streak > 1 && (
              <span className="inline-flex items-center gap-1 font-bold text-learn-ink">
                <Flame className="w-4 h-4" /> {streak}-day streak
              </span>
            )}
            {goal && <span className="rounded-full bg-goals-soft px-2.5 py-0.5 text-[12px] font-bold text-goals-ink">{goal.name}</span>}
          </p>
        </div>
        <button type="button" onClick={onEdit} aria-label={`Edit ${habit.name}`} className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-full text-ink-2 hover:bg-subtle">
          <Pencil className="w-4 h-4" />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1.5" role="group" aria-label={`${habit.name}, last 7 days`}>
        {week.map((d) => {
          const on = habit.checkins.includes(d);
          const isToday = d === todayKey;
          const label = new Date(`${d}T12:00:00`).toLocaleDateString([], { weekday: 'short' });
          return (
            <button
              key={d}
              type="button"
              onClick={() => toggleHabitCheckin(habit.id, d)}
              aria-pressed={on}
              aria-label={`${label}${isToday ? ' (today)' : ''}: ${on ? 'done' : 'not done'}`}
              className="flex flex-col items-center gap-1 min-h-[56px]"
            >
              <span className={`text-[12px] font-bold ${isToday ? 'text-ink' : 'text-muted'}`}>{isToday ? 'Today' : label}</span>
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full border-[2.5px] transition-colors ${
                  on ? 'bg-health border-health text-white' : isToday ? 'border-health/60' : 'border-hairline'
                }`}
              >
                {on && <Check className="w-4 h-4" strokeWidth={3.5} />}
              </span>
            </button>
          );
        })}
      </div>
    </li>
  );
};

const HabitEditor: React.FC<{ habit: Habit | 'new' | null; onClose: () => void }> = ({ habit, onClose }) => {
  const { db, saveHabit, deleteHabit, askConfirm } = useApp();
  const existing = habit && habit !== 'new' ? habit : null;
  const [name, setName] = useState('');
  const [times, setTimes] = useState(7);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!habit) return;
    setName(existing?.name || '');
    setTimes(existing?.timesPerWeek || 7);
    setGoalId(existing?.goalId || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habit]);

  const save = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await saveHabit({ ...(existing ? { id: existing.id } : {}), name: name.trim(), timesPerWeek: times, goalId });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const goals = db.goals.filter((g) => !g.archived && g.status === 'Active');

  return (
    <BottomSheet
      open={Boolean(habit)}
      onClose={onClose}
      title={existing ? 'Edit habit' : 'New habit'}
      footer={
        <div className="flex items-center justify-between gap-2">
          {existing ? (
            <button
              type="button"
              onClick={() =>
                askConfirm({
                  title: 'Delete this habit?',
                  message: `"${existing.name}" and its history will be removed.`,
                  confirmLabel: 'Delete',
                  destructive: true,
                  onConfirm: async () => {
                    await deleteHabit(existing.id);
                    onClose();
                  },
                })
              }
              className="min-h-[48px] px-3 rounded-2xl text-[15px] font-bold text-goals-ink hover:bg-goals-soft"
            >
              Delete
            </button>
          ) : (
            <span />
          )}
          <button type="button" onClick={save} disabled={!name.trim() || saving} className={primaryBtn}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <span className="text-[14px] font-bold text-ink-2">Habit</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Gym" className={`${field} mt-1`} />
        </label>
        <label className="block">
          <span className="text-[14px] font-bold text-ink-2">How often</span>
          <select value={times} onChange={(e) => setTimes(Number(e.target.value))} className={`${field} mt-1`}>
            {[7, 6, 5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {frequencyLabel(n)}
              </option>
            ))}
          </select>
        </label>
        {goals.length > 0 && (
          <fieldset>
            <legend className="text-[14px] font-bold text-ink-2">Counts towards a goal (optional)</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {goals.map((g) => (
                <Chip key={g.id} on={goalId === g.id} onClick={() => setGoalId(goalId === g.id ? null : g.id)} label={g.name} />
              ))}
            </div>
          </fieldset>
        )}
      </div>
    </BottomSheet>
  );
};
