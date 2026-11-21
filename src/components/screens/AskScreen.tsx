import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, FileText, Loader2, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AskAnswer, askMindSpace } from '../../services/aiService';
import { GlobalSearchResult, ReferencedRecord } from '../../types/mindspace';

const EXAMPLES = ['What did I do last week?', 'What did I finish between 1 and 15 Nov?', 'How is my gym habit this month?', 'Find my notes about the API'];

const TYPE_LABEL: Record<string, string> = {
  task: 'Task', note: 'Note', journal: 'Journal', idea: 'Idea', capture: 'Capture', brainDump: 'Capture',
  project: 'Project', goal: 'Goal', habit: 'Habit', dayReport: 'Day Report', dailyReview: 'Day Report',
};

// Bold and line breaks only; the answer is plain text from the model, never HTML.
function renderAnswer(text: string): React.ReactNode {
  return text.split('\n').map((line, i) => {
    const bullet = /^\s*[-*•]\s+/.test(line);
    const parts = line.replace(/^\s*[-*•]\s+/, '').split(/(\*\*[^*]+\*\*)/g).map((p, j) =>
      p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <strong key={j} className="font-extrabold">{p.slice(2, -2)}</strong> : p
    );
    if (!line.trim()) return <span key={i} className="block h-2" />;
    return bullet ? (
      <span key={i} className="flex gap-2 pl-1">
        <span aria-hidden="true" className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-mood" />
        <span>{parts}</span>
      </span>
    ) : (
      <span key={i} className="block">{parts}</span>
    );
  });
}

interface Turn {
  question: string;
  answer?: AskAnswer;
  error?: string;
}

export const AskScreen: React.FC = () => {
  const { db, navigateTo, globalSearch } = useApp();
  const [query, setQuery] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [asking, setAsking] = useState(false);
  const [matches, setMatches] = useState<GlobalSearchResult[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  // Instant word matches while typing; the AI answer comes on Enter.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setMatches([]);
      return;
    }
    let live = true;
    globalSearch(q).then((r) => live && setMatches(r.slice(0, 6)));
    return () => {
      live = false;
    };
  }, [query, globalSearch]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns]);

  const open = (type: string, id: string) => {
    if (type === 'task') navigateTo('tasks', { taskId: id });
    else if (type === 'note' || type === 'journal') navigateTo(type === 'journal' ? 'journal' : 'notes-ideas', { noteId: id, notesIdeasTab: 'notes' });
    else if (type === 'idea') navigateTo('notes-ideas', { ideaId: id, notesIdeasTab: 'ideas' });
    else if (type === 'project') navigateTo('projects', { projectId: id });
    else if (type === 'goal') navigateTo('goals');
    else if (type === 'habit') navigateTo('habits');
    else if (type === 'capture' || type === 'brainDump') navigateTo('brain-dump', { brainDumpId: id });
    else navigateTo('home');
  };

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || asking) return;
    setQuery('');
    setMatches([]);
    setAsking(true);
    const history = turns.flatMap((t) => (t.answer ? [{ role: 'user' as const, content: t.question }, { role: 'assistant' as const, content: t.answer.answer }] : []));
    setTurns((prev) => [...prev, { question: q }]);
    try {
      const answer = await askMindSpace(q, history, db);
      setTurns((prev) => prev.map((t, i) => (i === prev.length - 1 ? { ...t, answer } : t)));
    } catch (err) {
      setTurns((prev) => prev.map((t, i) => (i === prev.length - 1 ? { ...t, error: err instanceof Error ? err.message : 'Could not answer that.' } : t)));
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {turns.length === 0 && (
        <section className="space-y-3">
          <p className="text-[15px] text-ink-2">Ask about anything you've saved. Answers come only from your own tasks, notes, journal, habits and goals.</p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" onClick={() => ask(ex)} className="min-h-[40px] rounded-full border border-hairline bg-surface px-4 text-[14px] font-semibold text-ink-2 hover:border-accent hover:text-accent-ink">
                {ex}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="space-y-5" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className="space-y-3">
            <p className="ml-auto w-fit max-w-[85%] rounded-[20px] rounded-br-md bg-accent px-4 py-2.5 text-[15px] font-semibold text-white">{t.question}</p>
            {t.answer ? (
              <div className="card p-5 space-y-4">
                <div className="space-y-1 text-[15px] leading-relaxed text-ink">{renderAnswer(t.answer.answer)}</div>
                {t.answer.sources.length > 0 && <Sources sources={t.answer.sources} onOpen={open} />}
              </div>
            ) : t.error ? (
              <div className="rounded-2xl bg-goals-soft px-4 py-3 text-[15px] font-semibold text-goals-ink">{t.error}</div>
            ) : (
              <p className="flex items-center gap-2 text-[15px] font-semibold text-ink-2">
                <Loader2 className="w-5 h-5 animate-spin text-mood-ink" /> Looking through your records…
              </p>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(query);
        }}
        className="sticky bottom-[calc(84px+env(safe-area-inset-bottom,0px))] md:bottom-4 z-20"
      >
        {matches.length > 0 && (
          <div className="mb-2 card p-2">
            <p className="px-2 pt-1 text-[12px] font-bold text-muted">Matching words</p>
            <ul>
              {matches.map((m) => (
                <li key={`${m.type}-${m.id}`}>
                  <button type="button" onClick={() => open(m.type, m.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-subtle min-h-[44px]">
                    <Search className="w-4 h-4 shrink-0 text-muted" />
                    <span className="flex-1 min-w-0 truncate text-[15px] text-ink">{m.title}</span>
                    <span className="shrink-0 text-[12px] font-bold text-muted">{TYPE_LABEL[m.type] || m.type}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex items-center gap-2 rounded-[24px] bg-surface p-2 shadow-[var(--shadow-card)] border border-hairline">
          <label htmlFor="ask-input" className="sr-only">
            Ask about your records
          </label>
          <input
            id="ask-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask or search…"
            autoComplete="off"
            className="flex-1 min-w-0 min-h-[48px] bg-transparent px-3 text-[16px] text-ink placeholder:text-muted focus:outline-none"
          />
          <button type="submit" disabled={!query.trim() || asking} aria-label="Ask" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-white disabled:opacity-40">
            {asking ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowUp className="w-5 h-5" />}
          </button>
        </div>
      </form>
    </div>
  );
};

const Sources: React.FC<{ sources: ReferencedRecord[]; onOpen: (type: string, id: string) => void }> = ({ sources, onOpen }) => (
  <div className="border-t border-hairline pt-3">
    <p className="text-[13px] font-extrabold text-ink-2">Based on</p>
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {sources.slice(0, 12).map((s) => (
        <li key={`${s.type}-${s.id}`}>
          <button type="button" onClick={() => onOpen(s.type, s.id)} className="inline-flex min-h-[36px] max-w-[260px] items-center gap-1.5 rounded-full bg-subtle px-3 text-[13px] font-semibold text-ink-2 hover:bg-accent-soft hover:text-accent-ink">
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{s.title}</span>
            <span className="shrink-0 text-muted">· {TYPE_LABEL[s.type] || s.type}</span>
          </button>
        </li>
      ))}
    </ul>
  </div>
);
