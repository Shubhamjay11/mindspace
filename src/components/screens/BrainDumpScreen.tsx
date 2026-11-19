import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  CheckSquare,
  Edit3,
  Link2,
  Mic,
  MicOff,
  Paperclip,
  Save,
  Sparkles,
  Trash2,
  X,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AttachmentItem, BrainDump } from '../../types/mindspace';
import { useVoiceCapture } from '../../hooks/useVoiceCapture';
import {
  clearOfflineDraft,
  getOfflineDraft,
  saveOfflineDraft,
} from '../../services/dataService';
import { formatRelativeTime, getLocalDateKey } from '../../utils/date';
import { createId } from '../../utils/id';
import { BottomSheet } from '../ui/BottomSheet';

export const BrainDumpScreen: React.FC = () => {
  const {
    db,
    navOptions,
    clearNavOptions,
    saveBrainDump,
    updateBrainDump,
    deleteBrainDump,
    createTask,
    askConfirm,
    navigateTo,
    showToast,
  } = useApp();

  const [content, setContent] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [urls, setUrls] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [draftIndicator, setDraftIndicator] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  // View/Edit modal for historical entries
  const [activeDump, setActiveDump] = useState<BrainDump | null>(null);
  const [editContent, setEditContent] = useState('');
  const [isEditingModal, setIsEditingModal] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const voice = useVoiceCapture((chunk) => {
    setContent((prev) => (prev ? `${prev} ${chunk}` : chunk));
  });

  const draftRestoredRef = useRef(false);

  // Restore offline draft on mount
  useEffect(() => {
    const draft = getOfflineDraft();
    if (draft?.content) {
      setContent(draft.content);
      setDraftIndicator(`Draft restored from ${formatRelativeTime(draft.savedAt)}`);
    }
    draftRestoredRef.current = true;
  }, []);

  // Auto-save draft locally while typing so refresh never loses unsaved Brain Dumps
  useEffect(() => {
    if (!draftRestoredRef.current) return;
    if (!content.trim()) return;
    const timer = window.setTimeout(() => {
      saveOfflineDraft(content);
      setDraftIndicator('Draft saved automatically in browser');
    }, 500);
    return () => window.clearTimeout(timer);
  }, [content]);

  // Open specific dump when deep-linked from search or task
  useEffect(() => {
    if (navOptions.brainDumpId) {
      const target = db.brainDumps.find((b) => b.id === navOptions.brainDumpId);
      if (target) {
        if (target.archived) setShowArchived(true);
        setActiveDump(target);
        setEditContent(target.content);
        setIsEditingModal(false);
      }
      clearNavOptions();
    }
  }, [clearNavOptions, db.brainDumps, navOptions.brainDumpId]);

  // Auto-expanding textarea height
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(168, el.scrollHeight)}px`;
  }, [content]);

  const handleDiscardDraft = () => {
    clearOfflineDraft();
    setContent('');
    setUrls([]);
    setAttachments([]);
    setDraftIndicator(null);
    showToast('Draft cleared', 'info');
  };

  const handleAddUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    if (!urls.includes(normalized)) {
      setUrls((prev) => [...prev, normalized]);
    }
    setUrlInput('');
    setShowUrlBar(false);
  };

  const handleAttachFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    const next: AttachmentItem[] = Array.from(files).map((file) => ({
      id: createId('att'),
      name: file.name,
      type: 'file',
      url: '',
      sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
    }));
    setAttachments((prev) => [...prev, ...next]);
    e.target.value = '';
    showToast('Attachment metadata added to capture', 'info');
  };

  const handleSaveEntry = async (mode: 'draft' | 'organise' | 'task') => {
    const clean = content.trim();
    if (!clean) return;
    setSaving(true);
    try {
      const saved = await saveBrainDump({
        content: clean,
        urls,
        attachments,
        sourceVoice: voice.isListening,
        organised: mode === 'task',
      });
      if (mode === 'task') {
        const firstLine = clean.split('\n').find((l) => l.trim()) || clean;
        const extraBody = clean.length > firstLine.length ? clean : '';
        await createTask({
          title: firstLine.slice(0, 140),
          description: extraBody,
          dueDate: getLocalDateKey(),
          status: 'To Do',
          priority: 'Medium',
          sourceBrainDumpId: saved.id,
        });
      }
      clearOfflineDraft();
      setContent('');
      setUrls([]);
      setAttachments([]);
      setDraftIndicator(null);
      if (voice.isListening) voice.stop();

      if (mode === 'organise') {
        navigateTo('ai-organise', { aiOrganiseDumpId: saved.id });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConvertExistingDumpToTask = async (dump: BrainDump) => {
    const clean = dump.content.trim();
    if (!clean) return;
    const firstLine = clean.split('\n').find((l) => l.trim()) || clean;
    await createTask({
      title: firstLine.slice(0, 140),
      description: clean.length > firstLine.length ? clean : '',
      dueDate: getLocalDateKey(),
      status: 'To Do',
      priority: 'Medium',
      sourceBrainDumpId: dump.id,
    });
    if (!dump.organised) {
      await updateBrainDump(dump.id, { organised: true });
    }
  };

  const dumps = db.brainDumps
    .filter((d) => (showArchived ? d.archived : !d.archived))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Distraction-free capture canvas */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Empty your mind.
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Capture scattered thoughts, voice notes, or links. Then click <strong>Add as Task</strong> for one action, or <strong>Organise with AI</strong> to split multiple thoughts into Tasks, Notes &amp; Ideas.
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 md:p-5 space-y-4">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Drop tasks, half-formed ideas, reminders, links, or multiple scattered thoughts in one place..."
            className="w-full min-h-[168px] bg-transparent text-base leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none resize-none"
          />
          {voice.interimText && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 italic">Listening: {voice.interimText}</p>
          )}

          {/* Attached URLs & File References */}
          {(urls.length > 0 || attachments.length > 0) && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E6E3DC] dark:border-[#2A2D36]">
              {urls.map((u) => (
                <div
                  key={u}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300 bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] px-2.5 py-1 rounded-lg"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#7C5CFC]" />
                  <span className="max-w-[200px] truncate">{u}</span>
                  <button
                    type="button"
                    onClick={() => setUrls((prev) => prev.filter((x) => x !== u))}
                    aria-label="Remove URL"
                  >
                    <X className="w-3.5 h-3.5 text-zinc-400 hover:text-zinc-800" />
                  </button>
                </div>
              ))}
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300 bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] px-2.5 py-1 rounded-lg"
                >
                  <Paperclip className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{att.name}</span>
                  {att.sizeLabel && <span className="text-zinc-400">({att.sizeLabel})</span>}
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                    aria-label="Remove attachment"
                  >
                    <X className="w-3.5 h-3.5 text-zinc-400 hover:text-zinc-800" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {showUrlBar && (
            <div className="flex items-center gap-2 pt-2 border-t border-[#E6E3DC] dark:border-[#2A2D36]">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddUrl();
                  }
                }}
                placeholder="Paste a URL (e.g. https://example.com)"
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm"
              />
              <button
                type="button"
                onClick={handleAddUrl}
                className="min-h-[42px] px-4 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium"
              >
                Add Link
              </button>
            </div>
          )}

          {voice.error && <p className="text-xs text-orange-600 dark:text-orange-400">{voice.error}</p>}
          {(draftIndicator || content.trim()) && (
            <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
              <span>{draftIndicator || 'Draft auto-saves on this device'}</span>
              {content.trim() && (
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 underline whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {/* Capture Toolbar */}
          <div className="pt-3 border-t border-[#E6E3DC] dark:border-[#2A2D36] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={voice.toggle}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  voice.isListening
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {voice.isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{voice.isListening ? 'Listening...' : 'Voice'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowUrlBar((v) => !v)}
                className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors"
              >
                <Link2 className="w-4 h-4" />
                <span>URL</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors"
              >
                <Paperclip className="w-4 h-4" />
                <span>Attach</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleAttachFile}
                className="hidden"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => handleSaveEntry('draft')}
                disabled={!content.trim() || saving}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#121316] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs font-medium disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                Save Draft
              </button>
              <button
                type="button"
                onClick={() => handleSaveEntry('task')}
                disabled={!content.trim() || saving}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] hover:border-[#7C5CFC] text-zinc-800 dark:text-zinc-100 text-xs font-medium disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <CheckSquare className="w-3.5 h-3.5 text-[#7C5CFC]" />
                Add as Task
              </button>
              <button
                type="button"
                onClick={() => handleSaveEntry('organise')}
                disabled={!content.trim() || saving}
                className="min-h-[42px] px-4 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white text-xs font-medium disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Organise with AI
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Chronological History */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Captured Entries ({dumps.length})
          </h3>
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            {showArchived ? 'Show active' : 'Show archived'}
          </button>
        </div>

        {dumps.length === 0 ? (
          <div className="rounded-2xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] p-8 text-center">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {showArchived ? 'No archived entries' : 'No brain dumps captured yet'}
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Anything you save above appears here immediately in chronological order.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {dumps.map((dump) => (
              <article
                key={dump.id}
                className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                  <span className="font-mono-tabular">{formatRelativeTime(dump.createdAt)}</span>
                  <span className="inline-flex items-center gap-1">
                    {dump.organised ? (
                      <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Organised
                      </span>
                    ) : (
                      <span>Unorganised</span>
                    )}
                  </span>
                </div>

                <p className="text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed line-clamp-4">
                  {dump.content}
                </p>

                {dump.urls.length > 0 && (
                  <p className="text-xs text-[#7C5CFC] truncate">
                    {dump.urls.join(' · ')}
                  </p>
                )}

                <div className="pt-2 border-t border-[#E6E3DC] dark:border-[#2A2D36] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDump(dump);
                        setEditContent(dump.content);
                        setIsEditingModal(false);
                      }}
                      className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDump(dump);
                        setEditContent(dump.content);
                        setIsEditingModal(true);
                      }}
                      className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateBrainDump(dump.id, { archived: !dump.archived });
                        showToast(dump.archived ? 'Restored entry' : 'Archived entry', 'info');
                      }}
                      className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                    >
                      <Archive className="w-3.5 h-3.5" /> {dump.archived ? 'Restore' : 'Archive'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        askConfirm({
                          title: 'Delete Brain Dump?',
                          message: 'This original thought entry will be removed. You can undo right after.',
                          confirmLabel: 'Delete',
                          destructive: true,
                          onConfirm: () => deleteBrainDump(dump.id),
                        })
                      }
                      className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleConvertExistingDumpToTask(dump)}
                      className="min-h-[38px] px-3 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#121316] hover:border-[#7C5CFC] text-zinc-800 dark:text-zinc-100 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <CheckSquare className="w-3.5 h-3.5 text-[#7C5CFC]" />
                      To Task
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('ai-organise', { aiOrganiseDumpId: dump.id })}
                      className="min-h-[38px] px-3 rounded-xl bg-[#F2EEFF] dark:bg-[#7C5CFC]/20 text-[#5B3CE0] dark:text-[#C4B5FD] text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Organise with AI
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* View / Edit Brain Dump Sheet */}
      <BottomSheet
        open={Boolean(activeDump)}
        onClose={() => setActiveDump(null)}
        title={isEditingModal ? 'Edit Brain Dump' : 'Original Brain Dump'}
        subtitle={activeDump ? new Date(activeDump.createdAt).toLocaleString() : ''}
        footer={
          activeDump && (
            <div className="flex items-center justify-between gap-2">
              {isEditingModal ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIsEditingModal(false)}
                    className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-zinc-600 dark:text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!editContent.trim()}
                    onClick={async () => {
                      if (!editContent.trim()) return;
                      await updateBrainDump(activeDump.id, { content: editContent.trim() });
                      showToast('Brain dump updated', 'success');
                      setActiveDump(null);
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-[#7C5CFC] disabled:opacity-40 text-white text-sm font-medium"
                  >
                    Save Changes
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setIsEditingModal(true)}
                    className="min-h-[44px] px-4 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] text-sm font-medium"
                  >
                    Edit Text
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = activeDump.id;
                      setActiveDump(null);
                      navigateTo('ai-organise', { aiOrganiseDumpId: id });
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-[#7C5CFC] text-white text-sm font-medium inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="w-4 h-4" />
                    Organise with AI
                  </button>
                </>
              )}
            </div>
          )
        }
      >
        {activeDump &&
          (isEditingModal ? (
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              rows={8}
              className="w-full p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm leading-relaxed"
            />
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                {activeDump.content}
              </p>
              {activeDump.urls.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-zinc-500">Saved Links</p>
                  {activeDump.urls.map((u) => (
                    <a
                      key={u}
                      href={u}
                      target="_blank"
                      rel="noreferrer"
                      className="block text-xs text-[#7C5CFC] underline break-all"
                    >
                      {u}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
      </BottomSheet>
    </div>
  );
};
