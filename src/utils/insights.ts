import { Goal, GoalStatusLine, Habit, MindSpaceDatabase } from '../types/mindspace';
import { addDaysToDateKey, getLocalDateKey, isOverdueDateKey } from './date';

const dayOf = (iso: string | null | undefined) => (iso ? getLocalDateKey(new Date(iso)) : null);

export interface DoneItem {
  id: string;
  kind: 'task' | 'habit';
  title: string;
  /** ISO time it was done; null when only the day is known. */
  at: string | null;
}

/** What actually got done on `dateKey`: finished tasks and habit check-ins, earliest first. */
export function doneOnDay(db: MindSpaceDatabase, dateKey: string): DoneItem[] {
  const tasks: DoneItem[] = db.tasks
    .filter((t) => !t.archived && t.status === 'Done' && dayOf(t.completedAt) === dateKey)
    .map((t) => ({ id: t.id, kind: 'task', title: t.title, at: t.completedAt }));
  // Check-ins store only the day; the habit's last edit is when it was ticked if that was the same day.
  const habits: DoneItem[] = db.habits
    .filter((h) => !h.archived && h.checkins.includes(dateKey))
    .map((h) => ({ id: h.id, kind: 'habit', title: h.name, at: dayOf(h.updatedAt) === dateKey ? h.updatedAt : null }));
  return [...tasks, ...habits].sort((a, b) => (a.at || '').localeCompare(b.at || ''));
}

/** Check-ins in the 7 days ending on `todayKey`. */
export function habitWeekCount(habit: Habit, todayKey: string): number {
  const from = addDaysToDateKey(todayKey, -6);
  return habit.checkins.filter((d) => d >= from && d <= todayKey).length;
}

/** Consecutive days ticked, ending today (or yesterday, so an unticked morning doesn't reset it). */
export function habitStreak(habit: Habit, todayKey: string): number {
  const set = new Set(habit.checkins);
  let day = set.has(todayKey) ? todayKey : addDaysToDateKey(todayKey, -1);
  let n = 0;
  while (set.has(day)) {
    n++;
    day = addDaysToDateKey(day, -1);
  }
  return n;
}

/** Share of the weekly target met over the last 4 weeks, 0..1. */
export function habitConsistency(habit: Habit, todayKey: string): number {
  const from = addDaysToDateKey(todayKey, -27);
  const done = habit.checkins.filter((d) => d >= from && d <= todayKey).length;
  return Math.min(1, done / (habit.timesPerWeek * 4));
}

function linked(goal: Goal, db: MindSpaceDatabase) {
  const projectIds = new Set(db.projects.filter((p) => !p.archived && p.goalId === goal.id).map((p) => p.id));
  const tasks = db.tasks.filter((t) => !t.archived && t.projectId && projectIds.has(t.projectId));
  const habits = db.habits.filter((h) => !h.archived && h.goalId === goal.id);
  return { tasks, habits };
}

/** Progress = average of linked tasks done and habit consistency (whichever exist). */
export function goalProgress(goal: Goal, db: MindSpaceDatabase, todayKey = getLocalDateKey()) {
  const { tasks, habits } = linked(goal, db);
  const done = tasks.filter((t) => t.status === 'Done').length;
  const parts: number[] = [];
  if (tasks.length) parts.push(done / tasks.length);
  habits.forEach((h) => parts.push(habitConsistency(h, todayKey)));
  const percent = goal.status === 'Done' ? 100 : parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) : 0;
  return { percent, tasksDone: done, tasksTotal: tasks.length, habitCount: habits.length, hasLinks: parts.length > 0 };
}

/**
 * On track / behind / no activity, from the last 14 days.
 * ponytail: simple thresholds (any overdue linked task or a habit under half its weekly target = behind); tune with real use.
 */
export function goalStatus(goal: Goal, db: MindSpaceDatabase, todayKey = getLocalDateKey()): GoalStatusLine {
  const { tasks, habits } = linked(goal, db);
  const from = addDaysToDateKey(todayKey, -13);
  const recentDone = tasks.filter((t) => t.status === 'Done' && (dayOf(t.completedAt) ?? '') >= from).length;
  const recentTicks = habits.reduce((n, h) => n + h.checkins.filter((d) => d >= from && d <= todayKey).length, 0);
  const overdue = tasks.filter((t) => t.status !== 'Done' && isOverdueDateKey(t.dueDate, todayKey));
  const weakHabit = habits.find((h) => habitWeekCount(h, todayKey) < h.timesPerWeek / 2);
  const base = { goalId: goal.id, name: goal.name };

  if (recentDone + recentTicks === 0) {
    return { ...base, status: 'no activity', reason: tasks.length + habits.length === 0 ? 'Nothing linked to it yet' : 'Nothing done for it in 2 weeks' };
  }
  if (overdue.length > 0) {
    return { ...base, status: 'behind', reason: `"${overdue[0].title}" is overdue` };
  }
  if (weakHabit) {
    return { ...base, status: 'behind', reason: `${weakHabit.name}: ${habitWeekCount(weakHabit, todayKey)} of ${weakHabit.timesPerWeek} this week` };
  }
  const bits = [recentDone && `${recentDone} task${recentDone === 1 ? '' : 's'} done`, recentTicks && `${recentTicks} habit tick${recentTicks === 1 ? '' : 's'}`].filter(Boolean);
  return { ...base, status: 'on track', reason: `${bits.join(', ')} in 2 weeks` };
}

/** The facts the Day Report is written from. Everything is a real record with its name. */
export function dayFacts(db: MindSpaceDatabase, todayKey = getLocalDateKey()) {
  const tasks = db.tasks.filter((t) => !t.archived);
  const weekFrom = addDaysToDateKey(todayKey, -6);
  const doneOn = (from: string, to: string) => tasks.filter((t) => t.status === 'Done' && (dayOf(t.completedAt) ?? '') >= from && (dayOf(t.completedAt) ?? '') <= to);
  const journal = db.notes.find((n) => !n.archived && n.isJournalEntry && n.journalDate === todayKey);
  const goals = db.goals.filter((g) => !g.archived && g.status === 'Active');
  return {
    finishedToday: doneOn(todayKey, todayKey).map((t) => t.title),
    finishedThisWeekCount: doneOn(weekFrom, todayKey).length,
    plannedTodayNotDone: tasks.filter((t) => t.status !== 'Done' && (t.dueDate === todayKey || t.isFocusToday)).map((t) => t.title),
    overdue: tasks
      .filter((t) => t.status !== 'Done' && isOverdueDateKey(t.dueDate, todayKey))
      .map((t) => ({ title: t.title, dueDate: t.dueDate })),
    habits: db.habits
      .filter((h) => !h.archived)
      .map((h) => ({
        name: h.name,
        doneToday: h.checkins.includes(todayKey),
        thisWeek: habitWeekCount(h, todayKey),
        target: h.timesPerWeek,
        streakDays: habitStreak(h, todayKey),
      })),
    goals: goals.map((g) => goalStatus(g, db, todayKey)),
    journalToday: journal ? { title: journal.title, tags: journal.tags, snippet: journal.content.slice(0, 300) } : null,
    capturesToday: db.brainDumps.filter((b) => !b.archived && dayOf(b.createdAt) === todayKey).length,
    ideasToday: db.ideas.filter((i) => !i.archived && dayOf(i.createdAt) === todayKey).map((i) => i.title),
  };
}

/** The Day Report for `todayKey` is due once the chosen time has passed. */
export function dayReportDue(db: MindSpaceDatabase, now = new Date()): string | null {
  const todayKey = getLocalDateKey(now);
  const [h, m] = (db.settings.dayReportTime || '21:00').split(':').map(Number);
  const pastTime = now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
  const has = (key: string) => db.reviews.some((r) => r.type === 'daily' && r.dateKey === key && r.aiSummary);
  if (pastTime) return has(todayKey) ? null : todayKey;
  // Before tonight's time: write yesterday's if it was missed and there was anything to report.
  const yesterday = addDaysToDateKey(todayKey, -1);
  const anyYesterday = db.activityLogs.some((a) => dayOf(a.timestamp) === yesterday);
  return !has(yesterday) && anyYesterday ? yesterday : null;
}

/** Compact, dated records for Ask. */
export function askRecords(db: MindSpaceDatabase) {
  const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);
  const projectName = (id: string | null) => db.projects.find((p) => p.id === id)?.name || undefined;
  return [
    ...db.tasks.filter((t) => !t.archived).map((t) => ({
      id: t.id, type: 'task', title: t.title, status: t.status, project: projectName(t.projectId),
      createdAt: dayOf(t.createdAt), dueDate: t.dueDate || undefined, completedAt: t.completedAt ? dayOf(t.completedAt) : undefined,
    })),
    ...db.notes.filter((n) => !n.archived).map((n) => ({
      id: n.id, type: n.isJournalEntry ? 'journal' : 'note', title: n.title,
      date: n.journalDate || dayOf(n.createdAt), tags: n.tags, text: short(n.content, n.isJournalEntry ? 300 : 200),
    })),
    ...db.ideas.filter((i) => !i.archived).map((i) => ({ id: i.id, type: 'idea', title: i.title, createdAt: dayOf(i.createdAt), text: short(i.description, 160) })),
    ...db.brainDumps.filter((b) => !b.archived).map((b) => ({ id: b.id, type: 'capture', title: short(b.content, 60), createdAt: dayOf(b.createdAt), text: short(b.content, 240) })),
    ...db.projects.filter((p) => !p.archived).map((p) => ({ id: p.id, type: 'project', title: p.name, status: p.status })),
    ...db.goals.filter((g) => !g.archived).map((g) => ({ id: g.id, type: 'goal', title: g.name, status: g.status, targetDate: g.targetDate || undefined })),
    ...db.habits.filter((h) => !h.archived).map((h) => ({ id: h.id, type: 'habit', title: h.name, timesPerWeek: h.timesPerWeek, checkins: h.checkins.slice(-120) })),
    ...db.reviews.filter((r) => r.type === 'daily' && r.aiSummary).map((r) => ({
      id: r.id, type: 'dayReport', title: `Day Report ${r.dateKey}`, date: r.dateKey, text: short([r.aiSummary, ...r.keyAccomplishments, ...r.attentionAreas].join(' · '), 300),
    })),
  ];
}

type AskRecord = ReturnType<typeof askRecords>[number] & Record<string, unknown>;
const recordDay = (r: AskRecord) => (r.completedAt || r.date || r.createdAt) as string | undefined;
const dayField = (r: AskRecord) => (r.completedAt ? 'completedAt' : r.date ? 'date' : 'createdAt');

/**
 * Makes an Ask answer trustworthy for a time period: the small model sometimes lists items
 * outside the range, misses some inside it, or writes the list on one line / only in sources.
 * Rebuilds the list from the real records: drops items outside the range and adds missed
 * records of the same kind (same type and date field) inside it.
 */
export function fixAskAnswer(
  answer: string,
  sources: Array<{ id: string; type: string; title: string }>,
  records: ReturnType<typeof askRecords>,
  rangeStart?: string,
  rangeEnd?: string
) {
  const isDay = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
  const byId = new Map(records.map((r) => [r.id, r as AskRecord]));
  const dated = (s: { id: string }) => Boolean(byId.get(s.id) && recordDay(byId.get(s.id)!));
  // Habits, goals and projects have no single date: leave those answers as the model wrote them.
  if (!isDay(rangeStart) || !isDay(rangeEnd) || !sources.some(dated)) {
    // Not about a period: just make sure the listed items appear in the answer.
    if (sources.length && !sources.some((s) => answer.includes(s.title))) {
      answer += '\n' + sources.map((s) => `- ${s.title}`).join('\n');
    }
    return { answer, sources };
  }
  const inRange = (r?: AskRecord) => {
    const d = r && recordDay(r);
    return Boolean(d && d >= rangeStart! && d <= rangeEnd!);
  };
  const kept = sources.filter((s) => dated(s) && inRange(byId.get(s.id)));
  const kinds = new Set(kept.map((s) => byId.get(s.id)).filter(Boolean).map((r) => `${r!.type}:${dayField(r!)}`));
  const keptIds = new Set(kept.map((s) => s.id));
  const missed = records
    .map((r) => r as AskRecord)
    .filter((r) => !keptIds.has(r.id) && kinds.has(`${r.type}:${dayField(r)}`) && inRange(r));
  const finalSources = [...kept, ...missed.map((r) => ({ id: r.id, type: r.type, title: r.title }))].sort((a, b) =>
    (recordDay(byId.get(a.id)!) || '').localeCompare(recordDay(byId.get(b.id)!) || '')
  );
  if (finalSources.length === 0) return { answer, sources: finalSources };
  // Keep the model's opening sentence, then the corrected list with dates.
  const intro = answer.split(/\n|\s-\s/)[0].replace(/[:\s]+$/, '');
  const list = finalSources.map((s) => {
    const d = recordDay(byId.get(s.id)!);
    return `- ${s.title}${d ? ` (${d})` : ''}`;
  });
  return { answer: `${intro}:\n${list.join('\n')}`, sources: finalSources };
}
