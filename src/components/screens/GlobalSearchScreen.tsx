import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Search, Lightbulb } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GlobalSearchResult, RecordType } from '../../types/mindspace';
import { semanticSearchWithAI } from '../../services/aiService';
import { formatReadableDate } from '../../utils/date';

const RECENT_SEARCH_KEY = 'mindspace_recent_searches';

const CATEGORY_LABELS: Array<{ id: 'all' | RecordType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'task', label: 'Tasks' },
  { id: 'brainDump', label: 'Brain Dumps' },
  { id: 'note', label: 'Notes' },
  { id: 'idea', label: 'Ideas' },
  { id: 'project', label: 'Projects' },
  { id: 'dailyReview', label: 'Daily Reviews' },
  { id: 'weeklyReview', label: 'Weekly Reviews' },
  { id: 'aiConversation', label: 'AI Chats' },
];

const SUGGESTIONS = ['roadmap', 'invoice', 'focus', 'calm', 'mobile', 'dentist'];

export const GlobalSearchScreen: React.FC = () => {
  const { db, globalSearch, navigateTo } = useApp();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | RecordType>('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<'all' | '7d' | '30d'>('all');
  const [semanticMode, setSemanticMode] = useState(false);

  const [keywordResults, setKeywordResults] = useState<GlobalSearchResult[]>([]);
  const [semanticResults, setSemanticResults] = useState<GlobalSearchResult[]>([]);
  const [searchingAI, setSearchingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_SEARCH_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const recordRecent = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    const next = [clean, ...recentSearches.filter((x) => x !== clean)].slice(0, 6);
    setRecentSearches(next);
    localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
  };

  useEffect(() => {
    let cancelled = false;
    if (!query.trim()) {
      setKeywordResults([]);
      setSemanticResults([]);
      setAiError(null);
      return;
    }
    globalSearch(query).then((res) => {
      if (!cancelled) setKeywordResults(res);
    });
    return () => {
      cancelled = true;
    };
  }, [globalSearch, query]);

  const runSemantic = async () => {
    if (!query.trim()) return;
    recordRecent(query);
    setSearchingAI(true);
    setAiError(null);
    try {
      const matches = await semanticSearchWithAI(query, db);
      const mapped: GlobalSearchResult[] = [];
      for (const m of matches) {
        if (m.recordType === 'task') {
          const t = db.tasks.find((x) => x.id === m.id);
          if (t) mapped.push({ id: t.id, type: 'task', title: t.title, snippet: t.description, date: t.dueDate || t.createdAt, projectId: t.projectId, matchReason: m.reason });
        } else if (m.recordType === 'note') {
          const n = db.notes.find((x) => x.id === m.id);
          if (n) mapped.push({ id: n.id, type: 'note', title: n.title, snippet: n.content.slice(0, 140), date: n.updatedAt, projectId: n.projectId, matchReason: m.reason });
        } else if (m.recordType === 'idea') {
          const i = db.ideas.find((x) => x.id === m.id);
          if (i) mapped.push({ id: i.id, type: 'idea', title: i.title, snippet: i.description, date: i.updatedAt, projectId: i.projectId, matchReason: m.reason });
        } else if (m.recordType === 'project') {
          const p = db.projects.find((x) => x.id === m.id);
          if (p) mapped.push({ id: p.id, type: 'project', title: p.name, snippet: p.description, date: p.updatedAt, projectId: p.id, matchReason: m.reason });
        } else if (m.recordType === 'brainDump') {
          const b = db.brainDumps.find((x) => x.id === m.id);
          if (b) mapped.push({ id: b.id, type: 'brainDump', title: b.content.slice(0, 60), snippet: b.content.slice(0, 140), date: b.createdAt, matchReason: m.reason });
        } else if (m.recordType === 'aiConversation') {
          const c = db.aiConversations.find((x) => x.id === m.id);
          if (c) mapped.push({ id: c.id, type: 'aiConversation', title: c.title, snippet: c.messages[c.messages.length - 1]?.content.slice(0, 140) || '', date: c.updatedAt, matchReason: m.reason });
        }
      }
      setSemanticResults(mapped);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Semantic search failed');
    } finally {
      setSearchingAI(false);
    }
  };

  const displayedResults = useMemo(() => {
    const source = semanticMode ? semanticResults : keywordResults;
    const cutoff =
      dateFilter === '7d'
        ? Date.now() - 7 * 86400000
        : dateFilter === '30d'
        ? Date.now() - 30 * 86400000
        : 0;

    return source
      .filter((r) => (category === 'all' ? true : r.type === category))
      .filter((r) => (projectFilter === 'all' ? true : r.projectId === projectFilter))
      .filter((r) => {
        if (!cutoff) return true;
        const ts = new Date(r.date).getTime();
        return Number.isNaN(ts) || ts >= cutoff;
      });
  }, [category, dateFilter, keywordResults, projectFilter, semanticMode, semanticResults]);

  const openResult = (res: GlobalSearchResult) => {
    recordRecent(query);
    if (res.type === 'task') navigateTo('tasks', { taskId: res.id });
    else if (res.type === 'note') navigateTo('notes-ideas', { noteId: res.id, notesIdeasTab: 'notes' });
    else if (res.type === 'idea') navigateTo('notes-ideas', { ideaId: res.id, notesIdeasTab: 'ideas' });
    else if (res.type === 'project') navigateTo('projects', { projectId: res.id });
    else if (res.type === 'brainDump') navigateTo('brain-dump', { brainDumpId: res.id });
    else if (res.type === 'dailyReview') navigateTo('daily-review');
    else if (res.type === 'weeklyReview') navigateTo('weekly-review');
    else if (res.type === 'aiConversation') navigateTo('ai-companion', { conversationId: res.id });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          recordRecent(query);
          if (semanticMode) runSemantic();
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search brain dumps, tasks, notes, ideas, projects, reviews..."
            className="w-full min-h-[48px] pl-10 pr-4 card text-sm focus:outline-none focus:border-accent"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !semanticMode;
            setSemanticMode(next);
            if (next && query.trim()) runSemantic();
          }}
          className={`min-h-[48px] px-4 rounded-2xl border text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            semanticMode
              ? 'bg-accent border-accent text-white'
              : 'bg-white dark:bg-surface border-hairline text-zinc-700 dark:text-zinc-200'
          }`}
        >
          <Lightbulb className="w-4 h-4" />
          AI Semantic Search
        </button>
      </form>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
          {CATEGORY_LABELS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`min-h-[36px] px-3 rounded-xl text-[13px] font-semibold whitespace-nowrap ${
                category === c.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-white dark:bg-surface border border-hairline text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-surface border border-hairline text-[13px]"
        >
          <option value="all">All projects</option>
          {db.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value as 'all' | '7d' | '30d')}
          className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-surface border border-hairline text-[13px]"
        >
          <option value="all">Any time</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
        </select>
      </div>

      {/* Empty query: Recent searches & suggestions */}
      {!query.trim() && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="card p-4 space-y-2.5">
            <h3 className="font-display text-[13px] font-extrabold text-zinc-500">Recent Searches</h3>
            {recentSearches.length === 0 ? (
              <p className="text-[13px] text-zinc-400">Your recent searches will appear here.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((rs) => (
                  <button
                    key={rs}
                    type="button"
                    onClick={() => setQuery(rs)}
                    className="px-3 py-1.5 rounded-xl bg-canvas border border-hairline text-[13px] hover:border-accent"
                  >
                    {rs}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="card p-4 space-y-2.5">
            <h3 className="font-display text-[13px] font-extrabold text-zinc-500">Try Searching For</h3>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setQuery(s)}
                  className="px-3 py-1.5 rounded-xl bg-accent-soft/60 dark:bg-accent/15 text-accent-ink text-[13px] font-semibold"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {searchingAI && (
        <div className="py-8 text-center text-[13px] text-zinc-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 text-accent animate-spin" /> Running Gemini semantic search...
        </div>
      )}

      {aiError && <p className="text-[13px] text-red-600">{aiError}</p>}

      {/* Results */}
      {query.trim() && !searchingAI && (
        <section className="card overflow-hidden">
          {displayedResults.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold">No matching records found</p>
              <p className="text-[13px] text-zinc-500 mt-1">
                Try another keyword, clear filters, or enable AI Semantic Search.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-hairline dark:divide-hairline">
              {displayedResults.map((res) => (
                <button
                  key={`${res.type}_${res.id}`}
                  type="button"
                  onClick={() => openResult(res)}
                  className="w-full text-left p-4 hover:bg-canvas dark:hover:bg-surface transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[13px] text-zinc-500">
                    <span className="font-semibold text-accent capitalize">{res.type}</span>
                    <span className="font-mono-tabular">{formatReadableDate(res.date)}</span>
                  </div>
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{res.title}</p>
                  {res.snippet && (
                    <p className="text-[13px] text-zinc-500 dark:text-zinc-400 line-clamp-2">{res.snippet}</p>
                  )}
                  {res.matchReason && (
                    <p className="text-[12px] text-accent">AI match: {res.matchReason}</p>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
