import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  FolderKanban,
  Plus,
  Sparkles,
  Trash2,
  X,
  Brain,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Subtask, Task, TaskPriority, TaskStatus } from '../../types/mindspace';
import { BottomSheet } from '../ui/BottomSheet';
import { getLocalDateKey } from '../../utils/date';

interface TaskEditorSheetProps {
  open: boolean;
  task: Task | null; // null = create mode
  initialProjectId?: string | null;
  initialStatus?: TaskStatus;
  onClose: () => void;
}

export const TaskEditorSheet: React.FC<TaskEditorSheetProps> = ({
  open,
  task,
  initialProjectId = null,
  initialStatus = 'To Do',
  onClose,
}) => {
  const { db, createTask, updateTask, deleteTask, upsertSubtask, deleteSubtask, askConfirm, navigateTo } = useApp();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [status, setStatus] = useState<TaskStatus>('To Do');
  const [dueDate, setDueDate] = useState('');
  const [reminderAt, setReminderAt] = useState('');
  const [projectId, setProjectId] = useState<string>('');
  const [tagsInput, setTagsInput] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [isFocusToday, setIsFocusToday] = useState(false);
  const [newSubtask, setNewSubtask] = useState('');
  const [saving, setSaving] = useState(false);

  const taskSubtasks: Subtask[] = task
    ? db.subtasks.filter((s) => s.taskId === task.id).sort((a, b) => a.order - b.order)
    : [];

  useEffect(() => {
    if (!open) return;
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setPriority(task.priority);
      setStatus(task.status);
      setDueDate(task.dueDate || '');
      setReminderAt(task.reminderAt || '');
      setProjectId(task.projectId || '');
      setTagsInput(task.tags.join(', '));
      setEstimatedMinutes(task.estimatedMinutes ? String(task.estimatedMinutes) : '');
      setIsFocusToday(Boolean(task.isFocusToday));
    } else {
      setTitle('');
      setDescription('');
      setPriority('Medium');
      setStatus(initialStatus);
      setDueDate(initialStatus === 'Someday' ? '' : getLocalDateKey());
      setReminderAt('');
      setProjectId(initialProjectId || '');
      setTagsInput('');
      setEstimatedMinutes('');
      setIsFocusToday(false);
    }
    setNewSubtask('');
  }, [open, task, initialProjectId, initialStatus]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const mins = estimatedMinutes ? parseInt(estimatedMinutes, 10) : null;
      const wasPostponed =
        task && task.dueDate && dueDate && dueDate > task.dueDate ? task.postponeCount + 1 : task?.postponeCount ?? 0;

      const payload: Partial<Task> & { title: string } = {
        title: title.trim(),
        description: description.trim(),
        priority,
        status,
        dueDate: dueDate || null,
        reminderAt: reminderAt || null,
        projectId: projectId || null,
        tags,
        estimatedMinutes: mins && !Number.isNaN(mins) ? mins : null,
        isFocusToday,
        postponeCount: wasPostponed,
      };

      if (task) {
        await updateTask(task.id, payload);
      } else {
        await createTask(payload);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleAddSubtask = async () => {
    if (!task || !newSubtask.trim()) return;
    await upsertSubtask({ taskId: task.id, title: newSubtask.trim() });
    setNewSubtask('');
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={task ? 'Edit Task' : 'New Task'}
      subtitle={task ? `Created ${new Date(task.createdAt).toLocaleDateString()}` : 'Add to your task list'}
      footer={
        <div className="flex items-center justify-between gap-3">
          {task ? (
            <button
              type="button"
              onClick={() =>
                askConfirm({
                  title: 'Delete task?',
                  message: `Remove "${task.title}"? You can undo right after deleting.`,
                  confirmLabel: 'Delete',
                  destructive: true,
                  onConfirm: async () => {
                    await deleteTask(task.id);
                    onClose();
                  },
                })
              }
              className="min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="task-editor-form"
              disabled={!title.trim() || saving}
              className="min-h-[44px] px-5 rounded-xl text-sm font-medium bg-[#7C5CFC] hover:bg-[#6A48F5] disabled:opacity-50 text-white transition-colors"
            >
              {saving ? 'Saving...' : task ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </div>
      }
    >
      <form id="task-editor-form" onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs to be done?"
            required
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#7C5CFC]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
            Notes & details
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Context, links, or definition of done..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#7C5CFC] resize-y"
          />
        </div>

        {/* Priority & Status */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              Priority
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36]">
              {(['High', 'Medium', 'Low'] as TaskPriority[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
                    priority === p
                      ? p === 'High'
                        ? 'bg-orange-600 text-white'
                        : p === 'Medium'
                        ? 'bg-[#7C5CFC] text-white'
                        : 'bg-zinc-700 text-white dark:bg-zinc-200 dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="w-full min-h-[46px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#7C5CFC]"
            >
              <option value="To Do">To Do</option>
              <option value="In Progress">In Progress</option>
              <option value="Done">Done</option>
              <option value="Waiting For">Waiting For</option>
              <option value="Someday">Someday / Maybe</option>
            </select>
          </div>
        </div>

        {/* Due Date & Reminder */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              <Calendar className="w-3.5 h-3.5" /> Due Date
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#7C5CFC]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              <Clock className="w-3.5 h-3.5" /> Reminder Time
            </label>
            <input
              type="time"
              value={reminderAt}
              onChange={(e) => setReminderAt(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#7C5CFC]"
            />
          </div>
        </div>

        {/* Project & Estimated Duration */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              <FolderKanban className="w-3.5 h-3.5" /> Project
            </label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#7C5CFC]"
            >
              <option value="">No project</option>
              {db.projects
                .filter((p) => !p.archived)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              Estimated Duration (minutes)
            </label>
            <input
              type="number"
              min={5}
              step={5}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
              placeholder="e.g. 30"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#7C5CFC]"
            />
          </div>
        </div>

        {/* Tags & Focus Toggle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              Tags (comma separated)
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="focus, admin, design"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#7C5CFC]"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsFocusToday((v) => !v)}
            className={`min-h-[44px] px-3.5 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
              isFocusToday
                ? 'bg-[#F2EEFF] border-[#7C5CFC] text-[#5B3CE0] dark:bg-[#7C5CFC]/20 dark:border-[#8B6DFF] dark:text-[#C4B5FD]'
                : 'border-[#E6E3DC] dark:border-[#2A2D36] text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            {isFocusToday ? 'In Today’s Focus' : 'Pin to Today’s Focus'}
          </button>
        </div>

        {/* Subtasks (when editing an existing task) */}
        {task && (
          <div className="pt-2 border-t border-[#E6E3DC] dark:border-[#2A2D36]">
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
              Subtasks ({taskSubtasks.filter((s) => s.completed).length}/{taskSubtasks.length})
            </p>
            <div className="space-y-1.5 mb-2.5">
              {taskSubtasks.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36]"
                >
                  <button
                    type="button"
                    onClick={() => upsertSubtask({ ...sub, completed: !sub.completed })}
                    className="flex items-center gap-2.5 min-w-0 text-left flex-1 min-h-[36px]"
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                        sub.completed
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-zinc-400 dark:border-zinc-600'
                      }`}
                    >
                      {sub.completed && <Check className="w-3 h-3" />}
                    </span>
                    <span
                      className={`text-sm truncate ${
                        sub.completed ? 'line-through text-zinc-400' : 'text-zinc-800 dark:text-zinc-200'
                      }`}
                    >
                      {sub.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSubtask(sub.id)}
                    aria-label="Remove subtask"
                    className="p-1.5 text-zinc-400 hover:text-red-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubtask();
                  }
                }}
                placeholder="Add a subtask..."
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm"
              />
              <button
                type="button"
                onClick={handleAddSubtask}
                disabled={!newSubtask.trim()}
                className="min-h-[42px] px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-medium disabled:opacity-40"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Source Brain Dump Link */}
        {task?.sourceBrainDumpId && (
          <div className="pt-2 border-t border-[#E6E3DC] dark:border-[#2A2D36] flex items-center justify-between text-xs text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <Brain className="w-3.5 h-3.5 text-[#7C5CFC]" />
              Created from Brain Dump
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigateTo('brain-dump', { brainDumpId: task.sourceBrainDumpId! });
              }}
              className="text-[#7C5CFC] font-medium hover:underline"
            >
              View original entry
            </button>
          </div>
        )}
      </form>
    </BottomSheet>
  );
};
