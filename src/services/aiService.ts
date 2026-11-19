import {
  AICompanionProposedAction,
  AIOrganiseResponse,
  BrainDump,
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

export async function organiseBrainDumpWithAI(
  text: string,
  projects: Project[],
  tasks: Task[]
): Promise<AIOrganiseResponse> {
  const raw = await postAI<{
    summary: string;
    items: Array<{
      title: string;
      description: string;
      category: string;
      priority: string;
      dueDate: string;
      reminderTime?: string;
      needsDateClarification: boolean;
      clarificationQuestion: string;
      projectAssociationName: string;
      suggestedSubtasks: string[];
      tags: string[];
      duplicateWarning: string;
      confirmedFacts: string;
      inferredSuggestions: string;
    }>;
  }>('/api/ai/organise', {
    text,
    existingProjects: projects.filter((p) => !p.archived).map((p) => ({ id: p.id, name: p.name, status: p.status })),
    existingTasks: tasks.filter((t) => !t.archived).map((t) => ({ id: t.id, title: t.title, status: t.status, dueDate: t.dueDate })),
    currentDate: new Date().toString(),
  });

  const validCats: OrganiseCategory[] = ['Task', 'Reminder', 'Note', 'Idea', 'Learning', 'ProjectInfo', 'Thought'];
  const validPrio: TaskPriority[] = ['High', 'Medium', 'Low'];

  const items: OrganisedThoughtItem[] = (raw.items || []).map((item) => ({
    id: createId('org'),
    title: item.title || 'Untitled thought',
    description: item.description || '',
    category: validCats.includes(item.category as OrganiseCategory) ? (item.category as OrganiseCategory) : 'Thought',
    priority: validPrio.includes(item.priority as TaskPriority) ? (item.priority as TaskPriority) : 'Medium',
    dueDate: item.dueDate || '',
    reminderTime: item.reminderTime || '',
    needsDateClarification: Boolean(item.needsDateClarification),
    clarificationQuestion: item.clarificationQuestion || '',
    projectAssociationName: item.projectAssociationName || '',
    suggestedSubtasks: Array.isArray(item.suggestedSubtasks) ? item.suggestedSubtasks : [],
    tags: Array.isArray(item.tags) ? item.tags : [],
    duplicateWarning: item.duplicateWarning || '',
    confirmedFacts: item.confirmedFacts || '',
    inferredSuggestions: item.inferredSuggestions || '',
    reviewState: 'pending',
  }));

  return {
    summary: raw.summary || '',
    items,
  };
}

export async function sendCompanionMessage(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  db: MindSpaceDatabase
): Promise<{
  reply: string;
  referencedRecords: ReferencedRecord[];
  proposedActions: AICompanionProposedAction[];
}> {
  const context = {
    tasks: db.tasks.filter((t) => !t.archived).slice(0, 40).map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate,
      projectId: t.projectId,
      postponeCount: t.postponeCount,
    })),
    projects: db.projects.filter((p) => !p.archived).map((p) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      targetDate: p.targetDate,
      lastReviewedAt: p.lastReviewedAt,
    })),
    notes: db.notes.filter((n) => !n.archived).slice(0, 20).map((n) => ({
      id: n.id,
      title: n.title,
      tags: n.tags,
      snippet: n.content.slice(0, 280),
      projectId: n.projectId,
    })),
    ideas: db.ideas.filter((i) => !i.archived).slice(0, 20).map((i) => ({
      id: i.id,
      title: i.title,
      status: i.status,
      description: i.description,
      projectId: i.projectId,
    })),
    recentBrainDumps: db.brainDumps.filter((b) => !b.archived).slice(0, 10).map((b) => ({
      id: b.id,
      content: b.content.slice(0, 280),
      organised: b.organised,
      createdAt: b.createdAt,
    })),
    recentReviews: db.reviews.slice(0, 4).map((r) => ({
      id: r.id,
      type: r.type,
      dateKey: r.dateKey,
      aiSummary: r.aiSummary,
    })),
  };

  const raw = await postAI<{
    reply: string;
    referencedRecords: ReferencedRecord[];
    proposedActions: Array<Omit<AICompanionProposedAction, 'id' | 'status'>>;
  }>('/api/ai/chat', {
    message,
    history,
    context,
    currentDate: new Date().toString(),
  });

  return {
    reply: raw.reply || 'No response returned.',
    referencedRecords: raw.referencedRecords || [],
    proposedActions: (raw.proposedActions || []).map((a) => ({
      ...a,
      id: createId('actn'),
      status: 'pending',
    })),
  };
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

export async function generateReviewWithAI(
  type: 'daily' | 'weekly',
  snapshotData: unknown
): Promise<{
  summary: string;
  keyAccomplishments: string[];
  attentionAreas: string[];
  nextPeriodSuggestions: string[];
}> {
  return postAI('/api/ai/review', {
    type,
    data: snapshotData,
    currentDate: new Date().toString(),
  });
}

export async function semanticSearchWithAI(
  query: string,
  db: MindSpaceDatabase
): Promise<Array<{ id: string; recordType: string; reason: string }>> {
  const corpus = [
    ...db.tasks.map((t) => ({ id: t.id, recordType: 'task', title: t.title, text: `${t.description} ${t.tags.join(' ')}` })),
    ...db.notes.map((n) => ({ id: n.id, recordType: 'note', title: n.title, text: n.content.slice(0, 260) })),
    ...db.ideas.map((i) => ({ id: i.id, recordType: 'idea', title: i.title, text: `${i.description} ${i.problemStatement}` })),
    ...db.projects.map((p) => ({ id: p.id, recordType: 'project', title: p.name, text: p.description })),
    ...db.brainDumps.map((b: BrainDump) => ({ id: b.id, recordType: 'brainDump', title: b.content.slice(0, 60), text: b.content.slice(0, 260) })),
  ];

  const res = await postAI<{ matches: Array<{ id: string; recordType: string; reason: string }> }>(
    '/api/ai/semantic-search',
    { query, corpus }
  );
  return res.matches || [];
}
