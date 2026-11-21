import React, { useState } from 'react';
import { Check, Pencil, Plus, Target } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Goal, GoalStanding } from '../../types/mindspace';
import { formatReadableDate } from '../../utils/date';
import { goalProgress, goalStatus } from '../../utils/insights';
import { BottomSheet } from '../ui/BottomSheet';

export const STANDING_TONE: Record<GoalStanding, string> = {
  'on track': 'bg-health-soft text-health-ink',
  behind: 'bg-goals-soft text-goals-ink',
  'no activity': 'bg-subtle text-muted',
};

const field = 'w-full min-h-[48px] px-3.5 rounded-2xl bg-subtle text-[16px] text-ink focus:outline-none focus:ring-2 focus:ring-accent/40';
const primaryBtn =
  'min-h-[48px] px-5 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-40 text-white text-[15px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none';

export const GoalsScreen: React.FC = () => {
  const { db, navigateTo } = useApp();
  const [editing, setEditing] = useState<Goal | 'new' | null>(null);
  const goals = db.goals.filter((g) => !g.archived);
  const active = goals.filter((g) => g.status === 'Active');
  const done = goals.filter((g) => g.status === 'Done');

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button type="button" onClick={() => setEditing('new')} className={primaryBtn}>
          <Plus className="w-5 h-5" /> New goal
        </button>
      </div>

      {goals.length === 0 ? (
        <div className="card p-8 text-center space-y-2">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-goals-soft text-goals-ink">
            <Target className="w-6 h-6" />
          </span>
          <p className="font-display text-[18px] font-extrabold text-ink">What are you working towards?</p>
          <p className="text-[15px] text-ink-2 max-w-md mx-auto">
            Add a goal, or just say it on Home: "I want to gain 5 kg". Link projects and habits to it and your Day Report will tell you how it's going.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {active.map((g) => (
            <GoalCard key={g.id} goal={g} onEdit={() => setEditing(g)} />
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <section>
          <h3 className="font-display text-[18px] font-extrabold text-ink">Achieved</h3>
          <ul className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            {done.map((g) => (
              <GoalCard key={g.id} goal={g} onEdit={() => setEditing(g)} />
            ))}
          </ul>
        </section>
      )}

      <p className="text-[14px] text-muted">
        Progress counts tasks done in linked{' '}
        <button type="button" onClick={() => navigateTo('projects')} className="font-bold text-accent-ink hover:underline">
          projects
        </button>{' '}
        and how often you keep linked{' '}
        <button type="button" onClick={() => navigateTo('habits')} className="font-bold text-accent-ink hover:underline">
          habits
        </button>
        .
      </p>

      <GoalEditor goal={editing} onClose={() => setEditing(null)} />
    </div>
  );
};

const GoalCard: React.FC<{ goal: Goal; onEdit: () => void }> = ({ goal, onEdit }) => {
  const { db, navigateTo } = useApp();
  const progress = goalProgress(goal, db);
  const status = goalStatus(goal, db);
  const projects = db.projects.filter((p) => !p.archived && p.goalId === goal.id);
  const habits = db.habits.filter((h) => !h.archived && h.goalId === goal.id);
  const achieved = goal.status === 'Done';

  return (
    <li className="card p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-[18px] font-extrabold text-ink">{goal.name}</h3>
          {goal.why && <p className="mt-0.5 text-[14px] text-ink-2">{goal.why}</p>}
        </div>
        <button type="button" onClick={onEdit} aria-label={`Edit ${goal.name}`} className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-full text-ink-2 hover:bg-subtle">
          <Pencil className="w-4 h-4" />
        </button>
      </div>

      <div>
        <div className="flex items-center justify-between text-[13px] font-bold">
          <span className={`rounded-full px-2.5 py-0.5 ${achieved ? STANDING_TONE['on track'] : STANDING_TONE[status.status]}`}>
            {achieved ? 'Achieved' : status.status === 'on track' ? 'On track' : status.status === 'behind' ? 'Behind' : 'No activity'}
          </span>
          <span className="tabular-nums text-muted">{progress.hasLinks || achieved ? `${progress.percent}%` : ''}</span>
        </div>
        <div className="mt-2 h-2.5 rounded-full bg-subtle overflow-hidden" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${goal.name} progress`}>
          <div className="h-full rounded-full bg-goals transition-[width] duration-500" style={{ width: `${progress.percent}%` }} />
        </div>
        {!achieved && <p className="mt-1.5 text-[13px] text-muted">{status.reason}</p>}
      </div>

      {(projects.length > 0 || habits.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {projects.map((p) => (
            <button key={p.id} type="button" onClick={() => navigateTo('projects', { projectId: p.id })} className="rounded-full bg-tasks-soft px-2.5 py-1 text-[12px] font-bold text-tasks-ink">
              {p.name}
            </button>
          ))}
          {habits.map((h) => (
            <button key={h.id} type="button" onClick={() => navigateTo('habits')} className="rounded-full bg-health-soft px-2.5 py-1 text-[12px] font-bold text-health-ink">
              {h.name}
            </button>
          ))}
        </div>
      )}

      {goal.targetDate && <p className="text-[13px] font-semibold text-muted">By {formatReadableDate(goal.targetDate)}</p>}
    </li>
  );
};

const GoalEditor: React.FC<{ goal: Goal | 'new' | null; onClose: () => void }> = ({ goal, onClose }) => {
  const { db, saveGoal, deleteGoal, updateProject, saveHabit, askConfirm } = useApp();
  const existing = goal && goal !== 'new' ? goal : null;
  const [name, setName] = useState('');
  const [why, setWhy] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [projectIds, setProjectIds] = useState<Set<string>>(new Set());
  const [habitIds, setHabitIds] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (!goal) return;
    setName(existing?.name || '');
    setWhy(existing?.why || '');
    setTargetDate(existing?.targetDate || '');
    setProjectIds(new Set(existing ? db.projects.filter((p) => p.goalId === existing.id).map((p) => p.id) : []));
    setHabitIds(new Set(existing ? db.habits.filter((h) => h.goalId === existing.id).map((h) => h.id) : []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal]);

  const toggle = (set: Set<string>, id: string, apply: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    apply(next);
  };

  const save = async (status?: Goal['status']) => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const saved = await saveGoal({ ...(existing ? { id: existing.id } : {}), name: name.trim(), why: why.trim(), targetDate: targetDate || null, ...(status ? { status } : {}) });
      // Link or unlink only what changed.
      for (const p of db.projects.filter((p) => !p.archived)) {
        const want = projectIds.has(p.id);
        if (want && p.goalId !== saved.id) await updateProject(p.id, { goalId: saved.id });
        if (!want && p.goalId === saved.id) await updateProject(p.id, { goalId: null });
      }
      for (const h of db.habits.filter((h) => !h.archived)) {
        const want = habitIds.has(h.id);
        if (want !== (h.goalId === saved.id)) await saveHabit({ id: h.id, name: h.name, goalId: want ? saved.id : null });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const projects = db.projects.filter((p) => !p.archived);
  const habits = db.habits.filter((h) => !h.archived);

  return (
    <BottomSheet
      open={Boolean(goal)}
      onClose={onClose}
      title={existing ? 'Edit goal' : 'New goal'}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1">
            {existing && (
              <button
                type="button"
                onClick={() =>
                  askConfirm({
                    title: 'Delete this goal?',
                    message: `"${existing.name}" will be removed. Linked projects and habits stay.`,
                    confirmLabel: 'Delete',
                    destructive: true,
                    onConfirm: async () => {
                      await deleteGoal(existing.id);
                      onClose();
                    },
                  })
                }
                className="min-h-[48px] px-3 rounded-2xl text-[15px] font-bold text-goals-ink hover:bg-goals-soft"
              >
                Delete
              </button>
            )}
            {existing && (
              <button type="button" onClick={() => save(existing.status === 'Done' ? 'Active' : 'Done')} className="min-h-[48px] px-3 rounded-2xl text-[15px] font-bold text-health-ink hover:bg-health-soft inline-flex items-center gap-1.5">
                <Check className="w-4 h-4" /> {existing.status === 'Done' ? 'Reopen' : 'Achieved'}
              </button>
            )}
          </div>
          <button type="button" onClick={() => save()} disabled={!name.trim() || saving} className={primaryBtn}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <span className="text-[14px] font-bold text-ink-2">Goal</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Gain 5 kg" className={`${field} mt-1`} />
        </label>
        <label className="block">
          <span className="text-[14px] font-bold text-ink-2">Why it matters (optional)</span>
          <input value={why} onChange={(e) => setWhy(e.target.value)} className={`${field} mt-1`} />
        </label>
        <label className="block">
          <span className="text-[14px] font-bold text-ink-2">Target date (optional)</span>
          <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className={`${field} mt-1`} />
        </label>
        {projects.length > 0 && (
          <fieldset>
            <legend className="text-[14px] font-bold text-ink-2">Projects that count towards it</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {projects.map((p) => (
                <Chip key={p.id} on={projectIds.has(p.id)} onClick={() => toggle(projectIds, p.id, setProjectIds)} label={p.name} />
              ))}
            </div>
          </fieldset>
        )}
        {habits.length > 0 && (
          <fieldset>
            <legend className="text-[14px] font-bold text-ink-2">Habits that count towards it</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {habits.map((h) => (
                <Chip key={h.id} on={habitIds.has(h.id)} onClick={() => toggle(habitIds, h.id, setHabitIds)} label={h.name} />
              ))}
            </div>
          </fieldset>
        )}
      </div>
    </BottomSheet>
  );
};

export const Chip: React.FC<{ on: boolean; onClick: () => void; label: string }> = ({ on, onClick, label }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={on}
    className={`min-h-[40px] rounded-full px-3.5 text-[14px] font-bold inline-flex items-center gap-1.5 transition-colors ${
      on ? 'bg-accent text-white' : 'bg-subtle text-ink-2 hover:brightness-95'
    }`}
  >
    {on && <Check className="w-4 h-4" />} {label}
  </button>
);
