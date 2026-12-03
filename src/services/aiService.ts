import {
  AIOrganiseResponse,
  Idea,
  MindSpaceDatabase,
  Note,
  OrganiseCategory,
  OrganisedThoughtItem,
  Project,
  ReferencedRecord,
  Task,
  TaskPriority,
} from '../types/mindspace';
import { createId } from '../utils/id';
import { apiHeaders } from './firebaseClient';
import { askRecords, fixAskAnswer } from '../utils/insights';

async function postAI<T>(endpoint: string, body: unknown): Promise<T> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: await apiHeaders(),
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `AI request failed (${res.status})`);
  }
  return data as T;
}

export async function checkAIHealth(): Promise<{ ok: boolean; geminiConfigured: boolean; model: string }> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Unable to reach server health endpoint');
  return res.json();
}

type RawSuggestion = Partial<Record<keyof OrganisedThoughtItem, unknown>>;

const VALID_CATS: OrganiseCategory[] = ['Task', 'Reminder', 'Note', 'Idea', 'Journal', 'Goal', 'Habit', 'Complete'];
const VALID_PRIO: TaskPriority[] = ['High', 'Medium', 'Low'];
const str = (v: unknown) => (typeof v === 'string' ? v : '');

function toSuggestion(item: RawSuggestion, db: MindSpaceDatabase): OrganisedThoughtItem {
  let category = VALID_CATS.includes(item.category as OrganiseCategory) ? (item.category as OrganiseCategory) : 'Note';
  const targetTaskId = str(item.targetTaskId);
  const habitId = str(item.habitId);
  // Never trust an id the model made up: fall back to a plain journal entry.
  if (category === 'Complete' && !db.tasks.some((t) => t.id === targetTaskId && t.status !== 'Done')) category = 'Journal';
  if (category === 'Habit' && !db.habits.some((h) => h.id === habitId)) category = 'Journal';
  return {
    id: createId('org'),
    title: str(item.title) || 'Untitled thought',
    description: str(item.description),
    category,
    priority: VALID_PRIO.includes(item.priority as TaskPriority) ? (item.priority as TaskPriority) : 'Medium',
    dueDate: str(item.dueDate),
    reminderTime: str(item.reminderTime),
    needsDateClarification: Boolean(item.needsDateClarification),
    clarificationQuestion: str(item.clarificationQuestion),
    projectAssociationName: str(item.projectAssociationName),
    suggestedSubtasks: Array.isArray(item.suggestedSubtasks) ? item.suggestedSubtasks.map(String) : [],
    tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
    duplicateWarning: str(item.duplicateWarning),
    confirmedFacts: str(item.confirmedFacts),
    inferredSuggestions: str(item.inferredSuggestions),
    targetTaskId: category === 'Complete' ? targetTaskId : '',
    habitId: category === 'Habit' ? habitId : '',
    mood: str(item.mood),
    reviewState: 'pending',
  };
}

function organiseContext(db: MindSpaceDatabase, capturedAt?: string) {
  return {
    existingProjects: db.projects.filter((p) => !p.archived).map((p) => ({ id: p.id, name: p.name, status: p.status })),
    existingTasks: db.tasks
      .filter((t) => !t.archived && t.status !== 'Done')
      .map((t) => ({ id: t.id, title: t.title, status: t.status, dueDate: t.dueDate })),
    existingHabits: db.habits.filter((h) => !h.archived).map((h) => ({ id: h.id, name: h.name })),
    existingGoals: db.goals.filter((g) => !g.archived).map((g) => ({ id: g.id, name: g.name })),
    currentDate: (capturedAt ? new Date(capturedAt) : new Date()).toString(),
  };
}

export async function organiseBrainDumpWithAI(text: string, db: MindSpaceDatabase, capturedAt?: string): Promise<AIOrganiseResponse> {
  const raw = await postAI<{ summary: string; items: RawSuggestion[] }>('/api/ai/organise', { text, ...organiseContext(db, capturedAt) });
  return { summary: raw.summary || '', items: (raw.items || []).map((i) => toSuggestion(i, db)) };
}

/** Ask the AI to redo one suggestion following the user's instruction ("make it due Friday"). */
export async function rewriteSuggestionWithAI(
  text: string,
  item: OrganisedThoughtItem,
  instruction: string,
  db: MindSpaceDatabase,
  capturedAt?: string
): Promise<OrganisedThoughtItem> {
  const { id: _id, reviewState: _rs, ...current } = item;
  const raw = await postAI<{ items: RawSuggestion[] }>('/api/ai/organise', {
    text,
    ...organiseContext(db, capturedAt),
    rewrite: { item: current, instruction },
  });
  const first = raw.items?.[0];
  if (!first) throw new Error('The AI did not return a rewrite. Try different words.');
  return { ...toSuggestion(first, db), id: item.id };
}

export interface AskAnswer {
  answer: string;
  sources: ReferencedRecord[];
}

export async function askMindSpace(
  question: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  db: MindSpaceDatabase
): Promise<AskAnswer> {
  const records = askRecords(db);
  const raw = await postAI<AskAnswer & { rangeStart?: string; rangeEnd?: string }>('/api/ai/ask', {
    question,
    history,
    records,
    currentDate: new Date().toString(),
  });
  return fixAskAnswer(
    raw.answer || 'No answer returned.',
    Array.isArray(raw.sources) ? raw.sources : [],
    records,
    raw.rangeStart,
    raw.rangeEnd
  );
}

export async function writeDayReportWithAI(facts: unknown, dateKey: string): Promise<{
  standing: string;
  wentWell: string[];
  toImprove: string[];
}> {
  return postAI('/api/ai/day-report', { facts, currentDate: `${dateKey} (local date of the report)` });
}

export async function writeDiaryWithAI(input: {
  dateKey: string;
  captures: { time: string; text: string }[];
  done: { time: string; title: string }[];
  entries: string[];
}): Promise<{ text: string; mood: string }> {
  return postAI('/api/ai/diary', input);
}

export async function runNoteAIAction(
  action: 'summarise' | 'extract_actions' | 'key_points' | 'find_related',
  note: Note,
  otherNotes: Note[]
): Promise<{
  summary: string;
  keyPoints: string[];
  extractedTasks: Array<{ title: string; priority: TaskPriority }>;
  relatedNotes: Array<{ id: string; title: string; reason: string }>;
}> {
  return postAI('/api/ai/note-action', { action, note, otherNotes });
}

export async function refineWorkLineWithAI(text: string, instruction = '', avoid = ''): Promise<{ text: string }> {
  return postAI('/api/ai/work-refine', { text, instruction, avoid });
}

export async function expandIdeaWithAI(idea: Idea): Promise<{
  expandedAnalysis: string;
  refinedProblem: string;
  refinedSolution: string;
  validationQuestions: string[];
  suggestedTasks: string[];
}> {
  return postAI('/api/ai/idea-expand', { idea });
}

export async function summariseProjectWithAI(
  project: Project,
  tasks: Task[],
  notes: Note[],
  ideas: Idea[]
): Promise<{
  summary: string;
  momentumNote: string;
  suggestedNextActions: Array<{ title: string; priority: TaskPriority; reason: string }>;
}> {
  return postAI('/api/ai/project-summary', { project, tasks, notes, ideas });
}
