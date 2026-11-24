import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCheck, Edit3, HelpCircle, Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { organiseBrainDumpWithAI, rewriteSuggestionWithAI } from '../../services/aiService';
import { BrainDump, OrganiseCategory, OrganisedThoughtItem, TaskPriority } from '../../types/mindspace';
import { addDaysToDateKey, formatReadableDate, formatRelativeTime, getLocalDateKey } from '../../utils/date';

const KINDS: Array<{ id: OrganiseCategory; label: string; tone: string }> = [
  { id: 'Task', label: 'Task', tone: 'bg-tasks-soft text-tasks-ink' },
  { id: 'Reminder', label: 'Reminder', tone: 'bg-tasks-soft text-tasks-ink' },
  { id: 'Complete', label: 'Mark done', tone: 'bg-health-soft text-health-ink' },
  { id: 'Note', label: 'Note', tone: 'bg-learn-soft text-learn-ink' },
  { id: 'Idea', label: 'Idea', tone: 'bg-learn-soft text-learn-ink' },
  { id: 'Journal', label: 'Diary', tone: 'bg-mood-soft text-mood-ink' },
  { id: 'Goal', label: 'New goal', tone: 'bg-goals-soft text-goals-ink' },
  { id: 'Habit', label: 'Habit tick', tone: 'bg-health-soft text-health-ink' },
];
const kindOf = (c: OrganiseCategory) => KINDS.find((k) => k.id === c) || KINDS[3];

const pendingOf = (d: BrainDump) => (d.suggestions || []).filter((s) => s.reviewState === 'pending');

const field = 'w-full min-h-[44px] px-3 rounded-2xl bg-subtle text-[15px] text-ink focus:outline-none focus:ring-2 focus:ring-accent/40';
const ghostBtn = 'min-h-[44px] px-3 rounded-2xl text-[14px] font-bold text-ink-2 hover:bg-subtle inline-flex items-center gap-1.5';
const primaryBtn =
  'min-h-[44px] px-4 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-[14px] font-extrabold inline-flex items-center gap-1.5 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none';

export const AIOrganisationReview: React.FC = () => {
  const {
    db,
    navOptions,
    navigateTo,
    createTask,
    upsertSubtask,
    createNote,
    updateNote,
    createIdea,
    updateTask,
    saveGoal,
    toggleHabitCheckin,
    updateBrainDump,
    showToast,
  } = useApp();

  const [analysing, setAnalysing] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<Set<string>>(new Set());

  // Captures with suggestions waiting, newest first; plus captures never sorted.
  const waiting = useMemo(() => db.brainDumps.filter((d) => !d.archived && pendingOf(d).length > 0), [db.brainDumps]);
  const unsorted = useMemo(() => db.brainDumps.filter((d) => !d.archived && !d.organised && !d.suggestions), [db.brainDumps]);

  const analyse = async (dump: BrainDump) => {
    if (analysing.has(dump.id)) return;
    setAnalysing((p) => new Set(p).add(dump.id));
    setErrors(({ [dump.id]: _, ...rest }) => rest);
    try {
      const res = await organiseBrainDumpWithAI(dump.content, db, dump.createdAt);
      await updateBrainDump(dump.id, { suggestions: res.items, aiSummary: res.summary, organised: res.items.length === 0 });
    } catch (err) {
      setErrors((p) => ({ ...p, [dump.id]: err instanceof Error ? err.message : 'AI could not sort this capture.' }));
    } finally {
      setAnalysing((p) => {
        const n = new Set(p);
        n.delete(dump.id);
        return n;
      });
    }
  };

  // A fresh capture from Home or the Capture screen gets sorted straight away.
  const target = db.brainDumps.find((b) => b.id === navOptions.aiOrganiseDumpId);
  useEffect(() => {
    if (target && !target.suggestions && !target.organised) analyse(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.id]);

  const saveItems = (dump: BrainDump, items: OrganisedThoughtItem[]) =>
    updateBrainDump(dump.id, { suggestions: items, organised: items.every((i) => i.reviewState !== 'pending') });

  const replaceItem = (dump: BrainDump, item: OrganisedThoughtItem) =>
    saveItems(dump, (dump.suggestions || []).map((i) => (i.id === item.id ? item : i)));

  // Saves one approved suggestion where it belongs.
  const commit = async (dump: BrainDump, item: OrganisedThoughtItem) => {
    const projectId =
      db.projects.find((p) => !p.archived && p.name.trim().toLowerCase() === item.projectAssociationName.trim().toLowerCase())?.id || null;
    const dayKey = getLocalDateKey(new Date(dump.createdAt));
    switch (item.category) {
      case 'Task':
      case 'Reminder': {
        const created = await createTask({
          title: item.title,
          description: item.description,
          priority: item.priority,
          status: 'To Do',
          dueDate: item.dueDate || null,
          reminderAt: item.reminderTime || null,
          projectId,
          tags: item.tags,
          sourceBrainDumpId: dump.id,
        });
        for (const [i, sub] of item.suggestedSubtasks.entries()) {
          if (sub.trim()) await upsertSubtask({ taskId: created.id, title: sub.trim(), order: i });
        }
        return;
      }
      case 'Complete': {
        const task = db.tasks.find((t) => t.id === item.targetTaskId);
        if (!task) throw new Error('That task no longer exists.');
        const prev = task.status;
        await updateTask(task.id, { status: 'Done' }, true);
        showToast(`Marked "${task.title}" done`, 'success', () => updateTask(task.id, { status: prev }, true));
        return;
      }
      case 'Habit': {
        const habit = db.habits.find((h) => h.id === item.habitId);
        if (!habit) throw new Error('That habit no longer exists.');
        if (!habit.checkins.includes(dayKey)) await toggleHabitCheckin(habit.id, dayKey);
        showToast(`Ticked "${habit.name}"`, 'success');
        return;
      }
      case 'Goal':
        await saveGoal({ name: item.title, why: item.description, targetDate: item.dueDate || null });
        showToast(`Goal added: ${item.title}`, 'success');
        return;
      case 'Idea':
        await createIdea({ title: item.title, description: item.description, problemStatement: item.confirmedFacts, tags: item.tags, status: 'Captured', projectId });
        return;
      case 'Journal':
        // The capture itself is already on that day's Diary page; nothing else to save.
        showToast('In your diary', 'success');
        return;
      default:
        // Notes hold what you learned; tag it so it shows under Learning.
        await createNote({ title: item.title, content: item.description, tags: Array.from(new Set([...item.tags, 'learning'])), projectId });
    }
  };

  const approve = async (dump: BrainDump, items: OrganisedThoughtItem[]) => {
    const ids = items.map((i) => i.id);
    setBusy((p) => new Set([...p, ...ids]));
    const approved = new Set<string>();
    try {
      for (const item of items) {
        await commit(dump, item);
        approved.add(item.id);
      }
      if (items.length > 1) showToast(`Saved ${items.length} items`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save that suggestion.', 'error');
    } finally {
      const latest = db.brainDumps.find((d) => d.id === dump.id) || dump;
      await saveItems(latest, (latest.suggestions || []).map((i) => (approved.has(i.id) ? { ...i, reviewState: 'approved' } : i)));
      setBusy((p) => new Set([...p].filter((id) => !ids.includes(id))));
    }
  };

  const allPending = waiting.flatMap((d) => pendingOf(d).map((item) => ({ dump: d, item })));

  const approveEverything = async () => {
    for (const dump of waiting) await approve(dump, pendingOf(dump));
  };

  const nothing = waiting.length === 0 && unsorted.length === 0 && analysing.size === 0 && Object.keys(errors).length === 0;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {allPending.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-health-soft px-5 py-4">
          <p className="text-[16px] font-bold text-ink">
            {allPending.length} suggestion{allPending.length === 1 ? '' : 's'} waiting for you
          </p>
          <button type="button" onClick={approveEverything} disabled={busy.size > 0} className={primaryBtn}>
            <CheckCheck className="w-4 h-4" /> Approve all
          </button>
        </div>
      )}

      {/* Captures being sorted or that failed */}
      {db.brainDumps
        .filter((d) => analysing.has(d.id) || errors[d.id])
        .map((d) => (
          <section key={d.id} className="card p-5 space-y-3">
            <Original dump={d} />
            {analysing.has(d.id) ? (
              <p className="flex items-center gap-2 text-[15px] font-semibold text-ink-2">
                <Loader2 className="w-5 h-5 animate-spin text-accent" /> Working out where each thought goes…
              </p>
            ) : (
              <div className="rounded-2xl bg-goals-soft p-4 space-y-2">
                <p className="flex items-start gap-2 text-[15px] font-semibold text-goals-ink">
                  <AlertTriangle className="w-5 h-5 shrink-0" /> {errors[d.id]}
                </p>
                <p className="text-[14px] text-ink-2">Your words are saved. Try again when you're ready.</p>
                <button type="button" onClick={() => analyse(d)} className={ghostBtn}>
                  <RefreshCw className="w-4 h-4" /> Try again
                </button>
              </div>
            )}
          </section>
        ))}

      {waiting
        .filter((d) => !analysing.has(d.id))
        .map((dump) => {
          const pending = pendingOf(dump);
          return (
            <section key={dump.id} className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <Original dump={dump} />
                {pending.length > 1 && (
                  <button
                    type="button"
                    onClick={() => approve(dump, pending)}
                    disabled={pending.some((p) => busy.has(p.id))}
                    className="min-h-[44px] px-3 rounded-2xl text-[14px] font-extrabold text-accent-ink hover:bg-accent-soft inline-flex items-center gap-1.5"
                  >
                    <CheckCheck className="w-4 h-4" /> Approve these {pending.length}
                  </button>
                )}
              </div>
              {pending.map((item) => (
                <SuggestionCard
                  key={item.id}
                  item={item}
                  busy={busy.has(item.id)}
                  onApprove={(edited) => approve(dump, [edited])}
                  onSave={(edited) => replaceItem(dump, edited)}
                  onDiscard={() => replaceItem(dump, { ...item, reviewState: 'dismissed' })}
                  onRewrite={async (instruction) => {
                    const next = await rewriteSuggestionWithAI(dump.content, item, instruction, db, dump.createdAt);
                    await replaceItem(dump, next);
                  }}
                />
              ))}
            </section>
          );
        })}

      {unsorted.filter((d) => !analysing.has(d.id) && !errors[d.id]).length > 0 && (
        <section className="card p-5">
          <h3 className="font-display text-[18px] font-extrabold text-ink">Not sorted yet</h3>
          <ul className="mt-3 divide-y divide-hairline">
            {unsorted
              .filter((d) => !analysing.has(d.id) && !errors[d.id])
              .map((d) => (
                <li key={d.id} className="flex items-center gap-3 py-3">
                  <p className="flex-1 min-w-0 truncate text-[15px] text-ink">{d.content}</p>
                  <button type="button" onClick={() => analyse(d)} className={ghostBtn}>
                    <Sparkles className="w-4 h-4 text-accent" /> Suggest
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}

      {nothing && (
        <div className="card p-8 text-center space-y-3">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-health-soft text-health-ink">
            <Check className="w-6 h-6" strokeWidth={3} />
          </span>
          <p className="font-display text-[18px] font-extrabold text-ink">Nothing to review</p>
          <p className="text-[15px] text-ink-2">Capture something and its suggestions will wait here for you.</p>
          <button type="button" onClick={() => navigateTo('home')} className={primaryBtn}>
            Back to Home
          </button>
        </div>
      )}
    </div>
  );
};

const Original: React.FC<{ dump: BrainDump }> = ({ dump }) => (
  <div className="min-w-0 flex-1">
    <p className="text-[13px] font-bold text-muted">You said · {formatRelativeTime(dump.createdAt)}</p>
    <p className="mt-0.5 text-[15px] text-ink-2 whitespace-pre-wrap line-clamp-3">“{dump.content}”</p>
  </div>
);

const SuggestionCard: React.FC<{
  item: OrganisedThoughtItem;
  busy: boolean;
  onApprove: (item: OrganisedThoughtItem) => void;
  onSave: (item: OrganisedThoughtItem) => Promise<unknown>;
  onDiscard: () => void;
  onRewrite: (instruction: string) => Promise<void>;
}> = ({ item, busy, onApprove, onSave, onDiscard, onRewrite }) => {
  const { db } = useApp();
  const [mode, setMode] = useState<'view' | 'edit' | 'rewrite'>('view');
  const [draft, setDraft] = useState(item);
  const [instruction, setInstruction] = useState('');
  const [rewriting, setRewriting] = useState(false);
  const [rewriteError, setRewriteError] = useState('');

  useEffect(() => setDraft(item), [item]);

  const kind = kindOf(draft.category);
  const task = draft.category === 'Complete' ? db.tasks.find((t) => t.id === draft.targetTaskId) : undefined;
  const habit = draft.category === 'Habit' ? db.habits.find((h) => h.id === draft.habitId) : undefined;
  const isTaskLike = draft.category === 'Task' || draft.category === 'Reminder';
  const set = (patch: Partial<OrganisedThoughtItem>) => setDraft((d) => ({ ...d, ...patch }));
  // Picking a date is saved on the suggestion right away, so "Approve all" keeps it too.
  const pickDate = (dueDate: string) => {
    const next = { ...draft, dueDate, needsDateClarification: false };
    setDraft(next);
    onSave(next).catch(() => {});
  };
  const todayKey = getLocalDateKey();
  const DATE_CHIPS = [
    { label: 'Today', date: todayKey },
    { label: 'Tomorrow', date: addDaysToDateKey(todayKey, 1) },
    { label: 'Next week', date: addDaysToDateKey(todayKey, 7) },
  ];

  // Kinds that point at an existing record can only switch to kinds that make sense without one.
  const kindChoices = KINDS.filter((k) => (k.id === 'Complete' ? Boolean(item.targetTaskId) : k.id === 'Habit' ? Boolean(item.habitId) : true));

  const headline =
    draft.category === 'Complete' && task
      ? `Mark “${task.title}” as done?`
      : draft.category === 'Habit' && habit
      ? `Tick “${habit.name}”?`
      : draft.title;

  const submitRewrite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instruction.trim() || rewriting) return;
    setRewriting(true);
    setRewriteError('');
    try {
      await onRewrite(instruction.trim());
      setInstruction('');
      setMode('view');
    } catch (err) {
      setRewriteError(err instanceof Error ? err.message : 'Rewrite failed.');
    } finally {
      setRewriting(false);
    }
  };

  return (
    <article className="card p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {mode === 'edit' ? (
          <select
            value={draft.category}
            onChange={(e) => set({ category: e.target.value as OrganiseCategory })}
            aria-label="Kind"
            className={`min-h-[36px] rounded-full px-3 text-[13px] font-extrabold border-0 ${kind.tone}`}
          >
            {kindChoices.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        ) : (
          <span className={`rounded-full px-3 py-1 text-[13px] font-extrabold ${kind.tone}`}>{kind.label}</span>
        )}
        {isTaskLike && draft.priority === 'High' && <span className="rounded-full bg-goals-soft px-2.5 py-1 text-[12px] font-extrabold text-goals-ink">High</span>}
        {draft.dueDate && (isTaskLike || draft.category === 'Goal') && <span className="text-[13px] font-semibold tabular-nums text-muted">{formatReadableDate(draft.dueDate)}{draft.reminderTime ? ` · ${draft.reminderTime}` : ''}</span>}
        {draft.projectAssociationName && isTaskLike && <span className="rounded-full bg-tasks-soft px-2.5 py-1 text-[12px] font-bold text-tasks-ink">{draft.projectAssociationName}</span>}
        {draft.category === 'Journal' && draft.mood && <span className="rounded-full bg-mood-soft px-2.5 py-1 text-[12px] font-bold capitalize text-mood-ink">{draft.mood}</span>}
      </div>

      {mode === 'edit' ? (
        <div className="space-y-2.5">
          <label className="block">
            <span className="text-[13px] font-bold text-ink-2">Title</span>
            <input value={draft.title} onChange={(e) => set({ title: e.target.value })} className={`${field} mt-1 font-semibold`} />
          </label>
          {draft.category !== 'Complete' && draft.category !== 'Habit' && (
            <label className="block">
              <span className="text-[13px] font-bold text-ink-2">Details</span>
              <textarea value={draft.description} onChange={(e) => set({ description: e.target.value })} rows={3} className={`${field} mt-1 py-2.5`} />
            </label>
          )}
          {(isTaskLike || draft.category === 'Goal') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[13px] font-bold text-ink-2">{draft.category === 'Goal' ? 'Target date' : 'Due date'}</span>
                <input type="date" value={draft.dueDate} onChange={(e) => set({ dueDate: e.target.value, needsDateClarification: false })} className={`${field} mt-1`} />
              </label>
              {isTaskLike && (
                <label className="block">
                  <span className="text-[13px] font-bold text-ink-2">Priority</span>
                  <select value={draft.priority} onChange={(e) => set({ priority: e.target.value as TaskPriority })} className={`${field} mt-1`}>
                    <option>High</option>
                    <option>Medium</option>
                    <option>Low</option>
                  </select>
                </label>
              )}
            </div>
          )}
          {isTaskLike && (
            <label className="block">
              <span className="text-[13px] font-bold text-ink-2">Project</span>
              <input
                list="review-projects"
                value={draft.projectAssociationName}
                onChange={(e) => set({ projectAssociationName: e.target.value })}
                placeholder="None"
                className={`${field} mt-1`}
              />
              <datalist id="review-projects">
                {db.projects.filter((p) => !p.archived).map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </label>
          )}
          {draft.category === 'Journal' && (
            <label className="block">
              <span className="text-[13px] font-bold text-ink-2">Mood</span>
              <input value={draft.mood || ''} onChange={(e) => set({ mood: e.target.value })} placeholder="e.g. productive" className={`${field} mt-1`} />
            </label>
          )}
        </div>
      ) : (
        <div>
          <h4 className="font-display text-[17px] font-extrabold text-ink">{headline}</h4>
          {draft.description && draft.category !== 'Complete' && draft.category !== 'Habit' && (
            <p className="mt-1 text-[15px] text-ink-2 leading-relaxed">{draft.description}</p>
          )}
          {isTaskLike && draft.suggestedSubtasks.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-[14px] text-ink-2 list-disc list-inside">
              {draft.suggestedSubtasks.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {draft.duplicateWarning && isTaskLike && (
        <p className="flex items-start gap-2 rounded-2xl bg-learn-soft px-3 py-2 text-[14px] text-learn-ink">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> Might be a duplicate: {draft.duplicateWarning}
        </p>
      )}
      {!draft.dueDate && isTaskLike && mode !== 'edit' && (
        <div className="rounded-2xl bg-subtle px-3 py-2.5 space-y-2">
          <p className="flex items-start gap-2 text-[14px] text-ink-2">
            <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-accent" />
            {draft.clarificationQuestion || 'When should this happen? With no date it goes to Backlog.'}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {DATE_CHIPS.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => pickDate(c.date)}
                className="min-h-[36px] px-3 rounded-full bg-surface border border-hairline text-[13px] font-semibold text-ink hover:border-accent"
              >
                {c.label}
              </button>
            ))}
            <input
              type="date"
              aria-label="Pick a date"
              value=""
              onChange={(e) => e.target.value && pickDate(e.target.value)}
              className="min-h-[36px] px-2.5 rounded-full bg-surface border border-hairline text-[13px] text-ink"
            />
          </div>
        </div>
      )}

      {mode === 'rewrite' && (
        <form onSubmit={submitRewrite} className="space-y-2">
          <label htmlFor={`rw-${item.id}`} className="text-[13px] font-bold text-ink-2">
            Tell AI what to change
          </label>
          <input
            id={`rw-${item.id}`}
            autoFocus
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="e.g. make it due Friday, it's a note not a task"
            className={field}
          />
          {rewriteError && <p className="text-[14px] font-semibold text-goals-ink">{rewriteError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMode('view')} className={ghostBtn}>
              Cancel
            </button>
            <button type="submit" disabled={!instruction.trim() || rewriting} className={primaryBtn}>
              {rewriting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {rewriting ? 'Rewriting…' : 'Rewrite'}
            </button>
          </div>
        </form>
      )}

      {mode !== 'rewrite' && (
        <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
          <button type="button" onClick={onDiscard} disabled={busy} className={ghostBtn}>
            <X className="w-4 h-4" /> Discard
          </button>
          {mode === 'edit' ? (
            <button
              type="button"
              onClick={async () => {
                await onSave(draft);
                setMode('view');
              }}
              className={ghostBtn}
            >
              <Check className="w-4 h-4" /> Done editing
            </button>
          ) : (
            <>
              <button type="button" onClick={() => setMode('edit')} disabled={busy} className={ghostBtn}>
                <Edit3 className="w-4 h-4" /> Edit
              </button>
              <button type="button" onClick={() => setMode('rewrite')} disabled={busy} className={ghostBtn}>
                <Sparkles className="w-4 h-4 text-accent" /> Rewrite
              </button>
            </>
          )}
          <button type="button" onClick={() => onApprove(draft)} disabled={busy || !draft.title.trim()} className={primaryBtn}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            {busy ? 'Saving…' : 'Approve'}
          </button>
        </div>
      )}
    </article>
  );
};
