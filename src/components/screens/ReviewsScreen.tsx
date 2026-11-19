import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Check,
  Clock,
  Loader2,
  Save,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { generateReviewWithAI } from '../../services/aiService';
import {
  addDaysToDateKey,
  formatReadableDate,
  getLocalDateKey,
  getWeekKey,
  isOverdueDateKey,
} from '../../utils/date';
import { PlannerJournal } from '../planner/PlannerJournal';

const TIME_BLOCKS = ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00', '17:00', '19:00'];

export const ReviewsScreen: React.FC<{ mode: 'daily' | 'weekly' | 'planner' }> = ({ mode }) => {
  const { db, updateTask, toggleTaskDone, saveReview, navigateTo, showToast } = useApp();
  const [plannerTab, setPlannerTab] = useState<'schedule' | 'journal'>('schedule');

  const todayKey = getLocalDateKey();
  const tomorrowKey = addDaysToDateKey(todayKey, 1);
  const weekKey = getWeekKey();

  const [reflection, setReflection] = useState(() => {
    const existing = db.reviews.find(
      (r) => r.type === (mode === 'weekly' ? 'weekly' : 'daily') && r.dateKey === (mode === 'weekly' ? weekKey : todayKey)
    );
    return existing?.reflection || '';
  });

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<{
    summary: string;
    keyAccomplishments: string[];
    attentionAreas: string[];
    nextPeriodSuggestions: string[];
  } | null>(() => {
    const existing = db.reviews.find(
      (r) => r.type === (mode === 'weekly' ? 'weekly' : 'daily') && r.dateKey === (mode === 'weekly' ? weekKey : todayKey)
    );
    if (!existing?.aiSummary) return null;
    return {
      summary: existing.aiSummary,
      keyAccomplishments: existing.keyAccomplishments,
      attentionAreas: existing.attentionAreas,
      nextPeriodSuggestions: existing.nextSuggestions,
    };
  });

  const activeTasks = useMemo(() => db.tasks.filter((t) => !t.archived), [db.tasks]);
  const completedTasks = useMemo(() => activeTasks.filter((t) => t.status === 'Done'), [activeTasks]);
  const completedToday = useMemo(
    () =>
      completedTasks.filter(
        (t) => t.completedAt && getLocalDateKey(new Date(t.completedAt)) === todayKey
      ),
    [completedTasks, todayKey]
  );
  const unfinishedToday = useMemo(
    () => activeTasks.filter((t) => t.status !== 'Done' && t.dueDate === todayKey),
    [activeTasks, todayKey]
  );
  const overdueTasks = useMemo(
    () => activeTasks.filter((t) => t.status !== 'Done' && isOverdueDateKey(t.dueDate, todayKey)),
    [activeTasks, todayKey]
  );
  const postponedTasks = useMemo(
    () => activeTasks.filter((t) => t.status !== 'Done' && t.postponeCount >= 2),
    [activeTasks]
  );

  const recentIdeas = useMemo(
    () => db.ideas.filter((i) => !i.archived).slice(0, 5),
    [db.ideas]
  );

  const handleGenerateAIReview = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const snapshot = {
        completedTasks: (mode === 'daily' ? completedToday : completedTasks).map((t) => t.title),
        unfinishedToday: unfinishedToday.map((t) => ({ title: t.title, priority: t.priority })),
        overdueTasks: overdueTasks.map((t) => ({ title: t.title, dueDate: t.dueDate, postponeCount: t.postponeCount })),
        postponedTasks: postponedTasks.map((t) => ({ title: t.title, postponeCount: t.postponeCount })),
        activeProjects: db.projects.filter((p) => !p.archived && p.status === 'Active').map((p) => p.name),
        ideasCaptured: recentIdeas.map((i) => i.title),
        userReflection: reflection,
      };
      const res = await generateReviewWithAI(mode === 'weekly' ? 'weekly' : 'daily', snapshot);
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI review');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveReviewRecord = async () => {
    const type = mode === 'weekly' ? 'weekly' : 'daily';
    const dateKey = type === 'weekly' ? weekKey : todayKey;
    await saveReview({
      type,
      dateKey,
      reflection,
      aiSummary: aiResult?.summary || '',
      keyAccomplishments: aiResult?.keyAccomplishments || completedToday.map((t) => t.title),
      attentionAreas: aiResult?.attentionAreas || overdueTasks.map((t) => t.title),
      nextSuggestions: aiResult?.nextPeriodSuggestions || [],
      statsSnapshot: {
        completedCount: type === 'daily' ? completedToday.length : completedTasks.length,
        pendingCount: activeTasks.filter((t) => t.status !== 'Done').length,
        overdueCount: overdueTasks.length,
        ideasCaptured: recentIdeas.length,
      },
    });
  };

  // PLANNER VIEW
  if (mode === 'planner') {
    const todayCandidates = activeTasks.filter(
      (t) => t.status !== 'Done' && (t.dueDate === todayKey || isOverdueDateKey(t.dueDate, todayKey) || t.isFocusToday)
    );
    const unscheduled = todayCandidates.filter((t) => !t.scheduledBlock);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold">Daily Planner · {formatReadableDate(todayKey)}</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Plan your time blocks or pause for mindful daily reflections.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36]">
              <button
                type="button"
                onClick={() => setPlannerTab('schedule')}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  plannerTab === 'schedule'
                    ? 'bg-[#7C5CFC] text-white'
                    : 'text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" />
                Time Blocks
              </button>
              <button
                type="button"
                onClick={() => setPlannerTab('journal')}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  plannerTab === 'journal'
                    ? 'bg-[#7C5CFC] text-white'
                    : 'text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Journal
              </button>
            </div>

            {plannerTab === 'schedule' && (
              <button
                type="button"
                onClick={() =>
                  navigateTo('ai-companion', {
                    aiPrompt: 'Create a realistic time-blocked daily plan for today based on my pending and overdue tasks.',
                  })
                }
                className="min-h-[42px] px-4 rounded-xl bg-[#7C5CFC] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" /> AI Daily Plan
              </button>
            )}
          </div>
        </div>

        {plannerTab === 'journal' ? (
          <PlannerJournal />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-3">
              <h3 className="text-sm font-semibold">Unscheduled Today ({unscheduled.length})</h3>
              {unscheduled.length === 0 ? (
                <p className="text-xs text-zinc-500">All today’s tasks are scheduled.</p>
              ) : (
                <div className="space-y-2">
                  {unscheduled.map((task) => (
                    <div
                      key={task.id}
                      className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] space-y-2"
                    >
                      <p className="text-sm font-medium">{task.title}</p>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-zinc-500">
                          {task.priority}
                          {task.estimatedMinutes ? ` · ${task.estimatedMinutes}m` : ''}
                        </span>
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) updateTask(task.id, { scheduledBlock: e.target.value });
                          }}
                          className="min-h-[40px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36]"
                        >
                          <option value="">Assign time...</option>
                          {TIME_BLOCKS.map((tb) => (
                            <option key={tb} value={tb}>
                              {tb}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] divide-y divide-[#E6E3DC] dark:divide-[#2A2D36]">
              {TIME_BLOCKS.map((block) => {
                const blockTasks = todayCandidates.filter((t) => t.scheduledBlock === block);
                return (
                  <div key={block} className="p-3.5 flex items-start gap-4">
                    <span className="font-mono-tabular text-xs font-semibold text-zinc-500 w-12 pt-1 shrink-0">
                      {block}
                    </span>
                    <div className="flex-1 min-w-0">
                      {blockTasks.length === 0 ? (
                        <p className="text-xs text-zinc-400 py-1">Open block</p>
                      ) : (
                        <div className="space-y-2">
                          {blockTasks.map((t) => {
                            const done = t.status === 'Done';
                            return (
                              <div
                                key={t.id}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F2EEFF]/70 dark:bg-[#7C5CFC]/15 border border-[#7C5CFC]/30"
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleTaskDone(t.id)}
                                  aria-label={done ? `Mark ${t.title} incomplete` : `Complete ${t.title}`}
                                  className="flex items-center gap-2.5 text-left min-w-0 flex-1 min-h-[36px]"
                                >
                                  <span
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                      done ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-[#7C5CFC]'
                                    }`}
                                  >
                                    {done && <Check className="w-3 h-3" />}
                                  </span>
                                  <span className={`text-sm font-medium truncate ${done ? 'line-through text-zinc-400' : ''}`}>
                                    {t.title}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateTask(t.id, { scheduledBlock: null })}
                                  className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0 min-h-[36px] px-2"
                                >
                                  Unschedule
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          </div>
        )}
      </div>
    );
  }

  // DAILY OR WEEKLY REVIEW
  const isWeekly = mode === 'weekly';
  const pastReviews = db.reviews
    .filter((r) => r.type === (isWeekly ? 'weekly' : 'daily'))
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">
            {isWeekly ? `Weekly Review · ${weekKey}` : `Daily Review · ${formatReadableDate(todayKey)}`}
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            {isWeekly
              ? 'Reflect on project momentum, completed work, and chronically postponed tasks.'
              : 'Close today cleanly, reschedule unfinished tasks, and prepare tomorrow.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateAIReview}
            disabled={aiLoading}
            className="min-h-[42px] px-4 rounded-xl bg-[#F2EEFF] dark:bg-[#7C5CFC]/20 text-[#5B3CE0] dark:text-[#C4B5FD] text-xs font-medium inline-flex items-center gap-1.5"
          >
            {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Prepare with AI
          </button>
          <button
            type="button"
            onClick={handleSaveReviewRecord}
            className="min-h-[42px] px-4 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" /> Save Review
          </button>
        </div>
      </div>

      {/* Real Stats Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4">
          <p className="text-xs text-zinc-500">{isWeekly ? 'Tasks Completed' : 'Completed Today'}</p>
          <p className="font-mono-tabular text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
            {isWeekly ? completedTasks.length : completedToday.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4">
          <p className="text-xs text-zinc-500">Pending Tasks</p>
          <p className="font-mono-tabular text-2xl font-semibold mt-1">
            {activeTasks.filter((t) => t.status !== 'Done').length}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4">
          <p className="text-xs text-zinc-500">Overdue</p>
          <p className="font-mono-tabular text-2xl font-semibold text-orange-600 dark:text-orange-400 mt-1">
            {overdueTasks.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4">
          <p className="text-xs text-zinc-500">{isWeekly ? 'Postponed 2+×' : 'Ideas Captured'}</p>
          <p className="font-mono-tabular text-2xl font-semibold mt-1">
            {isWeekly ? postponedTasks.length : recentIdeas.length}
          </p>
        </div>
      </section>

      {/* Unfinished & Overdue Triage (Daily) OR Postponed & Project Progress (Weekly) */}
      {!isWeekly ? (
        <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5 space-y-3">
          <h3 className="text-base font-semibold">
            Unfinished & Overdue Tasks ({unfinishedToday.length + overdueTasks.length})
          </h3>
          {unfinishedToday.length + overdueTasks.length === 0 ? (
            <p className="text-xs text-zinc-500">All dated tasks through today are finished.</p>
          ) : (
            <div className="divide-y divide-[#E6E3DC] dark:divide-[#2A2D36]">
              {[...overdueTasks, ...unfinishedToday].map((task) => (
                <div key={task.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{task.title}</p>
                    <p className="text-xs text-zinc-500">
                      Due {task.dueDate ? formatReadableDate(task.dueDate) : 'unscheduled'} · {task.priority}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleTaskDone(task.id)}
                      className="min-h-[36px] px-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Done
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateTask(task.id, {
                          dueDate: tomorrowKey,
                          postponeCount: task.postponeCount + 1,
                        });
                        showToast(`Moved "${task.title}" to tomorrow`, 'info');
                      }}
                      className="min-h-[36px] px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Clock className="w-3.5 h-3.5" /> Tomorrow
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateTask(task.id, { archived: true });
                        showToast('Marked no longer relevant (archived)', 'info');
                      }}
                      className="min-h-[36px] px-2.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs"
                    >
                      Drop
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-3">
            <h3 className="text-sm font-semibold">Frequently Postponed Tasks</h3>
            {postponedTasks.length === 0 ? (
              <p className="text-xs text-zinc-500">No frequently postponed tasks right now.</p>
            ) : (
              <div className="space-y-2">
                {postponedTasks.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium">{t.title}</span>
                    <span className="font-mono-tabular text-orange-600 shrink-0">
                      {t.postponeCount}× postponed
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-3">
            <h3 className="text-sm font-semibold">Active Project Progress</h3>
            <div className="space-y-2.5">
              {db.projects
                .filter((p) => !p.archived && p.status === 'Active')
                .map((p) => {
                  const linked = activeTasks.filter((t) => t.projectId === p.id);
                  const done = linked.filter((t) => t.status === 'Done').length;
                  const pct = linked.length ? Math.round((done / linked.length) * 100) : 0;
                  return (
                    <div key={p.id} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-medium truncate">{p.name}</span>
                        <span className="font-mono-tabular text-zinc-500">{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div className="h-full bg-[#7C5CFC]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        </div>
      )}

      {/* Personal Reflection */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5 space-y-2">
        <label htmlFor="review-reflection" className="block text-sm font-semibold">
          Personal Reflection
        </label>
        <textarea
          id="review-reflection"
          rows={4}
          value={reflection}
          onChange={(e) => setReflection(e.target.value)}
          placeholder={
            isWeekly
              ? 'What went well this week? What felt draining or unclear?'
              : 'What mattered today? Any lesson or gratitude to remember?'
          }
          className="w-full p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm leading-relaxed"
        />
      </section>

      {/* AI Review Output */}
      {aiError && <p className="text-xs text-red-600">{aiError}</p>}

      {aiResult && (
        <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#7C5CFC]/40 p-4 md:p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#5B3CE0] dark:text-[#C4B5FD]">
            <Sparkles className="w-4 h-4" />
            AI {isWeekly ? 'Weekly' : 'Daily'} Summary
          </div>
          <p className="text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed">{aiResult.summary}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <p className="font-semibold mb-1.5">Key Accomplishments</p>
              <ul className="list-disc list-inside space-y-1 text-zinc-600 dark:text-zinc-300">
                {aiResult.keyAccomplishments.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="font-semibold mb-1.5">Areas Needing Attention</p>
              <ul className="list-disc list-inside space-y-1 text-zinc-600 dark:text-zinc-300">
                {aiResult.attentionAreas.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="font-semibold mb-1.5">
                {isWeekly ? 'Next Week Priorities' : 'Suggestions for Tomorrow'}
              </p>
              <ul className="list-disc list-inside space-y-1 text-zinc-600 dark:text-zinc-300">
                {aiResult.nextPeriodSuggestions.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Historical Reviews */}
      <section className="space-y-2.5">
        <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          Saved {isWeekly ? 'Weekly' : 'Daily'} Reviews ({pastReviews.length})
        </h3>
        {pastReviews.length === 0 ? (
          <p className="text-xs text-zinc-500">Save your review above to build a historical archive.</p>
        ) : (
          <div className="space-y-2">
            {pastReviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs text-zinc-500 font-mono-tabular">
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">{rev.dateKey}</span>
                  <span>
                    {rev.statsSnapshot.completedCount} done · {rev.statsSnapshot.overdueCount} overdue
                  </span>
                </div>
                {rev.reflection && (
                  <p className="text-sm text-zinc-700 dark:text-zinc-300">{rev.reflection}</p>
                )}
                {rev.aiSummary && (
                  <p className="text-xs text-zinc-500 leading-relaxed">{rev.aiSummary}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
