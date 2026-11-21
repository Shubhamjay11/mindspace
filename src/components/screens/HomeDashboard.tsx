import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Flame, Inbox, Mic, MicOff } from 'lucide-react';
import { ProgressRing, SkyHero, isLightSlot, timeSlot } from '../ui/SkyHero';
import { useApp } from '../../context/AppContext';
import { formatFullHeaderDate, formatReadableDate, getLocalDateKey, isOverdueDateKey } from '../../utils/date';
import { useVoiceCapture } from '../../hooks/useVoiceCapture';
import { ActivityLog, Task, TaskPriority } from '../../types/mindspace';
import { habitStreak, habitWeekCount } from '../../utils/insights';
import { TaskEditorSheet } from '../tasks/TaskEditorSheet';
import { DayReportCard } from '../home/DayReportCard';

const dayOf = (iso: string | null | undefined) => (iso ? getLocalDateKey(new Date(iso)) : null);
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// Timeline dot colour follows the life-area palette.
const DOT: Partial<Record<ActivityLog['entityType'], string>> = {
  task: 'bg-tasks',
  note: 'bg-mood',
  idea: 'bg-learn',
  project: 'bg-goals',
  goal: 'bg-goals',
  habit: 'bg-health',
  brainDump: 'bg-health',
};
const ENTITY_WORD: Partial<Record<ActivityLog['entityType'], string>> = { brainDump: 'capture', dailyReview: 'Day Report', weeklyReview: 'review' };

export const HomeDashboard: React.FC = () => {
  const { db, loading, loadError, navigateTo, saveBrainDump, toggleTaskDone, toggleHabitCheckin, showToast } = useApp();

  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [ticking, setTicking] = useState<Set<string>>(new Set());

  const voice = useVoiceCapture((chunk) => setText((prev) => (prev ? `${prev} ${chunk}` : chunk)));
  const todayKey = getLocalDateKey();

  const tasks = useMemo(() => db.tasks.filter((t) => !t.archived), [db.tasks]);
  const todo = useMemo(() => {
    const score: Record<TaskPriority, number> = { High: 3, Medium: 2, Low: 1 };
    const urgency = (t: Task) => (isOverdueDateKey(t.dueDate, todayKey) ? 2 : 1);
    return tasks
      .filter((t) => t.status !== 'Done' && t.status !== 'Someday' && (t.dueDate === todayKey || t.isFocusToday || isOverdueDateKey(t.dueDate, todayKey)))
      .sort((a, b) => urgency(b) - urgency(a) || score[b.priority] - score[a.priority]);
  }, [tasks, todayKey]);
  const done = useMemo(() => tasks.filter((t) => t.status === 'Done' && dayOf(t.completedAt) === todayKey), [tasks, todayKey]);
  const habits = db.habits.filter((h) => !h.archived);
  const timeline = db.activityLogs.filter((a) => dayOf(a.timestamp) === todayKey && a.entityType !== 'dailyReview');

  // Review badge: suggestions waiting plus captures not sorted yet.
  const toReview = useMemo(
    () =>
      db.brainDumps
        .filter((b) => !b.archived)
        .reduce((n, b) => n + (b.suggestions ? b.suggestions.filter((s) => s.reviewState === 'pending').length : b.organised ? 0 : 1), 0),
    [db.brainDumps]
  );

  const capture = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = text.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      // Always keep the original words first; suggestions are made from this saved capture.
      const saved = await saveBrainDump({ content: clean, sourceVoice: voice.isListening });
      if (voice.isListening) voice.stop();
      setText('');
      navigateTo('ai-organise', { aiOrganiseDumpId: saved.id });
    } catch {
      showToast('Could not save that. Your text is still here.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true">
        <div className="h-14 w-2/3 rounded-lg bg-subtle" />
        <div className="h-40 rounded-xl bg-subtle" />
      </div>
    );
  }
  if (loadError) {
    return <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-5 text-[16px] text-red-700 dark:text-red-300">{loadError}</div>;
  }

  const slot = timeSlot();
  const light = isLightSlot(slot);
  const total = todo.length + done.length;
  const isExampleData = db.projects.some((p) => p.id === 'proj_studio_os');

  // Tick: fill the box first, then let the row leave once the user has seen it land.
  const tick = (id: string) => {
    setTicking((prev) => new Set(prev).add(id));
    window.setTimeout(() => {
      toggleTaskDone(id);
      setTicking((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }, 380);
  };

  const starters = ['I finished ', 'Remind me to ', 'Went to the gym', 'Today I felt '];
  const h = 'font-display text-[18px] font-extrabold text-ink';

  return (
    <div className="space-y-6 md:space-y-8">
      <SkyHero slot={slot}>
        <div className="flex items-start justify-between gap-4 p-5 pb-24 sm:p-7 sm:pb-24">
          <div className="min-w-0">
            <p className="text-[14px] font-bold opacity-80">{formatFullHeaderDate()}</p>
            <h2 className="mt-1 font-display text-[28px] sm:text-[34px] leading-[1.1] font-extrabold">
              {({ morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Hello' } as const)[slot]}, {db.settings.userName || 'there'}
            </h2>
            <p className="mt-2 text-[15px] font-semibold opacity-85">
              {total === 0
                ? 'Nothing planned yet. Tell me what today looks like.'
                : todo.length === 0
                ? 'Everything for today is done.'
                : `${done.length} done · ${todo.length} to go`}
            </p>
            {isExampleData && (
              <button type="button" onClick={() => navigateTo('settings')} className={`mt-3 inline-flex min-h-[32px] items-center rounded-full px-3 text-[13px] font-bold ${light ? 'bg-white/60' : 'bg-white/15'}`}>
                Example data
              </button>
            )}
          </div>
          {total > 0 && <ProgressRing done={done.length} total={total} light={light} />}
        </div>
      </SkyHero>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-6 lg:col-span-7">
          <section aria-labelledby="capture-label" className="card p-4 sm:p-5">
            <form onSubmit={capture}>
              <label id="capture-label" htmlFor="home-capture" className={h}>
                What's on your mind?
              </label>
              <textarea
                id="home-capture"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) capture();
                }}
                rows={3}
                placeholder="Write or speak anything. Several thoughts at once is fine."
                className="mt-3 block w-full resize-none rounded-2xl bg-subtle px-4 py-3 text-[16px] leading-relaxed text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
              {voice.interimText && <p className="mt-2 text-[13px] text-muted italic">Hearing: {voice.interimText}</p>}
              {!text && (
                <div className="mt-3 flex flex-wrap gap-2" aria-label="Ways to start">
                  {starters.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setText(st);
                        document.getElementById('home-capture')?.focus();
                      }}
                      className="min-h-[36px] rounded-full border border-hairline px-3.5 text-[14px] font-semibold text-ink-2 hover:border-accent hover:text-accent-ink transition-colors"
                    >
                      {st.trim()}…
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={voice.toggle}
                  aria-label={voice.isListening ? 'Stop voice input' : 'Speak instead'}
                  aria-pressed={voice.isListening}
                  className={`min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full transition-colors ${voice.isListening ? 'bg-goals text-white' : 'bg-mood-soft text-mood-ink hover:brightness-95'}`}
                >
                  {voice.isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
                <button
                  type="submit"
                  disabled={!text.trim() || saving}
                  className="min-h-[48px] px-6 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-40 text-white text-[16px] font-extrabold shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none transition-[background-color,transform,box-shadow] duration-150"
                >
                  {saving ? 'Saving…' : 'Capture'}
                </button>
              </div>
            </form>
            {voice.error && <p className="mt-2 text-[13px] text-ink-2">{voice.error}</p>}
            <p className="mt-3 text-[13px] text-muted">Your words are saved first. AI suggests where each one goes, and you approve.</p>
          </section>

          {toReview > 0 && (
            <button type="button" onClick={() => navigateTo('ai-organise')} className="ms-lift flex w-full items-center gap-3 rounded-[24px] bg-health-soft px-5 py-4 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-health-ink">
                <Inbox className="w-5 h-5" />
              </span>
              <span className="flex-1 text-[16px] font-extrabold text-ink">
                {toReview} thing{toReview === 1 ? '' : 's'} to review
              </span>
              <ArrowRight className="w-5 h-5 text-health-ink" />
            </button>
          )}

          <section aria-labelledby="today-heading" className="card p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 id="today-heading" className={h}>
                Today
              </h3>
              <button type="button" onClick={() => navigateTo('tasks')} className="min-h-[44px] text-[14px] font-bold text-accent-ink hover:underline">
                All tasks
              </button>
            </div>
            {todo.length === 0 ? (
              <p className="mt-1 text-[15px] text-ink-2">{done.length > 0 ? 'All done for today. Enjoy the rest of it.' : 'Nothing due. Capture what you plan to do and it lands here.'}</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {todo.map((task) => {
                  const project = db.projects.find((p) => p.id === task.projectId);
                  const late = isOverdueDateKey(task.dueDate, todayKey);
                  const going = ticking.has(task.id);
                  return (
                    <li key={task.id} className={`flex items-center gap-2 rounded-2xl px-1 ${going ? 'ms-row-done' : ''}`}>
                      <button type="button" onClick={() => !going && tick(task.id)} aria-label={`Mark "${task.title}" done`} className="group min-h-[48px] min-w-[44px] flex items-center justify-center">
                        <span
                          data-done={going}
                          className={`ms-check w-[26px] h-[26px] rounded-full border-[2.5px] flex items-center justify-center ${going ? 'bg-health border-health' : 'border-zinc-300 dark:border-zinc-600 group-hover:border-health'}`}
                        >
                          <Check className="ms-check-mark w-4 h-4 text-white" strokeWidth={3.5} />
                        </span>
                      </button>
                      <button type="button" onClick={() => setEditingTask(task)} className="flex-1 min-w-0 py-2 text-left">
                        <span className={`block text-[16px] font-bold text-ink truncate ${going ? 'line-through' : ''}`}>{task.title}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
                          {project && <span className="rounded-full bg-tasks-soft px-2 py-px font-bold text-tasks-ink">{project.name}</span>}
                          {late && <span className="font-bold text-goals-ink">Overdue · {formatReadableDate(task.dueDate!)}</span>}
                        </span>
                      </button>
                      {task.priority === 'High' && <span className="shrink-0 rounded-full bg-goals-soft px-2.5 py-0.5 text-[12px] font-extrabold text-goals-ink">High</span>}
                    </li>
                  );
                })}
              </ul>
            )}
            {done.length > 0 && (
              <div className="mt-4 border-t border-hairline pt-4">
                <p className="text-[13px] font-extrabold text-health-ink">Finished today</p>
                <ul className="mt-2 space-y-1.5">
                  {done.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 text-[15px]">
                      <CheckCircle2 className="w-5 h-5 shrink-0 text-health-ink" />
                      <span className="flex-1 truncate text-ink-2 line-through decoration-hairline">{t.title}</span>
                      {t.completedAt && <span className="text-[13px] tabular-nums text-muted">{timeOf(t.completedAt)}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <DayReportCard />
        </div>

        <div className="space-y-6 lg:col-span-5">
          <section aria-labelledby="habits-heading" className="card p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 id="habits-heading" className={h}>
                Habits
              </h3>
              <button type="button" onClick={() => navigateTo('habits')} className="min-h-[44px] text-[14px] font-bold text-accent-ink hover:underline">
                {habits.length ? 'All habits' : 'Add one'}
              </button>
            </div>
            {habits.length === 0 ? (
              <p className="mt-1 text-[15px] text-ink-2">Track something you want to do regularly, like a walk or the gym.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {habits.map((hb) => {
                  const on = hb.checkins.includes(todayKey);
                  const streak = habitStreak(hb, todayKey);
                  return (
                    <li key={hb.id}>
                      <button
                        type="button"
                        onClick={() => toggleHabitCheckin(hb.id, todayKey)}
                        aria-pressed={on}
                        className="flex w-full items-center gap-3 rounded-2xl px-1 py-1.5 text-left hover:bg-subtle"
                      >
                        <span className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border-[2.5px] transition-colors ${on ? 'bg-health border-health text-white' : 'border-zinc-300 dark:border-zinc-600'}`}>
                          {on && <Check className="w-4 h-4" strokeWidth={3.5} />}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block truncate text-[16px] font-bold text-ink">{hb.name}</span>
                          <span className="block text-[13px] tabular-nums text-muted">
                            {habitWeekCount(hb, todayKey)} of {hb.timesPerWeek} this week
                          </span>
                        </span>
                        {streak > 1 && (
                          <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-extrabold text-learn-ink">
                            <Flame className="w-4 h-4" /> {streak}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card p-5" aria-labelledby="timeline-heading">
            <h3 id="timeline-heading" className={h}>
              Timeline
            </h3>
            {timeline.length === 0 ? (
              <p className="mt-2 text-[15px] text-ink-2">What you capture, finish and create today shows up here.</p>
            ) : (
              <ol className="mt-4 space-y-4 border-l-2 border-hairline pl-5">
                {timeline.slice(0, 12).map((a) => (
                  <li key={a.id} className="relative">
                    <span className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-surface ${DOT[a.entityType] || 'bg-zinc-400'}`} aria-hidden="true" />
                    <span className="block text-[13px] font-bold tabular-nums text-muted">{timeOf(a.timestamp)}</span>
                    <span className="block text-[15px] text-ink">
                      <span className="font-semibold first-letter:uppercase">{a.action}</span> {ENTITY_WORD[a.entityType] || a.entityType}: {a.entityTitle}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>

      <TaskEditorSheet open={Boolean(editingTask)} task={editingTask} onClose={() => setEditingTask(null)} />
    </div>
  );
};
