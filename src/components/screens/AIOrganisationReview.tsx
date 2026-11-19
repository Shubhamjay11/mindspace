import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCheck,
  Edit3,
  FolderPlus,
  HelpCircle,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { organiseBrainDumpWithAI } from '../../services/aiService';
import {
  OrganiseCategory,
  OrganisedThoughtItem,
  TaskPriority,
} from '../../types/mindspace';

const CATEGORIES: OrganiseCategory[] = [
  'Task',
  'Reminder',
  'Note',
  'Idea',
  'Learning',
  'ProjectInfo',
  'Thought',
];

export const AIOrganisationReview: React.FC = () => {
  const {
    db,
    navOptions,
    navigateTo,
    createTask,
    upsertSubtask,
    createNote,
    createIdea,
    createProject,
    updateBrainDump,
    showToast,
  } = useApp();

  const dump =
    db.brainDumps.find((b) => b.id === navOptions.aiOrganiseDumpId) ||
    db.brainDumps.find((b) => !b.archived && !b.organised) ||
    db.brainDumps[0];

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState('');
  const [items, setItems] = useState<OrganisedThoughtItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);
  const [savingItemIds, setSavingItemIds] = useState<Set<string>>(new Set());
  const [creatingProjectName, setCreatingProjectName] = useState<string | null>(null);

  // Track projects created inline during this review session so immediate approvals resolve them
  const sessionProjectsRef = useRef<Map<string, string>>(new Map());

  const activeProjects = useMemo(
    () => db.projects.filter((p) => !p.archived),
    [db.projects]
  );

  const findProjectIdByName = (name: string): string | null => {
    const clean = name.trim().toLowerCase();
    if (!clean) return null;
    const fromDb = activeProjects.find((p) => p.name.trim().toLowerCase() === clean);
    if (fromDb) return fromDb.id;
    return sessionProjectsRef.current.get(clean) || null;
  };

  const runAnalysis = async () => {
    if (!dump) return;
    setLoading(true);
    setError(null);
    try {
      const res = await organiseBrainDumpWithAI(dump.content, db.projects, db.tasks);
      setSummary(res.summary);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyse Brain Dump with Gemini.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (dump) {
      runAnalysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dump?.id]);

  const updateItem = (id: string, patch: Partial<OrganisedThoughtItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleCreateInlineProject = async (rawName: string) => {
    const clean = rawName.trim();
    if (!clean || creatingProjectName) return;
    if (findProjectIdByName(clean)) return;
    setCreatingProjectName(clean);
    try {
      const created = await createProject({ name: clean });
      sessionProjectsRef.current.set(clean.toLowerCase(), created.id);
    } finally {
      setCreatingProjectName(null);
    }
  };

  const commitItemToWorkspace = async (item: OrganisedThoughtItem) => {
    const projectId = findProjectIdByName(item.projectAssociationName);

    if (item.category === 'Task' || item.category === 'Reminder') {
      const created = await createTask({
        title: item.title,
        description: item.description,
        priority: item.priority,
        status: 'To Do',
        dueDate: item.dueDate || null,
        reminderAt: item.reminderTime || null,
        projectId,
        tags: item.tags,
        sourceBrainDumpId: dump?.id || null,
      });
      for (let i = 0; i < item.suggestedSubtasks.length; i++) {
        const subTitle = item.suggestedSubtasks[i].trim();
        if (subTitle) {
          await upsertSubtask({ taskId: created.id, title: subTitle, order: i });
        }
      }
    } else if (item.category === 'Idea') {
      await createIdea({
        title: item.title,
        description: item.description,
        problemStatement: item.confirmedFacts,
        proposedSolution: '',
        tags: item.tags,
        status: 'Captured',
        projectId,
      });
    } else {
      // Note, Learning, ProjectInfo, Thought -> saved cleanly as Notes with category tag
      const tagSet = Array.from(new Set([...item.tags, item.category.toLowerCase()]));
      await createNote({
        title: item.title,
        content: `${item.description}\n\n${item.confirmedFacts ? `Original context: ${item.confirmedFacts}` : ''}`.trim(),
        tags: tagSet,
        projectId,
      });
    }
  };

  const handleApproveOne = async (item: OrganisedThoughtItem) => {
    if (item.reviewState === 'approved' || savingItemIds.has(item.id) || savingAll) return;
    setSavingItemIds((prev) => new Set(prev).add(item.id));
    try {
      await commitItemToWorkspace(item);
      updateItem(item.id, { reviewState: 'approved' });
      if (dump) {
        await updateBrainDump(dump.id, { organised: true });
      }
    } finally {
      setSavingItemIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const handleApproveAllRemaining = async () => {
    const pending = items.filter((i) => i.reviewState === 'pending');
    if (pending.length === 0) return;
    setSavingAll(true);
    try {
      for (const item of pending) {
        await commitItemToWorkspace(item);
        updateItem(item.id, { reviewState: 'approved' });
      }
      if (dump) {
        await updateBrainDump(dump.id, { organised: true });
      }
      showToast(`Approved and saved ${pending.length} organised item${pending.length === 1 ? '' : 's'}`, 'success');
    } finally {
      setSavingAll(false);
    }
  };

  if (!dump) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center space-y-3">
        <p className="text-base font-semibold">No Brain Dump selected</p>
        <p className="text-sm text-zinc-500">Capture a thought first, then choose Organise with AI.</p>
        <button
          type="button"
          onClick={() => navigateTo('brain-dump')}
          className="min-h-[44px] px-5 rounded-xl bg-[#7C5CFC] text-white text-sm font-medium"
        >
          Go to Brain Dump
        </button>
      </div>
    );
  }

  const pendingCount = items.filter((i) => i.reviewState === 'pending').length;
  const approvedItems = items.filter((i) => i.reviewState === 'approved');
  const savedTasksCount = approvedItems.filter((i) => i.category === 'Task' || i.category === 'Reminder').length;
  const savedIdeasCount = approvedItems.filter((i) => i.category === 'Idea').length;
  const savedNotesCount = approvedItems.length - savedTasksCount - savedIdeasCount;

  const destinationSummaryParts: string[] = [];
  if (savedTasksCount > 0) destinationSummaryParts.push(`${savedTasksCount} task${savedTasksCount === 1 ? '' : 's'}`);
  if (savedIdeasCount > 0) destinationSummaryParts.push(`${savedIdeasCount} idea${savedIdeasCount === 1 ? '' : 's'}`);
  if (savedNotesCount > 0) destinationSummaryParts.push(`${savedNotesCount} note${savedNotesCount === 1 ? '' : 's'}`);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <datalist id="mindspace-project-suggestions">
        {activeProjects.map((p) => (
          <option key={p.id} value={p.name} />
        ))}
      </datalist>

      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateTo('brain-dump')}
          className="min-h-[42px] px-3 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Brain Dump
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={runAnalysis}
            disabled={loading}
            className="min-h-[42px] px-3.5 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Re-analyse
          </button>
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={handleApproveAllRemaining}
              disabled={savingAll}
              className="min-h-[42px] px-4 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <CheckCheck className="w-4 h-4" />
              {savingAll ? 'Saving...' : `Approve All (${pendingCount})`}
            </button>
          )}
        </div>
      </div>

      {/* Preserved Original Brain Dump */}
      <section className="rounded-2xl bg-[#F3F1EC] dark:bg-[#16181D] border border-[#E6E3DC] dark:border-[#2A2D36] p-4">
        <p className="text-xs font-medium text-zinc-500 mb-1">Original Brain Dump (preserved)</p>
        <p className="text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
          {dump.content}
        </p>
      </section>

      {/* Loading / Error / Review Cards */}
      {loading && (
        <div className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-10 text-center space-y-3">
          <Loader2 className="w-7 h-7 mx-auto text-[#7C5CFC] animate-spin" />
          <p className="text-sm font-medium">Organising thoughts with Gemini...</p>
          <p className="text-xs text-zinc-500">
            Extracting categories, checking existing tasks for duplicates, and keeping deadlines factual.
          </p>
        </div>
      )}

      {error && !loading && (
        <div className="rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-800 dark:text-red-200">
                AI Organisation failed
              </p>
              <p className="text-xs text-red-700 dark:text-red-300 mt-1">{error}</p>
            </div>
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Your original Brain Dump is safely preserved. You can retry or create tasks manually.
          </p>
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="space-y-4">
          {summary && (
            <div className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-300">
              <Sparkles className="w-4 h-4 text-[#7C5CFC] shrink-0" />
              <span>{summary}</span>
            </div>
          )}

          {items.map((item) => {
            const isEditing = editingId === item.id;
            const approved = item.reviewState === 'approved';
            const dismissed = item.reviewState === 'dismissed';
            const trimmedProjectName = item.projectAssociationName.trim();
            const matchedProjectId = findProjectIdByName(trimmedProjectName);
            const hasUnmatchedProject = Boolean(trimmedProjectName) && !matchedProjectId;

            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-4 md:p-5 space-y-3 transition-opacity ${
                  approved
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-900'
                    : dismissed
                    ? 'opacity-50 bg-zinc-50 dark:bg-zinc-900/40 border-[#E6E3DC] dark:border-[#2A2D36]'
                    : 'bg-white dark:bg-[#1A1C21] border-[#E6E3DC] dark:border-[#2A2D36]'
                }`}
              >
                {/* Top metadata & category selector */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={item.category}
                      disabled={approved}
                      onChange={(e) => updateItem(item.id, { category: e.target.value as OrganiseCategory })}
                      className="min-h-[34px] px-2.5 rounded-lg bg-[#F2EEFF] dark:bg-[#7C5CFC]/20 text-[#5B3CE0] dark:text-[#C4B5FD] font-medium border-0 focus:outline-none"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c === 'ProjectInfo' ? 'Project Info' : c}
                        </option>
                      ))}
                    </select>
                    <span className="text-zinc-400">·</span>
                    <select
                      value={item.priority}
                      disabled={approved}
                      onChange={(e) => updateItem(item.id, { priority: e.target.value as TaskPriority })}
                      className="min-h-[34px] px-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium border-0"
                    >
                      <option value="High">High Priority</option>
                      <option value="Medium">Medium Priority</option>
                      <option value="Low">Low Priority</option>
                    </select>
                    {trimmedProjectName && (
                      <>
                        <span className="text-zinc-400">·</span>
                        <span className="text-zinc-600 dark:text-zinc-400 font-medium">
                          {trimmedProjectName}
                        </span>
                        {hasUnmatchedProject && !approved && (
                          <button
                            type="button"
                            disabled={creatingProjectName === trimmedProjectName}
                            onClick={() => handleCreateInlineProject(trimmedProjectName)}
                            className="min-h-[30px] px-2.5 rounded-lg bg-[#F2EEFF] dark:bg-[#7C5CFC]/20 text-[#5B3CE0] dark:text-[#C4B5FD] font-medium inline-flex items-center gap-1 hover:opacity-90 whitespace-nowrap"
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                            {creatingProjectName === trimmedProjectName
                              ? 'Creating...'
                              : `Create "${trimmedProjectName}"`}
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {approved && (
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Saved
                    </span>
                  )}
                  {dismissed && <span className="text-xs text-zinc-500">Dismissed</span>}
                </div>

                {/* Warnings & Clarifications */}
                {item.duplicateWarning && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Possible duplicate: {item.duplicateWarning}</span>
                  </div>
                )}

                {item.needsDateClarification && !item.dueDate && (
                  <div className="rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] px-3 py-2.5 text-xs space-y-2">
                    <div className="flex items-start gap-2 text-zinc-700 dark:text-zinc-300">
                      <HelpCircle className="w-4 h-4 text-[#7C5CFC] shrink-0 mt-0.5" />
                      <span>{item.clarificationQuestion || 'No exact due date was stated. Pick one if needed:'}</span>
                    </div>
                    {!approved && (
                      <input
                        type="date"
                        value={item.dueDate}
                        onChange={(e) => updateItem(item.id, { dueDate: e.target.value, needsDateClarification: false })}
                        className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
                      />
                    )}
                  </div>
                )}

                {/* Title & Description (Editable or Display) */}
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => updateItem(item.id, { title: e.target.value })}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm font-medium"
                    />
                    <textarea
                      value={item.description}
                      onChange={(e) => updateItem(item.id, { description: e.target.value })}
                      rows={3}
                      className="w-full p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={item.dueDate}
                        onChange={(e) => updateItem(item.id, { dueDate: e.target.value })}
                        className="min-h-[40px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
                      />
                      <input
                        type="text"
                        list="mindspace-project-suggestions"
                        value={item.projectAssociationName}
                        onChange={(e) => updateItem(item.id, { projectAssociationName: e.target.value })}
                        placeholder="Project name (existing or new)"
                        className="min-h-[40px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.title}
                    </h4>
                    {item.description && (
                      <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                    {item.dueDate && (
                      <p className="text-xs font-mono-tabular text-zinc-500">
                        Confirmed date: {item.dueDate}
                        {item.reminderTime ? ` · Reminder ${item.reminderTime}` : ''}
                      </p>
                    )}
                    {item.suggestedSubtasks.length > 0 && (
                      <ul className="pt-1 space-y-1 text-xs text-zinc-600 dark:text-zinc-400 list-disc list-inside">
                        {item.suggestedSubtasks.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* Confirmed Facts vs Inferred Suggestions distinction */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#E6E3DC] dark:border-[#2A2D36] text-xs">
                  <div>
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">Confirmed from text: </span>
                    <span className="text-zinc-500 dark:text-zinc-400">{item.confirmedFacts || '—'}</span>
                  </div>
                  <div>
                    <span className="font-medium text-[#7C5CFC]">AI suggestions: </span>
                    <span className="text-zinc-500 dark:text-zinc-400">{item.inferredSuggestions || '—'}</span>
                  </div>
                </div>

                {/* Card Actions */}
                {!approved && (
                  <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(isEditing ? null : item.id)}
                      className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {isEditing ? 'Done Editing' : 'Edit'}
                    </button>
                    {!dismissed ? (
                      <button
                        type="button"
                        onClick={() => updateItem(item.id, { reviewState: 'dismissed' })}
                        className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Dismiss
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updateItem(item.id, { reviewState: 'pending' })}
                        className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        Restore
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savingItemIds.has(item.id) || savingAll || !item.title.trim()}
                      onClick={() => handleApproveOne(item)}
                      className="min-h-[40px] px-4 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {savingItemIds.has(item.id) ? 'Saving...' : 'Approve & Save'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}

          {/* Smart post-review destination bar */}
          {pendingCount === 0 && approvedItems.length > 0 ? (
            <section className="rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  All caught up
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Saved {destinationSummaryParts.join(', ')} to your workspace.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {savedTasksCount > 0 && (
                  <button
                    type="button"
                    onClick={() => navigateTo('tasks')}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    View Tasks <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {savedNotesCount > 0 && (
                  <button
                    type="button"
                    onClick={() => navigateTo('notes-ideas', { notesIdeasTab: 'notes' })}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    View Notes <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {savedIdeasCount > 0 && (
                  <button
                    type="button"
                    onClick={() => navigateTo('notes-ideas', { notesIdeasTab: 'ideas' })}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    View Ideas <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-xs font-medium whitespace-nowrap"
                >
                  Home
                </button>
              </div>
            </section>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="min-h-[44px] px-4 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => navigateTo('tasks')}
                className="min-h-[44px] px-4 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                Done — View Tasks
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
