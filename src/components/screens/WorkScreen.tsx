import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, ListPlus, MoreHorizontal, X, Check, ChevronLeft, ChevronRight, ClipboardList, Columns3, Copy, List, OctagonAlert, Pencil, PenLine, Search, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { WorkItem, WorkStep } from '../../types/mindspace';
import { addDaysToDateKey, formatReadableDate, getLocalDateKey } from '../../utils/date';
import { refineWorkLineWithAI } from '../../services/aiService';
import { BottomSheet } from '../ui/BottomSheet';
import { buildStandup, stripTags, tagsOf, withSteps } from '../../utils/work';

type Kind = 'task' | 'done' | 'note';
type Filter = 'all' | 'open' | 'blocked' | 'done';
type View = 'list' | 'board' | 'week';
const VIEW_KEY = 'ms-work-view';

/** The local day a line was ticked off (can differ from the day it was planned for). */
const doneDay = (w: WorkItem) => (w.doneAt ? getLocalDateKey(new Date(w.doneAt)) : null);

const timeOf = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
/** "10:38 AM" when it happened on `refDay`, else "Thu, Dec 4, 10:38 AM", so a time is never read against the wrong day. */
const stampOf = (iso: string | null, refDay: string, dayLabel: (d: string) => string) => {
  if (!iso) return '';
  const day = getLocalDateKey(new Date(iso));
  return day === refDay ? timeOf(iso) : `${dayLabel(day)}, ${timeOf(iso)}`;
};

const primaryBtn =
  'min-h-[44px] px-5 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-40 text-white text-[15px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none';
const pill = (on: boolean) =>
  `min-h-[36px] rounded-full px-3.5 text-[14px] font-bold transition-colors ${on ? 'bg-accent-soft text-accent-ink' : 'bg-surface border border-hairline text-ink-2 hover:bg-subtle'}`;
/** Ticking a task ticks all its steps; unticking a finished task unticks them, so the count never disagrees with the tick. */
const doneSteps = (w: WorkItem, status: WorkItem['status']) =>
  !w.subtasks?.length
    ? {}
    : status === 'done'
      ? { subtasks: w.subtasks.map((st) => ({ ...st, done: true })) }
      : status === 'open' && w.status === 'done'
        ? { subtasks: w.subtasks.map((st) => ({ ...st, done: false })) }
        : {};
const stepCount = (w: WorkItem) => (w.subtasks?.length ? `${w.subtasks.filter((st) => st.done).length}/${w.subtasks.length}` : '');

const chipSelect =
  'min-h-[36px] [field-sizing:content] cursor-pointer appearance-none rounded-full bg-accent-soft bg-[length:14px] bg-[right_10px_center] bg-no-repeat bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%232C47B3%27 stroke-width=%273%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27m6 9 6 6 6-6%27/%3E%3C/svg%3E")] pl-3 pr-7 text-[14px] font-extrabold text-accent-ink hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-accent/40';
const iconBtn = 'min-h-[36px] min-w-[36px] inline-flex items-center justify-center gap-1 rounded-xl px-2 text-[13px] font-bold text-ink-2 hover:bg-subtle';

export const WorkScreen: React.FC = () => {
  const { db, saveWorkItems, showToast } = useApp();
  const todayKey = getLocalDateKey();
  const [selected, setSelected] = useState(todayKey);
  const [kind, setKind] = useState<Kind>('task');
  const [draft, setDraft] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [tag, setTag] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [blocking, setBlocking] = useState<WorkItem | null>(null);
  const [rewriting, setRewriting] = useState<WorkItem | null>(null);
  const [standupOpen, setStandupOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const dateRef = useRef<HTMLInputElement>(null);
  const [view, setViewState] = useState<View>(() => ((['board', 'week'] as const).find((v) => v === localStorage.getItem(VIEW_KEY)) || 'list'));
  const setView = (v: View) => {
    setViewState(v);
    localStorage.setItem(VIEW_KEY, v);
  };
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const items = useMemo(() => db.workItems.filter((w) => !w.archived), [db.workItems]);
  const tasksOn = (d: string) => items.filter((w) => w.date === d && w.kind === 'task');
  const allTasks = items.filter((w) => w.kind === 'task');
  // Done = finished today, whichever day it was planned for. Open/blocked = everything still waiting.
  const stats = {
    done: allTasks.filter((w) => w.status === 'done' && doneDay(w) === todayKey).length,
    open: allTasks.filter((w) => w.status === 'open').length,
    blocked: allTasks.filter((w) => w.status === 'blocked').length,
  };
  const showStatus = (f: Filter) => {
    setFilter(filter === f ? 'all' : f);
    setView('list');
  };
  const setStatus = (w: WorkItem, status: WorkItem['status']) => {
    if (status === w.status) return;
    if (status === 'blocked') return setBlocking(w);
    saveWorkItems([{ id: w.id, text: w.text, status, doneAt: status === 'done' ? new Date().toISOString() : null, blockReason: '', ...doneSteps(w, status) }]);
    if (status === 'done') showToast('Done ✓', 'success');
  };
  const leftover = items.filter((w) => w.kind === 'task' && w.status !== 'done' && w.date < todayKey);
  const allTags = [...new Set(items.flatMap((w) => tagsOf(w.text)))].sort();

  const matches = (w: WorkItem) =>
    (!tag || tagsOf(w.text).includes(tag)) &&
    (!query || w.text.toLowerCase().includes(query.toLowerCase())) &&
    (filter === 'all' || (w.kind === 'task' && w.status === filter));
  const filtering = filter !== 'all' || Boolean(tag) || Boolean(query);
  // The Done list is grouped by the day work was finished; everything else by the day it was planned.
  const dayOf = (w: WorkItem) => (filter === 'done' ? doneDay(w) || w.date : w.date);
  // Selected day first, then the rest newest first.
  const dates = [...new Set([...(filtering ? [] : [selected]), ...items.filter(matches).map(dayOf)])].sort((a, b) =>
    a === selected ? -1 : b === selected ? 1 : b.localeCompare(a)
  );

  const add = async () => {
    const lines = draft.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    const now = new Date().toISOString();
    setDraft('');
    await saveWorkItems(
      lines.map((text) => ({
        text,
        date: selected,
        kind: kind === 'note' ? 'note' : 'task',
        status: kind === 'done' ? 'done' : 'open',
        doneAt: kind === 'done' ? now : null,
      }))
    );
    inputRef.current?.focus();
  };

  const moveAllToToday = async () => {
    const n = leftover.length;
    await saveWorkItems(leftover.map((w) => ({ id: w.id, text: w.text, date: todayKey, carriedFrom: w.carriedFrom || w.date })));
    setSelected(todayKey);
    showToast(`Moved ${n} to today`, 'success');
  };

  const dayLabel = (d: string) => (d === todayKey ? 'Today' : d === addDaysToDateKey(todayKey, -1) ? 'Yesterday' : formatReadableDate(d));

  const filtersShown = filtersOpen || filtering;
  const quickDays = [todayKey, addDaysToDateKey(todayKey, -1), addDaysToDateKey(todayKey, 1)];
  const todayLong = new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="mx-auto max-w-[920px] space-y-6 pb-10">
      <header className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="mr-auto min-w-0">
          <h1 className="font-display text-[30px] leading-tight font-extrabold text-ink">Work</h1>
          <p className="mt-1 text-[15px] font-semibold text-muted tabular-nums">
            {todayLong}
            <span aria-hidden="true"> · </span>
            <button type="button" onClick={() => showStatus('done')} className={`hover:underline ${filter === 'done' ? 'text-health-ink font-extrabold' : ''}`}>
              <b className="font-extrabold text-health-ink">{stats.done}</b> done today
            </button>
            <span aria-hidden="true"> · </span>
            <button type="button" onClick={() => showStatus('open')} className={`hover:underline ${filter === 'open' ? 'text-ink font-extrabold' : ''}`}>
              <b className="font-extrabold text-ink">{stats.open}</b> open
            </button>
            {stats.blocked > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <button type="button" onClick={() => showStatus('blocked')} className={`hover:underline ${filter === 'blocked' ? 'text-goals-ink font-extrabold' : ''}`}>
                  <b className="font-extrabold text-goals-ink">{stats.blocked}</b> blocked
                </button>
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-full bg-subtle p-1" role="group" aria-label="View">
            {([
              ['list', 'List', List],
              ['board', 'Board', Columns3],
              ['week', 'Week', CalendarDays],
            ] as const).map(([v, label, Icon]) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                aria-label={label}
                onClick={() => setView(v)}
                className={`min-h-[36px] rounded-full px-3 text-[14px] font-bold inline-flex items-center gap-1.5 transition-colors ${
                  view === v ? 'bg-surface text-ink shadow-[var(--shadow-card)]' : 'text-ink-2 hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" /> <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen(!filtersShown)}
            aria-expanded={filtersShown}
            aria-label="Search and filter"
            className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full transition-colors ${filtersShown ? 'bg-accent-soft text-accent-ink' : 'text-ink-2 hover:bg-subtle'}`}
          >
            <Search className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setStandupOpen(true)}
            className="min-h-[44px] rounded-full px-3 text-[14px] font-extrabold text-accent-ink inline-flex items-center gap-1.5 hover:bg-accent-soft"
          >
            <ClipboardList className="w-4 h-4" /> Standup
          </button>
        </div>
      </header>

      {filtersShown && (
        <div className="space-y-2">
          <label className="relative block">
            <span className="sr-only">Search work log</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your work log"
              className="w-full min-h-[44px] rounded-2xl bg-subtle pl-10 pr-4 text-[15px] text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {view === 'list' &&
              (['all', 'open', 'blocked', 'done'] as const).map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={pill(filter === f)}>
                  {f === 'all' ? 'Everything' : f[0].toUpperCase() + f.slice(1)}
                </button>
              ))}
            {allTags.length > 0 && view === 'list' && <span aria-hidden="true" className="mx-1 h-5 w-px bg-hairline" />}
            {allTags.map((t) => (
              <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)} className={pill(tag === t)}>
                #{t}
              </button>
            ))}
            {filtering && (
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setTag(null);
                  setQuery('');
                  setFiltersOpen(false);
                }}
                className="ml-auto min-h-[36px] px-2 text-[14px] font-bold text-accent-ink hover:underline"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      <div className="card p-3 sm:p-4">
        <div className="flex items-end gap-2">
          <label className="sr-only" htmlFor="work-input">What are you working on?</label>
          <textarea
            id="work-input"
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${e.target.scrollHeight}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                add();
              }
            }}
            placeholder={kind === 'note' ? 'Write a note…' : kind === 'done' ? 'What did you finish?' : 'What are you working on?'}
            className="min-w-0 flex-1 min-h-[48px] max-h-40 resize-none rounded-2xl bg-subtle px-4 py-3 text-[16px] text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
          <button type="button" onClick={add} disabled={!draft.trim()} className={`${primaryBtn} min-h-[48px]`}>
            Add
          </button>
        </div>
        <p className="relative mt-2 flex flex-wrap items-center gap-x-1 gap-y-1 px-1 text-[14px] font-semibold text-muted">
          Adding to
          <label className="sr-only" htmlFor="work-day">Day</label>
          <select
            id="work-day"
            value={selected}
            onChange={(e) => {
              const v = e.target.value;
              if (v === 'pick') {
                try {
                  dateRef.current?.showPicker();
                } catch {
                  dateRef.current?.focus();
                }
              } else setSelected(v);
            }}
            className={chipSelect}
          >
            <option value={todayKey}>Today</option>
            <option value={addDaysToDateKey(todayKey, -1)}>Yesterday</option>
            <option value={addDaysToDateKey(todayKey, 1)}>Tomorrow</option>
            {!quickDays.includes(selected) && <option value={selected}>{formatReadableDate(selected)}</option>}
            <option value="pick">Pick a date…</option>
          </select>
          <input
            ref={dateRef}
            type="date"
            tabIndex={-1}
            aria-hidden="true"
            value={selected}
            onChange={(e) => e.target.value && setSelected(e.target.value)}
            className="pointer-events-none absolute h-px w-px opacity-0"
          />
          as
          <label className="sr-only" htmlFor="work-kind">Type</label>
          <select id="work-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={chipSelect}>
            <option value="task">a to-do</option>
            <option value="done">already done</option>
            <option value="note">a note</option>
          </select>
          <span className="ml-auto hidden text-[13px] sm:inline">Tip: add #tag to group</span>
        </p>
      </div>

      {leftover.length > 0 && view === 'list' && !filtering && (
        <p className="-mt-2 px-1 text-[14px] font-semibold text-learn-ink">
          {leftover.length} unfinished from earlier days.{' '}
          <button type="button" onClick={moveAllToToday} className="font-extrabold underline underline-offset-2 hover:no-underline">
            Move to today
          </button>
        </p>
      )}

      {view === 'week' ? (
        <WeekView
          items={items.filter((w) => (!tag || tagsOf(w.text).includes(tag)) && (!query || w.text.toLowerCase().includes(query.toLowerCase())))}
          todayKey={todayKey}
          selected={selected}
          onSelect={setSelected}
          onStatus={setStatus}
        />
      ) : view === 'board' ? (
        <Board
          items={allTasks.filter((w) => (!tag || tagsOf(w.text).includes(tag)) && (!query || w.text.toLowerCase().includes(query.toLowerCase())))}
          todayKey={todayKey}
          dayLabel={dayLabel}
          onStatus={setStatus}
        />
      ) : (
      <>
      {filter !== 'all' && (
        <p className="text-[14px] font-semibold text-muted">
          Showing every {filter} item{filter === 'done' ? ', by the day it was finished' : ', by the day it was planned'}.{' '}
          <button type="button" onClick={() => setFilter('all')} className="font-bold text-accent-ink hover:underline">
            Show all
          </button>
        </p>
      )}
      {dates.map((d) => {
        const dayItems = items
          .filter((w) => dayOf(w) === d && matches(w))
          // Open work first, finished work sinks; oldest first within each.
          .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.createdAt.localeCompare(b.createdAt));
        if (filtering && !dayItems.length) return null;
        const t = tasksOn(d);
        const done = t.filter((w) => w.status === 'done').length;
        return (
          <section key={d} aria-labelledby={`work-${d}`}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 id={`work-${d}`} className="font-display text-[18px] font-extrabold text-ink">
                {dayLabel(d)}
              </h2>
              {filter !== 'all' ? (
                <span className="text-[13px] font-bold text-muted tabular-nums">
                  {dayItems.length} {filter}
                </span>
              ) : t.length > 0 && (
                <span className="flex items-center gap-2 text-[13px] font-bold text-muted tabular-nums">
                  {done}/{t.length} done
                  <span className="block h-1.5 w-20 overflow-hidden rounded-full bg-subtle">
                    <span className="block h-full bg-health" style={{ width: `${(100 * done) / t.length}%` }} />
                  </span>
                </span>
              )}
            </div>
            <div className="card px-3 py-1 sm:px-4">
              {dayItems.length === 0 ? (
                <p className="py-3 text-[15px] text-muted">Nothing logged yet. What's first?</p>
              ) : (
                <ul>
                  {dayItems.map((w) => (
                    <WorkRow key={w.id} item={w} groupDay={d} todayKey={todayKey} dayLabel={dayLabel} onTag={setTag} onBlock={() => setBlocking(w)} onRewrite={() => setRewriting(w)} />
                  ))}
                </ul>
              )}
            </div>
          </section>
        );
      })}
      </>
      )}

      <BlockSheet item={blocking} onClose={() => setBlocking(null)} />
      <RewriteSheet item={rewriting} onClose={() => setRewriting(null)} />
      <StandupSheet open={standupOpen} onClose={() => setStandupOpen(false)} text={buildStandup(items, todayKey)} />
    </div>
  );
};

const WorkRow: React.FC<{
  item: WorkItem;
  groupDay: string;
  todayKey: string;
  dayLabel: (d: string) => string;
  onTag: (t: string) => void;
  onBlock: () => void;
  onRewrite: () => void;
}> = ({ item, groupDay, todayKey, dayLabel, onTag, onBlock, onRewrite }) => {
  const { saveWorkItems, deleteWorkItem, showToast } = useApp();
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [adding, setAdding] = useState(false);
  const [stepDraft, setStepDraft] = useState('');
  const steps = item.subtasks || [];
  const saveSteps = (change: (cur: WorkStep[]) => WorkStep[]) => {
    const patch = withSteps(latest.current, change(latest.current.subtasks || []));
    save(patch).then(() => {
      if (patch.status === 'done') showToast('All steps done, task complete ✓', 'success');
    });
  };
  const addStep = () => {
    const t = stepDraft.trim();
    if (!t) return setAdding(false);
    saveSteps((cur) => [...cur, { id: `step_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, text: t, done: false }]);
    setStepDraft('');
  };
  const [text, setText] = useState(item.text);
  const isTask = item.kind === 'task';
  const done = item.status === 'done';
  // Quick taps can land before the saved item comes back, so each change builds on the latest one, not the last render.
  const latest = useRef(item);
  const pending = useRef(0);
  if (pending.current === 0) latest.current = item;
  const save = (patch: Partial<WorkItem>) => {
    latest.current = { ...latest.current, ...patch };
    pending.current += 1;
    return saveWorkItems([{ id: item.id, text: latest.current.text, ...patch }]).finally(() => {
      pending.current -= 1;
    });
  };

  const toggleDone = () => {
    const cur = latest.current;
    const finishing = cur.status !== 'done';
    return save(
      finishing
        ? { status: 'done', doneAt: new Date().toISOString(), blockReason: '', ...doneSteps(cur, 'done') }
        : { status: 'open', doneAt: null, ...doneSteps(cur, 'open') }
    ).then(() => {
      if (finishing) showToast('Done ✓', 'success');
    });
  };

  const commitEdit = async () => {
    setEditing(false);
    const next = text.trim();
    if (next && next !== item.text) await save({ text: next });
    else setText(item.text);
  };

  const remove = async () => {
    const copy = { ...item };
    await deleteWorkItem(item.id);
    showToast('Deleted', 'info', () => saveWorkItems([copy]));
  };

  return (
    <li className="group flex flex-wrap md:flex-nowrap items-start gap-x-3 gap-y-1 border-t border-hairline py-3 first:border-t-0">
      {isTask ? (
        <button
          type="button"
          onClick={toggleDone}
          aria-label={done ? `Mark "${stripTags(item.text)}" not done` : `Mark "${stripTags(item.text)}" done`}
          aria-pressed={done}
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-transform active:scale-90 ${
            done ? 'border-health bg-health text-white' : item.status === 'blocked' ? 'border-goals bg-goals-soft text-goals' : 'border-hairline bg-surface hover:border-health'
          }`}
        >
          {done ? <Check className="h-3.5 w-3.5" strokeWidth={3.5} /> : item.status === 'blocked' ? <span className="text-[13px] font-extrabold">!</span> : null}
        </button>
      ) : (
        <PenLine aria-label="Note" className="mt-1 h-5 w-6 shrink-0 text-muted" />
      )}

      <div className="min-w-0 flex-1">
        {editing ? (
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') {
                setText(item.text);
                setEditing(false);
              }
            }}
            className="w-full rounded-lg bg-subtle px-2 py-1 text-[16px] text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
        ) : (
          <p className={`text-[16px] leading-snug break-words ${done ? 'text-muted line-through decoration-hairline' : 'text-ink'}`}>{stripTags(item.text)}</p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-muted">
          {item.date !== groupDay && <span className="rounded-full bg-subtle px-2 py-0.5 font-bold text-ink-2">planned {dayLabel(item.date)}</span>}
          {done && item.doneAt && (
            <span className="rounded-full bg-health-soft px-2 py-0.5 font-bold text-health-ink">done {stampOf(item.doneAt, item.date, dayLabel)}</span>
          )}
          {item.status === 'blocked' && (
            <span className="rounded-full bg-goals-soft px-2 py-0.5 font-bold text-goals-ink">blocked{item.blockReason ? `: ${item.blockReason}` : ''}</span>
          )}
          {item.carriedFrom && <span className="rounded-full bg-learn-soft px-2 py-0.5 font-bold text-learn-ink">from {dayLabel(item.carriedFrom)}</span>}
          {tagsOf(item.text).map((t) => (
            <button key={t} type="button" onClick={() => onTag(t)} className="rounded-full bg-accent-soft px-2 py-0.5 font-bold text-accent-ink">
              #{t}
            </button>
          ))}
          {steps.length > 0 && <span className="rounded-full bg-subtle px-2 py-0.5 font-bold text-ink-2 tabular-nums">{stepCount(item)} steps</span>}
        </div>
        {isTask && (steps.length > 0 || adding) && (
          <ul className="mt-2 space-y-0.5" aria-label="Steps">
            {steps.map((st) => (
              <li key={st.id} className="group/step flex items-center gap-2.5 rounded-lg py-0.5">
                <button
                  type="button"
                  onClick={() => saveSteps((cur) => cur.map((x) => (x.id === st.id ? { ...x, done: !x.done } : x)))}
                  aria-pressed={st.done}
                  aria-label={st.done ? `Mark step "${st.text}" not done` : `Mark step "${st.text}" done`}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-transform active:scale-90 ${
                    st.done ? 'border-health bg-health text-white' : 'border-hairline bg-surface hover:border-health'
                  }`}
                >
                  {st.done && <Check className="h-3 w-3" strokeWidth={4} />}
                </button>
                <span className={`min-w-0 flex-1 text-[15px] leading-snug break-words ${st.done ? 'text-muted line-through decoration-hairline' : 'text-ink-2'}`}>{st.text}</span>
                <button
                  type="button"
                  onClick={() => saveSteps((cur) => cur.filter((x) => x.id !== st.id))}
                  aria-label={`Remove step "${st.text}"`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-goals-ink md:opacity-0 md:group-hover/step:opacity-100 md:focus:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
            {adding ? (
              <li className="flex items-center gap-2.5">
                <span className="h-5 w-5 shrink-0 rounded-md border-2 border-dashed border-hairline" />
                <input
                  autoFocus
                  value={stepDraft}
                  onChange={(e) => setStepDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addStep();
                    if (e.key === 'Escape') {
                      setStepDraft('');
                      setAdding(false);
                    }
                  }}
                  onBlur={() => {
                    if (stepDraft.trim()) addStep();
                    setAdding(false);
                  }}
                  placeholder="Add a step, press Enter"
                  aria-label="New step"
                  className="min-h-[36px] min-w-0 flex-1 rounded-lg bg-subtle px-2.5 text-[15px] text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </li>
            ) : (
              <li>
                <button type="button" onClick={() => setAdding(true)} className="min-h-[32px] pl-[30px] text-[14px] font-bold text-accent-ink hover:underline">
                  + Add step
                </button>
              </li>
            )}
          </ul>
        )}
      </div>

      <button
        type="button"
        onClick={() => setMenu(!menu)}
        aria-expanded={menu}
        aria-label="More actions"
        className={`${iconBtn} md:hidden ${menu ? 'bg-subtle text-ink' : ''}`}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      <div className={`${menu ? 'flex' : 'hidden'} basis-full pl-9 md:pl-0 md:basis-auto md:flex shrink-0 flex-wrap gap-0.5 md:justify-end md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-within:opacity-100`}>
        <button type="button" onClick={onRewrite} title="Rewrite with AI" aria-label="Rewrite with AI" className={`${iconBtn} text-mood-ink hover:bg-mood-soft`}>
          <Sparkles className="h-4 w-4" />
        </button>
        {isTask && !done && (
          item.status === 'blocked' ? (
            <button type="button" onClick={() => save({ status: 'open', blockReason: '' })} title="Unblock" aria-label="Unblock" className={iconBtn}>
              <Undo2 className="h-4 w-4" />
            </button>
          ) : (
            <button type="button" onClick={onBlock} title="Mark blocked" aria-label="Mark blocked" className={iconBtn}>
              <OctagonAlert className="h-4 w-4" />
            </button>
          )
        )}
        {isTask && !done && item.date !== todayKey && (
          <button type="button" onClick={() => save({ date: todayKey, carriedFrom: item.carriedFrom || item.date })} title="Move to today" aria-label="Move to today" className={iconBtn}>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
        {isTask && !done && steps.length === 0 && (
          <button type="button" onClick={() => setAdding(true)} title="Break into steps" aria-label="Break into steps" className={iconBtn}>
            <ListPlus className="h-4 w-4" />
          </button>
        )}
        <button type="button" onClick={() => {
            setText(item.text);
            setEditing(true);
          }} title="Edit" aria-label="Edit" className={iconBtn}>
          <Pencil className="h-4 w-4" />
        </button>
        <button type="button" onClick={remove} title="Delete" aria-label="Delete" className={`${iconBtn} hover:text-goals-ink`}>
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
};

/** Calendar-style week (Mon–Sun): every line on the day it is planned for. Tap a day to add to it. */
const WeekView: React.FC<{
  items: WorkItem[];
  todayKey: string;
  selected: string;
  onSelect: (d: string) => void;
  onStatus: (w: WorkItem, s: WorkItem['status']) => void;
}> = ({ items, todayKey, selected, onSelect, onStatus }) => {
  const mondayOf = (d: string) => addDaysToDateKey(d, -((new Date(`${d}T12:00:00`).getDay() + 6) % 7));
  const [start, setStart] = useState(() => mondayOf(selected));
  const days = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(start, i));
  const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' });
  const isThisWeek = start === mondayOf(todayKey);
  const navBtn = 'min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full border border-hairline bg-surface text-ink-2 hover:bg-subtle';

  return (
    <section aria-label="Week" className="space-y-2">
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Previous week" onClick={() => setStart(addDaysToDateKey(start, -7))} className={navBtn}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button type="button" aria-label="Next week" onClick={() => setStart(addDaysToDateKey(start, 7))} className={navBtn}>
          <ChevronRight className="h-4 w-4" />
        </button>
        <h2 className="font-display text-[17px] font-extrabold text-ink">
          {fmt(days[0])} – {fmt(days[6])}
        </h2>
        {!isThisWeek && (
          <button type="button" onClick={() => setStart(mondayOf(todayKey))} className="ml-auto text-[14px] font-bold text-accent-ink hover:underline">
            This week
          </button>
        )}
      </div>
      <ol className="card divide-y divide-hairline overflow-hidden p-0">
        {days.map((d) => {
          const dayItems = items
            .filter((w) => w.date === d)
            .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.createdAt.localeCompare(b.createdAt));
          const tasks = dayItems.filter((w) => w.kind === 'task');
          const done = tasks.filter((w) => w.status === 'done').length;
          const isToday = d === todayKey;
          const isPicked = d === selected;
          return (
            <li key={d} className={`flex gap-3 px-3 py-3 sm:gap-5 sm:px-5 ${isToday ? 'bg-accent-soft/40' : ''}`}>
              <button
                type="button"
                onClick={() => onSelect(d)}
                aria-pressed={isPicked}
                title="Add new lines to this day"
                className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl transition-colors ${
                  isPicked ? 'bg-accent text-white' : isToday ? 'bg-surface text-accent-ink' : 'text-ink-2 hover:bg-subtle'
                }`}
              >
                <span className={`text-[12px] font-bold ${isPicked ? 'text-white/85' : 'text-muted'}`}>
                  {new Date(`${d}T12:00:00`).toLocaleDateString([], { weekday: 'short' })}
                </span>
                <span className="font-display text-[20px] leading-none font-extrabold tabular-nums">{Number(d.slice(8))}</span>
              </button>
              <div className="min-w-0 flex-1 self-center">
                {dayItems.length === 0 ? (
                  <p className="text-[14px] font-semibold text-muted">Nothing logged</p>
                ) : (
                  <ul className="space-y-1.5">
                    {dayItems.map((w) => (
                      <li key={w.id} className="flex items-start gap-2.5">
                        {w.kind === 'task' ? (
                          <button
                            type="button"
                            onClick={() => onStatus(w, w.status === 'done' ? 'open' : 'done')}
                            aria-label={w.status === 'done' ? `Mark "${stripTags(w.text)}" not done` : `Mark "${stripTags(w.text)}" done`}
                            aria-pressed={w.status === 'done'}
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                              w.status === 'done' ? 'border-health bg-health text-white' : w.status === 'blocked' ? 'border-goals bg-goals-soft' : 'border-hairline bg-surface hover:border-health'
                            }`}
                          >
                            {w.status === 'done' && <Check className="h-3 w-3" strokeWidth={4} />}
                          </button>
                        ) : (
                          <PenLine aria-label="Note" className="mt-0.5 h-4 w-5 shrink-0 text-muted" />
                        )}
                        <span className={`min-w-0 text-[15px] leading-snug break-words ${w.status === 'done' ? 'text-muted line-through decoration-hairline' : 'text-ink'}`}>
                          {stripTags(w.text)}
                          {w.status === 'blocked' && <span className="ml-1.5 text-[12px] font-bold text-goals-ink">blocked</span>}
                          {stepCount(w) && <span className="ml-1.5 text-[12px] font-bold text-muted tabular-nums">{stepCount(w)}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {tasks.length > 0 && <span className="shrink-0 self-center text-[13px] font-bold text-muted tabular-nums">{done}/{tasks.length}</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
};

const COLUMNS: Array<{ status: WorkItem['status']; title: string; dot: string }> = [
  { status: 'open', title: 'Open', dot: 'bg-accent' },
  { status: 'blocked', title: 'Blocked', dot: 'bg-goals' },
  { status: 'done', title: 'Done', dot: 'bg-health' },
];
// ponytail: Done column shows the last 14 days so it doesn't grow forever; the List view's Done filter has the full history.
const DONE_DAYS = 14;

/** Kanban: drag a card between columns, or use its buttons (touch screens). Notes stay in the List view. */
const Board: React.FC<{
  items: WorkItem[];
  todayKey: string;
  dayLabel: (d: string) => string;
  onStatus: (w: WorkItem, s: WorkItem['status']) => void;
}> = ({ items, todayKey, dayLabel, onStatus }) => {
  const [over, setOver] = useState<WorkItem['status'] | null>(null);
  const since = addDaysToDateKey(todayKey, -DONE_DAYS);
  const inColumn = (st: WorkItem['status']) =>
    items
      .filter((w) => w.status === st && (st !== 'done' || (doneDay(w) || w.date) >= since))
      .sort((a, b) => (st === 'done' ? (b.doneAt || '').localeCompare(a.doneAt || '') : a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)));

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {COLUMNS.map((col) => {
        const cards = inColumn(col.status);
        return (
          <section
            key={col.status}
            aria-label={col.title}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(col.status);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const w = items.find((i) => i.id === e.dataTransfer.getData('text/plain'));
              if (w) onStatus(w, col.status);
            }}
            className={`rounded-[22px] p-2.5 transition-colors ${over === col.status ? 'bg-accent-soft' : 'bg-subtle'}`}
          >
            <h2 className="flex items-center gap-2 px-1.5 pb-2 font-display text-[16px] font-extrabold text-ink">
              <span className={`h-2.5 w-2.5 rounded-full ${col.dot}`} /> {col.title}
              <span className="ml-auto text-[13px] font-bold text-muted tabular-nums">{cards.length}</span>
            </h2>
            {col.status === 'done' && <p className="px-1.5 pb-2 text-[12px] font-semibold text-muted">Last {DONE_DAYS} days</p>}
            <ul className="space-y-2">
              {cards.length === 0 && <li className="rounded-2xl border-2 border-dashed border-hairline px-3 py-4 text-center text-[13px] font-semibold text-muted">Nothing here. Drag a card in.</li>}
              {cards.map((w) => (
                <li
                  key={w.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', w.id)}
                  className="cursor-grab rounded-2xl bg-surface p-3 shadow-[var(--shadow-card)] active:cursor-grabbing"
                >
                  <p className={`text-[15px] leading-snug break-words ${w.status === 'done' ? 'text-muted line-through decoration-hairline' : 'text-ink'}`}>{stripTags(w.text)}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-muted">
                    <span>{w.status === 'done' ? `done ${stampOf(w.doneAt, '', dayLabel)}` : `planned ${dayLabel(w.date)}`}</span>
                    {stepCount(w) && <span className="rounded-full bg-subtle px-2 py-0.5 font-bold text-ink-2 tabular-nums">{stepCount(w)} steps</span>}
                    {w.status === 'open' && w.date < todayKey && (
                      <span className="rounded-full bg-learn-soft px-2 py-0.5 font-bold text-learn-ink">waiting since {dayLabel(w.date)}</span>
                    )}
                    {w.status === 'blocked' && w.blockReason && <span className="rounded-full bg-goals-soft px-2 py-0.5 font-bold text-goals-ink">{w.blockReason}</span>}
                    {tagsOf(w.text).map((t) => (
                      <span key={t} className="rounded-full bg-accent-soft px-2 py-0.5 font-bold text-accent-ink">#{t}</span>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {COLUMNS.filter((c) => c.status !== w.status).map((c) => (
                      <button
                        key={c.status}
                        type="button"
                        onClick={() => onStatus(w, c.status)}
                        className="min-h-[32px] rounded-full border border-hairline px-2.5 text-[12px] font-bold text-ink-2 hover:bg-subtle"
                      >
                        → {c.title}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
};

const STYLES = ['Standup style', 'Shorter', 'More detail', 'Fix spelling only', 'Formal'] as const;
const STYLE_KEY = 'ms-work-rewrite-style';

/** Rewrite with a preview: pick a style or type your own; nothing changes until "Use this". */
const RewriteSheet: React.FC<{ item: WorkItem | null; onClose: () => void }> = ({ item, onClose }) => {
  const { saveWorkItems, showToast } = useApp();
  const [style, setStyle] = useState<string>(() => localStorage.getItem(STYLE_KEY) || STYLES[0]);
  const [custom, setCustom] = useState('');
  const [suggestion, setSuggestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    setSuggestion('');
    setCustom('');
    setError('');
    onClose();
  };

  const generate = async (avoid = '') => {
    if (!item) return;
    const instruction = custom.trim() || style;
    setLoading(true);
    setError('');
    try {
      const res = await refineWorkLineWithAI(item.text, instruction, avoid);
      setSuggestion(res.text?.trim() || '');
      if (!custom.trim()) localStorage.setItem(STYLE_KEY, style); // remember the favourite button
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rewrite right now');
    } finally {
      setLoading(false);
    }
  };

  const use = async () => {
    if (!item || !suggestion) return;
    await saveWorkItems([{ id: item.id, text: suggestion }]);
    showToast('Line updated', 'success');
    close();
  };

  return (
    <BottomSheet
      open={Boolean(item)}
      onClose={close}
      title="Rewrite this line"
      subtitle={item ? stripTags(item.text) : undefined}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={close} className="min-h-[44px] px-4 rounded-2xl text-[15px] font-bold text-ink-2 hover:bg-subtle">
            Cancel
          </button>
          {suggestion ? (
            <>
              <button type="button" onClick={() => generate(suggestion)} disabled={loading} className="min-h-[44px] px-4 rounded-2xl border border-hairline bg-surface text-[15px] font-extrabold text-ink hover:bg-subtle disabled:opacity-40">
                {loading ? 'Writing…' : 'Try again'}
              </button>
              <button type="button" onClick={use} disabled={loading} className={primaryBtn}>
                Use this
              </button>
            </>
          ) : (
            <button type="button" onClick={() => generate()} disabled={loading} className={primaryBtn}>
              <Sparkles className="w-4 h-4" /> {loading ? 'Writing…' : 'Rewrite'}
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <fieldset>
          <legend className="text-[14px] font-bold text-ink-2">How should I rewrite it?</legend>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {STYLES.map((st) => (
              <button
                key={st}
                type="button"
                aria-pressed={!custom.trim() && style === st}
                onClick={() => {
                  setStyle(st);
                  setCustom('');
                }}
                className={pill(!custom.trim() && style === st)}
              >
                {st}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className="text-[14px] font-bold text-ink-2">Or say it your way</span>
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && generate(suggestion)}
            placeholder='e.g. "mention it was a P1", "in Hindi", "for my manager"'
            maxLength={300}
            className="mt-1 w-full min-h-[48px] rounded-2xl bg-subtle px-3.5 text-[16px] text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
        </label>
        {(suggestion || loading) && (
          <div aria-live="polite" className="rounded-2xl bg-mood-soft p-4">
            <p className="text-[13px] font-bold text-mood-ink">Suggestion</p>
            <p className={`mt-1 text-[16px] text-ink ${loading ? 'opacity-50' : ''}`}>{loading && !suggestion ? 'Writing…' : stripTags(suggestion)}</p>
            {tagsOf(suggestion).length > 0 && <p className="mt-1 text-[13px] font-bold text-accent-ink">{tagsOf(suggestion).map((t) => `#${t}`).join(' ')}</p>}
          </div>
        )}
        {error && <p className="text-[14px] font-bold text-goals-ink">{error}</p>}
      </div>
    </BottomSheet>
  );
};

const BlockSheet: React.FC<{ item: WorkItem | null; onClose: () => void }> = ({ item, onClose }) => {
  const { saveWorkItems } = useApp();
  const [reason, setReason] = useState('');
  const submit = async () => {
    if (!item) return;
    await saveWorkItems([{ id: item.id, text: item.text, status: 'blocked', blockReason: reason.trim() }]);
    setReason('');
    onClose();
  };
  return (
    <BottomSheet
      open={Boolean(item)}
      onClose={onClose}
      title="What's blocking this?"
      subtitle={item ? stripTags(item.text) : undefined}
      footer={
        <div className="flex justify-end">
          <button type="button" onClick={submit} className={primaryBtn}>
            Mark blocked
          </button>
        </div>
      }
    >
      <input
        autoFocus
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="e.g. waiting on design from Priya (optional)"
        maxLength={500}
        className="w-full min-h-[48px] rounded-2xl bg-subtle px-3.5 text-[16px] text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
      />
    </BottomSheet>
  );
};

const StandupSheet: React.FC<{ open: boolean; onClose: () => void; text: string }> = ({ open, onClose, text }) => {
  const { showToast } = useApp();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied. Paste it in Slack or Teams', 'success');
    } catch {
      showToast('Could not copy. Select the text instead', 'error');
    }
  };
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Your standup"
      subtitle="From your last day's done work, today's plan and blockers."
      footer={
        <div className="flex justify-end">
          <button type="button" onClick={copy} className={primaryBtn}>
            <Copy className="w-4 h-4" /> Copy
          </button>
        </div>
      }
    >
      <pre className="whitespace-pre-wrap rounded-2xl bg-subtle p-4 font-sans text-[15px] leading-relaxed text-ink">{text}</pre>
    </BottomSheet>
  );
};
