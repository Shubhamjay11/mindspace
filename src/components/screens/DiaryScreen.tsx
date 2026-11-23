import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MindSpaceDatabase, Note } from '../../types/mindspace';
import { addDaysToDateKey, formatReadableDate, getLocalDateKey } from '../../utils/date';
import { doneOnDay } from '../../utils/insights';
import { writeDiaryWithAI } from '../../services/aiService';

/** The AI-written page for a day is a journal note with this tag, so it syncs like any note. */
const DIARY_TAG = 'diary-ai';
const dayOf = (iso: string | null | undefined) => (iso ? getLocalDateKey(new Date(iso)) : null);
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const heading = 'font-display text-[17px] font-extrabold text-ink';

function dayInputs(db: MindSpaceDatabase, day: string) {
  const captures = db.brainDumps
    .filter((b) => dayOf(b.createdAt) === day && b.content.trim())
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const own = db.notes.filter(
    (n) => !n.archived && n.isJournalEntry && !n.tags.includes(DIARY_TAG) && (n.journalDate || dayOf(n.createdAt)) === day
  );
  const done = doneOnDay(db, day);
  const page = db.notes.find((n) => !n.archived && n.tags.includes(DIARY_TAG) && n.journalDate === day) || null;
  // Latest change among the day's inputs; the page is out of date if any is newer than it.
  const latest = [
    ...captures.map((b) => b.updatedAt || b.createdAt),
    ...own.map((n) => n.updatedAt),
    ...done.map((d) => d.at || ''),
  ].reduce((m, t) => (t > m ? t : m), '');
  const hasInput = captures.length + own.length + done.length > 0;
  return { captures, own, done, page, hasInput, stale: hasInput && (!page || latest > page.updatedAt) };
}

/** Every day that has something in it, newest first. Today is always included. */
function daysWithContent(db: MindSpaceDatabase, today: string): string[] {
  const set = new Set<string>([today]);
  db.brainDumps.forEach((b) => set.add(dayOf(b.createdAt) || today));
  db.tasks.forEach((t) => t.status === 'Done' && t.completedAt && set.add(dayOf(t.completedAt)!));
  db.habits.forEach((h) => !h.archived && h.checkins.forEach((d) => set.add(d)));
  db.notes.forEach((n) => !n.archived && n.isJournalEntry && set.add(n.journalDate || dayOf(n.createdAt) || today));
  return [...set].filter((d) => d <= today).sort((a, b) => b.localeCompare(a));
}

export const DiaryScreen: React.FC = () => {
  const { db, createNote, updateNote, saveBrainDump } = useApp();
  const today = getLocalDateKey();
  const [day, setDay] = useState(today);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState('');
  const [line, setLine] = useState('');
  const [adding, setAdding] = useState(false);
  const tried = useRef<Set<string>>(new Set());

  const days = useMemo(() => daysWithContent(db, today), [db, today]);
  const data = useMemo(() => dayInputs(db, day), [db, day]);
  const idx = days.indexOf(day);

  const writePage = async () => {
    setWriting(true);
    setError('');
    try {
      const res = await writeDiaryWithAI({
        dateKey: day,
        captures: data.captures.map((b) => ({ time: timeOf(b.createdAt), text: b.content.slice(0, 2000) })),
        done: data.done.map((d) => ({ time: d.at ? timeOf(d.at) : '', title: d.title })),
        entries: data.own.map((n) => `${n.title}: ${n.content}`.slice(0, 2000)),
      });
      const text = (res.text || '').trim();
      if (!text) throw new Error('The AI returned an empty page. Try again.');
      const tags = [DIARY_TAG, ...(res.mood ? [res.mood.toLowerCase()] : [])];
      if (data.page) await updateNote(data.page.id, { content: text, tags });
      else
        await createNote({
          title: `Diary · ${formatReadableDate(day)}`,
          content: text,
          tags,
          isJournalEntry: true,
          journalDate: day,
        });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not write the diary page.');
    } finally {
      setWriting(false);
    }
  };

  // Keep the page current: rewrite once whenever the day has new captures or finished items.
  const latestKey = `${day}:${data.captures.length}:${data.own.length}:${data.done.length}:${data.page?.updatedAt || ''}`;
  useEffect(() => {
    if (!data.stale || writing || tried.current.has(latestKey)) return;
    tried.current.add(latestKey);
    writePage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestKey, data.stale]);

  const addLine = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = line.trim();
    if (!content) return;
    setAdding(true);
    try {
      // A diary line is a capture that needs no sorting, so it doesn't land in the review queue.
      await saveBrainDump({ content, organised: true });
      setLine('');
    } finally {
      setAdding(false);
    }
  };

  const mood = data.page?.tags.find((t) => t !== DIARY_TAG);
  const isToday = day === today;

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => idx < days.length - 1 && setDay(days[idx + 1])}
          disabled={idx >= days.length - 1}
          aria-label="Earlier day"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-ink-2 hover:bg-subtle disabled:opacity-30"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="text-center min-w-0">
          <p className="font-display text-[19px] font-extrabold text-ink truncate">
            {isToday ? 'Today' : day === addDaysToDateKey(today, -1) ? 'Yesterday' : formatReadableDate(day)}
          </p>
          {mood && <p className="text-[13px] font-bold text-mood-ink first-letter:uppercase">Felt {mood}</p>}
        </div>
        <button
          type="button"
          onClick={() => idx > 0 && setDay(days[idx - 1])}
          disabled={idx <= 0}
          aria-label="Later day"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-ink-2 hover:bg-subtle disabled:opacity-30"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <section className="card p-5" aria-labelledby="diary-page-heading">
        <div className="flex items-center justify-between gap-2">
          <h2 id="diary-page-heading" className={heading}>
            My day
          </h2>
          {data.hasInput && (
            <button
              type="button"
              onClick={writePage}
              disabled={writing}
              className="min-h-[36px] px-2.5 rounded-lg text-[13px] font-semibold text-muted hover:text-ink hover:bg-subtle inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${writing ? 'animate-spin' : ''}`} /> Rewrite
            </button>
          )}
        </div>
        {writing && !data.page ? (
          <p className="mt-3 text-[15px] text-muted inline-flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Writing your page…
          </p>
        ) : data.page ? (
          <p className="mt-3 text-[16px] leading-relaxed text-ink whitespace-pre-wrap">{data.page.content}</p>
        ) : (
          <p className="mt-3 text-[15px] text-ink-2">
            {isToday
              ? 'Capture anything today (work, plans, how you feel) and your page writes itself here.'
              : 'Nothing was captured on this day.'}
          </p>
        )}
        {error && <p className="mt-3 text-[13px] text-red-600 dark:text-red-400">{error}</p>}
      </section>

      {isToday && (
        <form onSubmit={addLine} className="card p-4 flex items-end gap-2">
          <label className="flex-1 min-w-0">
            <span className="sr-only">Add to today's diary</span>
            <textarea
              value={line}
              onChange={(e) => setLine(e.target.value)}
              rows={2}
              placeholder="How was it? Anything on your mind…"
              className="w-full resize-none rounded-xl bg-subtle px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </label>
          <button
            type="submit"
            disabled={!line.trim() || adding}
            aria-label="Add to diary"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-40 text-white"
          >
            {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      )}

      {data.done.length > 0 && (
        <section className="card p-5" aria-labelledby="diary-done-heading">
          <h2 id="diary-done-heading" className={heading}>
            Done
          </h2>
          <ul className="mt-3 space-y-2">
            {data.done.map((d) => (
              <li key={`${d.kind}-${d.id}`} className="flex gap-3 text-[15px]">
                <span className="w-16 shrink-0 tabular-nums text-muted">{d.at ? timeOf(d.at) : ''}</span>
                <span className="text-ink">{d.title}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(data.captures.length > 0 || data.own.length > 0) && (
        <section className="card p-5" aria-labelledby="diary-words-heading">
          <h2 id="diary-words-heading" className={heading}>
            My words
          </h2>
          <ul className="mt-3 space-y-3">
            {data.captures.map((b) => (
              <li key={b.id} className="flex gap-3 text-[15px]">
                <span className="w-16 shrink-0 tabular-nums text-muted">{timeOf(b.createdAt)}</span>
                <span className="text-ink-2 whitespace-pre-wrap min-w-0">{b.content}</span>
              </li>
            ))}
            {data.own.map((n: Note) => (
              <li key={n.id} className="flex gap-3 text-[15px]">
                <span className="w-16 shrink-0 tabular-nums text-muted">{timeOf(n.createdAt)}</span>
                <span className="text-ink-2 whitespace-pre-wrap min-w-0">
                  {n.title && <span className="font-semibold text-ink">{n.title}. </span>}
                  {n.content}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {days.length > 1 && (
        <section aria-labelledby="diary-earlier-heading">
          <h2 id="diary-earlier-heading" className={`${heading} mb-2`}>
            Earlier pages
          </h2>
          <ul className="card divide-y divide-hairline overflow-hidden">
            {days
              .filter((d) => d !== day)
              .slice(0, 14)
              .map((d) => {
                const p = db.notes.find((n) => !n.archived && n.tags.includes(DIARY_TAG) && n.journalDate === d);
                return (
                  <li key={d}>
                    <button type="button" onClick={() => setDay(d)} className="w-full text-left px-4 py-3 hover:bg-subtle">
                      <span className="block text-[14px] font-bold text-ink">{d === today ? 'Today' : formatReadableDate(d)}</span>
                      <span className="block text-[14px] text-muted truncate">{p ? p.content : 'Open to write this page'}</span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      )}
    </div>
  );
};
