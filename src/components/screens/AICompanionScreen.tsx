import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  History,
  Loader2,
  Plus,
  Send,
  Lightbulb,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  AICompanionProposedAction,
  AIConversation,
  AIMessage,
} from '../../types/mindspace';
import { sendCompanionMessage } from '../../services/aiService';
import { createId } from '../../utils/id';
import { formatRelativeTime } from '../../utils/date';
import { BottomSheet } from '../ui/BottomSheet';

const SUGGESTED_PROMPTS = [
  'Organise my recent thoughts.',
  'What should I focus on today?',
  'Find my pending tasks.',
  'Break my idea into smaller tasks.',
  'Summarise my active projects.',
  'Prepare my weekly review.',
  'Find notes related to calm systems.',
];

function renderSafeMarkdownText(text: string): React.ReactNode {
  return text.split('\n').map((line, lIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    const formatted = parts.map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={pIdx} className="font-semibold">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return (
          <code key={pIdx} className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono text-[0.9em]">
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });
    return (
      <React.Fragment key={lIdx}>
        {lIdx > 0 && <br />}
        {formatted}
      </React.Fragment>
    );
  });
}

export const AICompanionScreen: React.FC = () => {
  const {
    db,
    navOptions,
    clearNavOptions,
    saveConversation,
    deleteConversation,
    createTask,
    createNote,
    createIdea,
    updateTask,
    navigateTo,
    showToast,
  } = useApp();

  const [activeConvId, setActiveConvId] = useState<string | null>(
    db.aiConversations[0]?.id || null
  );
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historySheetOpen, setHistorySheetOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeConv = useMemo(
    () => db.aiConversations.find((c) => c.id === activeConvId) || null,
    [db.aiConversations, activeConvId]
  );

  useEffect(() => {
    if (navOptions.aiPrompt || navOptions.conversationId) {
      if (navOptions.aiPrompt) setInput(navOptions.aiPrompt);
      if (navOptions.conversationId) setActiveConvId(navOptions.conversationId);
      clearNavOptions();
    }
  }, [clearNavOptions, navOptions.aiPrompt, navOptions.conversationId]);

  useEffect(() => {
    if (activeConvId && !db.aiConversations.some((c) => c.id === activeConvId)) {
      setActiveConvId(db.aiConversations[0]?.id || null);
    }
  }, [activeConvId, db.aiConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv?.messages.length, sending]);

  const startNewConversation = () => {
    setActiveConvId(null);
    setError(null);
    setHistorySheetOpen(false);
  };

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || sending) return;

    setInput('');
    setError(null);
    setSending(true);

    const now = new Date().toISOString();
    let conv: AIConversation = activeConv
      ? { ...activeConv, messages: [...activeConv.messages] }
      : {
          id: createId('conv'),
          title: text.slice(0, 48),
          messages: [],
          createdAt: now,
          updatedAt: now,
          archived: false,
        };

    const userMsg: AIMessage = {
      id: createId('msg'),
      conversationId: conv.id,
      role: 'user',
      content: text,
      createdAt: now,
    };

    conv = {
      ...conv,
      messages: [...conv.messages, userMsg],
    };

    try {
      await saveConversation(conv);
      setActiveConvId(conv.id);

      const historyPayload = conv.messages.slice(0, -1).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await sendCompanionMessage(text, historyPayload, db);

      const assistantMsg: AIMessage = {
        id: createId('msg'),
        conversationId: conv.id,
        role: 'assistant',
        content: res.reply,
        createdAt: new Date().toISOString(),
        referencedRecords: res.referencedRecords,
        proposedActions: res.proposedActions,
      };

      const updatedConv: AIConversation = {
        ...conv,
        messages: [...conv.messages, assistantMsg],
      };
      await saveConversation(updatedConv);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Companion');
    } finally {
      setSending(false);
    }
  };

  const handleActionDecision = async (
    msgId: string,
    action: AICompanionProposedAction,
    decision: 'approved' | 'dismissed'
  ) => {
    if (!activeConv) return;

    if (decision === 'approved') {
      if (action.actionType === 'create_task') {
        await createTask({
          title: action.title,
          description: action.description,
          priority: action.priority || 'Medium',
          dueDate: action.dueDate || null,
          projectId: action.projectId || null,
        });
      } else if (action.actionType === 'create_note') {
        await createNote({
          title: action.title,
          content: action.description,
          projectId: action.projectId || null,
        });
      } else if (action.actionType === 'create_idea') {
        await createIdea({
          title: action.title,
          description: action.description,
          projectId: action.projectId || null,
        });
      } else if (action.actionType === 'update_task_due' && action.targetTaskId) {
        await updateTask(action.targetTaskId, {
          dueDate: action.dueDate || null,
        });
      }
      showToast(`Approved: ${action.title}`, 'success');
    }

    const updatedMessages = activeConv.messages.map((m) => {
      if (m.id !== msgId || !m.proposedActions) return m;
      return {
        ...m,
        proposedActions: m.proposedActions.map((a) =>
          a.id === action.id ? { ...a, status: decision } : a
        ),
      };
    });

    await saveConversation({ ...activeConv, messages: updatedMessages });
  };

  const openReferencedRecord = (type: string, id: string) => {
    if (type === 'task') navigateTo('tasks', { taskId: id });
    else if (type === 'note') navigateTo('notes-ideas', { noteId: id, notesIdeasTab: 'notes' });
    else if (type === 'idea') navigateTo('notes-ideas', { ideaId: id, notesIdeasTab: 'ideas' });
    else if (type === 'project') navigateTo('projects', { projectId: id });
    else if (type === 'brainDump') navigateTo('brain-dump', { brainDumpId: id });
  };

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-12 gap-5 min-h-[calc(100dvh-19rem)]">
      {/* Desktop Conversation History */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col card p-3 space-y-3 h-[calc(100dvh-16.5rem)] sticky top-20">
        <button
          type="button"
          onClick={startNewConversation}
          className="w-full min-h-[42px] px-3 rounded-2xl bg-accent hover:bg-accent-hover text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none"
        >
          <Plus className="w-4 h-4" /> New Thread
        </button>

        <div className="flex-1 overflow-y-auto space-y-1">
          {db.aiConversations.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 transition-colors ${
                c.id === activeConvId
                  ? 'bg-accent-soft dark:bg-accent/20 text-accent-ink'
                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveConvId(c.id)}
                className="flex-1 min-w-0 text-left"
              >
                <p className="text-[13px] font-semibold truncate">{c.title}</p>
                <p className="text-[12px] text-zinc-400 font-mono-tabular">
                  {formatRelativeTime(c.updatedAt)}
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteConversation(c.id);
                  if (activeConvId === c.id) setActiveConvId(null);
                }}
                aria-label="Delete thread"
                className="p-1 text-zinc-400 hover:text-red-500 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="lg:col-span-9 flex flex-col card overflow-hidden min-h-[70dvh] lg:h-[calc(100dvh-16.5rem)]">
        {/* Header */}
        <div className="px-4 md:px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[18px] md:text-lg font-extrabold text-zinc-900 dark:text-zinc-100">
              Your thinking partner.
            </h2>
            <p className="text-[13px] text-zinc-500">
              Grounded in your saved tasks, notes, ideas, projects, and brain dumps.
            </p>
          </div>
          <div className="flex items-center gap-1.5 lg:hidden">
            <button
              type="button"
              onClick={() => setHistorySheetOpen(true)}
              className="min-h-[40px] px-3 rounded-2xl border border-hairline text-[13px] font-semibold inline-flex items-center gap-1.5"
            >
              <History className="w-3.5 h-3.5" /> History
            </button>
            <button
              type="button"
              onClick={startNewConversation}
              aria-label="New conversation"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-accent text-white"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 md:px-6 py-5 space-y-5">
          {!activeConv || activeConv.messages.length === 0 ? (
            <div className="max-w-xl mx-auto py-8 space-y-6">
              <div className="text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-accent-soft dark:bg-accent/20 text-accent flex items-center justify-center mx-auto">
                  <Lightbulb className="w-5 h-5" />
                </div>
                <h3 className="font-display text-[20px] font-extrabold">Ask, plan, or organise</h3>
                <p className="text-sm text-zinc-500">
                  Every reply cites your actual MindSpace records and asks confirmation before saving changes.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    className="min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-hairline bg-canvas hover:border-accent text-left text-[13px] font-semibold text-zinc-700 dark:text-zinc-200 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            activeConv.messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] md:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-accent text-white whitespace-pre-wrap'
                      : 'bg-canvas border border-hairline text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {msg.role === 'user' ? msg.content : renderSafeMarkdownText(msg.content)}
                </div>

                {/* Source citations */}
                {msg.referencedRecords && msg.referencedRecords.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 max-w-[90%]">
                    {msg.referencedRecords.map((ref) => (
                      <button
                        key={`${ref.type}_${ref.id}`}
                        type="button"
                        onClick={() => openReferencedRecord(ref.type, ref.id)}
                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-accent hover:underline px-2 py-1 rounded-xl bg-accent-soft/60 dark:bg-accent/15"
                      >
                        <span className="capitalize">{ref.type}:</span>
                        <span className="truncate max-w-[180px]">{ref.title}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}

                {/* Approval-gated Proposed Actions */}
                {msg.proposedActions && msg.proposedActions.length > 0 && (
                  <div className="mt-2.5 w-full max-w-[90%] md:max-w-[78%] space-y-2">
                    {msg.proposedActions.map((act) => (
                      <div
                        key={act.id}
                        className="rounded-2xl border border-hairline bg-white dark:bg-surface p-3 text-[13px] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                              Proposed {act.actionType.replace(/_/g, ' ')}: {act.title}
                            </p>
                            {act.description && (
                              <p className="text-zinc-600 dark:text-zinc-300 mt-0.5">{act.description}</p>
                            )}
                            <p className="text-zinc-400 mt-0.5">{act.rationale}</p>
                          </div>
                        </div>

                        {(!act.status || act.status === 'pending') ? (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleActionDecision(msg.id, act, 'dismissed')}
                              className="min-h-[34px] px-3 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" /> Dismiss
                            </button>
                            <button
                              type="button"
                              onClick={() => handleActionDecision(msg.id, act, 'approved')}
                              className="min-h-[34px] px-3.5 rounded-xl bg-accent text-white font-semibold inline-flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" /> Approve & Save
                            </button>
                          </div>
                        ) : (
                          <p
                            className={`text-[12px] font-semibold ${
                              act.status === 'approved' ? 'text-emerald-600' : 'text-zinc-400'
                            }`}
                          >
                            {act.status === 'approved' ? 'Approved & saved to MindSpace' : 'Dismissed'}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-center gap-2 text-[13px] text-zinc-500">
              <Loader2 className="w-4 h-4 text-accent animate-spin" />
              <span>Thinking with your MindSpace records...</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-3 text-[13px] text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 md:p-4 border-t border-hairline bg-canvas dark:bg-surface flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your tasks, plan today, or break down an idea..."
            className="flex-1 min-w-0 min-h-[46px] px-4 rounded-xl bg-white dark:bg-surface border border-hairline text-sm focus:outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            aria-label="Send message"
            className="min-h-[46px] min-w-[46px] px-4 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-45 text-white flex items-center justify-center transition-colors shrink-0 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </section>

      {/* Mobile History Sheet */}
      <BottomSheet
        open={historySheetOpen}
        onClose={() => setHistorySheetOpen(false)}
        title="Conversations"
      >
        <div className="space-y-2">
          {db.aiConversations.map((c) => (
            <div
              key={c.id}
              className={`rounded-xl border flex items-center justify-between gap-2 px-3 py-2 ${
                c.id === activeConvId
                  ? 'border-accent bg-accent-soft/50 dark:bg-accent/15'
                  : 'border-hairline'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveConvId(c.id);
                  setHistorySheetOpen(false);
                }}
                className="flex-1 min-w-0 text-left py-1"
              >
                <p className="text-sm font-semibold truncate">{c.title}</p>
                <p className="text-[13px] text-zinc-400 font-mono-tabular">{formatRelativeTime(c.updatedAt)}</p>
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteConversation(c.id);
                  if (activeConvId === c.id) setActiveConvId(null);
                }}
                aria-label="Delete thread"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-red-500 shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </BottomSheet>
    </div>
  );
};
