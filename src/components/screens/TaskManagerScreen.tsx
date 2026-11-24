import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Calendar as CalendarIcon,
  Check,
  Columns3,
  List,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Task, TaskPriority, TaskStatus } from '../../types/mindspace';
import {
  addDaysToDateKey,
  formatReadableDate,
  getLocalDateKey,
  isOverdueDateKey,
  isTodayDateKey,
  isUpcomingDateKey,
} from '../../utils/date';
import { TaskEditorSheet } from '../tasks/TaskEditorSheet';

type TaskViewFilter = 'Today' | 'Upcoming' | 'Backlog' | 'Done';
type BacklogFilter = 'All' | 'To Do' | 'Waiting For' | 'Someday';

/** Which tab a task lives in. No date = Backlog; overdue shows in Today. */
function viewOf(t: Task, todayKey: string): TaskViewFilter {
  if (t.status === 'Done') return 'Done';
  if (isUpcomingDateKey(t.dueDate, todayKey) && !t.isFocusToday) return 'Upcoming';
  if (t.status !== 'Someday' && (t.isFocusToday || isTodayDateKey(t.dueDate, todayKey) || isOverdueDateKey(t.dueDate, todayKey))) return 'Today';
  return 'Backlog';
}
/** Finished today: stays in Today, ticked, so completing a task is visible. */
const finishedToday = (t: Task, todayKey: string) =>
  t.status === 'Done' && Boolean(t.completedAt) && getLocalDateKey(new Date(t.completedAt!)) === todayKey;
type DisplayMode = 'list' | 'kanban' | 'calendar';
type SortMode = 'dueDate' | 'priority' | 'updated';

export const TaskManagerScreen: React.FC = () => {
  const { db, navOptions, clearNavOptions, createTask, toggleTaskDone, updateTask, deleteTask, askConfirm, showToast } = useApp();

  const [viewFilter, setViewFilter] = useState<TaskViewFilter>('Today');
  const [backlogFilter, setBacklogFilter] = useState<BacklogFilter>('All');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('list');
  const [sortMode, setSortMode] = useState<SortMode>('priority');
  const [priorityFilter, setPriorityFilter] = useState<'All' | TaskPriority>('All');
  const [projectFilter, setProjectFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [quickTitle, setQuickTitle] = useState('');

  // Swipe tracking for mobile touch rows (tracks both X and Y to avoid false swipes while scrolling)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [swipingId, setSwipingId] = useState<string | null>(null);
  const [swipeDelta, setSwipeDelta] = useState(0);

  const todayKey = getLocalDateKey();

  useEffect(() => {
    if (navOptions.taskId) {
      const found = db.tasks.find((t) => t.id === navOptions.taskId);
      if (found) {
        if (found.archived) setShowArchived(true);
        setViewFilter(viewOf(found, todayKey));
        setEditingTask(found);
        setEditorOpen(true);
      }
      clearNavOptions();
    }
  }, [clearNavOptions, db.tasks, navOptions.taskId, todayKey]);

  const filteredTasks = useMemo(() => {
    const prioScore: Record<TaskPriority, number> = { High: 3, Medium: 2, Low: 1 };
    const q = searchQuery.trim().toLowerCase();

    return db.tasks
      .filter((t) => (showArchived ? t.archived : !t.archived))
      // The archive shows every archived task, whatever tab it came from.
      .filter((t) => showArchived || viewOf(t, todayKey) === viewFilter || (viewFilter === 'Today' && finishedToday(t, todayKey)))
      .filter((t) => viewFilter !== 'Backlog' || backlogFilter === 'All' || t.status === backlogFilter)
      .filter((t) => (priorityFilter === 'All' ? true : t.priority === priorityFilter))
      .filter((t) => (projectFilter === 'All' ? true : (t.projectId || 'none') === projectFilter))
      .filter((t) => {
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        // Finished tasks sink below open ones.
        const dn = Number(a.status === 'Done') - Number(b.status === 'Done');
        if (dn !== 0) return dn;
        if (viewFilter === 'Today') {
          // Overdue first, so nothing slips.
          const od = Number(isOverdueDateKey(b.dueDate, todayKey)) - Number(isOverdueDateKey(a.dueDate, todayKey));
          if (od !== 0) return od;
        }
        if (sortMode === 'priority') {
          const diff = prioScore[b.priority] - prioScore[a.priority];
          if (diff !== 0) return diff;
          return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
        }
        if (sortMode === 'dueDate') {
          return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
        }
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [backlogFilter, db.tasks, priorityFilter, projectFilter, searchQuery, showArchived, sortMode, todayKey, viewFilter]);

  const counts = useMemo(() => {
    const c: Record<TaskViewFilter, number> = { Today: 0, Upcoming: 0, Backlog: 0, Done: 0 };
    db.tasks.filter((t) => !t.archived).forEach((t) => c[viewOf(t, todayKey)]++);
    return c;
  }, [db.tasks, todayKey]);
  const overdueCount = useMemo(
    () => db.tasks.filter((t) => !t.archived && t.status !== 'Done' && isOverdueDateKey(t.dueDate, todayKey)).length,
    [db.tasks, todayKey]
  );

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    const due =
      viewFilter === 'Today'
        ? todayKey
        : viewFilter === 'Upcoming'
        ? addDaysToDateKey(todayKey, 1)
        : null;
    const status: TaskStatus =
      viewFilter === 'Backlog' && backlogFilter !== 'All' ? backlogFilter : 'To Do';
    const created = await createTask({
      title: quickTitle.trim(),
      status,
      dueDate: due,
      projectId: projectFilter !== 'All' && projectFilter !== 'none' ? projectFilter : null,
    });
    if (created) {
      setQuickTitle('');
      if (viewFilter === 'Done') setViewFilter('Backlog');
    }
  };

  const archiveWithUndo = async (task: Task) => {
    const prev = task.archived;
    await updateTask(task.id, { archived: !prev }, true);
    showToast(!prev ? `Archived "${task.title}"` : `Restored "${task.title}"`, 'info', () => {
      updateTask(task.id, { archived: prev }, true);
    });
  };

  const calendarDays = useMemo(() => {
    const days: string[] = [];
    for (let i = 0; i < 14; i++) {
      days.push(addDaysToDateKey(todayKey, i));
    }
    return days;
  }, [todayKey]);

  return (
    <div className="space-y-5">
      {/* Top Bar: View Selector + Display Mode */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
          {(Object.keys(counts) as TaskViewFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setViewFilter(tab)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                viewFilter === tab
                  ? 'bg-accent text-white'
                  : 'bg-white dark:bg-surface border border-hairline text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              <span>{tab}</span>
              <span className="font-mono-tabular opacity-80">{counts[tab]}</span>
              {tab === 'Today' && overdueCount > 0 && (
                <span className="rounded-full bg-red-50 px-1.5 text-[12px] font-bold text-red-700 dark:bg-red-950 dark:text-red-300">{overdueCount} late</span>
              )}
            </button>
          ))}
        </div>

        {/* Display mode switcher */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-surface border border-hairline shrink-0">
          {[
            { id: 'list' as DisplayMode, label: 'List', icon: List },
            { id: 'kanban' as DisplayMode, label: 'Kanban', icon: Columns3 },
            { id: 'calendar' as DisplayMode, label: 'Calendar', icon: CalendarIcon },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setDisplayMode(m.id)}
                className={`min-h-[36px] px-2.5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  displayMode === m.id
                    ? 'bg-accent-soft text-accent-ink dark:bg-accent/20'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search, Filters & Quick Add */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <form onSubmit={handleQuickAdd} className="lg:col-span-6 flex items-center gap-2 min-w-0">
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={viewFilter === 'Backlog' || viewFilter === 'Done' ? 'Add to Backlog (no date)...' : `Add task to ${viewFilter}...`}
            className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-surface border border-hairline text-sm focus:outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={!quickTitle.trim()}
            className="min-h-[44px] px-4 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-40 text-white text-[13px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTask(null);
              setEditorOpen(true);
            }}
            className="min-h-[44px] px-3.5 rounded-2xl border border-hairline bg-white dark:bg-surface text-[13px] font-semibold text-zinc-700 dark:text-zinc-200 whitespace-nowrap shrink-0"
          >
            Detailed
          </button>
        </form>

        <div className="lg:col-span-6 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[140px]">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter tasks..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-white dark:bg-surface border border-hairline text-[13px] focus:outline-none focus:border-accent"
            />
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'All' | TaskPriority)}
            aria-label="Filter by priority"
            className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-surface border border-hairline text-[13px]"
          >
            <option value="All">All priorities</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filter by project"
            className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-surface border border-hairline text-[13px] max-w-[150px]"
          >
            <option value="All">All projects</option>
            <option value="none">No project</option>
            {db.projects
              .filter((p) => !p.archived)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>

          <button
            type="button"
            onClick={() =>
              setSortMode((s) => (s === 'priority' ? 'dueDate' : s === 'dueDate' ? 'updated' : 'priority'))
            }
            className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-surface border border-hairline text-[13px] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {sortMode === 'priority' ? 'Priority' : sortMode === 'dueDate' ? 'Due date' : 'Recent'}
          </button>

          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className={`min-h-[44px] px-3 rounded-xl border text-[13px] whitespace-nowrap ${
              showArchived
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-transparent'
                : 'bg-white dark:bg-surface border-hairline text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {showArchived ? 'Archived' : 'Archive'}
          </button>
        </div>
      </div>

      {viewFilter === 'Backlog' && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Backlog filter">
          {(['All', 'To Do', 'Waiting For', 'Someday'] as BacklogFilter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setBacklogFilter(f)}
              aria-pressed={backlogFilter === f}
              className={`min-h-[36px] px-3 rounded-full text-[13px] font-semibold transition-colors ${
                backlogFilter === f ? 'bg-accent-soft text-accent-ink dark:bg-accent/20' : 'text-zinc-600 dark:text-zinc-300 hover:bg-subtle'
              }`}
            >
              {f === 'All' ? 'All undated' : f}
            </button>
          ))}
        </div>
      )}

      {/* LIST VIEW */}
      {displayMode === 'list' && (
        <section className="card overflow-hidden">
          {filteredTasks.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                {showArchived ? 'Nothing archived' : viewFilter === 'Backlog' ? 'Backlog is empty' : `No tasks in ${viewFilter}`}
              </p>
              <p className="text-[13px] text-zinc-500">
                {showArchived
                  ? 'Archived tasks show here. You can restore them or delete them forever.'
                  : viewFilter === 'Backlog'
                  ? 'Tasks without a date land here, so nothing gets lost.'
                  : 'Use the quick input above or organise a Brain Dump to populate tasks.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-hairline dark:divide-hairline">
              {filteredTasks.map((task) => {
                const done = task.status === 'Done';
                const overdue = !done && isOverdueDateKey(task.dueDate, todayKey);
                const project = db.projects.find((p) => p.id === task.projectId);
                const subs = db.subtasks.filter((s) => s.taskId === task.id);
                const offset = swipingId === task.id ? swipeDelta : 0;

                return (
                  <div
                    key={task.id}
                    onTouchStart={(e) => {
                      touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
                      setSwipingId(task.id);
                      setSwipeDelta(0);
                    }}
                    onTouchMove={(e) => {
                      if (!touchStartRef.current) return;
                      const dx = e.touches[0].clientX - touchStartRef.current.x;
                      const dy = e.touches[0].clientY - touchStartRef.current.y;
                      if (Math.abs(dy) > Math.abs(dx) && Math.abs(swipeDelta) < 12) {
                        return;
                      }
                      setSwipeDelta(Math.max(-90, Math.min(90, dx)));
                    }}
                    onTouchEnd={() => {
                      if (swipeDelta > 64) {
                        toggleTaskDone(task.id);
                      } else if (swipeDelta < -64) {
                        archiveWithUndo(task);
                      }
                      touchStartRef.current = null;
                      setSwipingId(null);
                      setSwipeDelta(0);
                    }}
                    style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
                    className="px-4 py-3 flex items-center gap-3 hover:bg-canvas dark:hover:bg-surface transition-transform"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTaskDone(task.id)}
                      aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
                      className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center shrink-0"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                          done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-zinc-300 dark:border-zinc-600 hover:border-accent'
                        }`}
                      >
                        {done && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(task);
                        setEditorOpen(true);
                      }}
                      className="flex-1 min-w-0 text-left py-1"
                    >
                      <p
                        className={`text-sm font-semibold truncate ${
                          done ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        <span
                          className={
                            task.priority === 'High'
                              ? 'text-orange-600 dark:text-orange-400 font-medium'
                              : task.priority === 'Medium'
                              ? 'text-accent font-medium'
                              : ''
                          }
                        >
                          {task.priority}
                        </span>
                        {task.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={overdue ? 'text-orange-600 dark:text-orange-400 font-medium' : ''}>
                              {formatReadableDate(task.dueDate)}
                            </span>
                          </>
                        )}
                        {project && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[140px]">{project.name}</span>
                          </>
                        )}
                        {subs.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              {subs.filter((s) => s.completed).length}/{subs.length} subtasks
                            </span>
                          </>
                        )}
                        {task.tags.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{task.tags.join(', ')}</span>
                          </>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => archiveWithUndo(task)}
                      aria-label={task.archived ? 'Restore task' : 'Archive task'}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
                    >
                      {task.archived ? <RotateCcw className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                    </button>
                    {task.archived && (
                      <button
                        type="button"
                        onClick={() =>
                          askConfirm({
                            title: 'Delete forever?',
                            message: `"${task.title}" and its subtasks will be removed from every device. This can't be undone.`,
                            confirmLabel: 'Delete forever',
                            destructive: true,
                            onConfirm: async () => {
                              await deleteTask(task.id);
                            },
                          })
                        }
                        aria-label={`Delete ${task.title} forever`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* KANBAN VIEW */}
      {displayMode === 'kanban' && (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {(['To Do', 'In Progress', 'Waiting For', 'Done'] as TaskStatus[]).map((col) => {
            const q = searchQuery.trim().toLowerCase();
            const colTasks = db.tasks
              .filter((t) => (showArchived ? t.archived : !t.archived) && t.status === col)
              .filter((t) => (priorityFilter === 'All' ? true : t.priority === priorityFilter))
              .filter((t) => (projectFilter === 'All' ? true : (t.projectId || 'none') === projectFilter))
              .filter((t) =>
                !q
                  ? true
                  : t.title.toLowerCase().includes(q) ||
                    t.description.toLowerCase().includes(q) ||
                    t.tags.some((tag) => tag.toLowerCase().includes(q))
              );

            return (
              <div
                key={col}
                className="rounded-2xl bg-subtle/70 dark:bg-surface border border-hairline p-3 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <h3 className="font-display text-[13px] font-extrabold text-zinc-700 dark:text-zinc-300">{col}</h3>
                  <span className="font-mono-tabular text-[13px] text-zinc-500">{colTasks.length}</span>
                </div>
                <div className="space-y-2">
                  {colTasks.length === 0 ? (
                    <p className="text-[13px] text-zinc-400 py-4 text-center">Empty</p>
                  ) : (
                    colTasks.map((task) => (
                      <div
                        key={task.id}
                        className="rounded-xl bg-white dark:bg-surface border border-hairline p-3 space-y-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTask(task);
                            setEditorOpen(true);
                          }}
                          className="w-full text-left"
                        >
                          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                            {task.title}
                          </p>
                          <p className="text-[13px] text-zinc-500 mt-1">
                            {task.priority}
                            {task.dueDate ? ` · ${formatReadableDate(task.dueDate)}` : ''}
                          </p>
                        </button>
                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-hairline">
                          <select
                            value={task.status}
                            onChange={(e) => updateTask(task.id, { status: e.target.value as TaskStatus })}
                            className="text-[12px] bg-transparent text-zinc-600 dark:text-zinc-400 focus:outline-none"
                          >
                            <option value="To Do">To Do</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Waiting For">Waiting For</option>
                            <option value="Done">Done</option>
                            <option value="Someday">Someday</option>
                          </select>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* CALENDAR UPCOMING VIEW */}
      {displayMode === 'calendar' && (
        <section className="space-y-3">
          {calendarDays.map((dayKey) => {
            const q = searchQuery.trim().toLowerCase();
            const dayTasks = db.tasks
              .filter((t) => (showArchived ? t.archived : !t.archived) && t.dueDate === dayKey && t.status !== 'Done')
              .filter((t) => (priorityFilter === 'All' ? true : t.priority === priorityFilter))
              .filter((t) => (projectFilter === 'All' ? true : (t.projectId || 'none') === projectFilter))
              .filter((t) =>
                !q
                  ? true
                  : t.title.toLowerCase().includes(q) ||
                    t.description.toLowerCase().includes(q) ||
                    t.tags.some((tag) => tag.toLowerCase().includes(q))
              );
            const isToday = dayKey === todayKey;
            return (
              <div
                key={dayKey}
                className="card p-4"
              >
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {isToday ? `Today · ${formatReadableDate(dayKey)}` : formatReadableDate(dayKey)}
                  </h4>
                  <span className="font-mono-tabular text-[13px] text-zinc-500">
                    {dayTasks.length} task{dayTasks.length === 1 ? '' : 's'}
                  </span>
                </div>
                {dayTasks.length === 0 ? (
                  <p className="text-[13px] text-zinc-400">Clear schedule</p>
                ) : (
                  <div className="divide-y divide-hairline dark:divide-hairline">
                    {dayTasks.map((task) => (
                      <div key={task.id} className="py-1 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleTaskDone(task.id)}
                          className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center shrink-0"
                          aria-label={`Complete ${task.title}`}
                        >
                          <span className="w-5 h-5 rounded border border-zinc-300 dark:border-zinc-600 flex items-center justify-center hover:border-accent" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTask(task);
                            setEditorOpen(true);
                          }}
                          className="flex-1 text-left text-sm font-semibold truncate"
                        >
                          {task.title}
                        </button>
                        <span className="text-[13px] text-zinc-500">{task.priority}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      <TaskEditorSheet
        open={editorOpen}
        task={editingTask}
        initialStatus={
          viewFilter === 'Backlog' && backlogFilter !== 'All' ? backlogFilter : 'To Do'
        }
        onClose={() => {
          setEditorOpen(false);
          setEditingTask(null);
        }}
      />
    </div>
  );
};
