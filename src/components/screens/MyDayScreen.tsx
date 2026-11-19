import React, { useMemo, useState } from 'react';
import { BookOpen, Check, CheckCircle2, FolderKanban, Lightbulb, MessageSquareText, PenLine, Sprout } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatReadableDate, getLocalDateKey, isOverdueDateKey } from '../../utils/date';
import { ProgressRing, SkyHero, isLightSlot, timeSlot } from '../ui/SkyHero';
import { ActivityLog } from '../../types/mindspace';

const dayOf = (iso: string | null | undefined) => (iso ? getLocalDateKey(new Date(iso)) : null);
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// Timeline dot colour follows the life-area palette.
const DOT: Partial<Record<ActivityLog['entityType'], string>> = {
  task: 'bg-tasks',
  note: 'bg-mood',
  idea: 'bg-learn',
  project: 'bg-goals',
  brainDump: 'bg-health',
};

export const MyDayScreen: React.FC = () => {
  const { db, navigateTo, toggleTaskDone } = useApp();
  const todayKey = getLocalDateKey();
  const slot = timeSlot();
  const light = isLightSlot(slot);
  const [ticking, setTicking] = useState<Set<string>>(new Set());

  const tasks = useMemo(() => db.tasks.filter((t) => !t.archived), [db.tasks]);
  const todo = useMemo(
    () => tasks.filter((t) => t.status !== 'Done' && (t.dueDate === todayKey || t.isFocusToday || isOverdueDateKey(t.dueDate, todayKey))),
    [tasks, todayKey]
  );
  const done = useMemo(() => tasks.filter((t) => t.status === 'Done' && dayOf(t.completedAt) === todayKey), [tasks, todayKey]);
  const journal = db.notes.find((n) => !n.archived && n.isJournalEntry && n.journalDate === todayKey);
  const captures = db.brainDumps.filter((b) => !b.archived && dayOf(b.createdAt) === todayKey);
  const timeline = db.activityLogs.filter((a) => dayOf(a.timestamp) === todayKey);

  const projectsToday = useMemo(() => {
    const byProject = new Map<string, number>();
    done.forEach((t) => t.projectId && byProject.set(t.projectId, (byProject.get(t.projectId) || 0) + 1));
    return [...byProject.entries()].map(([id, n]) => ({ project: db.projects.find((p) => p.id === id), n })).filter((x) => x.project);
  }, [done, db.projects]);

  const tick = (id: string) => {
    setTicking((p) => new Set(p).add(id));
    window.setTimeout(() => {
      toggleTaskDone(id);
      setTicking((p) => {
        const n = new Set(p);
        n.delete(id);
        return n;
      });
    }, 380);
  };

  const total = todo.length + done.length;
  const h = 'font-display text-[18px] font-extrabold text-ink';

  return (
    <div className="space-y-6">
      <SkyHero slot={slot}>
        <div className="flex items-center justify-between gap-4 p-5 pb-20 sm:p-7 sm:pb-24">
          <div>
            <p className="text-[14px] font-bold opacity-80">{formatReadableDate(todayKey)}</p>
            <h2 className="mt-1 font-display text-[28px] font-extrabold leading-tight">Your day</h2>
            <p className="mt-1 text-[15px] font-semibold opacity-85">
              {done.length} done · {todo.length} to go · {captures.length} capture{captures.length === 1 ? '' : 's'}
            </p>
          </div>
          {total > 0 && <ProgressRing done={done.length} total={total} light={light} />}
        </div>
      </SkyHero>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <section className="card p-5" aria-labelledby="md-todo">
            <h3 id="md-todo" className={h}>To do today</h3>
            {todo.length === 0 ? (
              <p className="mt-3 text-[15px] text-ink-2">Nothing left for today.</p>
            ) : (
              <ul className="mt-3 space-y-1">
                {todo.map((t) => {
                  const going = ticking.has(t.id);
                  const late = isOverdueDateKey(t.dueDate, todayKey);
                  return (
                    <li key={t.id} className={`flex items-center gap-2 ${going ? 'ms-row-done' : ''}`}>
                      <button type="button" onClick={() => !going && tick(t.id)} aria-label={`Mark "${t.title}" done`} className="group min-h-[48px] min-w-[44px] flex items-center justify-center">
                        <span data-done={going} className={`ms-check w-[26px] h-[26px] rounded-full border-[2.5px] flex items-center justify-center ${going ? 'bg-health border-health' : 'border-zinc-300 dark:border-zinc-600 group-hover:border-health'}`}>
                          <Check className="ms-check-mark w-4 h-4 text-white" strokeWidth={3.5} />
                        </span>
                      </button>
                      <button type="button" onClick={() => navigateTo('tasks', { taskId: t.id })} className="flex-1 min-w-0 py-2 text-left">
                        <span className={`block truncate text-[16px] font-bold text-ink ${going ? 'line-through' : ''}`}>{t.title}</span>
                        {late && <span className="text-[13px] font-bold text-goals-ink">Overdue · {formatReadableDate(t.dueDate!)}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card p-5" aria-labelledby="md-done">
            <h3 id="md-done" className={h}>Finished today</h3>
            {done.length === 0 ? (
              <p className="mt-3 text-[15px] text-ink-2">Nothing finished yet. Tick a task or tell MindSpace what you've done.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {done.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-health-soft px-3.5 py-2.5">
                    <CheckCircle2 className="w-5 h-5 shrink-0 text-health-ink" />
                    <span className="flex-1 truncate text-[15px] font-semibold text-ink">{t.title}</span>
                    {t.completedAt && <span className="text-[13px] tabular-nums text-muted">{timeOf(t.completedAt)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-[24px] bg-mood-soft p-5" aria-labelledby="md-journal">
            <div className="flex items-center justify-between gap-3">
              <h3 id="md-journal" className={h}>Journal</h3>
              <BookOpen className="w-5 h-5 text-mood-ink" />
            </div>
            {journal ? (
              <p className="mt-3 line-clamp-4 whitespace-pre-line text-[15px] leading-relaxed text-ink">{journal.content}</p>
            ) : (
              <p className="mt-3 text-[15px] text-ink-2">No entry yet today.</p>
            )}
            <button type="button" onClick={() => navigateTo('journal')} className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-surface px-4 text-[14px] font-bold text-mood-ink">
              <PenLine className="w-4 h-4" /> {journal ? 'Keep writing' : 'Write about today'}
            </button>
          </section>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <section className="card p-5" aria-labelledby="md-timeline">
            <h3 id="md-timeline" className={h}>Timeline</h3>
            {timeline.length === 0 ? (
              <p className="mt-3 text-[15px] text-ink-2">Things you capture, finish and create today will appear here.</p>
            ) : (
              <ol className="mt-4 space-y-4 border-l-2 border-hairline pl-5">
                {timeline.map((a) => (
                  <li key={a.id} className="relative">
                    <span className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-surface ${DOT[a.entityType] || 'bg-zinc-400'}`} aria-hidden="true" />
                    <span className="block text-[13px] font-bold tabular-nums text-muted">{timeOf(a.timestamp)}</span>
                    <span className="block text-[15px] text-ink">
                      <span className="font-semibold first-letter:uppercase">{a.action}</span>{' '}
                      {a.entityType === 'brainDump' ? 'a capture' : a.entityType}: {a.entityTitle}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {projectsToday.length > 0 && (
            <section className="card p-5" aria-labelledby="md-projects">
              <h3 id="md-projects" className={h}>Projects moved forward</h3>
              <ul className="mt-3 space-y-2">
                {projectsToday.map(({ project, n }) => (
                  <li key={project!.id}>
                    <button type="button" onClick={() => navigateTo('projects', { projectId: project!.id })} className="flex w-full items-center gap-3 rounded-2xl bg-goals-soft px-3.5 py-2.5 text-left">
                      <FolderKanban className="w-5 h-5 shrink-0 text-goals-ink" />
                      <span className="flex-1 truncate text-[15px] font-semibold text-ink">{project!.name}</span>
                      <span className="text-[13px] font-bold text-goals-ink">+{n}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card p-5" aria-labelledby="md-captures">
            <div className="flex items-center justify-between gap-3">
              <h3 id="md-captures" className={h}>Captured today</h3>
              <MessageSquareText className="w-5 h-5 text-health-ink" />
            </div>
            {captures.length === 0 ? (
              <p className="mt-3 text-[15px] text-ink-2">Nothing captured yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {captures.slice(0, 4).map((c) => (
                  <li key={c.id} className="rounded-2xl bg-subtle px-3.5 py-2.5 text-[14px] text-ink line-clamp-2">{c.content}</li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-[24px] border-2 border-dashed border-hairline p-5" aria-labelledby="md-soon">
            <div className="flex items-center gap-2">
              <Sprout className="w-4 h-4 text-learn-ink" aria-hidden="true" />
              <h3 id="md-soon" className="text-[15px] font-extrabold text-ink">Coming to My Day</h3>
            </div>
            <p className="mt-2 text-[14px] text-ink-2">
              Habits, workouts, meals and mood. Once MindSpace tracks them, they'll show here from what you tell it.
            </p>
            <button type="button" onClick={() => navigateTo('home')} className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-accent-ink hover:underline">
              <Lightbulb className="w-4 h-4" /> Capture something now
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
