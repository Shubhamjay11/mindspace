import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ClipboardList, Copy, OctagonAlert, Pencil, PenLine, Search, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { WorkItem } from '../../types/mindspace';
import { addDaysToDateKey, formatReadableDate, getLocalDateKey } from '../../utils/date';
import { refineWorkLineWithAI } from '../../services/aiService';
import { BottomSheet } from '../ui/BottomSheet';
import { buildStandup, stripTags, tagsOf } from '../../utils/work';

type Kind = 'task' | 'done' | 'note';
type Filter = 'all' | 'open' | 'blocked' | 'done';

const timeOf = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

const primaryBtn =
  'min-h-[44px] px-5 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-40 text-white text-[15px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none';
const pill = (on: boolean) =>
  `min-h-[36px] rounded-full px-3.5 text-[14px] font-bold transition-colors ${on ? 'bg-accent-soft text-accent-ink' : 'bg-surface border border-hairline text-ink-2 hover:bg-subtle'}`;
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
  const [standupOpen, setStandupOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const items = useMemo(() => db.workItems.filter((w) => !w.archived), [db.workItems]);
  const tasksOn = (d: string) => items.filter((w) => w.date === d && w.kind === 'task');
  const todayTasks = tasksOn(todayKey);
  const stats = {
    done: todayTasks.filter((w) => w.status === 'done').length,
    open: todayTasks.filter((w) => w.status === 'open').length,
    blocked: todayTasks.filter((w) => w.status === 'blocked').length,
  };
  const leftover = items.filter((w) => w.kind === 'task' && w.status !== 'done' && w.date < todayKey);
  const allTags = [...new Set(items.flatMap((w) => tagsOf(w.text)))].sort();
  const week = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(todayKey, i - 6));

  const matches = (w: WorkItem) =>
    (!tag || tagsOf(w.text).includes(tag)) &&
    (!query || w.text.toLowerCase().includes(query.toLowerCase())) &&
    (filter === 'all' || (w.kind === 'task' && w.status === filter));
  const filtering = filter !== 'all' || Boolean(tag) || Boolean(query);
  // Selected day first, then the rest newest first.
  const dates = [...new Set([selected, ...items.map((w) => w.date)])].sort((a, b) =>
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

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-2 sm:gap-3 flex-1 max-w-md">
          <Stat value={stats.done} label="done" tone="text-health" />
          <Stat value={stats.open} label="open" tone="text-ink" />
          <Stat value={stats.blocked} label="blocked" tone="text-goals" />
        </div>
        <button type="button" onClick={() => setStandupOpen(true)} className="min-h-[44px] shrink-0 rounded-2xl border border-hairline bg-surface px-4 text-[15px] font-extrabold text-ink inline-flex items-center gap-2 hover:bg-subtle">
          <ClipboardList className="w-5 h-5" /> Standup
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-1.5" role="group" aria-label="Last 7 days">
        {week.map((d) => {
          const t = tasksOn(d);
          const pct = t.length ? Math.round((100 * t.filter((w) => w.status === 'done').length) / t.length) : 0;
          const on = d === selected;
          return (
            <button
              key={d}
              type="button"
              onClick={() => setSelected(d)}
              aria-pressed={on}
              aria-label={`${dayLabel(d)}: ${t.length ? `${pct}% done` : 'nothing logged'}`}
              className={`min-w-0 rounded-2xl border py-2 text-center transition-colors ${on ? 'bg-accent border-accent text-white' : 'bg-surface border-hairline text-ink-2 hover:bg-subtle'}`}
            >
              <span className={`block text-[12px] font-bold ${on ? 'text-white/85' : 'text-muted'}`}>
                {new Date(`${d}T12:00:00`).toLocaleDateString([], { weekday: 'short' })}
              </span>
              <span className={`block font-display text-[18px] font-extrabold ${on ? 'text-white' : 'text-ink'}`}>{Number(d.slice(8))}</span>
              <span className={`mx-2 mt-1 block h-1 overflow-hidden rounded-full ${on ? 'bg-white/30' : 'bg-subtle'}`}>
                <span className={`block h-full ${on ? 'bg-white' : 'bg-health'}`} style={{ width: `${pct}%` }} />
              </span>
            </button>
          );
        })}
      </div>

      {leftover.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-learn-soft px-4 py-3 text-learn-ink">
          <span className="text-[15px] font-bold">
            {leftover.length} unfinished from earlier days
          </span>
          <button type="button" onClick={moveAllToToday} className="min-h-[40px] shrink-0 rounded-xl bg-surface px-3 text-[14px] font-extrabold hover:brightness-95">
            Move all to today
          </button>
        </div>
      )}

      <div className="card p-4">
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
            placeholder="What are you working on?"
            className="flex-1 min-h-[44px] max-h-40 resize-none bg-transparent py-2.5 text-[16px] text-ink placeholder:text-muted focus:outline-none"
          />
          <button type="button" onClick={add} disabled={!draft.trim()} className={primaryBtn}>
            Add
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {([
            ['task', 'To-do'],
            ['done', 'Already done'],
            ['note', 'Note'],
          ] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={pill(kind === k)}>
              {label}
            </button>
          ))}
          <span className="ml-auto text-[13px] text-muted">
            Adds to <b className="text-ink-2">{dayLabel(selected)}</b> · #tag to group
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <label className="relative flex-1 min-w-[180px]">
          <span className="sr-only">Search work log</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search work log"
            className="w-full min-h-[40px] rounded-full border border-hairline bg-surface pl-9 pr-4 text-[15px] text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
        </label>
        {(['all', 'open', 'blocked', 'done'] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={pill(filter === f)}>
            {f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>
      {allTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by tag">
          {allTags.map((t) => (
            <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)} className={pill(tag === t)}>
              #{t}
            </button>
          ))}
        </div>
      )}

      {dates.map((d) => {
        const dayItems = items
          .filter((w) => w.date === d && matches(w))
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
              {t.length > 0 && (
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
                    <WorkRow key={w.id} item={w} todayKey={todayKey} dayLabel={dayLabel} onTag={setTag} onBlock={() => setBlocking(w)} />
                  ))}
                </ul>
              )}
            </div>
          </section>
        );
      })}

      <BlockSheet item={blocking} onClose={() => setBlocking(null)} />
      <StandupSheet open={standupOpen} onClose={() => setStandupOpen(false)} text={buildStandup(items, todayKey)} />
    </div>
  );
};

const Stat: React.FC<{ value: number; label: string; tone: string }> = ({ value, label, tone }) => (
  <div className="rounded-2xl border border-hairline bg-surface px-3 py-2">
    <span className={`block font-display text-[26px] leading-none font-extrabold tabular-nums ${tone}`}>{value}</span>
    <span className="text-[13px] font-semibold text-muted">{label}</span>
  </div>
);

const WorkRow: React.FC<{
  item: WorkItem;
  todayKey: string;
  dayLabel: (d: string) => string;
  onTag: (t: string) => void;
  onBlock: () => void;
}> = ({ item, todayKey, dayLabel, onTag, onBlock }) => {
  const { saveWorkItems, deleteWorkItem, showToast } = useApp();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.text);
  const [refining, setRefining] = useState(false);
  const isTask = item.kind === 'task';
  const done = item.status === 'done';
  const save = (patch: Partial<WorkItem>) => saveWorkItems([{ id: item.id, text: item.text, ...patch }]);

  const toggleDone = () =>
    save(done ? { status: 'open', doneAt: null } : { status: 'done', doneAt: new Date().toISOString(), blockReason: '' }).then(() => {
      if (!done) showToast('Done ✓', 'success');
    });

  const commitEdit = async () => {
    setEditing(false);
    const next = text.trim();
    if (next && next !== item.text) await save({ text: next });
    else setText(item.text);
  };

  const refine = async () => {
    setRefining(true);
    try {
      const res = await refineWorkLineWithAI(item.text);
      const next = res.text?.trim();
      if (next && next !== item.text) {
        const before = item.text;
        await save({ text: next });
        setText(next);
        showToast('Rewritten', 'success', () => {
          save({ text: before });
          setText(before);
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not rewrite right now', 'error');
    } finally {
      setRefining(false);
    }
  };

  const remove = async () => {
    const copy = { ...item };
    await deleteWorkItem(item.id);
    showToast('Deleted', 'info', () => saveWorkItems([copy]));
  };

  return (
    <li className="group flex items-start gap-3 border-t border-hairline py-3 first:border-t-0">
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
          <span className="tabular-nums">{timeOf(item.createdAt)}</span>
          {done && item.doneAt && <span className="rounded-full bg-health-soft px-2 py-0.5 font-bold text-health-ink">done {timeOf(item.doneAt)}</span>}
          {item.status === 'blocked' && (
            <span className="rounded-full bg-goals-soft px-2 py-0.5 font-bold text-goals-ink">blocked{item.blockReason ? `: ${item.blockReason}` : ''}</span>
          )}
          {item.carriedFrom && <span className="rounded-full bg-learn-soft px-2 py-0.5 font-bold text-learn-ink">from {dayLabel(item.carriedFrom)}</span>}
          {tagsOf(item.text).map((t) => (
            <button key={t} type="button" onClick={() => onTag(t)} className="rounded-full bg-accent-soft px-2 py-0.5 font-bold text-accent-ink">
              #{t}
            </button>
          ))}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap justify-end gap-0.5 md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-within:opacity-100">
        <button type="button" onClick={refine} disabled={refining} title="Rewrite with AI" aria-label="Rewrite with AI" className={`${iconBtn} text-mood-ink hover:bg-mood-soft disabled:opacity-40`}>
          <Sparkles className={`h-4 w-4 ${refining ? 'animate-pulse' : ''}`} />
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
        <button type="button" onClick={() => setEditing(true)} title="Edit" aria-label="Edit" className={iconBtn}>
          <Pencil className="h-4 w-4" />
        </button>
        <button type="button" onClick={remove} title="Delete" aria-label="Delete" className={`${iconBtn} hover:text-goals-ink`}>
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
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
