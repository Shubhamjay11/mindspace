import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  CheckSquare,
  ChevronRight,
  FileSpreadsheet,
  FolderKanban,
  Map,
  Mic,
  MicOff,
  SlidersHorizontal,
  Sparkles,
  Plus,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  formatFullHeaderDate,
  formatReadableDate,
  formatRelativeTime,
  getGreetingByHour,
  getLocalDateKey,
  isOverdueDateKey,
  isUpcomingDateKey,
} from '../../utils/date';
import { useVoiceCapture } from '../../hooks/useVoiceCapture';
import { Task, TaskPriority } from '../../types/mindspace';
import { TaskEditorSheet } from '../tasks/TaskEditorSheet';
import { BottomSheet } from '../ui/BottomSheet';

export const HomeDashboard: React.FC = () => {
  const {
    db,
    loading,
    loadError,
    navigateTo,
    createTask,
    createNote,
    updateNote,
    saveBrainDump,
    toggleTaskDone,
    updateTask,
    updateSettings,
    showToast,
  } = useApp();

  const [quickMode, setQuickMode] = useState<'task' | 'dump' | 'journal'>('task');
  const [quickText, setQuickText] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [widgetsSheetOpen, setWidgetsSheetOpen] = useState(false);

  const voice = useVoiceCapture((chunk) => {
    setQuickText((prev) => (prev ? `${prev} ${chunk}` : chunk));
  });

  const todayKey = getLocalDateKey();
  const widgets = db.settings.dashboardWidgets;

  // Derived real metrics (zero random stats)
  const activeTasks = useMemo(() => db.tasks.filter((t) => !t.archived), [db.tasks]);
  const pendingTasks = useMemo(() => activeTasks.filter((t) => t.status !== 'Done'), [activeTasks]);
  const completedTasks = useMemo(() => activeTasks.filter((t) => t.status === 'Done'), [activeTasks]);
  const overdueTasks = useMemo(
    () => pendingTasks.filter((t) => isOverdueDateKey(t.dueDate, todayKey)),
    [pendingTasks, todayKey]
  );
  const upcomingDeadlines = useMemo(
    () =>
      pendingTasks
        .filter((t) => isUpcomingDateKey(t.dueDate, todayKey))
        .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))
        .slice(0, 3),
    [pendingTasks, todayKey]
  );

  // Today's Focus: up to 3 pinned focus tasks or highest-priority today/overdue tasks
  const focusTasks = useMemo(() => {
    const pinned = activeTasks.filter((t) => t.isFocusToday);
    if (pinned.length >= 3) return pinned.slice(0, 3);

    const priorityScore: Record<TaskPriority, number> = { High: 3, Medium: 2, Low: 1 };
    const rest = activeTasks
      .filter((t) => !t.isFocusToday && t.status !== 'Done' && t.status !== 'Someday')
      .sort((a, b) => {
        const aDue = a.dueDate === todayKey ? 2 : isOverdueDateKey(a.dueDate, todayKey) ? 3 : 0;
        const bDue = b.dueDate === todayKey ? 2 : isOverdueDateKey(b.dueDate, todayKey) ? 3 : 0;
        if (bDue !== aDue) return bDue - aDue;
        return priorityScore[b.priority] - priorityScore[a.priority];
      });

    return [...pinned, ...rest].slice(0, 3);
  }, [activeTasks, todayKey]);

  const activeProjects = useMemo(
    () => db.projects.filter((p) => !p.archived && p.status === 'Active'),
    [db.projects]
  );

  // Real data-driven AI Insights
  const realInsights = useMemo(() => {
    const list: Array<{ text: string; actionLabel: string; onAction: () => void }> = [];

    if (overdueTasks.length > 0) {
      list.push({
        text: `You have ${overdueTasks.length} overdue task${overdueTasks.length === 1 ? '' : 's'} waiting for triage or rescheduling.`,
        actionLabel: 'Review overdue',
        onAction: () => navigateTo('tasks'),
      });
    }

    const staleProject = activeProjects.find((p) => {
      if (!p.lastReviewedAt) return true;
      const diffDays = (Date.now() - new Date(p.lastReviewedAt).getTime()) / 86400000;
      return diffDays >= 7;
    });
    if (staleProject) {
      list.push({
        text: `You haven't reviewed "${staleProject.name}" in over a week.`,
        actionLabel: 'Open project',
        onAction: () => navigateTo('projects', { projectId: staleProject.id }),
      });
    }

    const lowPriorityToday = pendingTasks.find((t) => t.priority === 'Low' && t.dueDate === todayKey);
    if (lowPriorityToday) {
      list.push({
        text: `Consider moving low-priority "${lowPriorityToday.title}" to tomorrow to protect focus.`,
        actionLabel: 'Ask AI Companion',
        onAction: () => navigateTo('ai-companion', { aiPrompt: 'What should I focus on today?' }),
      });
    }

    const unorganisedCount = db.brainDumps.filter((b) => !b.archived && !b.organised).length;
    if (unorganisedCount > 0) {
      list.push({
        text: `${unorganisedCount} Brain Dump entr${unorganisedCount === 1 ? 'y has' : 'ies have'} not been organised yet.`,
        actionLabel: 'Organise now',
        onAction: () => navigateTo('brain-dump'),
      });
    }

    if (list.length === 0) {
      list.push({
        text: 'Your workspace looks calm and up to date. Start a Daily Review when ready to wrap up.',
        actionLabel: 'Daily Review',
        onAction: () => navigateTo('daily-review'),
      });
    }

    return list.slice(0, 3);
  }, [activeProjects, db.brainDumps, navigateTo, overdueTasks.length, pendingTasks, todayKey]);

  const handleQuickCapture = async (organiseAfter: boolean) => {
    const clean = quickText.trim();
    if (!clean || savingQuick) return;
    setSavingQuick(true);
    try {
      if (organiseAfter) {
        const saved = await saveBrainDump({
          content: clean,
          sourceVoice: voice.isListening,
        });
        setQuickText('');
        if (voice.isListening) voice.stop();
        navigateTo('ai-organise', { aiOrganiseDumpId: saved.id });
        return;
      }

      if (quickMode === 'task') {
        await createTask({
          title: clean,
          status: 'To Do',
          dueDate: todayKey,
          priority: 'Medium',
        });
      } else if (quickMode === 'journal') {
        const existingJournal = db.notes.find(
          (n) => !n.archived && n.isJournalEntry && n.journalDate === todayKey
        );
        if (existingJournal) {
          const nextContent = existingJournal.content
            ? `${existingJournal.content.trim()}\n\n${clean}`
            : clean;
          await updateNote(existingJournal.id, { content: nextContent });
          showToast('Added to Today’s Journal', 'success');
        } else {
          await createNote({
            title: `Daily Reflection · ${formatReadableDate(todayKey)}`,
            content: clean,
            tags: ['journal'],
            isJournalEntry: true,
            journalDate: todayKey,
          });
        }
      } else {
        await saveBrainDump({
          content: clean,
          sourceVoice: voice.isListening,
        });
      }

      setQuickText('');
      if (voice.isListening) voice.stop();
    } finally {
      setSavingQuick(false);
    }
  };

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleQuickCapture(false);
  };

  const cyclePriority = async (task: Task) => {
    const order: TaskPriority[] = ['High', 'Medium', 'Low'];
    const next = order[(order.indexOf(task.priority) + 1) % order.length];
    await updateTask(task.id, { priority: next }, true);
    showToast(`Priority set to ${next}`, 'info');
  };

  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-16 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/60" />
        <div className="h-32 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/60" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-52 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/60" />
          <div className="h-52 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/60" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-6 text-sm text-red-700 dark:text-red-300">
        {loadError}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {formatFullHeaderDate()}
          </p>
          <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 mt-0.5 text-balance">
            {getGreetingByHour()}, {db.settings.userName || 'there'}.
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {db.settings.storageMode === 'demo' && (
            <button
              type="button"
              onClick={() => navigateTo('settings', { focusSection: 'cloud-sync' })}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#7C5CFC]/40 bg-[#F2EEFF]/70 dark:bg-[#7C5CFC]/15 text-xs font-medium text-[#5B3CE0] dark:text-[#C4B5FD] hover:bg-[#F2EEFF] dark:hover:bg-[#7C5CFC]/25 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Cloud &amp; Sync
            </button>
          )}
          <button
            type="button"
            onClick={() => navigateTo('journal')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#7C5CFC]" />
            Daily Journal
          </button>
          <button
            type="button"
            onClick={() => navigateTo('planner')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
          >
            Daily Planner
          </button>
          <button
            type="button"
            onClick={() => navigateTo('journey-map')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Map className="w-3.5 h-3.5" />
            App Map
          </button>
          <button
            type="button"
            onClick={() => setWidgetsSheetOpen(true)}
            aria-label="Customize dashboard widgets"
            className="min-h-[40px] min-w-[40px] px-3 py-2 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Customize</span>
          </button>
        </div>
      </section>

      {/* A. Quick Capture (Instant Task, Brain Dump, or Journal) */}
      {widgets.showQuickCapture && (
        <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5">
          <form onSubmit={handleQuickSave} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="dashboard-quick-capture" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Quick Capture
                </label>
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36]">
                  {[
                    { id: 'task' as const, label: 'Quick Task', icon: CheckSquare },
                    { id: 'dump' as const, label: 'Brain Dump', icon: Brain },
                    { id: 'journal' as const, label: 'Journal', icon: BookOpen },
                  ].map((m) => {
                    const Icon = m.icon;
                    const active = quickMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setQuickMode(m.id)}
                        className={`min-h-[30px] px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#7C5CFC] text-white'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  navigateTo(
                    quickMode === 'task' ? 'tasks' : quickMode === 'journal' ? 'journal' : 'brain-dump'
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#7C5CFC] hover:underline whitespace-nowrap"
              >
                {quickMode === 'task'
                  ? 'Open Tasks'
                  : quickMode === 'journal'
                  ? 'Open Daily Journal'
                  : 'Open Full Brain Dump'}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1 min-w-0">
                <input
                  id="dashboard-quick-capture"
                  type="text"
                  value={quickText}
                  onChange={(e) => setQuickText(e.target.value)}
                  placeholder={
                    quickMode === 'task'
                      ? 'Add a task for today (e.g. Call dentist at 4pm)...'
                      : quickMode === 'journal'
                      ? 'Write a quick reflection line for today’s journal...'
                      : 'Drop a raw thought or messy note to sort later...'
                  }
                  className="w-full min-h-[46px] pl-4 pr-12 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-[#7C5CFC]"
                />
                <button
                  type="button"
                  onClick={voice.toggle}
                  aria-label={voice.isListening ? 'Stop voice input' : 'Start voice input'}
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors ${
                    voice.isListening
                      ? 'bg-orange-600 text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {voice.isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={!quickText.trim() || savingQuick}
                  className="flex-1 sm:flex-initial min-h-[46px] px-4 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] disabled:opacity-45 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  {savingQuick
                    ? 'Saving...'
                    : quickMode === 'task'
                    ? 'Add Task'
                    : quickMode === 'journal'
                    ? 'Add to Journal'
                    : 'Save Dump'}
                </button>
                <button
                  type="button"
                  disabled={!quickText.trim() || savingQuick}
                  onClick={() => handleQuickCapture(true)}
                  title="Split messy text into Tasks, Notes & Ideas with AI"
                  className="flex-1 sm:flex-initial min-h-[46px] px-4 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#121316] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-45 text-zinc-800 dark:text-zinc-100 text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4 text-[#7C5CFC]" />
                  AI Split
                </button>
              </div>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {quickMode === 'task'
                ? 'Destination: Saves directly into Tasks (due Today). Have multiple mixed thoughts? Click AI Split.'
                : quickMode === 'journal'
                ? 'Destination: Appends directly to Today’s Daily Journal entry.'
                : 'Destination: Saves raw text to Brain Dump. Use AI Split to auto-convert thoughts into Tasks & Notes.'}
            </p>
            {voice.interimText && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 italic">Listening: {voice.interimText}</p>
            )}
            {voice.error && <p className="text-xs text-orange-600 dark:text-orange-400">{voice.error}</p>}
          </form>
        </section>
      )}

      {/* B & C: Today's Focus + Task Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {widgets.showTodaysFocus && (
          <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Today’s Focus
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Three priority tasks that deserve your attention
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingTask(null);
                  setEditorOpen(true);
                }}
                className="min-h-[38px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Add Task
              </button>
            </div>

            {focusTasks.length === 0 ? (
              <div className="flex-1 py-8 text-center flex flex-col items-center justify-center">
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">No priority tasks queued</p>
                <p className="text-xs text-zinc-500 mt-1">Create a task or capture thoughts in Brain Dump.</p>
              </div>
            ) : (
              <div className="divide-y divide-[#E6E3DC] dark:divide-[#2A2D36]">
                {focusTasks.map((task) => {
                  const done = task.status === 'Done';
                  const project = db.projects.find((p) => p.id === task.projectId);
                  return (
                    <div key={task.id} className="py-3 first:pt-1 last:pb-1 flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleTaskDone(task.id)}
                        aria-label={done ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}
                        className={`mt-0.5 w-6 h-6 min-w-[24px] rounded-lg border flex items-center justify-center transition-colors ${
                          done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-zinc-300 dark:border-zinc-600 hover:border-[#7C5CFC]'
                        }`}
                      >
                        {done && <Check className="w-3.5 h-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingTask(task);
                          setEditorOpen(true);
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <p
                          className={`text-sm font-medium truncate ${
                            done ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-zinc-100'
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                          {project ? project.name : 'Inbox'}
                          {task.dueDate ? ` · ${formatReadableDate(task.dueDate)}` : ''}
                          {task.estimatedMinutes ? ` · ${task.estimatedMinutes}m` : ''}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => cyclePriority(task)}
                        title="Click to cycle priority"
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 transition-colors ${
                          task.priority === 'High'
                            ? 'text-orange-700 bg-orange-50 dark:text-orange-300 dark:bg-orange-950/40'
                            : task.priority === 'Medium'
                            ? 'text-[#5B3CE0] bg-[#F2EEFF] dark:text-[#C4B5FD] dark:bg-[#7C5CFC]/20'
                            : 'text-zinc-600 bg-zinc-100 dark:text-zinc-400 dark:bg-zinc-800'
                        }`}
                      >
                        {task.priority}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* C. Task Overview */}
        {widgets.showTaskOverview && (
          <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Task Overview
                </h3>
                <button
                  type="button"
                  onClick={() => navigateTo('tasks')}
                  className="text-xs font-medium text-[#7C5CFC] hover:underline inline-flex items-center gap-0.5"
                >
                  All tasks <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 pb-4 border-b border-[#E6E3DC] dark:border-[#2A2D36]">
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Pending</p>
                  <p className="font-mono-tabular text-2xl font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                    {pendingTasks.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Completed</p>
                  <p className="font-mono-tabular text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {completedTasks.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Overdue</p>
                  <p
                    className={`font-mono-tabular text-2xl font-semibold mt-0.5 ${
                      overdueTasks.length > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-900 dark:text-zinc-100'
                    }`}
                  >
                    {overdueTasks.length}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-3.5">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
                Upcoming Deadlines
              </p>
              {upcomingDeadlines.length === 0 ? (
                <p className="text-xs text-zinc-500">No upcoming dated deadlines.</p>
              ) : (
                <div className="space-y-2">
                  {upcomingDeadlines.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setEditingTask(t);
                        setEditorOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-3 text-left text-xs hover:text-[#7C5CFC] transition-colors"
                    >
                      <span className="truncate text-zinc-800 dark:text-zinc-200">{t.title}</span>
                      <span className="font-mono-tabular text-zinc-500 shrink-0">
                        {formatReadableDate(t.dueDate!)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* D & E: Active Projects + AI Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {widgets.showActiveProjects && (
          <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Active Projects
              </h3>
              <button
                type="button"
                onClick={() => navigateTo('projects')}
                className="text-xs font-medium text-[#7C5CFC] hover:underline inline-flex items-center gap-0.5"
              >
                All projects <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {activeProjects.length === 0 ? (
              <div className="py-6 text-center">
                <FolderKanban className="w-7 h-7 mx-auto text-zinc-400 mb-2" />
                <p className="text-sm text-zinc-600 dark:text-zinc-400">No active projects yet.</p>
                <button
                  type="button"
                  onClick={() => navigateTo('projects')}
                  className="mt-2 text-xs font-medium text-[#7C5CFC] hover:underline"
                >
                  Create your first project
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {activeProjects.map((project) => {
                  const linked = activeTasks.filter((t) => t.projectId === project.id);
                  const doneCount = linked.filter((t) => t.status === 'Done').length;
                  const pendingCount = linked.length - doneCount;
                  const pct = linked.length > 0 ? Math.round((doneCount / linked.length) * 100) : 0;

                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => navigateTo('projects', { projectId: project.id })}
                      className="w-full text-left group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#7C5CFC] transition-colors truncate">
                          {project.name}
                        </span>
                        <span className="text-xs font-mono-tabular text-zinc-500 shrink-0">
                          {pendingCount} pending · {pct}%
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#7C5CFC] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {widgets.showAIInsights && (
          <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#7C5CFC]" />
                Insights
              </h3>
              <button
                type="button"
                onClick={() => navigateTo('ai-companion')}
                className="text-xs font-medium text-[#7C5CFC] hover:underline"
              >
                Ask AI
              </button>
            </div>

            <div className="divide-y divide-[#E6E3DC] dark:divide-[#2A2D36]">
              {realInsights.map((ins, i) => (
                <div key={i} className="py-3 first:pt-1 last:pb-1 space-y-1.5">
                  <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">{ins.text}</p>
                  <button
                    type="button"
                    onClick={ins.onAction}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#7C5CFC] hover:underline"
                  >
                    {ins.actionLabel} <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* F. Recent Activity */}
      {widgets.showRecentActivity && (
        <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Recent Activity</h3>
            <span className="text-xs text-zinc-500">Tasks · Notes · Ideas</span>
          </div>

          {db.activityLogs.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4">Activity will appear here as you capture and complete items.</p>
          ) : (
            <div className="divide-y divide-[#E6E3DC] dark:divide-[#2A2D36]">
              {db.activityLogs.slice(0, 6).map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => {
                    if (act.entityType === 'task') navigateTo('tasks', { taskId: act.entityId });
                    else if (act.entityType === 'note') navigateTo('notes-ideas', { noteId: act.entityId, notesIdeasTab: 'notes' });
                    else if (act.entityType === 'idea') navigateTo('notes-ideas', { ideaId: act.entityId, notesIdeasTab: 'ideas' });
                    else if (act.entityType === 'project') navigateTo('projects', { projectId: act.entityId });
                    else if (act.entityType === 'brainDump') navigateTo('brain-dump', { brainDumpId: act.entityId });
                    else if (act.entityType === 'dailyReview') navigateTo('daily-review');
                    else if (act.entityType === 'weeklyReview') navigateTo('weekly-review');
                  }}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/40 rounded-lg px-1.5 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-zinc-800 dark:text-zinc-200 truncate">{act.entityTitle}</p>
                    <p className="text-xs text-zinc-500 capitalize">
                      {act.action} · {act.entityType}
                    </p>
                  </div>
                  <span className="text-xs font-mono-tabular text-zinc-400 shrink-0">
                    {formatRelativeTime(act.timestamp)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      <TaskEditorSheet
        open={editorOpen}
        task={editingTask}
        onClose={() => {
          setEditorOpen(false);
          setEditingTask(null);
        }}
      />

      {/* Customize Dashboard Widgets Sheet */}
      <BottomSheet
        open={widgetsSheetOpen}
        onClose={() => setWidgetsSheetOpen(false)}
        title="Customize Dashboard"
        subtitle="Show or hide optional home sections"
      >
        <div className="space-y-2">
          {[
            { key: 'showQuickCapture', label: 'Quick Capture' },
            { key: 'showTodaysFocus', label: 'Today’s Focus' },
            { key: 'showTaskOverview', label: 'Task Overview' },
            { key: 'showActiveProjects', label: 'Active Projects' },
            { key: 'showAIInsights', label: 'Insights' },
            { key: 'showRecentActivity', label: 'Recent Activity' },
          ].map((item) => {
            const k = item.key as keyof typeof widgets;
            const enabled = widgets[k];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  updateSettings({
                    dashboardWidgets: {
                      ...widgets,
                      [k]: !enabled,
                    },
                  })
                }
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] flex items-center justify-between text-sm font-medium"
              >
                <span>{item.label}</span>
                <span className={enabled ? 'text-[#7C5CFC]' : 'text-zinc-400'}>
                  {enabled ? 'Visible' : 'Hidden'}
                </span>
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
};
