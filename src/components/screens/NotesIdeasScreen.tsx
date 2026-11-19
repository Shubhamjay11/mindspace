import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRight,
  BookOpen,
  Check,
  CheckSquare,
  FileText,
  FolderKanban,
  Heading2,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Idea, IdeaStatus, Note } from '../../types/mindspace';
import { expandIdeaWithAI, runNoteAIAction } from '../../services/aiService';
import { formatRelativeTime, getLocalDateKey } from '../../utils/date';
import { BottomSheet } from '../ui/BottomSheet';

export const NotesIdeasScreen: React.FC = () => {
  const {
    db,
    navOptions,
    clearNavOptions,
    createNote,
    updateNote,
    deleteNote,
    createIdea,
    updateIdea,
    deleteIdea,
    createTask,
    createProject,
    askConfirm,
    navigateTo,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'notes' | 'ideas'>('notes');
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  // Notes state
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteTags, setNoteTags] = useState('');
  const [noteProjectId, setNoteProjectId] = useState('');
  const [noteCategoryFilter, setNoteCategoryFilter] = useState<
    'all' | 'journal' | 'learning' | 'projectinfo' | 'thought'
  >('all');
  const [noteMode, setNoteMode] = useState<'edit' | 'preview'>('edit');
  const [noteAILoading, setNoteAILoading] = useState(false);
  const [noteAIError, setNoteAIError] = useState<string | null>(null);
  const [noteAIResult, setNoteAIResult] = useState<{
    summary: string;
    keyPoints: string[];
    extractedTasks: Array<{ title: string; priority: 'High' | 'Medium' | 'Low' }>;
    relatedNotes: Array<{ id: string; title: string; reason: string }>;
  } | null>(null);
  const [addedTaskKeys, setAddedTaskKeys] = useState<Set<string>>(new Set());

  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const editorSectionRef = useRef<HTMLElement | null>(null);

  // Ideas state
  const [ideaSheetOpen, setIdeaSheetOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<Idea | null>(null);
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaDesc, setIdeaDesc] = useState('');
  const [ideaProblem, setIdeaProblem] = useState('');
  const [ideaSolution, setIdeaSolution] = useState('');
  const [ideaLinks, setIdeaLinks] = useState('');
  const [ideaTags, setIdeaTags] = useState('');
  const [ideaStatus, setIdeaStatus] = useState<IdeaStatus>('Captured');
  const [ideaProjectId, setIdeaProjectId] = useState('');
  const [ideaAILoading, setIdeaAILoading] = useState(false);
  const [ideaExpansionData, setIdeaExpansionData] = useState<{
    expandedAnalysis: string;
    refinedProblem: string;
    refinedSolution: string;
    validationQuestions: string[];
    suggestedTasks: string[];
  } | null>(null);

  useEffect(() => {
    if (navOptions.notesIdeasTab) {
      setActiveTab(navOptions.notesIdeasTab);
    }
    if (navOptions.noteId) {
      setActiveTab('notes');
      const found = db.notes.find((n) => n.id === navOptions.noteId);
      if (found) {
        if (found.archived) setShowArchived(true);
        loadNoteIntoEditor(found, false);
      }
      clearNavOptions();
    } else if (navOptions.ideaId) {
      setActiveTab('ideas');
      const found = db.ideas.find((i) => i.id === navOptions.ideaId);
      if (found) {
        if (found.archived || found.status === 'Archived') setShowArchived(true);
        openIdeaModal(found);
      }
      clearNavOptions();
    }
  }, [clearNavOptions, db.ideas, db.notes, navOptions]);

  const loadNoteIntoEditor = (note: Note, scrollOnMobile = true) => {
    setSelectedNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNoteTags(note.tags.join(', '));
    setNoteProjectId(note.projectId || '');
    setNoteAIResult(
      note.aiSummary
        ? {
            summary: note.aiSummary,
            keyPoints: note.aiKeyPoints || [],
            extractedTasks: [],
            relatedNotes: [],
          }
        : null
    );
    setNoteAIError(null);
    if (scrollOnMobile && typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.setTimeout(() => {
        editorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  const selectedNote = useMemo(
    () => db.notes.find((n) => n.id === selectedNoteId) || null,
    [db.notes, selectedNoteId]
  );

  useEffect(() => {
    if (selectedNoteId && !selectedNote) {
      setSelectedNoteId(null);
    }
  }, [selectedNoteId, selectedNote]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.notes
      .filter((n) => (showArchived ? n.archived : !n.archived))
      .filter((n) => {
        if (noteCategoryFilter === 'all') return true;
        if (noteCategoryFilter === 'journal') {
          return Boolean(n.isJournalEntry) || n.tags.some((t) => t.toLowerCase() === 'journal');
        }
        if (noteCategoryFilter === 'learning') {
          return n.tags.some((t) => t.toLowerCase() === 'learning');
        }
        if (noteCategoryFilter === 'projectinfo') {
          return n.tags.some((t) =>
            ['projectinfo', 'project-info', 'project info'].includes(t.toLowerCase())
          );
        }
        return n.tags.some((t) => t.toLowerCase() === 'thought');
      })
      .filter((n) =>
        !q
          ? true
          : n.title.toLowerCase().includes(q) ||
            n.content.toLowerCase().includes(q) ||
            n.tags.some((t) => t.toLowerCase().includes(q))
      )
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [db.notes, noteCategoryFilter, search, showArchived]);

  const filteredIdeas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.ideas
      .filter((i) => (showArchived ? i.status === 'Archived' || i.archived : i.status !== 'Archived' && !i.archived))
      .filter((i) =>
        !q
          ? true
          : i.title.toLowerCase().includes(q) ||
            i.description.toLowerCase().includes(q) ||
            i.problemStatement.toLowerCase().includes(q) ||
            i.tags.some((t) => t.toLowerCase().includes(q))
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [db.ideas, search, showArchived]);

  const handleSaveNote = async () => {
    const tags = noteTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (selectedNote) {
      await updateNote(selectedNote.id, {
        title: noteTitle.trim() || 'Untitled note',
        content: noteContent,
        tags,
        projectId: noteProjectId || null,
      });
      showToast('Note saved', 'success');
    } else {
      const created = await createNote({
        title: noteTitle.trim() || 'Untitled note',
        content: noteContent,
        tags,
        projectId: noteProjectId || null,
      });
      setSelectedNoteId(created.id);
    }
  };

  const handleCreateNewNote = async (isJournal = false) => {
    const today = getLocalDateKey();
    const created = await createNote({
      title: isJournal ? `Daily Journal · ${today}` : 'New Note',
      content: isJournal ? `# Daily Journal — ${today}\n\n## What is on my mind\n- ` : '# ',
      tags: isJournal ? ['journal'] : [],
      isJournalEntry: isJournal,
      journalDate: isJournal ? today : null,
    });
    loadNoteIntoEditor(created);
    setNoteMode('edit');
  };

  const insertFormatting = (snippet: string) => {
    const el = noteTextareaRef.current;
    if (!el) {
      setNoteContent((c) => `${c}\n${snippet}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = noteContent.slice(0, start) + snippet + noteContent.slice(end);
    setNoteContent(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    }, 0);
  };

  const toggleChecklistLine = async (lineIdx: number) => {
    const lines = noteContent.split('\n');
    const line = lines[lineIdx];
    if (line.includes('- [ ] ')) lines[lineIdx] = line.replace('- [ ] ', '- [x] ');
    else if (line.includes('- [x] ')) lines[lineIdx] = line.replace('- [x] ', '- [ ] ');
    const updated = lines.join('\n');
    setNoteContent(updated);
    if (selectedNote) {
      await updateNote(selectedNote.id, { content: updated });
    }
  };

  const handleNoteAI = async (action: 'summarise' | 'extract_actions' | 'key_points' | 'find_related') => {
    if (!selectedNote) return;
    setNoteAILoading(true);
    setNoteAIError(null);
    try {
      const res = await runNoteAIAction(
        action,
        { ...selectedNote, title: noteTitle, content: noteContent },
        db.notes.filter((n) => n.id !== selectedNote.id && !n.archived)
      );
      setNoteAIResult(res);
      // Preserve original note content; only save AI summary/key points metadata cleanly
      if (res.summary || res.keyPoints.length) {
        await updateNote(selectedNote.id, {
          aiSummary: res.summary || selectedNote.aiSummary,
          aiKeyPoints: res.keyPoints.length ? res.keyPoints : selectedNote.aiKeyPoints,
        });
      }
    } catch (err) {
      setNoteAIError(err instanceof Error ? err.message : 'AI action failed');
    } finally {
      setNoteAILoading(false);
    }
  };

  const openIdeaModal = (idea: Idea | null) => {
    setEditingIdea(idea);
    setIdeaExpansionData(null);
    if (idea) {
      setIdeaTitle(idea.title);
      setIdeaDesc(idea.description);
      setIdeaProblem(idea.problemStatement);
      setIdeaSolution(idea.proposedSolution);
      setIdeaLinks(idea.supportingLinks.join('\n'));
      setIdeaTags(idea.tags.join(', '));
      setIdeaStatus(idea.status);
      setIdeaProjectId(idea.projectId || '');
    } else {
      setIdeaTitle('');
      setIdeaDesc('');
      setIdeaProblem('');
      setIdeaSolution('');
      setIdeaLinks('');
      setIdeaTags('');
      setIdeaStatus('Captured');
      setIdeaProjectId('');
    }
    setIdeaSheetOpen(true);
  };

  const handleSaveIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaTitle.trim()) return;
    const payload: Partial<Idea> & { title: string } = {
      title: ideaTitle.trim(),
      description: ideaDesc.trim(),
      problemStatement: ideaProblem.trim(),
      proposedSolution: ideaSolution.trim(),
      supportingLinks: ideaLinks
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      tags: ideaTags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      status: ideaStatus,
      projectId: ideaProjectId || null,
    };
    if (editingIdea) {
      await updateIdea(editingIdea.id, payload);
    } else {
      await createIdea(payload);
    }
    setIdeaSheetOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Top Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36]">
          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'notes'
                ? 'bg-[#7C5CFC] text-white'
                : 'text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Notes ({db.notes.filter((n) => !n.archived).length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ideas')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'ideas'
                ? 'bg-[#7C5CFC] text-white'
                : 'text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Ideas ({db.ideas.filter((i) => !i.archived && i.status !== 'Archived').length})
          </button>
        </div>

        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={activeTab === 'notes' ? 'Search notes...' : 'Search ideas...'}
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className={`min-h-[42px] px-3 rounded-xl border text-xs ${
              showArchived
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-transparent'
                : 'bg-white dark:bg-[#1A1C21] border-[#E6E3DC] dark:border-[#2A2D36] text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {showArchived ? 'Archived' : 'Archive'}
          </button>
        </div>
      </div>

      {/* NOTES TAB */}
      {activeTab === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Note List */}
          <aside className="lg:col-span-4 space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCreateNewNote(false)}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> New Note
              </button>
              <button
                type="button"
                onClick={() => handleCreateNewNote(true)}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-xs font-medium inline-flex items-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#7C5CFC]" /> Journal
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36]">
              {[
                { id: 'all', label: 'All' },
                { id: 'journal', label: 'Journal' },
                { id: 'learning', label: 'Learning' },
                { id: 'projectinfo', label: 'Project Info' },
                { id: 'thought', label: 'Thoughts' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    setNoteCategoryFilter(
                      cat.id as 'all' | 'journal' | 'learning' | 'projectinfo' | 'thought'
                    )
                  }
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    noteCategoryFilter === cat.id
                      ? 'bg-[#7C5CFC] text-white'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {filteredNotes.length === 0 ? (
                <div className="rounded-2xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] p-6 text-center space-y-2">
                  <p className="text-xs text-zinc-500">
                    {noteCategoryFilter !== 'all'
                      ? 'No notes match this filter yet.'
                      : 'No notes found. Create one above.'}
                  </p>
                  {noteCategoryFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setNoteCategoryFilter('all')}
                      className="text-xs font-medium text-[#7C5CFC] hover:underline"
                    >
                      Show all notes
                    </button>
                  )}
                </div>
              ) : (
                filteredNotes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => loadNoteIntoEditor(n)}
                    className={`w-full text-left rounded-2xl border p-3.5 transition-colors ${
                      selectedNoteId === n.id
                        ? 'bg-[#F2EEFF]/60 dark:bg-[#7C5CFC]/15 border-[#7C5CFC]'
                        : 'bg-white dark:bg-[#1A1C21] border-[#E6E3DC] dark:border-[#2A2D36] hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {n.title}
                      </p>
                      {n.pinned && <Pin className="w-3.5 h-3.5 text-[#7C5CFC] shrink-0" />}
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-1">
                      {n.content.replace(/[#*`]/g, '') || 'Empty note'}
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-1.5 font-mono-tabular">
                      {formatRelativeTime(n.updatedAt)}
                      {n.tags.length ? ` · ${n.tags.join(', ')}` : ''}
                    </p>
                  </button>
                ))
              )}
            </div>
          </aside>

          {/* Note Editor & AI Panel */}
          <section ref={editorSectionRef} className="lg:col-span-8">
            {!selectedNote ? (
              <div className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-10 text-center space-y-2">
                <FileText className="w-8 h-8 mx-auto text-zinc-400" />
                <p className="text-sm font-medium">Select a note or create a new one</p>
                <p className="text-xs text-zinc-500">
                  Supports headings, bullets, numbered lists, interactive checklists, and AI actions.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5 space-y-4">
                {/* Editor Top Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36]">
                    <button
                      type="button"
                      onClick={() => setNoteMode('edit')}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium ${
                        noteMode === 'edit' ? 'bg-white dark:bg-[#1A1C21] shadow-sm' : 'text-zinc-500'
                      }`}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setNoteMode('preview')}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium ${
                        noteMode === 'preview' ? 'bg-white dark:bg-[#1A1C21] shadow-sm' : 'text-zinc-500'
                      }`}
                    >
                      Checklist & Read
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateNote(selectedNote.id, { pinned: !selectedNote.pinned })}
                      aria-label={selectedNote.pinned ? 'Unpin note' : 'Pin note'}
                      className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] ${
                        selectedNote.pinned ? 'text-[#7C5CFC] bg-[#F2EEFF] dark:bg-[#7C5CFC]/20' : 'text-zinc-500'
                      }`}
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateNote(selectedNote.id, { archived: !selectedNote.archived });
                        showToast(selectedNote.archived ? 'Note restored' : 'Note archived', 'info');
                        setSelectedNoteId(null);
                      }}
                      aria-label="Archive note"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] text-zinc-500"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        askConfirm({
                          title: 'Delete note?',
                          message: `Delete "${selectedNote.title}"?`,
                          confirmLabel: 'Delete',
                          destructive: true,
                          onConfirm: async () => {
                            await deleteNote(selectedNote.id);
                            setSelectedNoteId(null);
                          },
                        })
                      }
                      aria-label="Delete note"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveNote}
                      className="min-h-[40px] px-4 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white text-xs font-medium"
                    >
                      Save
                    </button>
                  </div>
                </div>

                {/* Title */}
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title"
                  className="w-full font-display text-xl font-semibold bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none"
                />

                {/* Metadata row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={noteTags}
                    onChange={(e) => setNoteTags(e.target.value)}
                    placeholder="Tags (comma separated)"
                    className="min-h-[40px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
                  />
                  <select
                    value={noteProjectId}
                    onChange={(e) => setNoteProjectId(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
                  >
                    <option value="">No linked project</option>
                    {db.projects
                      .filter((p) => !p.archived)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </div>

                {/* Formatting Toolbar */}
                {noteMode === 'edit' && (
                  <div className="flex flex-wrap items-center gap-1 py-1.5 px-2 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36]">
                    <button
                      type="button"
                      onClick={() => insertFormatting('\n## ')}
                      title="Heading"
                      className="min-h-[34px] px-2.5 rounded-lg text-xs hover:bg-zinc-200/70 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                    >
                      <Heading2 className="w-3.5 h-3.5" /> Heading
                    </button>
                    <button
                      type="button"
                      onClick={() => insertFormatting('\n- ')}
                      title="Bullet list"
                      className="min-h-[34px] px-2.5 rounded-lg text-xs hover:bg-zinc-200/70 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                    >
                      <List className="w-3.5 h-3.5" /> Bullet
                    </button>
                    <button
                      type="button"
                      onClick={() => insertFormatting('\n1. ')}
                      title="Numbered list"
                      className="min-h-[34px] px-2.5 rounded-lg text-xs hover:bg-zinc-200/70 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                    >
                      <ListOrdered className="w-3.5 h-3.5" /> Numbered
                    </button>
                    <button
                      type="button"
                      onClick={() => insertFormatting('\n- [ ] ')}
                      title="Checklist item"
                      className="min-h-[34px] px-2.5 rounded-lg text-xs hover:bg-zinc-200/70 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                    >
                      <CheckSquare className="w-3.5 h-3.5" /> Checklist
                    </button>
                    <button
                      type="button"
                      onClick={() => insertFormatting('[Link title](https://)')}
                      title="Insert link"
                      className="min-h-[34px] px-2.5 rounded-lg text-xs hover:bg-zinc-200/70 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                    >
                      <Link2 className="w-3.5 h-3.5" /> Link
                    </button>
                  </div>
                )}

                {/* Content Area */}
                {noteMode === 'edit' ? (
                  <textarea
                    ref={noteTextareaRef}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    rows={12}
                    placeholder="Write freely..."
                    className="w-full p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm leading-relaxed focus:outline-none focus:border-[#7C5CFC]"
                  />
                ) : (
                  <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] space-y-2 text-sm leading-relaxed">
                    {noteContent.split('\n').map((line, idx) => {
                      const renderInlineLinks = (text: string) => {
                        const parts = text.split(/(\[[^\]]+\]\(https?:\/\/[^)]+\))/g);
                        return parts.map((part, pIdx) => {
                          const match = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
                          if (match) {
                            return (
                              <a
                                key={pIdx}
                                href={match[2]}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#7C5CFC] underline break-all"
                              >
                                {match[1]}
                              </a>
                            );
                          }
                          return part;
                        });
                      };

                      if (line.startsWith('# ')) {
                        return (
                          <h3 key={idx} className="text-lg font-semibold pt-2">
                            {renderInlineLinks(line.slice(2))}
                          </h3>
                        );
                      }
                      if (line.startsWith('## ')) {
                        return (
                          <h4 key={idx} className="text-base font-semibold pt-1.5">
                            {renderInlineLinks(line.slice(3))}
                          </h4>
                        );
                      }
                      if (line.startsWith('- [ ] ') || line.startsWith('- [x] ')) {
                        const checked = line.startsWith('- [x] ');
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => toggleChecklistLine(idx)}
                            className="flex items-center gap-2.5 text-left py-1 w-full"
                          >
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                checked
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-zinc-400'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <span className={checked ? 'line-through text-zinc-400' : ''}>
                              {renderInlineLinks(line.slice(6))}
                            </span>
                          </button>
                        );
                      }
                      if (line.startsWith('- ')) {
                        return (
                          <p key={idx} className="pl-3">
                            • {renderInlineLinks(line.slice(2))}
                          </p>
                        );
                      }
                      const numMatch = line.match(/^(\d+\.)\s+(.*)$/);
                      if (numMatch) {
                        return (
                          <p key={idx} className="pl-3">
                            <span className="font-mono-tabular text-zinc-500 mr-1.5">{numMatch[1]}</span>
                            {renderInlineLinks(numMatch[2])}
                          </p>
                        );
                      }
                      return <p key={idx}>{line ? renderInlineLinks(line) : '\u00A0'}</p>;
                    })}
                  </div>
                )}

                {/* AI Note Actions */}
                <div className="pt-3 border-t border-[#E6E3DC] dark:border-[#2A2D36] space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-zinc-500 inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-[#7C5CFC]" /> AI Actions:
                    </span>
                    {[
                      { id: 'summarise', label: 'Summarise' },
                      { id: 'extract_actions', label: 'Extract action items' },
                      { id: 'key_points', label: 'Generate key points' },
                      { id: 'find_related', label: 'Find related notes' },
                    ].map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        disabled={noteAILoading}
                        onClick={() =>
                          handleNoteAI(
                            act.id as 'summarise' | 'extract_actions' | 'key_points' | 'find_related'
                          )
                        }
                        className="min-h-[36px] px-3 rounded-xl bg-[#F2EEFF] dark:bg-[#7C5CFC]/20 text-[#5B3CE0] dark:text-[#C4B5FD] text-xs font-medium hover:opacity-90 disabled:opacity-50"
                      >
                        {act.label}
                      </button>
                    ))}
                    {noteAILoading && <Loader2 className="w-4 h-4 text-[#7C5CFC] animate-spin" />}
                  </div>

                  {noteAIError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{noteAIError}</p>
                  )}

                  {noteAIResult && (
                    <div className="rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] p-3.5 space-y-3 text-xs">
                      {noteAIResult.summary && (
                        <div>
                          <p className="font-semibold text-zinc-800 dark:text-zinc-200 mb-1">
                            AI Summary (original note preserved)
                          </p>
                          <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">
                            {noteAIResult.summary}
                          </p>
                        </div>
                      )}

                      {noteAIResult.keyPoints?.length > 0 && (
                        <div>
                          <p className="font-semibold text-zinc-800 dark:text-zinc-200 mb-1">
                            Key Points
                          </p>
                          <ul className="list-disc list-inside space-y-1 text-zinc-600 dark:text-zinc-300">
                            {noteAIResult.keyPoints.map((kp, i) => (
                              <li key={i}>{kp}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {noteAIResult.extractedTasks?.length > 0 && (
                        <div>
                          <p className="font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5">
                            Extracted Action Items
                          </p>
                          <div className="space-y-1.5">
                            {noteAIResult.extractedTasks.map((et, i) => {
                              const taskKey = `note_${selectedNote.id}_${et.title.toLowerCase()}`;
                              const alreadyAdded =
                                addedTaskKeys.has(taskKey) ||
                                db.tasks.some((t) => !t.archived && t.title.toLowerCase() === et.title.trim().toLowerCase());
                              return (
                                <div key={i} className="flex items-center justify-between gap-2">
                                  <span className="text-zinc-700 dark:text-zinc-200">
                                    {et.title} · {et.priority}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={alreadyAdded}
                                    onClick={async () => {
                                      await createTask({
                                        title: et.title,
                                        priority: et.priority,
                                        projectId: noteProjectId || null,
                                      });
                                      setAddedTaskKeys((prev) => new Set(prev).add(taskKey));
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-[#7C5CFC] disabled:bg-emerald-600 disabled:opacity-90 text-white font-medium shrink-0"
                                  >
                                    {alreadyAdded ? 'Added' : 'Add Task'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {noteAIResult.relatedNotes?.length > 0 && (
                        <div>
                          <p className="font-semibold text-zinc-800 dark:text-zinc-200 mb-1">
                            Related Notes
                          </p>
                          <div className="space-y-1">
                            {noteAIResult.relatedNotes.map((rn) => (
                              <button
                                key={rn.id}
                                type="button"
                                onClick={() => {
                                  const target = db.notes.find((x) => x.id === rn.id);
                                  if (target) loadNoteIntoEditor(target);
                                }}
                                className="block text-left text-[#7C5CFC] hover:underline"
                              >
                                {rn.title} — {rn.reason}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* IDEAS TAB */}
      {activeTab === 'ideas' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-zinc-500">
              Capture raw sparks, develop problem/solution clarity, and promote ideas into tasks or projects.
            </p>
            <button
              type="button"
              onClick={() => openIdeaModal(null)}
              className="min-h-[42px] px-4 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> New Idea
            </button>
          </div>

          {filteredIdeas.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-10 text-center space-y-2">
              <Lightbulb className="w-8 h-8 mx-auto text-zinc-400" />
              <p className="text-sm font-medium">No ideas captured yet</p>
              <p className="text-xs text-zinc-500">Save your next spark here so it never gets lost.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredIdeas.map((idea) => {
                const proj = db.projects.find((p) => p.id === idea.projectId);
                return (
                  <article
                    key={idea.id}
                    className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                        <span className="font-medium text-[#7C5CFC]">{idea.status}</span>
                        <span>{proj ? proj.name : 'Unassigned'}</span>
                      </div>
                      <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                        {idea.title}
                      </h3>
                      {idea.description && (
                        <p className="text-sm text-zinc-600 dark:text-zinc-300 line-clamp-2">
                          {idea.description}
                        </p>
                      )}
                      {idea.problemStatement && (
                        <p className="text-xs text-zinc-500 line-clamp-2">
                          Problem: {idea.problemStatement}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#E6E3DC] dark:border-[#2A2D36] flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openIdeaModal(idea)}
                        className="min-h-[36px] px-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-medium"
                      >
                        Open & Expand
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const dupTask = db.tasks.find(
                              (t) => !t.archived && t.title.trim().toLowerCase() === idea.title.trim().toLowerCase()
                            );
                            if (dupTask) {
                              showToast('A task with this title already exists — opening it', 'info');
                              navigateTo('tasks', { taskId: dupTask.id });
                              return;
                            }
                            await createTask({
                              title: idea.title,
                              description: `${idea.description}\n${idea.proposedSolution}`.trim(),
                              projectId: idea.projectId,
                              tags: idea.tags,
                            });
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                        >
                          To Task <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const existingProj =
                              (idea.projectId && db.projects.find((p) => !p.archived && p.id === idea.projectId)) ||
                              db.projects.find((p) => !p.archived && p.name.trim().toLowerCase() === idea.title.trim().toLowerCase());
                            if (existingProj) {
                              if (idea.projectId !== existingProj.id) {
                                await updateIdea(idea.id, { projectId: existingProj.id, status: 'Building' });
                              }
                              navigateTo('projects', { projectId: existingProj.id });
                              return;
                            }
                            const projCreated = await createProject({
                              name: idea.title,
                              description: idea.description || idea.proposedSolution,
                              tags: idea.tags,
                            });
                            await updateIdea(idea.id, { projectId: projCreated.id, status: 'Building' });
                            navigateTo('projects', { projectId: projCreated.id });
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#7C5CFC] hover:bg-[#F2EEFF] dark:hover:bg-[#7C5CFC]/20 inline-flex items-center gap-1"
                        >
                          <FolderKanban className="w-3.5 h-3.5" /> {proj ? 'Open Project' : 'To Project'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Idea Editor & AI Expansion Sheet */}
      <BottomSheet
        open={ideaSheetOpen}
        onClose={() => setIdeaSheetOpen(false)}
        title={editingIdea ? 'Edit Idea' : 'Capture Idea'}
        maxWidthClass="md:max-w-2xl"
        footer={
          <div className="flex items-center justify-between gap-2">
            {editingIdea ? (
              <button
                type="button"
                onClick={() =>
                  askConfirm({
                    title: 'Delete idea?',
                    message: `Remove "${editingIdea.title}"?`,
                    confirmLabel: 'Delete',
                    destructive: true,
                    onConfirm: async () => {
                      await deleteIdea(editingIdea.id);
                      setIdeaSheetOpen(false);
                    },
                  })
                }
                className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-red-600"
              >
                Delete
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              {editingIdea && (
                <button
                  type="button"
                  disabled={ideaAILoading}
                  onClick={async () => {
                    setIdeaAILoading(true);
                    try {
                      const liveIdea: Idea = {
                        ...editingIdea,
                        title: ideaTitle.trim() || editingIdea.title,
                        description: ideaDesc.trim(),
                        problemStatement: ideaProblem.trim(),
                        proposedSolution: ideaSolution.trim(),
                      };
                      const expanded = await expandIdeaWithAI(liveIdea);
                      setIdeaExpansionData(expanded);
                      await updateIdea(editingIdea.id, { aiExpansion: expanded.expandedAnalysis });
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'AI expansion failed', 'error');
                    } finally {
                      setIdeaAILoading(false);
                    }
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#F2EEFF] dark:bg-[#7C5CFC]/20 text-[#5B3CE0] dark:text-[#C4B5FD] text-xs font-medium inline-flex items-center gap-1.5"
                >
                  {ideaAILoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  Ask AI to Expand
                </button>
              )}
              <button
                type="submit"
                form="idea-form"
                className="min-h-[44px] px-5 rounded-xl bg-[#7C5CFC] text-white text-sm font-medium"
              >
                Save Idea
              </button>
            </div>
          </div>
        }
      >
        <form id="idea-form" onSubmit={handleSaveIdea} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-500 mb-1">Idea Title</label>
            <input
              type="text"
              required
              value={ideaTitle}
              onChange={(e) => setIdeaTitle(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1">Status</label>
              <select
                value={ideaStatus}
                onChange={(e) => setIdeaStatus(e.target.value as IdeaStatus)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm"
              >
                <option value="Captured">Captured</option>
                <option value="Exploring">Exploring</option>
                <option value="Validated">Validated</option>
                <option value="Building">Building</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1">Linked Project</label>
              <select
                value={ideaProjectId}
                onChange={(e) => setIdeaProjectId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm"
              >
                <option value="">None</option>
                {db.projects
                  .filter((p) => !p.archived)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-500 mb-1">Description</label>
            <textarea
              rows={2}
              value={ideaDesc}
              onChange={(e) => setIdeaDesc(e.target.value)}
              className="w-full p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-500 mb-1">Problem Statement</label>
            <textarea
              rows={2}
              value={ideaProblem}
              onChange={(e) => setIdeaProblem(e.target.value)}
              className="w-full p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-500 mb-1">Proposed Solution</label>
            <textarea
              rows={2}
              value={ideaSolution}
              onChange={(e) => setIdeaSolution(e.target.value)}
              className="w-full p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1">Supporting Links (one per line)</label>
              <textarea
                rows={2}
                value={ideaLinks}
                onChange={(e) => setIdeaLinks(e.target.value)}
                className="w-full p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1">Tags</label>
              <input
                type="text"
                value={ideaTags}
                onChange={(e) => setIdeaTags(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs"
              />
            </div>
          </div>

          {ideaExpansionData ? (
            <div className="rounded-xl bg-[#F2EEFF]/50 dark:bg-[#7C5CFC]/10 border border-[#7C5CFC]/30 p-3.5 space-y-2.5 text-xs">
              <p className="font-semibold text-[#5B3CE0] dark:text-[#C4B5FD]">AI Expansion</p>
              <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed">
                {ideaExpansionData.expandedAnalysis}
              </p>
              {ideaExpansionData.validationQuestions.length > 0 && (
                <div>
                  <p className="font-medium text-zinc-700 dark:text-zinc-300">Questions to validate:</p>
                  <ul className="list-disc list-inside text-zinc-600 dark:text-zinc-400">
                    {ideaExpansionData.validationQuestions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
              {ideaExpansionData.suggestedTasks.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="font-medium text-zinc-700 dark:text-zinc-300">Suggested starter tasks:</p>
                  {ideaExpansionData.suggestedTasks.map((st, i) => {
                    const key = `idea_${editingIdea?.id || 'new'}_${st.toLowerCase()}`;
                    const added =
                      addedTaskKeys.has(key) ||
                      db.tasks.some((t) => !t.archived && t.title.toLowerCase() === st.trim().toLowerCase());
                    return (
                      <div key={i} className="flex items-center justify-between gap-2">
                        <span className="text-zinc-700 dark:text-zinc-200">{st}</span>
                        <button
                          type="button"
                          disabled={added}
                          onClick={async () => {
                            await createTask({ title: st, projectId: ideaProjectId || null });
                            setAddedTaskKeys((prev) => new Set(prev).add(key));
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#7C5CFC] disabled:bg-emerald-600 disabled:opacity-90 text-white font-medium shrink-0"
                        >
                          {added ? 'Added' : 'Add Task'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : editingIdea?.aiExpansion ? (
            <div className="rounded-xl bg-[#F2EEFF]/40 dark:bg-[#7C5CFC]/10 border border-[#7C5CFC]/25 p-3.5 space-y-1.5 text-xs">
              <p className="font-semibold text-[#5B3CE0] dark:text-[#C4B5FD]">Saved AI Expansion</p>
              <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed">{editingIdea.aiExpansion}</p>
            </div>
          ) : null}
        </form>
      </BottomSheet>
    </div>
  );
};
