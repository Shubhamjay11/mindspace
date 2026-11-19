import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Calendar,
  Check,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useVoiceCapture } from '../../hooks/useVoiceCapture';
import { formatReadableDate, formatRelativeTime, getLocalDateKey } from '../../utils/date';
import { Note } from '../../types/mindspace';

const MINDFULNESS_PROMPTS = [
  'What is one thing in front of you right now that deserves your calm, undivided attention?',
  'Notice what is weighing on your mind today. Which part is within your control, and what can you gently set down?',
  'What small moment from the past 24 hours brought you quiet gratitude or relief?',
  'If today unfolded at half the rush and twice the clarity, what would you choose to protect?',
  'How does your energy feel right now, and what kind of pace would respect it best today?',
  'What assumption or expectation are you carrying into today that you could soften?',
  'Name three ordinary things you can see or hear right now to anchor yourself in the present moment.',
  'What is one boundary that would make this evening feel genuinely restful?',
  'What progress have you already made this week that you have not paused to acknowledge?',
  'If a close friend had your exact schedule today, what gentle advice would you give them?',
];

const PRESENCE_STATES = ['Calm', 'Focused', 'Grateful', 'Tired', 'Scattered'] as const;

function getDailyPromptIndex(dateKey: string): number {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % MINDFULNESS_PROMPTS.length;
}

export const PlannerJournal: React.FC = () => {
  const { db, createNote, updateNote, deleteNote, askConfirm, showToast } = useApp();
  const todayKey = getLocalDateKey();

  const [promptIdx, setPromptIdx] = useState(() => getDailyPromptIndex(todayKey));
  const currentPrompt = MINDFULNESS_PROMPTS[promptIdx];

  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  const getEntryDateKey = (n: Note) => n.journalDate || n.createdAt.slice(0, 10);

  const formatMonthLabel = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    if (!y || !m) return ym;
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  };

  const journalEntries = useMemo(
    () =>
      db.notes
        .filter((n) => !n.archived && n.isJournalEntry)
        .sort((a, b) => (b.journalDate || b.createdAt).localeCompare(a.journalDate || a.createdAt)),
    [db.notes]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    set.add(todayKey.slice(0, 7));
    journalEntries.forEach((n) => {
      const ym = getEntryDateKey(n).slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) set.add(ym);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [journalEntries, todayKey]);

  const filteredJournalEntries = useMemo(() => {
    const list =
      selectedMonth === 'all'
        ? [...journalEntries]
        : journalEntries.filter((n) => getEntryDateKey(n).slice(0, 7) === selectedMonth);

    return list.sort((a, b) => {
      const da = a.journalDate || a.createdAt;
      const dbKey = b.journalDate || b.createdAt;
      return sortOrder === 'newest' ? dbKey.localeCompare(da) : da.localeCompare(dbKey);
    });
  }, [journalEntries, selectedMonth, sortOrder]);

  const todaysEntry = useMemo(
    () => journalEntries.find((n) => n.journalDate === todayKey) || null,
    [journalEntries, todayKey]
  );

  const [activeEntryId, setActiveEntryId] = useState<string | null>(todaysEntry?.id || null);
  const [title, setTitle] = useState(() => todaysEntry?.title || `Daily Reflection · ${formatReadableDate(todayKey)}`);
  const [body, setBody] = useState(() => todaysEntry?.content || '');
  const [presence, setPresence] = useState<string>(() => {
    const found = todaysEntry?.tags.find((t) =>
      PRESENCE_STATES.some((s) => s.toLowerCase() === t.toLowerCase())
    );
    return found ? found[0].toUpperCase() + found.slice(1) : '';
  });
  const [saving, setSaving] = useState(false);

  const voice = useVoiceCapture((chunk) => {
    setBody((prev) => (prev ? `${prev} ${chunk}` : chunk));
  });

  const loadEntry = (entry: Note | null) => {
    if (!entry) {
      setActiveEntryId(null);
      setTitle(`Daily Reflection · ${formatReadableDate(todayKey)}`);
      setBody('');
      setPresence('');
      return;
    }
    setActiveEntryId(entry.id);
    setTitle(entry.title);
    setBody(entry.content);
    const found = entry.tags.find((t) =>
      PRESENCE_STATES.some((s) => s.toLowerCase() === t.toLowerCase())
    );
    setPresence(found ? found[0].toUpperCase() + found.slice(1) : '');
  };

  useEffect(() => {
    if (activeEntryId && !journalEntries.some((j) => j.id === activeEntryId)) {
      loadEntry(todaysEntry);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journalEntries.length]);

  const handleInsertPrompt = () => {
    const promptHeader = `Prompt: ${currentPrompt}\n\n`;
    if (!body.includes(currentPrompt)) {
      setBody((prev) => (prev ? `${prev}\n\n${promptHeader}` : promptHeader));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setSaving(true);
    try {
      const tags = ['journal'];
      if (presence) tags.push(presence.toLowerCase());

      if (activeEntryId) {
        await updateNote(activeEntryId, {
          title: title.trim() || `Daily Reflection · ${formatReadableDate(todayKey)}`,
          content: body.trim(),
          tags,
          isJournalEntry: true,
        });
        showToast('Journal reflection updated', 'success');
      } else {
        const created = await createNote({
          title: title.trim() || `Daily Reflection · ${formatReadableDate(todayKey)}`,
          content: body.trim(),
          tags,
          isJournalEntry: true,
          journalDate: todayKey,
        });
        setActiveEntryId(created.id);
      }
      if (voice.isListening) voice.stop();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left / Main Reflection Composer */}
      <div className="lg:col-span-8 space-y-4">
        {/* Prompt of the Day Card */}
        <section className="rounded-2xl bg-[#F2EEFF]/70 dark:bg-[#7C5CFC]/15 border border-[#7C5CFC]/25 p-4 md:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#5B3CE0] dark:text-[#C4B5FD]">
              Mindfulness Prompt of the Day
            </span>
            <button
              type="button"
              onClick={() => setPromptIdx((i) => (i + 1) % MINDFULNESS_PROMPTS.length)}
              className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#5B3CE0] dark:text-[#C4B5FD] hover:bg-white/60 dark:hover:bg-white/10 inline-flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Another prompt
            </button>
          </div>
          <p className="font-display text-base md:text-lg font-medium text-zinc-900 dark:text-zinc-100 leading-relaxed">
            {currentPrompt}
          </p>
          <div>
            <button
              type="button"
              onClick={handleInsertPrompt}
              className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-[#7C5CFC] transition-colors"
            >
              Use this prompt in entry
            </button>
          </div>
        </section>

        {/* Reflection Editor */}
        <form
          onSubmit={handleSave}
          className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Reflection title"
              className="flex-1 min-w-0 font-display text-lg font-semibold bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none"
            />
            {activeEntryId && (
              <button
                type="button"
                onClick={() => loadEntry(null)}
                className="min-h-[38px] px-3 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] text-xs font-medium inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> New Entry
              </button>
            )}
          </div>

          {/* Mindful Presence Check-in */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-zinc-500">How does your mind feel today?</p>
            <div className="flex flex-wrap gap-1.5">
              {PRESENCE_STATES.map((state) => {
                const selected = presence === state;
                return (
                  <button
                    key={state}
                    type="button"
                    onClick={() => setPresence(selected ? '' : state)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-medium transition-colors inline-flex items-center gap-1 ${
                      selected
                        ? 'bg-[#7C5CFC] text-white'
                        : 'bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    {state}
                  </button>
                );
              })}
            </div>
          </div>

          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={9}
            placeholder="Write freely about your day, thoughts, intentions, or response to today’s mindfulness prompt..."
            className="w-full p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-[#7C5CFC] resize-y"
          />

          {voice.interimText && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 italic">
              Listening: {voice.interimText}
            </p>
          )}
          {voice.error && <p className="text-xs text-orange-600 dark:text-orange-400">{voice.error}</p>}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6E3DC] dark:border-[#2A2D36]">
            <button
              type="button"
              onClick={voice.toggle}
              className={`min-h-[42px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                voice.isListening
                  ? 'bg-orange-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {voice.isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {voice.isListening ? 'Listening...' : 'Voice Reflect'}
            </button>

            <div className="flex items-center gap-2">
              {activeEntryId && (
                <button
                  type="button"
                  onClick={() =>
                    askConfirm({
                      title: 'Delete journal entry?',
                      message: 'Remove this reflection from your journal?',
                      confirmLabel: 'Delete',
                      destructive: true,
                      onConfirm: async () => {
                        await deleteNote(activeEntryId);
                        loadEntry(null);
                      },
                    })
                  }
                  className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              )}

              <button
                type="submit"
                disabled={!body.trim() || saving}
                className="min-h-[42px] px-5 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] disabled:opacity-45 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : activeEntryId ? 'Update Reflection' : 'Save Reflection'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Right / Past Journal Entries */}
      <aside className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-3 h-fit">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
            <BookOpen className="w-4 h-4 text-[#7C5CFC]" />
            Past Reflections ({filteredJournalEntries.length})
          </h3>
          <button
            type="button"
            onClick={() => setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))}
            aria-label="Toggle date sort order"
            className="min-h-[34px] px-2.5 rounded-lg border border-[#E6E3DC] dark:border-[#2A2D36] text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <ArrowUpDown className="w-3 h-3" />
            {sortOrder === 'newest' ? 'Newest' : 'Oldest'}
          </button>
        </div>

        {/* Month Filter */}
        <div className="flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <select
            aria-label="Filter reflections by month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="w-full min-h-[38px] px-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-[#7C5CFC]"
          >
            <option value="all">All months ({journalEntries.length})</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym)}
              </option>
            ))}
          </select>
        </div>

        {filteredJournalEntries.length === 0 ? (
          <div className="py-5 text-center space-y-2">
            <p className="text-xs text-zinc-500">
              {selectedMonth === 'all'
                ? 'Your daily reflections will be saved here and synced with your Notes archive.'
                : `No reflections recorded for ${formatMonthLabel(selectedMonth)}.`}
            </p>
            {selectedMonth !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedMonth('all')}
                className="text-xs font-medium text-[#7C5CFC] hover:underline"
              >
                Show all months
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
            {filteredJournalEntries.map((entry) => {
              const isSelected = activeEntryId === entry.id;
              const moodTag = entry.tags.find((t) =>
                PRESENCE_STATES.some((s) => s.toLowerCase() === t.toLowerCase())
              );
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => loadEntry(entry)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-[#F2EEFF]/60 dark:bg-[#7C5CFC]/15 border-[#7C5CFC]'
                      : 'bg-[#FAF9F6] dark:bg-[#121316] border-[#E6E3DC] dark:border-[#2A2D36] hover:border-zinc-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 font-mono-tabular">
                    <span>{entry.journalDate ? formatReadableDate(entry.journalDate) : formatRelativeTime(entry.createdAt)}</span>
                    {moodTag && <span className="capitalize text-[#7C5CFC] font-medium">{moodTag}</span>}
                  </div>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                    {entry.title}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-0.5">
                    {entry.content.replace(/[#*]/g, '')}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </aside>
    </div>
  );
};
