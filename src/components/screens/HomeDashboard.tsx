import React, { useMemo, useState } from 'react';
import { AlarmClock, ArrowRight, Check, CheckCircle2, Inbox, ListTodo, Mic, MicOff, SlidersHorizontal } from 'lucide-react';
import { ProgressRing, SkyHero, isLightSlot, timeSlot } from '../ui/SkyHero';
import { useApp } from '../../context/AppContext';
import {
  addDaysToDateKey,
  formatFullHeaderDate,
  formatReadableDate,
  formatRelativeTime,
  getLocalDateKey,
  isOverdueDateKey,
} from '../../utils/date';
import { useVoiceCapture } from '../../hooks/useVoiceCapture';
import { Task, TaskPriority } from '../../types/mindspace';
import { TaskEditorSheet } from '../tasks/TaskEditorSheet';
import { BottomSheet } from '../ui/BottomSheet';

const WINDOW_DAYS = 14;

// Local YYYY-MM-DD for an ISO timestamp.
function dateKeyOf(iso: string | null): string | null {
  return iso ? getLocalDateKey(new Date(iso)) : null;
}

const HATCH: React.CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(135deg, var(--border-hairline) 0 2px, transparent 2px 6px)',
};

export const HomeDashboard: React.FC = () => {
  const { db, loading, loadError, navigateTo, saveBrainDump, toggleTaskDone, updateTask, updateSettings, showToast } = useApp();

  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [ticking, setTicking] = useState<Set<string>>(new Set());

  const voice = useVoiceCapture((chunk) => setText((prev) => (prev ? `${prev} ${chunk}` : chunk)));

  const todayKey = getLocalDateKey();
  const widgets = db.settings.dashboardWidgets;

  const tasks = useMemo(() => db.tasks.filter((t) => !t.archived), [db.tasks]);
  const pending = useMemo(() => tasks.filter((t) => t.status !== 'Done'), [tasks]);
  const dueToday = useMemo(() => pending.filter((t) => t.dueDate === todayKey || t.isFocusToday), [pending, todayKey]);
  const overdue = useMemo(() => pending.filter((t) => isOverdueDateKey(t.dueDate, todayKey)), [pending, todayKey]);
  const doneToday = useMemo(() => tasks.filter((t) => t.status === 'Done' && dateKeyOf(t.completedAt) === todayKey), [tasks, todayKey]);
  const toReview = useMemo(() => db.brainDumps.filter((b) => !b.archived && !b.organised).length, [db.brainDumps]);

  const focusTasks = useMemo(() => {
    const score: Record<TaskPriority, number> = { High: 3, Medium: 2, Low: 1 };
    const urgency = (t: Task) => (isOverdueDateKey(t.dueDate, todayKey) ? 3 : t.dueDate === todayKey ? 2 : 0);
    return pending
      .filter((t) => t.status !== 'Someday')
      .sort((a, b) => Number(!!b.isFocusToday) - Number(!!a.isFocusToday) || urgency(b) - urgency(a) || score[b.priority] - score[a.priority])
      .slice(0, 4);
  }, [pending, todayKey]);

  // Project outlook: real completions per day over the last 14 days vs the 14 before.
  const windowStart = addDaysToDateKey(todayKey, -(WINDOW_DAYS - 1));
  const outlook = useMemo(() => {
    const days = Array.from({ length: WINDOW_DAYS }, (_, i) => addDaysToDateKey(windowStart, i));
    const prevStart = addDaysToDateKey(windowStart, -WINDOW_DAYS);
    return db.projects
      .filter((p) => !p.archived && p.status === 'Active')
      .map((project) => {
        const done = tasks.filter((t) => t.projectId === project.id && t.status === 'Done' && t.completedAt);
        const keys = done.map((t) => dateKeyOf(t.completedAt)!);
        const perDay = days.map((d) => keys.filter((k) => k === d).length);
        const recent = perDay.reduce((a, b) => a + b, 0);
        const before = keys.filter((k) => k >= prevStart && k < windowStart).length;
        const status =
          recent + before < 2 ? 'Not enough data' : recent > before ? 'Picking up' : recent === before ? 'Steady' : 'Slowing';
        return { project, perDay, recent, before, status };
      });
  }, [db.projects, tasks, windowStart]);

  const worthALook = useMemo(() => {
    const list: Array<{ text: string; action: string; go: () => void }> = [];
    if (overdue.length > 0) {
      list.push({
        text: `${overdue.length} task${overdue.length === 1 ? ' is' : 's are'} past due.`,
        action: 'Reschedule or finish',
        go: () => navigateTo('tasks'),
      });
    }
    const stale = db.projects.find(
      (p) => !p.archived && p.status === 'Active' && (!p.lastReviewedAt || Date.now() - new Date(p.lastReviewedAt).getTime() >= 7 * 86400000)
    );
    if (stale) {
      list.push({
        text: `"${stale.name}" hasn't been reviewed for over a week.`,
        action: 'Open project',
        go: () => navigateTo('projects', { projectId: stale.id }),
      });
    }
    const postponed = pending.filter((t) => t.postponeCount >= 3);
    if (postponed.length > 0) {
      list.push({
        text: `${postponed.length} task${postponed.length === 1 ? ' has' : 's have'} been postponed three or more times.`,
        action: 'See which',
        go: () => navigateTo('tasks'),
      });
    }
    return list.slice(0, 3);
  }, [db.projects, navigateTo, overdue.length, pending]);

  const latest = db.activityLogs[0];

  const capture = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = text.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      // Always keep the original words first; AI organising works from this saved capture.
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
        <div className="h-20 rounded-xl bg-subtle" />
      </div>
    );
  }

  if (loadError) {
    return <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-5 text-[16px] text-red-700 dark:text-red-300">{loadError}</div>;
  }

  const slot = timeSlot();
  const light = isLightSlot(slot);
  const totalToday = dueToday.length + doneToday.length;
  const isExampleData = db.projects.some((p) => p.id === 'proj_studio_os');
  const latestTask = latest?.entityType === 'task' ? db.tasks.find((t) => t.id === latest.entityId) : undefined;
  const canUndoLatest = latest?.action === 'completed' && latestTask?.status === 'Done';
  const allDone = focusTasks.length === 0 && doneToday.length > 0;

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

  const tiles = [
    { value: dueToday.length, label: 'Left today', icon: ListTodo, tone: 'bg-tasks-soft text-tasks-ink', go: () => navigateTo('tasks') },
    { value: doneToday.length, label: 'Done', icon: CheckCircle2, tone: 'bg-health-soft text-health-ink', go: () => navigateTo('tasks') },
    { value: overdue.length, label: 'Overdue', icon: AlarmClock, tone: 'bg-goals-soft text-goals-ink', go: () => navigateTo('tasks') },
    { value: toReview, label: 'To review', icon: Inbox, tone: 'bg-mood-soft text-mood-ink', go: () => navigateTo('brain-dump') },
  ];

  const starters = ['I finished ', 'Remind me to ', 'Idea: ', 'Today I felt '];
  const sectionTitle = 'font-display text-[18px] font-extrabold text-ink';

  return (
    <div className="space-y-6 md:space-y-8">
      {/* Sky: the day at a glance */}
      <SkyHero slot={slot}>
        <div className="flex items-start justify-between gap-4 p-5 pb-24 sm:p-7 sm:pb-24">
          <div className="min-w-0">
            <p className="text-[14px] font-bold opacity-80">{formatFullHeaderDate()}</p>
            <h2 className="mt-1 font-display text-[28px] sm:text-[34px] leading-[1.1] font-extrabold">
              {({ morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Hello' } as const)[slot]}, {db.settings.userName || 'there'}
            </h2>
            <p className="mt-2 text-[15px] font-semibold opacity-85">
              {totalToday === 0
                ? 'Nothing planned yet. Tell me what today looks like.'
                : doneToday.length === totalToday
                ? 'Everything for today is done.'
                : `${totalToday - doneToday.length} thing${totalToday - doneToday.length === 1 ? '' : 's'} left for today.`}
            </p>
            {isExampleData && (
              <button
                type="button"
                onClick={() => navigateTo('settings')}
                className={`mt-3 inline-flex min-h-[32px] items-center rounded-full px-3 text-[13px] font-bold ${light ? 'bg-white/60' : 'bg-white/15'}`}
              >
                Example data
              </button>
            )}
          </div>
          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => setCustomizeOpen(true)}
              aria-label="Choose what Home shows"
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full ${light ? 'bg-white/55 hover:bg-white/80' : 'bg-white/15 hover:bg-white/25'} transition-colors`}
            >
              <SlidersHorizontal className="w-[18px] h-[18px]" />
            </button>
            {totalToday > 0 && <ProgressRing done={doneToday.length} total={totalToday} light={light} />}
          </div>
        </div>
      </SkyHero>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        {widgets.showQuickCapture && (
          <section aria-labelledby="capture-label" className="card p-4 sm:p-5 lg:col-span-7 lg:col-start-1 lg:row-start-1">
            <form onSubmit={capture}>
              <label id="capture-label" htmlFor="home-capture" className={sectionTitle}>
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
                placeholder="Write, speak or share anything. Several thoughts at once is fine."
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
                  className={`min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full transition-colors ${
                    voice.isListening ? 'bg-goals text-white' : 'bg-mood-soft text-mood-ink hover:brightness-95'
                  }`}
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
            <p className="mt-3 text-[13px] text-muted">Your words are saved first, then AI suggests where each one goes.</p>
          </section>
        )}

        <div className="contents lg:block lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-4 lg:space-y-6">
          {widgets.showTaskOverview && (
            <section aria-label={`Today, ${formatReadableDate(todayKey)}`} className="grid grid-cols-2 gap-3">
              {tiles.map((t) => {
                const Icon = t.icon;
                return (
                  <button key={t.label} type="button" onClick={t.go} className={`ms-lift rounded-[20px] p-4 text-left ${t.tone}`}>
                    <Icon className="w-5 h-5" />
                    <span className="mt-3 block font-display text-[30px] leading-none font-extrabold tabular-nums">{t.value}</span>
                    <span className="mt-1 block text-[14px] font-bold opacity-90">{t.label}</span>
                  </button>
                );
              })}
            </section>
          )}

          {widgets.showActiveProjects && (
            <section aria-labelledby="outlook-heading" className="card p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 id="outlook-heading" className={sectionTitle}>
                  Project outlook
                </h3>
                <span className="text-[13px] font-semibold tabular-nums text-muted">
                  {formatReadableDate(windowStart, false)} – {formatReadableDate(todayKey, false)}
                </span>
              </div>
              {outlook.length === 0 ? (
                <p className="mt-3 text-[15px] text-ink-2">
                  No active projects.{' '}
                  <button type="button" onClick={() => navigateTo('projects')} className="font-bold text-accent-ink hover:underline">
                    Start one
                  </button>
                </p>
              ) : (
                <ul className="mt-3 space-y-4">
                  {outlook.map(({ project, perDay, recent, before, status }) => (
                    <li key={project.id}>
                      <button type="button" onClick={() => navigateTo('projects', { projectId: project.id })} className="w-full text-left group">
                        <span className="flex items-center justify-between gap-3">
                          <span className="text-[16px] font-bold text-ink truncate group-hover:text-accent-ink">{project.name}</span>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-extrabold ${
                              status === 'Picking up'
                                ? 'bg-health-soft text-health-ink'
                                : status === 'Slowing'
                                ? 'bg-learn-soft text-learn-ink'
                                : status === 'Steady'
                                ? 'bg-tasks-soft text-tasks-ink'
                                : 'bg-subtle text-muted'
                            }`}
                          >
                            {status}
                          </span>
                        </span>
                        <span className="mt-2.5 flex items-end gap-[3px] h-8" aria-hidden="true">
                          {perDay.map((n, i) => (
                            <span
                              key={i}
                              className="flex-1 rounded-full"
                              style={
                                status === 'Not enough data'
                                  ? { ...HATCH, height: '30%' }
                                  : {
                                      height: n === 0 ? '18%' : n === 1 ? '60%' : '100%',
                                      backgroundColor: n === 0 ? 'var(--bg-subtle)' : n === 1 ? 'var(--scale-cool)' : 'var(--scale-mild)',
                                    }
                              }
                            />
                          ))}
                        </span>
                        <span className="mt-1.5 block text-[13px] tabular-nums text-muted">
                          {status === 'Not enough data'
                            ? 'Finish a few tasks in this project to see a trend.'
                            : `${recent} done in 14 days · ${before} the 14 days before`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 text-[13px] text-muted">Goals are coming next. Once you set one, this becomes your goal outlook.</p>
            </section>
          )}
        </div>

        {widgets.showRecentActivity && latest && (
          <div className="lg:col-span-7 lg:col-start-1 lg:row-start-2 flex items-center gap-3 rounded-2xl bg-health-soft px-4 py-2.5 text-[14px] text-ink" role="status">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-health-ink" />
            <span className="truncate first-letter:uppercase">
              {latest.action} {latest.entityType === 'brainDump' ? 'capture' : latest.entityType}: <b>{latest.entityTitle}</b>
            </span>
            <span className="ml-auto shrink-0 tabular-nums text-muted text-[13px]">{formatRelativeTime(latest.timestamp)}</span>
            {canUndoLatest && latestTask && (
              <button type="button" onClick={() => toggleTaskDone(latestTask.id)} className="min-h-[36px] shrink-0 px-1 font-extrabold text-accent-ink hover:underline">
                Undo
              </button>
            )}
          </div>
        )}

        {widgets.showTodaysFocus && (
          <section aria-labelledby="focus-heading" className="card p-5 lg:col-span-7 lg:col-start-1 lg:row-start-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 id="focus-heading" className={sectionTitle}>
                Today's focus
              </h3>
              <button type="button" onClick={() => navigateTo('tasks')} className="text-[14px] font-bold text-accent-ink hover:underline">
                All tasks
              </button>
            </div>
            {allDone ? (
              <div className="ms-celebrate relative mt-4 overflow-hidden rounded-2xl bg-learn-soft px-5 py-6 text-center">
                <span className="relative mx-auto block h-12 w-12">
                  {[
                    ['-34px', '-22px', 'var(--area-goals)'],
                    ['34px', '-22px', 'var(--area-tasks)'],
                    ['-28px', '24px', 'var(--area-health)'],
                    ['30px', '22px', 'var(--area-mood)'],
                    ['0px', '-38px', 'var(--area-learn)'],
                  ].map(([bx, by, c]) => (
                    <span
                      key={bx + by}
                      className="ms-burst-dot absolute left-1/2 top-1/2 -ml-1 -mt-1 h-2 w-2 rounded-full"
                      style={{ backgroundColor: c, '--bx': bx, '--by': by } as React.CSSProperties}
                    />
                  ))}
                  <span className="absolute inset-0 flex items-center justify-center rounded-full bg-learn text-white">
                    <Check className="w-6 h-6" strokeWidth={3} />
                  </span>
                </span>
                <p className="mt-3 font-display text-[18px] font-extrabold text-ink">All done for today</p>
                <p className="mt-1 text-[14px] text-ink-2">
                  You finished {doneToday.length} task{doneToday.length === 1 ? '' : 's'}. Enjoy the rest of your day.
                </p>
              </div>
            ) : focusTasks.length === 0 ? (
              <p className="mt-3 text-[15px] text-ink-2">Nothing due. Capture what you plan to do and it lands here.</p>
            ) : (
              <ul className="mt-3 space-y-1">
                {focusTasks.map((task) => {
                  const project = db.projects.find((p) => p.id === task.projectId);
                  const late = isOverdueDateKey(task.dueDate, todayKey);
                  const done = ticking.has(task.id);
                  return (
                    <li key={task.id} className={`flex items-center gap-2 rounded-2xl px-1 ${done ? 'ms-row-done' : ''}`}>
                      <button
                        type="button"
                        onClick={() => !done && tick(task.id)}
                        aria-label={`Mark "${task.title}" done`}
                        className="group min-h-[48px] min-w-[44px] flex items-center justify-center"
                      >
                        <span
                          data-done={done}
                          className={`ms-check w-[26px] h-[26px] rounded-full border-[2.5px] flex items-center justify-center ${
                            done ? 'bg-health border-health' : 'border-zinc-300 dark:border-zinc-600 group-hover:border-health'
                          }`}
                        >
                          <Check className="ms-check-mark w-4 h-4 text-white" strokeWidth={3.5} />
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTask(task);
                          setEditorOpen(true);
                        }}
                        className="flex-1 min-w-0 py-2 text-left"
                      >
                        <span className={`block text-[16px] font-bold text-ink truncate ${done ? 'line-through' : ''}`}>{task.title}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
                          {project && <span className="rounded-full bg-tasks-soft px-2 py-px font-bold text-tasks-ink">{project.name}</span>}
                          {task.dueDate && (
                            <span className={late ? 'font-bold text-goals-ink' : ''}>
                              {late ? `Overdue · ${formatReadableDate(task.dueDate)}` : task.dueDate === todayKey ? 'Today' : formatReadableDate(task.dueDate)}
                            </span>
                          )}
                        </span>
                      </button>
                      {task.priority === 'High' && (
                        <span className="shrink-0 rounded-full bg-goals-soft px-2.5 py-0.5 text-[12px] font-extrabold text-goals-ink">High</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {widgets.showAIInsights && worthALook.length > 0 && (
          <section aria-labelledby="look-heading" className="rounded-[24px] bg-mood-soft p-5 lg:col-span-7 lg:col-start-1 lg:row-start-4">
            <h3 id="look-heading" className={sectionTitle}>
              Worth a look
            </h3>
            <ul className="mt-3 space-y-3">
              {worthALook.map((item) => (
                <li key={item.text} className="rounded-2xl bg-surface/70 px-4 py-3">
                  <p className="text-[15px] font-semibold text-ink">{item.text}</p>
                  <button type="button" onClick={item.go} className="mt-1 inline-flex items-center gap-1 text-[14px] font-bold text-mood-ink hover:underline">
                    {item.action} <ArrowRight className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <TaskEditorSheet
        open={editorOpen}
        task={editingTask}
        onClose={() => {
          setEditorOpen(false);
          setEditingTask(null);
        }}
      />

      <BottomSheet open={customizeOpen} onClose={() => setCustomizeOpen(false)} title="Choose what Home shows">
        <div className="divide-y divide-hairline">
          {(
            [
              ['showQuickCapture', 'Capture'],
              ['showTaskOverview', 'Today tiles'],
              ['showActiveProjects', 'Project outlook'],
              ['showRecentActivity', 'Latest activity'],
              ['showTodaysFocus', "Today's focus"],
              ['showAIInsights', 'Worth a look'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex min-h-[52px] items-center justify-between gap-3 text-[16px] font-semibold text-ink cursor-pointer">
              {label}
              <input
                type="checkbox"
                checked={widgets[key]}
                onChange={() => updateSettings({ dashboardWidgets: { ...widgets, [key]: !widgets[key] } })}
                className="h-5 w-5 accent-[var(--accent-primary)]"
              />
            </label>
          ))}
        </div>
      </BottomSheet>
    </div>
  );
};
