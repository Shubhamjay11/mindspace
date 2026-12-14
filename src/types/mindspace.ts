export type ThemeMode = 'light' | 'dark';

export type ScreenId =
  | 'home'
  | 'goals'
  | 'habits'
  | 'brain-dump'
  | 'ai-organise'
  | 'tasks'
  | 'work'
  | 'journal'
  | 'notes-ideas'
  | 'projects'
  | 'ask'
  | 'settings';

export type TaskPriority = 'High' | 'Medium' | 'Low';
export type TaskStatus = 'To Do' | 'In Progress' | 'Done' | 'Someday' | 'Waiting For';
export type IdeaStatus = 'Captured' | 'Exploring' | 'Validated' | 'Building' | 'Archived';
export type ProjectStatus = 'Active' | 'On Hold' | 'Completed' | 'Archived';
export type RecordType =
  | 'brainDump'
  | 'task'
  | 'note'
  | 'idea'
  | 'project'
  | 'dailyReview'
  | 'weeklyReview'
  | 'aiConversation'
  | 'goal'
  | 'habit';

export interface BaseRecord {
  id: string;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
  archived: boolean;
}

export interface AttachmentItem {
  id: string;
  name: string;
  type: 'link' | 'file';
  url: string;
  sizeLabel?: string;
}

export interface BrainDump extends BaseRecord {
  content: string;
  urls: string[];
  attachments: AttachmentItem[];
  organised: boolean;
  sourceVoice?: boolean;
  // AI suggestions waiting for the user's approval; kept so they survive leaving the screen.
  suggestions?: OrganisedThoughtItem[];
  aiSummary?: string;
}

export interface Subtask extends BaseRecord {
  taskId: string;
  title: string;
  completed: boolean;
  order: number;
}

export interface Task extends BaseRecord {
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null; // YYYY-MM-DD
  reminderAt: string | null; // ISO or HH:mm
  projectId: string | null;
  tags: string[];
  estimatedMinutes: number | null;
  scheduledBlock?: string | null; // e.g., "09:00" for daily planner
  postponeCount: number;
  completedAt: string | null;
  sourceBrainDumpId: string | null;
  isFocusToday?: boolean;
}

export interface Note extends BaseRecord {
  title: string;
  content: string; // Rich markdown with headings, lists, checklists
  tags: string[];
  pinned: boolean;
  projectId: string | null;
  isJournalEntry?: boolean;
  journalDate?: string | null;
  aiSummary?: string;
  aiKeyPoints?: string[];
}

export interface Idea extends BaseRecord {
  title: string;
  description: string;
  problemStatement: string;
  proposedSolution: string;
  supportingLinks: string[];
  tags: string[];
  status: IdeaStatus;
  projectId: string | null;
  aiExpansion?: string;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  targetDate: string | null;
  completed: boolean;
}

export interface Project extends BaseRecord {
  name: string;
  description: string;
  status: ProjectStatus;
  startDate: string | null;
  targetDate: string | null;
  tags: string[];
  milestones: ProjectMilestone[];
  lastReviewedAt?: string | null;
  aiSummary?: string;
  goalId?: string | null;
}

export interface Goal extends BaseRecord {
  name: string;
  why: string;
  targetDate: string | null; // YYYY-MM-DD
  status: 'Active' | 'Done';
}

export interface Habit extends BaseRecord {
  name: string;
  timesPerWeek: number; // 7 = daily
  goalId: string | null;
  checkins: string[]; // YYYY-MM-DD, one per day ticked
}

// One line in the Work log: a to-do or a note, filed under the day it belongs to.
export interface WorkItem extends BaseRecord {
  text: string; // may contain #tags
  kind: 'task' | 'note';
  status: 'open' | 'done' | 'blocked'; // notes stay 'open'
  date: string; // YYYY-MM-DD
  doneAt: string | null; // ISO
  blockReason: string;
  carriedFrom: string | null; // YYYY-MM-DD it was first planned for
  subtasks?: WorkStep[]; // the task completes itself when every step is done
}

export interface WorkStep {
  id: string;
  text: string;
  done: boolean;
}

export type GoalStanding = 'on track' | 'behind' | 'no activity';

export interface GoalStatusLine {
  goalId: string;
  name: string;
  status: GoalStanding;
  reason: string;
}

export interface ProjectLink extends BaseRecord {
  projectId: string;
  targetType: 'task' | 'note' | 'idea' | 'resource';
  targetId: string;
  label?: string;
  url?: string;
}

export interface Review extends BaseRecord {
  type: 'daily' | 'weekly';
  dateKey: string; // YYYY-MM-DD or YYYY-Www
  reflection: string;
  aiSummary: string;
  keyAccomplishments: string[];
  attentionAreas: string[];
  nextSuggestions: string[];
  statsSnapshot: {
    completedCount: number;
    pendingCount: number;
    overdueCount: number;
    ideasCaptured: number;
  };
  // Day Report (type 'daily'): aiSummary = where you stand, keyAccomplishments = done well,
  // attentionAreas = to improve.
  goalStatuses?: GoalStatusLine[];
}

export interface ReferencedRecord {
  id: string;
  type: string;
  title: string;
}

export interface AICompanionProposedAction {
  id: string;
  actionType: 'create_task' | 'create_note' | 'create_idea' | 'update_task_due';
  title: string;
  description: string;
  priority?: TaskPriority;
  dueDate?: string;
  projectId?: string;
  targetTaskId?: string;
  rationale: string;
  status?: 'pending' | 'approved' | 'dismissed';
}

export interface AIMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  referencedRecords?: ReferencedRecord[];
  proposedActions?: AICompanionProposedAction[];
}

export interface AIConversation extends BaseRecord {
  title: string;
  messages: AIMessage[];
}

export interface Settings {
  id: string;
  userName: string;
  theme: ThemeMode;
  storageMode: 'demo' | 'cloud' | 'sheets' | 'google-oauth';
  appsScriptUrl: string;
  googleSpreadsheetId?: string;
  googleSpreadsheetName?: string;
  onboardingCompleted?: boolean;
  lastSyncedAt: string | null;
  dayReportTime?: string; // HH:mm, when the Day Report is written
  dashboardWidgets: {
    showQuickCapture: boolean;
    showTodaysFocus: boolean;
    showTaskOverview: boolean;
    showActiveProjects: boolean;
    showAIInsights: boolean;
    showRecentActivity: boolean;
  };
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  action: 'created' | 'updated' | 'completed' | 'deleted' | 'archived' | 'organised' | 'converted';
  entityType: RecordType | 'review';
  entityId: string;
  entityTitle: string;
  timestamp: string;
}

export type OrganiseCategory =
  | 'Task'
  | 'Reminder'
  | 'Note'
  | 'Idea'
  | 'Journal'
  | 'Goal'
  | 'Habit' // tick an existing habit
  | 'Complete'; // mark an existing task done

export interface OrganisedThoughtItem {
  id: string;
  title: string;
  description: string;
  category: OrganiseCategory;
  priority: TaskPriority;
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
  targetTaskId?: string; // Complete
  habitId?: string; // Habit
  mood?: string; // Journal
  reviewState: 'pending' | 'approved' | 'dismissed';
}

export interface AIOrganiseResponse {
  summary: string;
  items: OrganisedThoughtItem[];
}

export interface GlobalSearchResult {
  id: string;
  type: RecordType;
  title: string;
  snippet: string;
  date: string;
  projectId?: string | null;
  matchReason?: string;
}

export interface MindSpaceDatabase {
  brainDumps: BrainDump[];
  tasks: Task[];
  subtasks: Subtask[];
  notes: Note[];
  ideas: Idea[];
  projects: Project[];
  projectLinks: ProjectLink[];
  reviews: Review[];
  aiConversations: AIConversation[];
  settings: Settings;
  activityLogs: ActivityLog[];
  goals: Goal[];
  habits: Habit[];
  workItems: WorkItem[];
}
