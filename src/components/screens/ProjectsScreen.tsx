import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Check,
  ExternalLink,
  FolderKanban,
  Link2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Project, ProjectStatus } from '../../types/mindspace';
import { summariseProjectWithAI } from '../../services/aiService';
import { formatReadableDate, formatRelativeTime, getLocalDateKey } from '../../utils/date';
import { createId } from '../../utils/id';
import { BottomSheet } from '../ui/BottomSheet';
import { TaskEditorSheet } from '../tasks/TaskEditorSheet';

type WorkspaceTab = 'Overview' | 'Tasks' | 'Notes' | 'Ideas' | 'Resources' | 'Activity';

export const ProjectsScreen: React.FC = () => {
  const {
    db,
    navOptions,
    clearNavOptions,
    createProject,
    updateProject,
    deleteProject,
    createTask,
    updateTask,
    updateNote,
    updateIdea,
    addProjectLink,
    removeProjectLink,
    toggleTaskDone,
    askConfirm,
    navigateTo,
    showToast,
  } = useApp();

  const [statusFilter, setStatusFilter] = useState<'All' | ProjectStatus>('Active');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('Overview');

  // Create / Edit project sheet
  const [projectSheetOpen, setProjectSheetOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projStatus, setProjStatus] = useState<ProjectStatus>('Active');
  const [projStart, setProjStart] = useState(getLocalDateKey());
  const [projTarget, setProjTarget] = useState('');
  const [projTags, setProjTags] = useState('');

  // Milestones & Resources inputs
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newResourceLabel, setNewResourceLabel] = useState('');
  const [newResourceUrl, setNewResourceUrl] = useState('');

  // Link existing record picker
  const [linkTaskId, setLinkTaskId] = useState('');
  const [linkNoteId, setLinkNoteId] = useState('');
  const [linkIdeaId, setLinkIdeaId] = useState('');

  // Task Editor modal inside project
  const [taskModalOpen, setTaskModalOpen] = useState(false);

  // AI Project Summary
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiData, setAiData] = useState<{
    summary: string;
    momentumNote: string;
    suggestedNextActions: Array<{ title: string; priority: 'High' | 'Medium' | 'Low'; reason: string }>;
  } | null>(null);

  useEffect(() => {
    if (navOptions.projectId) {
      setSelectedProjectId(navOptions.projectId);
      setWorkspaceTab('Overview');
      clearNavOptions();
    }
  }, [clearNavOptions, navOptions.projectId]);

  const filteredProjects = useMemo(() => {
    return db.projects
      .filter((p) => {
        if (statusFilter === 'Archived') return p.archived || p.status === 'Archived';
        if (p.archived || p.status === 'Archived') return false;
        if (statusFilter === 'All') return true;
        return p.status === statusFilter;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [db.projects, statusFilter]);

  const selectedProject = useMemo(
    () => db.projects.find((p) => p.id === selectedProjectId) || null,
    [db.projects, selectedProjectId]
  );

  const openProjectModal = (proj: Project | null) => {
    setEditingProject(proj);
    if (proj) {
      setProjName(proj.name);
      setProjDesc(proj.description);
      setProjStatus(proj.status);
      setProjStart(proj.startDate || getLocalDateKey());
      setProjTarget(proj.targetDate || '');
      setProjTags(proj.tags.join(', '));
    } else {
      setProjName('');
      setProjDesc('');
      setProjStatus('Active');
      setProjStart(getLocalDateKey());
      setProjTarget('');
      setProjTags('');
    }
    setProjectSheetOpen(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    const payload = {
      name: projName.trim(),
      description: projDesc.trim(),
      status: projStatus,
      archived: projStatus === 'Archived',
      startDate: projStart || null,
      targetDate: projTarget || null,
      tags: projTags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    if (editingProject) {
      await updateProject(editingProject.id, payload);
    } else {
      const created = await createProject(payload);
      setSelectedProjectId(created.id);
    }
    setProjectSheetOpen(false);
  };

  // Render Project Workspace or Overview List inside shared container so projectSheetOpen works in both modes
  const renderWorkspace = (selectedProject: Project) => {
    const linkedTasks = db.tasks.filter((t) => !t.archived && t.projectId === selectedProject.id);
    const completedCount = linkedTasks.filter((t) => t.status === 'Done').length;
    const progressPct = linkedTasks.length > 0 ? Math.round((completedCount / linkedTasks.length) * 100) : 0;

    const linkedNotes = db.notes.filter((n) => !n.archived && n.projectId === selectedProject.id);
    const linkedIdeas = db.ideas.filter((i) => !i.archived && i.projectId === selectedProject.id);
    const resources = db.projectLinks.filter(
      (l) => l.projectId === selectedProject.id && l.targetType === 'resource'
    );

    const unlinkedTasks = db.tasks.filter((t) => !t.archived && t.projectId !== selectedProject.id);
    const unlinkedNotes = db.notes.filter((n) => !n.archived && n.projectId !== selectedProject.id);
    const unlinkedIdeas = db.ideas.filter((i) => !i.archived && i.projectId !== selectedProject.id);

    const projectActivity = db.activityLogs.filter(
      (a) =>
        a.entityId === selectedProject.id ||
        linkedTasks.some((t) => t.id === a.entityId) ||
        linkedNotes.some((n) => n.id === a.entityId) ||
        linkedIdeas.some((i) => i.id === a.entityId)
    );

    const runAIProjectSummary = async () => {
      setAiLoading(true);
      setAiError(null);
      try {
        const res = await summariseProjectWithAI(selectedProject, linkedTasks, linkedNotes, linkedIdeas);
        setAiData(res);
        await updateProject(selectedProject.id, {
          aiSummary: res.summary,
          lastReviewedAt: new Date().toISOString(),
        });
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Failed to generate project summary');
      } finally {
        setAiLoading(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedProjectId(null);
              setAiData(null);
            }}
            className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs font-medium inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> All Projects
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openProjectModal(selectedProject)}
              className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs font-medium"
            >
              Edit Project
            </button>
            <button
              type="button"
              onClick={async () => {
                await updateProject(selectedProject.id, {
                  archived: !selectedProject.archived,
                  status: selectedProject.archived ? 'Active' : 'Archived',
                });
                setSelectedProjectId(null);
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Archive className="w-3.5 h-3.5" />
              {selectedProject.archived ? 'Restore' : 'Archive'}
            </button>
          </div>
        </div>

        {/* Project Header Card */}
        <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#7C5CFC]">
                {selectedProject.status}
                {selectedProject.targetDate ? ` · Target ${formatReadableDate(selectedProject.targetDate)}` : ''}
              </p>
              <h2 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                {selectedProject.name}
              </h2>
              {selectedProject.description && (
                <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-1 max-w-2xl">
                  {selectedProject.description}
                </p>
              )}
            </div>
            <div className="text-right">
              <p className="font-mono-tabular text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                {progressPct}%
              </p>
              <p className="text-xs text-zinc-500">
                {completedCount} of {linkedTasks.length} tasks done
              </p>
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#7C5CFC] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </section>

        {/* 6 Workspace Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['Overview', 'Tasks', 'Notes', 'Ideas', 'Resources', 'Activity'] as WorkspaceTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setWorkspaceTab(tab)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                workspaceTab === tab
                  ? 'bg-[#7C5CFC] text-white'
                  : 'bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Tab 1: Overview (Milestones + AI Summary) */}
        {workspaceTab === 'Overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5 space-y-3">
              <h3 className="text-base font-semibold">Milestones</h3>
              <div className="space-y-2">
                {selectedProject.milestones.length === 0 ? (
                  <p className="text-xs text-zinc-500">No milestones yet.</p>
                ) : (
                  selectedProject.milestones.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const updated = selectedProject.milestones.map((x) =>
                            x.id === m.id ? { ...x, completed: !x.completed } : x
                          );
                          updateProject(selectedProject.id, { milestones: updated });
                        }}
                        className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            m.completed ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-zinc-400'
                          }`}
                        >
                          {m.completed && <Check className="w-3 h-3" />}
                        </span>
                        <span className={`text-sm truncate ${m.completed ? 'line-through text-zinc-400' : ''}`}>
                          {m.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = selectedProject.milestones.filter((x) => x.id !== m.id);
                          updateProject(selectedProject.id, { milestones: updated });
                        }}
                        aria-label="Delete milestone"
                        className="p-1 text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
              <div className="flex items-center gap-2 pt-2">
                <input
                  type="text"
                  value={newMilestoneTitle}
                  onChange={(e) => setNewMilestoneTitle(e.target.value)}
                  placeholder="Add milestone..."
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
                />
                <button
                  type="button"
                  disabled={!newMilestoneTitle.trim()}
                  onClick={() => {
                    const cleanTitle = newMilestoneTitle.trim();
                    const duplicate = selectedProject.milestones.some(
                      (m) => m.title.trim().toLowerCase() === cleanTitle.toLowerCase()
                    );
                    if (duplicate) {
                      showToast('A milestone with that title already exists', 'info');
                      return;
                    }
                    const next = [
                      ...selectedProject.milestones,
                      { id: createId('ms'), title: cleanTitle, targetDate: null, completed: false },
                    ];
                    updateProject(selectedProject.id, { milestones: next });
                    setNewMilestoneTitle('');
                  }}
                  className="min-h-[42px] px-3.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium disabled:opacity-40"
                >
                  Add
                </button>
              </div>
            </section>

            <section className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#7C5CFC]" /> AI Project Summary
                </h3>
                <button
                  type="button"
                  onClick={runAIProjectSummary}
                  disabled={aiLoading}
                  className="min-h-[38px] px-3 rounded-xl bg-[#F2EEFF] dark:bg-[#7C5CFC]/20 text-[#5B3CE0] dark:text-[#C4B5FD] text-xs font-medium inline-flex items-center gap-1.5"
                >
                  {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {aiData || selectedProject.aiSummary ? 'Refresh Summary' : 'Generate Summary'}
                </button>
              </div>

              {aiError && <p className="text-xs text-red-600">{aiError}</p>}

              {aiData ? (
                <div className="space-y-3 text-sm">
                  <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed">{aiData.summary}</p>
                  <p className="text-xs text-zinc-500">{aiData.momentumNote}</p>
                  {aiData.suggestedNextActions.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[#E6E3DC] dark:border-[#2A2D36]">
                      <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                        Suggested Next Actions
                      </p>
                      {aiData.suggestedNextActions.map((act, idx) => (
                        <div key={idx} className="flex items-start justify-between gap-2 text-xs">
                          <div>
                            <p className="font-medium text-zinc-900 dark:text-zinc-100">{act.title}</p>
                            <p className="text-zinc-500">{act.reason}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              createTask({
                                title: act.title,
                                priority: act.priority,
                                projectId: selectedProject.id,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[#7C5CFC] text-white font-medium shrink-0"
                          >
                            Add Task
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : selectedProject.aiSummary ? (
                <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {selectedProject.aiSummary}
                </p>
              ) : (
                <p className="text-xs text-zinc-500">
                  Generate an AI summary from this project’s linked tasks, notes, and ideas.
                </p>
              )}
            </section>
          </div>
        )}

        {/* Tab 2: Tasks */}
        {workspaceTab === 'Tasks' && (
          <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setTaskModalOpen(true)}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#7C5CFC] text-white text-xs font-medium inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> New Project Task
              </button>

              <div className="flex items-center gap-2">
                <select
                  value={linkTaskId}
                  onChange={(e) => setLinkTaskId(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs max-w-[200px]"
                >
                  <option value="">Link existing task...</option>
                  {unlinkedTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!linkTaskId}
                  onClick={async () => {
                    await updateTask(linkTaskId, { projectId: selectedProject.id });
                    setLinkTaskId('');
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium disabled:opacity-40"
                >
                  Link
                </button>
              </div>
            </div>

            {linkedTasks.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4">No tasks linked to this project yet.</p>
            ) : (
              <div className="divide-y divide-[#E6E3DC] dark:divide-[#2A2D36]">
                {linkedTasks.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => toggleTaskDone(t.id)}
                      className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                    >
                      <span
                        className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                          t.status === 'Done' ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-zinc-400'
                        }`}
                      >
                        {t.status === 'Done' && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <span className={`text-sm truncate ${t.status === 'Done' ? 'line-through text-zinc-400' : ''}`}>
                        {t.title}
                      </span>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigateTo('tasks', { taskId: t.id })}
                        className="text-xs text-[#7C5CFC] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateTask(t.id, { projectId: null }, true);
                          showToast('Task unlinked from project', 'info');
                        }}
                        className="text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                      >
                        Unlink
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab 3: Notes */}
        {workspaceTab === 'Notes' && (
          <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">Linked Notes ({linkedNotes.length})</p>
              <div className="flex items-center gap-2">
                <select
                  value={linkNoteId}
                  onChange={(e) => setLinkNoteId(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs max-w-[200px]"
                >
                  <option value="">Link existing note...</option>
                  {unlinkedNotes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!linkNoteId}
                  onClick={async () => {
                    await updateNote(linkNoteId, { projectId: selectedProject.id });
                    setLinkNoteId('');
                    showToast('Note linked to project', 'success');
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium disabled:opacity-40"
                >
                  Link
                </button>
              </div>
            </div>
            {linkedNotes.length === 0 ? (
              <p className="text-xs text-zinc-500">No notes linked yet.</p>
            ) : (
              <div className="space-y-2">
                {linkedNotes.map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] hover:border-[#7C5CFC] flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => navigateTo('notes-ideas', { noteId: n.id, notesIdeasTab: 'notes' })}
                      className="text-left flex-1 min-w-0"
                    >
                      <p className="text-sm font-medium truncate">{n.title}</p>
                      <p className="text-xs text-zinc-500 line-clamp-1 mt-0.5">{n.content}</p>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateNote(n.id, { projectId: null });
                        showToast('Note unlinked from project', 'info');
                      }}
                      className="text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 shrink-0"
                    >
                      Unlink
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab 4: Ideas */}
        {workspaceTab === 'Ideas' && (
          <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">Linked Ideas ({linkedIdeas.length})</p>
              <div className="flex items-center gap-2">
                <select
                  value={linkIdeaId}
                  onChange={(e) => setLinkIdeaId(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs max-w-[200px]"
                >
                  <option value="">Link existing idea...</option>
                  {unlinkedIdeas.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!linkIdeaId}
                  onClick={async () => {
                    await updateIdea(linkIdeaId, { projectId: selectedProject.id });
                    setLinkIdeaId('');
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium disabled:opacity-40"
                >
                  Link
                </button>
              </div>
            </div>
            {linkedIdeas.length === 0 ? (
              <p className="text-xs text-zinc-500">No ideas linked yet.</p>
            ) : (
              <div className="space-y-2">
                {linkedIdeas.map((i) => (
                  <div
                    key={i.id}
                    className="p-3 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] hover:border-[#7C5CFC] flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => navigateTo('notes-ideas', { ideaId: i.id, notesIdeasTab: 'ideas' })}
                      className="text-left flex-1 min-w-0"
                    >
                      <p className="text-sm font-medium truncate">{i.title}</p>
                      <p className="text-xs text-zinc-500 mt-0.5">{i.status}</p>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateIdea(i.id, { projectId: null });
                        showToast('Idea unlinked from project', 'info');
                      }}
                      className="text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 shrink-0"
                    >
                      Unlink
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab 5: Resources */}
        {workspaceTab === 'Resources' && (
          <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newResourceLabel}
                onChange={(e) => setNewResourceLabel(e.target.value)}
                placeholder="Resource label"
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
              />
              <input
                type="url"
                value={newResourceUrl}
                onChange={(e) => setNewResourceUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
              />
              <button
                type="button"
                disabled={!newResourceUrl.trim()}
                onClick={async () => {
                  const normalized = /^https?:\/\//i.test(newResourceUrl.trim())
                    ? newResourceUrl.trim()
                    : `https://${newResourceUrl.trim()}`;
                  const alreadyExists = resources.some((r) => r.targetId === normalized || r.url === normalized);
                  if (alreadyExists) {
                    showToast('This resource link is already attached', 'info');
                    return;
                  }
                  await addProjectLink({
                    projectId: selectedProject.id,
                    targetType: 'resource',
                    targetId: normalized,
                    label: newResourceLabel.trim() || normalized,
                    url: normalized,
                  });
                  setNewResourceLabel('');
                  setNewResourceUrl('');
                  showToast('Resource link added', 'success');
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#7C5CFC] text-white text-xs font-medium disabled:opacity-40"
              >
                Add Link
              </button>
            </div>
            {resources.length === 0 ? (
              <p className="text-xs text-zinc-500">No reference links saved yet.</p>
            ) : (
              <div className="divide-y divide-[#E6E3DC] dark:divide-[#2A2D36]">
                {resources.map((r) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 text-sm text-[#7C5CFC] hover:underline truncate"
                    >
                      <Link2 className="w-4 h-4 shrink-0" />
                      <span className="truncate">{r.label || r.url}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                    <button
                      type="button"
                      onClick={() => removeProjectLink(r.id)}
                      className="text-xs text-zinc-400 hover:text-red-500"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab 6: Activity */}
        {workspaceTab === 'Activity' && (
          <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4">
            {projectActivity.length === 0 ? (
              <p className="text-xs text-zinc-500">No logged activity for this project yet.</p>
            ) : (
              <div className="divide-y divide-[#E6E3DC] dark:divide-[#2A2D36]">
                {projectActivity.map((act) => (
                  <div key={act.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span>
                      <strong className="capitalize">{act.action}</strong> {act.entityType}: {act.entityTitle}
                    </span>
                    <span className="font-mono-tabular text-zinc-400">{formatRelativeTime(act.timestamp)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <TaskEditorSheet
          open={taskModalOpen}
          task={null}
          initialProjectId={selectedProject.id}
          onClose={() => setTaskModalOpen(false)}
        />
      </div>
    );
  };

  return (
    <>
      {selectedProject ? (
        renderWorkspace(selectedProject)
      ) : (
        <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(['Active', 'On Hold', 'Completed', 'Archived', 'All'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-[#7C5CFC] text-white'
                  : 'bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => openProjectModal(null)}
          className="min-h-[42px] px-4 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> New Project
        </button>
      </div>

      {filteredProjects.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-10 text-center space-y-2">
          <FolderKanban className="w-8 h-8 mx-auto text-zinc-400" />
          <p className="text-sm font-medium">No {statusFilter.toLowerCase()} projects</p>
          <p className="text-xs text-zinc-500">Create a project to group tasks, notes, ideas, and milestones.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProjects.map((project) => {
            const linked = db.tasks.filter((t) => !t.archived && t.projectId === project.id);
            const done = linked.filter((t) => t.status === 'Done').length;
            const pct = linked.length > 0 ? Math.round((done / linked.length) * 100) : 0;

            return (
              <button
                key={project.id}
                type="button"
                onClick={() => {
                  setSelectedProjectId(project.id);
                  setWorkspaceTab('Overview');
                }}
                className="text-left rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] hover:border-[#7C5CFC] p-5 space-y-3 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                  <span className="font-medium text-[#7C5CFC]">{project.status}</span>
                  {project.targetDate && <span>Target {formatReadableDate(project.targetDate)}</span>}
                </div>
                <div>
                  <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    {project.name}
                  </h3>
                  {project.description && (
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2 mt-1">
                      {project.description}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs font-mono-tabular text-zinc-500">
                    <span>{linked.length - done} pending tasks</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <div className="h-full rounded-full bg-[#7C5CFC]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
        </div>
      )}

      {/* Unified Create / Edit Project Sheet */}
      <BottomSheet
        open={projectSheetOpen}
        onClose={() => setProjectSheetOpen(false)}
        title={editingProject ? 'Edit Project' : 'New Project'}
        footer={
          <div className="flex items-center justify-between gap-2">
            {editingProject ? (
              <button
                type="button"
                onClick={() =>
                  askConfirm({
                    title: 'Delete project?',
                    message: `Delete "${editingProject.name}"? Linked tasks, notes, and ideas will be kept and unlinked.`,
                    confirmLabel: 'Delete',
                    destructive: true,
                    onConfirm: async () => {
                      await deleteProject(editingProject.id);
                      setProjectSheetOpen(false);
                      setSelectedProjectId(null);
                    },
                  })
                }
                className="min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            ) : (
              <div />
            )}
            <button
              type="submit"
              form="project-form-unified"
              className="min-h-[44px] px-5 rounded-xl bg-[#7C5CFC] text-white text-sm font-medium"
            >
              {editingProject ? 'Save Project' : 'Create Project'}
            </button>
          </div>
        }
      >
        <form id="project-form-unified" onSubmit={handleSaveProject} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-500 mb-1">Project Name</label>
            <input
              type="text"
              required
              value={projName}
              onChange={(e) => setProjName(e.target.value)}
              placeholder="e.g. Website Redesign"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-500 mb-1">Description</label>
            <textarea
              rows={3}
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
              placeholder="Outcome and scope..."
              className="w-full p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1">Status</label>
              <select
                value={projStatus}
                onChange={(e) => setProjStatus(e.target.value as ProjectStatus)}
                className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
              >
                <option value="Active">Active</option>
                <option value="On Hold">On Hold</option>
                <option value="Completed">Completed</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1">Start Date</label>
              <input
                type="date"
                value={projStart}
                onChange={(e) => setProjStart(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1">Target Date</label>
              <input
                type="date"
                value={projTarget}
                onChange={(e) => setProjTarget(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-500 mb-1">Tags</label>
            <input
              type="text"
              value={projTags}
              onChange={(e) => setProjTags(e.target.value)}
              placeholder="design, q4, personal"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
            />
          </div>
        </form>
      </BottomSheet>
    </>
  );
};
