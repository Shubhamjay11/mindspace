import {
  ActivityLog,
  AIConversation,
  BrainDump,
  GlobalSearchResult,
  Goal,
  Habit,
  WorkItem,
  Idea,
  MindSpaceDatabase,
  Note,
  Project,
  ProjectLink,
  Review,
  Settings,
  Subtask,
  Task,
} from '../types/mindspace';
import { addDaysToDateKey, getLocalDateKey, getWeekKey } from '../utils/date';
import { createId } from '../utils/id';
import { apiHeaders } from './firebaseClient';

const STORAGE_KEY = 'mindspace_db_v1';
const DRAFT_STORAGE_KEY = 'mindspace_offline_brain_dump_draft';

export function createSeedDatabase(): MindSpaceDatabase {
  const now = new Date();
  const isoNow = now.toISOString();
  const today = getLocalDateKey(now);
  const yesterday = addDaysToDateKey(today, -1);
  const twoDaysAgo = addDaysToDateKey(today, -2);
  const tomorrow = addDaysToDateKey(today, 1);
  const inThreeDays = addDaysToDateKey(today, 3);
  const inFiveDays = addDaysToDateKey(today, 5);

  const projStudioId = 'proj_studio_os';
  const projHealthId = 'proj_morning_ritual';
  const projWritingId = 'proj_field_notes';

  const dump1Id = 'dump_seed_1';
  const dump2Id = 'dump_seed_2';

  // Example completions spread over recent weeks so the project outlook has real readings.
  const doneAgo = (n: number, id: string, title: string, projectId: string) => ({
    id,
    title,
    description: '',
    priority: 'Medium' as const,
    status: 'Done' as const,
    dueDate: addDaysToDateKey(today, -n),
    reminderAt: null,
    projectId,
    tags: [],
    estimatedMinutes: null,
    scheduledBlock: null,
    postponeCount: 0,
    completedAt: new Date(now.getTime() - n * 86400000).toISOString(),
    sourceBrainDumpId: null,
    createdAt: new Date(now.getTime() - (n + 3) * 86400000).toISOString(),
    updatedAt: isoNow,
    archived: false,
  });
  const seedHistory = [
    doneAgo(1, 'task_h1', 'Ship settings sync banner', projStudioId),
    doneAgo(2, 'task_h2', 'Write release notes draft', projStudioId),
    doneAgo(2, 'task_h3', 'Fix offline draft restore', projStudioId),
    doneAgo(5, 'task_h4', 'Review onboarding copy', projStudioId),
    doneAgo(8, 'task_h5', 'Prototype capture flow', projStudioId),
    doneAgo(17, 'task_h6', 'Interview two early users', projStudioId),
    doneAgo(3, 'task_h7', 'Morning walk, 20 minutes', projHealthId),
    doneAgo(16, 'task_h8', 'Set up bedtime reminder', projHealthId),
    doneAgo(20, 'task_h9', 'Buy a water bottle', projHealthId),
    doneAgo(22, 'task_h10', 'Book a health check-up', projHealthId),
  ];

  const projects: Project[] = [
    {
      id: projStudioId,
      name: 'MindSpace Q4 Launch',
      description: 'Personal workflow refinement, mobile PWA polish, and documenting my weekly clarity system.',
      status: 'Active',
      startDate: addDaysToDateKey(today, -14),
      targetDate: addDaysToDateKey(today, 18),
      tags: ['product', 'system'],
      milestones: [
        { id: 'ms_1', title: 'Finalize mobile capture flow', targetDate: addDaysToDateKey(today, -3), completed: true },
        { id: 'ms_2', title: 'Complete weekly review ritual', targetDate: inThreeDays, completed: false },
        { id: 'ms_3', title: 'Archive stale Q3 backlog', targetDate: addDaysToDateKey(today, 10), completed: false },
      ],
      lastReviewedAt: addDaysToDateKey(today, -8), // deliberately >7 days ago for real AI insight detection
      createdAt: new Date(now.getTime() - 14 * 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: projHealthId,
      name: 'Deep Work & Energy',
      description: 'Protect 90-minute morning focus blocks and build a sustainable evening wind-down.',
      status: 'Active',
      startDate: addDaysToDateKey(today, -10),
      targetDate: addDaysToDateKey(today, 30),
      tags: ['focus', 'wellbeing'],
      milestones: [
        { id: 'ms_4', title: 'Audit morning screen habits', targetDate: today, completed: true },
        { id: 'ms_5', title: 'Two-week no-meeting mornings', targetDate: addDaysToDateKey(today, 14), completed: false },
      ],
      lastReviewedAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
      createdAt: new Date(now.getTime() - 10 * 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: projWritingId,
      name: 'Calm Productivity Essays',
      description: 'Short essays on reducing cognitive overhead and building reliable external memory.',
      status: 'On Hold',
      startDate: addDaysToDateKey(today, -30),
      targetDate: addDaysToDateKey(today, 45),
      tags: ['writing'],
      milestones: [
        { id: 'ms_6', title: 'Outline Essay #1: Capture First', targetDate: inFiveDays, completed: false },
      ],
      lastReviewedAt: new Date(now.getTime() - 12 * 86400000).toISOString(),
      createdAt: new Date(now.getTime() - 30 * 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
  ];

  const tasks: Task[] = [
    {
      id: 'task_1',
      title: 'Review Q4 roadmap priorities and trim scope',
      description: 'Pick the 3 highest-leverage outcomes for the next two weeks before starting new experiments.',
      priority: 'High',
      status: 'In Progress',
      dueDate: today,
      reminderAt: '10:00',
      projectId: projStudioId,
      tags: ['planning', 'focus'],
      estimatedMinutes: 30,
      scheduledBlock: '09:00',
      postponeCount: 0,
      completedAt: null,
      sourceBrainDumpId: dump1Id,
      isFocusToday: true,
      createdAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: 'task_2',
      title: 'Draft onboarding checklist for new contributors',
      description: 'Keep it under one page with clear links to design principles and setup commands.',
      priority: 'High',
      status: 'To Do',
      dueDate: today,
      reminderAt: '14:30',
      projectId: projStudioId,
      tags: ['docs'],
      estimatedMinutes: 45,
      scheduledBlock: '11:00',
      postponeCount: 1,
      completedAt: null,
      sourceBrainDumpId: null,
      isFocusToday: true,
      createdAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: 'task_3',
      title: 'Prepare 15-minute morning silence & coffee routine',
      description: 'Leave phone outside the study until the first deep work block begins.',
      priority: 'Medium',
      status: 'To Do',
      dueDate: today,
      reminderAt: null,
      projectId: projHealthId,
      tags: ['routine'],
      estimatedMinutes: 15,
      scheduledBlock: '08:00',
      postponeCount: 0,
      completedAt: null,
      sourceBrainDumpId: null,
      isFocusToday: true,
      createdAt: new Date(now.getTime() - 4 * 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: 'task_4',
      title: 'Send invoice and receipt summary to accountant',
      description: 'Export October PDF statements and attach receipt folder.',
      priority: 'High',
      status: 'To Do',
      dueDate: yesterday,
      reminderAt: null,
      projectId: null,
      tags: ['admin', 'finance'],
      estimatedMinutes: 20,
      scheduledBlock: null,
      postponeCount: 3,
      completedAt: null,
      sourceBrainDumpId: dump1Id,
      createdAt: new Date(now.getTime() - 5 * 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: 'task_5',
      title: 'Clean up old browser bookmarks and reading queue',
      description: 'Archive anything older than 60 days that no longer sparks curiosity.',
      priority: 'Low',
      status: 'To Do',
      dueDate: twoDaysAgo,
      reminderAt: null,
      projectId: null,
      tags: ['cleanup'],
      estimatedMinutes: 25,
      scheduledBlock: null,
      postponeCount: 4,
      completedAt: null,
      sourceBrainDumpId: null,
      createdAt: new Date(now.getTime() - 7 * 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: 'task_6',
      title: 'Schedule dental checkup for next month',
      description: 'Call clinic between 9am and 12pm.',
      priority: 'Low',
      status: 'To Do',
      dueDate: tomorrow,
      reminderAt: '09:30',
      projectId: null,
      tags: ['errands'],
      estimatedMinutes: 10,
      scheduledBlock: null,
      postponeCount: 0,
      completedAt: null,
      sourceBrainDumpId: dump2Id,
      createdAt: new Date(now.getTime() - 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: 'task_7',
      title: 'Test Google Apps Script sync with backup sheet',
      description: 'Verify duplicate ID prevention on repeated upsert calls.',
      priority: 'Medium',
      status: 'To Do',
      dueDate: inThreeDays,
      reminderAt: null,
      projectId: projStudioId,
      tags: ['testing'],
      estimatedMinutes: 35,
      scheduledBlock: null,
      postponeCount: 0,
      completedAt: null,
      sourceBrainDumpId: null,
      createdAt: new Date(now.getTime() - 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: 'task_8',
      title: 'Audit mobile touch targets on 360px viewport',
      description: 'Ensure all interactive controls meet 44px minimum height.',
      priority: 'Medium',
      status: 'Done',
      dueDate: today,
      reminderAt: null,
      projectId: projStudioId,
      tags: ['design', 'mobile'],
      estimatedMinutes: 30,
      scheduledBlock: null,
      postponeCount: 0,
      completedAt: new Date(now.getTime() - 3 * 3600000).toISOString(),
      sourceBrainDumpId: null,
      createdAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: 'task_9',
      title: 'Learn keyboard-first triage shortcuts',
      description: 'Explore quick command patterns for faster inbox clearing.',
      priority: 'Low',
      status: 'Someday',
      dueDate: null,
      reminderAt: null,
      projectId: null,
      tags: ['learning'],
      estimatedMinutes: 20,
      scheduledBlock: null,
      postponeCount: 0,
      completedAt: null,
      sourceBrainDumpId: null,
      createdAt: new Date(now.getTime() - 6 * 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: 'task_10',
      title: 'Waiting on Alex for domain transfer confirmation',
      description: 'Follow up if no email arrives by Friday.',
      priority: 'Medium',
      status: 'Waiting For',
      dueDate: inFiveDays,
      reminderAt: null,
      projectId: projStudioId,
      tags: ['waiting'],
      estimatedMinutes: 5,
      scheduledBlock: null,
      postponeCount: 0,
      completedAt: null,
      sourceBrainDumpId: null,
      createdAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
      updatedAt: isoNow,
      archived: false,
    },
  ];

  const subtasks: Subtask[] = [
    {
      id: 'sub_1',
      taskId: 'task_1',
      title: 'Review open tasks across all active projects',
      completed: true,
      order: 0,
      createdAt: isoNow,
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: 'sub_2',
      taskId: 'task_1',
      title: 'Move non-essential items to Someday',
      completed: false,
      order: 1,
      createdAt: isoNow,
      updatedAt: isoNow,
      archived: false,
    },
    {
      id: 'sub_3',
      taskId: 'task_2',
      title: 'Write environment setup steps',
      completed: false,
      order: 0,
      createdAt: isoNow,
      updatedAt: isoNow,
      archived: false,
    },
  ];

  const brainDumps: BrainDump[] = [
    {
      id: dump1Id,
      content: 'Need to review Q4 roadmap priorities today at 10am and trim anything low impact. Also remember to send the October invoice summary to the accountant — that is already overdue. Idea: what if weekly reviews automatically highlight tasks postponed more than 3 times?',
      urls: [],
      attachments: [],
      organised: true,
      createdAt: new Date(now.getTime() - 26 * 3600000).toISOString(),
      updatedAt: new Date(now.getTime() - 26 * 3600000).toISOString(),
      archived: false,
    },
    {
      id: dump2Id,
      content: 'Call the dentist tomorrow morning at 9:30am. Read that article on calm technology and ambient interfaces when I have 20 minutes. Note to self: keep daily focus limited to 3 tasks so evenings feel finished instead of endless.',
      urls: ['https://calmtech.com'],
      attachments: [],
      organised: false,
      createdAt: new Date(now.getTime() - 4 * 3600000).toISOString(),
      updatedAt: new Date(now.getTime() - 4 * 3600000).toISOString(),
      archived: false,
    },
  ];

  const notes: Note[] = [
    {
      id: 'note_1',
      title: 'Principles for Calm Personal Systems',
      content: `# Principles for Calm Personal Systems\n\nA second brain fails when maintenance costs more energy than thinking.\n\n## Core Guardrails\n- Capture first without forcing structure mid-thought\n- Review on a gentle rhythm (daily 3-minute check, weekly 15-minute reset)\n- Separate "Someday" aspirations from "Today" commitments\n\n## Checklist for Weekly Reset\n- [x] Clear brain dump inbox\n- [ ] Check postponed tasks\n- [ ] Pick 3 outcomes for Monday`,
      tags: ['system', 'philosophy'],
      pinned: true,
      projectId: projStudioId,
      createdAt: new Date(now.getTime() - 5 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 5 * 3600000).toISOString(),
      archived: false,
    },
    {
      id: 'note_2',
      title: 'Morning Focus Experiment Log',
      content: `# Morning Focus Experiment\n\nStarting work without checking messages for the first 90 minutes noticeably lowered context-switching anxiety.\n\n1. Leave phone charging in hallway\n2. Open only the active project workspace\n3. Capture stray thoughts in Brain Dump instead of opening new tabs`,
      tags: ['focus', 'journal'],
      pinned: false,
      projectId: projHealthId,
      isJournalEntry: true,
      journalDate: today,
      createdAt: new Date(now.getTime() - 2 * 3600000).toISOString(),
      updatedAt: new Date(now.getTime() - 2 * 3600000).toISOString(),
      archived: false,
    },
  ];

  const ideas: Idea[] = [
    {
      id: 'idea_1',
      title: 'Postponement Radar in Weekly Reviews',
      description: 'Surface tasks that have been rescheduled 3+ times and ask whether to break them down, delegate, or drop them.',
      problemStatement: 'Low-friction rescheduling hides chronic procrastination until tasks quietly rot for weeks.',
      proposedSolution: 'Track postponeCount per task and flag items >= 3 during Weekly Review with one-tap "Break down with AI" or "Move to Someday".',
      supportingLinks: [],
      tags: ['product', 'reviews'],
      status: 'Validated',
      projectId: projStudioId,
      createdAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 6 * 3600000).toISOString(),
      archived: false,
    },
    {
      id: 'idea_2',
      title: 'Audio Commute Brain Dump Mode',
      description: 'One-tap voice memo capture that stays open and transcribes continuous stream-of-consciousness thoughts.',
      problemStatement: 'Typing while walking or commuting is unsafe and loses nuance.',
      proposedSolution: 'Use Web Speech API live transcription with pause-tolerant buffering into Brain Dump.',
      supportingLinks: [],
      tags: ['voice', 'mobile'],
      status: 'Exploring',
      projectId: null,
      createdAt: new Date(now.getTime() - 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 86400000).toISOString(),
      archived: false,
    },
  ];

  const projectLinks: ProjectLink[] = [
    {
      id: 'plink_1',
      projectId: projStudioId,
      targetType: 'resource',
      targetId: 'res_1',
      label: 'Calm Technology Design Guide',
      url: 'https://calmtech.com',
      createdAt: isoNow,
      updatedAt: isoNow,
      archived: false,
    },
  ];

  const reviews: Review[] = [
    {
      id: 'rev_1',
      type: 'daily',
      dateKey: yesterday,
      reflection: 'Kept meetings light in the morning and made steady progress on mobile ergonomics.',
      aiSummary: 'Solid momentum on mobile UI polish while admin tasks slipped into overdue.',
      keyAccomplishments: ['Completed mobile touch target audit', 'Captured 2 clear thoughts in Brain Dump'],
      attentionAreas: ['October accountant invoice is overdue'],
      nextSuggestions: ['Send invoice first thing tomorrow before deep work'],
      statsSnapshot: {
        completedCount: 1,
        pendingCount: 7,
        overdueCount: 1,
        ideasCaptured: 1,
      },
      createdAt: new Date(now.getTime() - 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 86400000).toISOString(),
      archived: false,
    },
    {
      id: 'rev_2',
      type: 'weekly',
      dateKey: getWeekKey(new Date(now.getTime() - 7 * 86400000)),
      reflection: 'Need to keep scope tighter on MindSpace Q4 Launch.',
      aiSummary: 'Strong creative output across notes and ideas; focus on closing open Q4 tasks.',
      keyAccomplishments: ['Defined core calm productivity principles', 'Finalized mobile capture flow milestone'],
      attentionAreas: ['3 tasks postponed multiple times'],
      nextSuggestions: ['Limit Today Focus to 3 tasks per day'],
      statsSnapshot: {
        completedCount: 4,
        pendingCount: 8,
        overdueCount: 2,
        ideasCaptured: 2,
      },
      createdAt: new Date(now.getTime() - 7 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 7 * 86400000).toISOString(),
      archived: false,
    },
  ];

  const aiConversations: AIConversation[] = [
    {
      id: 'conv_seed_1',
      title: 'Weekly clarity check-in',
      messages: [
        {
          id: 'msg_1',
          conversationId: 'conv_seed_1',
          role: 'user',
          content: 'What deserves my attention first today?',
          createdAt: new Date(now.getTime() - 3 * 3600000).toISOString(),
        },
        {
          id: 'msg_2',
          conversationId: 'conv_seed_1',
          role: 'assistant',
          content: 'You have two overdue items, led by **Send invoice and receipt summary to accountant** (high priority, postponed 3 times). Clearing that in 20 minutes will free up your morning for **Review Q4 roadmap priorities and trim scope**.',
          createdAt: new Date(now.getTime() - 3 * 3600000 + 2000).toISOString(),
          referencedRecords: [
            { id: 'task_4', type: 'task', title: 'Send invoice and receipt summary to accountant' },
            { id: 'task_1', type: 'task', title: 'Review Q4 roadmap priorities and trim scope' },
          ],
        },
      ],
      createdAt: new Date(now.getTime() - 3 * 3600000).toISOString(),
      updatedAt: new Date(now.getTime() - 3 * 3600000).toISOString(),
      archived: false,
    },
  ];

  const settings: Settings = {
    id: 'settings_default',
    userName: 'Alex',
    theme: 'light',
    storageMode: 'demo',
    appsScriptUrl: '',
    googleSpreadsheetId: '',
    googleSpreadsheetName: '',
    onboardingCompleted: false,
    lastSyncedAt: null,
    dashboardWidgets: {
      showQuickCapture: true,
      showTodaysFocus: true,
      showTaskOverview: true,
      showActiveProjects: true,
      showAIInsights: true,
      showRecentActivity: true,
    },
    updatedAt: isoNow,
  };

  const activityLogs: ActivityLog[] = [
    {
      id: 'act_1',
      action: 'completed',
      entityType: 'task',
      entityId: 'task_8',
      entityTitle: 'Audit mobile touch targets on 360px viewport',
      timestamp: new Date(now.getTime() - 3 * 3600000).toISOString(),
    },
    {
      id: 'act_2',
      action: 'created',
      entityType: 'brainDump',
      entityId: dump2Id,
      entityTitle: 'Call the dentist tomorrow morning at 9:30am...',
      timestamp: new Date(now.getTime() - 4 * 3600000).toISOString(),
    },
    {
      id: 'act_3',
      action: 'updated',
      entityType: 'note',
      entityId: 'note_2',
      entityTitle: 'Morning Focus Experiment Log',
      timestamp: new Date(now.getTime() - 2 * 3600000).toISOString(),
    },
  ];

  // Example goal and habits so the Day Report has something to measure against.
  const goalLaunchId = 'goal_launch';
  const goalEnergyId = 'goal_energy';
  const goals: Goal[] = [
    { id: goalLaunchId, name: 'Launch MindSpace', why: 'Ship a calm tool I use every day.', targetDate: addDaysToDateKey(today, 30), status: 'Active', createdAt: isoNow, updatedAt: isoNow, archived: false },
    { id: goalEnergyId, name: 'More energy, less burnout', why: 'Feel rested on weekdays.', targetDate: null, status: 'Active', createdAt: isoNow, updatedAt: isoNow, archived: false },
  ];
  projects[0].goalId = goalLaunchId;
  projects[1].goalId = goalEnergyId;
  const daysAgo = (list: number[]) => list.map((n) => addDaysToDateKey(today, -n));
  const habits: Habit[] = [
    { id: 'habit_walk', name: 'Morning walk', timesPerWeek: 7, goalId: goalEnergyId, checkins: daysAgo([1, 2, 3, 5, 6, 8, 9]), createdAt: isoNow, updatedAt: isoNow, archived: false },
    { id: 'habit_gym', name: 'Gym', timesPerWeek: 3, goalId: goalEnergyId, checkins: daysAgo([2, 4, 9, 11]), createdAt: isoNow, updatedAt: isoNow, archived: false },
  ];

  // A few work lines so the Work tab isn't empty in the demo.
  const work = (id: string, date: string, text: string, status: WorkItem['status'], extra: Partial<WorkItem> = {}): WorkItem => ({
    id, date, text, kind: 'task', status, doneAt: status === 'done' ? isoNow : null, blockReason: '', carriedFrom: null,
    createdAt: isoNow, updatedAt: isoNow, archived: false, ...extra,
  });
  const workItems: WorkItem[] = [
    work('work_1', today, 'Standup and pick up the habits sync ticket #mindspace', 'done'),
    work('work_2', today, 'Fix habits sync dropping streaks #mindspace', 'open'),
    work('work_3', today, 'Review PR for the Day Report layout #mindspace', 'blocked', { blockReason: 'waiting on design' }),
    work('work_4', today, 'Client wants PDF export next sprint', 'open', { kind: 'note' }),
    work('work_5', addDaysToDateKey(today, -1), 'Fix Firestore rules test on CI #infra', 'done'),
    work('work_6', addDaysToDateKey(today, -1), 'Write onboarding doc for new joiner #team', 'open'),
  ];

  return {
    goals,
    habits,
    workItems,
    brainDumps,
    tasks: [...tasks, ...seedHistory],
    subtasks,
    notes,
    ideas,
    projects,
    projectLinks,
    reviews,
    aiConversations,
    settings,
    activityLogs,
  };
}

export function createEmptyDatabase(baseSettings?: Partial<Settings>): MindSpaceDatabase {
  const isoNow = new Date().toISOString();
  const defaultSettings: Settings = {
    id: 'settings_default',
    userName: '',
    theme: 'light',
    storageMode: 'demo',
    appsScriptUrl: '',
    googleSpreadsheetId: '',
    googleSpreadsheetName: '',
    onboardingCompleted: false,
    lastSyncedAt: null,
    dashboardWidgets: {
      showQuickCapture: true,
      showTodaysFocus: true,
      showTaskOverview: true,
      showActiveProjects: true,
      showAIInsights: true,
      showRecentActivity: true,
    },
    updatedAt: isoNow,
  };

  return {
    goals: [],
    habits: [],
    workItems: [],
    brainDumps: [],
    tasks: [],
    subtasks: [],
    notes: [],
    ideas: [],
    projects: [],
    projectLinks: [],
    reviews: [],
    aiConversations: [],
    settings: {
      ...defaultSettings,
      ...(baseSettings || {}),
      dashboardWidgets: {
        ...defaultSettings.dashboardWidgets,
        ...(baseSettings?.dashboardWidgets || {}),
      },
      updatedAt: isoNow,
    },
    activityLogs: [],
  };
}

export interface IDataService {
  loadDatabase(): Promise<MindSpaceDatabase>;
  getTasks(): Promise<Task[]>;
  createTask(input: Partial<Task> & { title: string }): Promise<Task>;
  updateTask(id: string, patch: Partial<Task>): Promise<Task>;
  deleteTask(id: string): Promise<void>;
  getSubtasks(taskId?: string): Promise<Subtask[]>;
  upsertSubtask(subtask: Partial<Subtask> & { taskId: string; title: string }): Promise<Subtask>;
  deleteSubtask(id: string): Promise<void>;
  getNotes(): Promise<Note[]>;
  createNote(input: Partial<Note> & { title: string }): Promise<Note>;
  updateNote(id: string, patch: Partial<Note>): Promise<Note>;
  deleteNote(id: string): Promise<void>;
  getIdeas(): Promise<Idea[]>;
  createIdea(input: Partial<Idea> & { title: string }): Promise<Idea>;
  updateIdea(id: string, patch: Partial<Idea>): Promise<Idea>;
  deleteIdea(id: string): Promise<void>;
  getProjects(): Promise<Project[]>;
  createProject(input: Partial<Project> & { name: string }): Promise<Project>;
  updateProject(id: string, patch: Partial<Project>): Promise<Project>;
  deleteProject(id: string): Promise<void>;
  getProjectLinks(projectId?: string): Promise<ProjectLink[]>;
  addProjectLink(link: Omit<ProjectLink, 'id' | 'createdAt' | 'updatedAt' | 'archived'>): Promise<ProjectLink>;
  removeProjectLink(id: string): Promise<void>;
  getBrainDumps(): Promise<BrainDump[]>;
  saveBrainDump(input: Partial<BrainDump> & { content: string }): Promise<BrainDump>;
  updateBrainDump(id: string, patch: Partial<BrainDump>): Promise<BrainDump>;
  deleteBrainDump(id: string): Promise<void>;
  getReviews(): Promise<Review[]>;
  saveReview(input: Partial<Review> & { type: 'daily' | 'weekly'; dateKey: string }): Promise<Review>;
  getConversations(): Promise<AIConversation[]>;
  saveConversation(conv: AIConversation): Promise<AIConversation>;
  deleteConversation(id: string): Promise<void>;
  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;
  globalSearch(query: string): Promise<GlobalSearchResult[]>;
  resetDemoData(): Promise<MindSpaceDatabase>;
  clearToEmptyWorkspace(settingsPatch?: Partial<Settings>): Promise<MindSpaceDatabase>;
}

// Workspaces saved before goals/habits/work existed get empty lists.
export function withDefaults(db: MindSpaceDatabase): MindSpaceDatabase {
  return { ...db, goals: db.goals || [], habits: db.habits || [], workItems: db.workItems || [] };
}

/**
 * Where records live in Cloud mode. When set, Firestore (with its offline cache) is the only copy of
 * the user's records; localStorage keeps just this device's settings.
 */
export interface RecordStore {
  read(localSettings: Settings): MindSpaceDatabase;
  write(db: MindSpaceDatabase): void;
}
let recordStore: RecordStore | null = null;
export function setRecordStore(store: RecordStore | null): void {
  recordStore = store;
}

function readLocalBlob(): MindSpaceDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return withDefaults(JSON.parse(raw) as MindSpaceDatabase);
    }
  } catch {
    // ignore storage parse failure and re-seed
  }
  const seeded = createSeedDatabase();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

function readLocalDB(): MindSpaceDatabase {
  const local = readLocalBlob();
  return recordStore ? recordStore.read(local.settings) : local;
}

function writeLocalDB(db: MindSpaceDatabase): void {
  if (recordStore) {
    const local = readLocalBlob();
    local.settings = db.settings;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(local));
    recordStore.write(db);
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

/** Records saved on this device outside Cloud mode (guest use, or before the cloud copy loaded). */
export function readDeviceRecords(): MindSpaceDatabase {
  return readLocalBlob();
}

/** Drop this device's own record copy once it has been moved into the cloud. Keeps settings. */
export function clearDeviceRecords(): void {
  const local = readLocalBlob();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(createEmptyDatabase(local.settings)));
}

export function replaceLocalDatabase(db: MindSpaceDatabase): void {
  writeLocalDB(withDefaults(db));
}

function appendActivity(
  db: MindSpaceDatabase,
  action: ActivityLog['action'],
  entityType: ActivityLog['entityType'],
  entityId: string,
  entityTitle: string
) {
  const entry: ActivityLog = {
    id: createId('act'),
    action,
    entityType,
    entityId,
    entityTitle: entityTitle.slice(0, 80),
    timestamp: new Date().toISOString(),
  };
  db.activityLogs = [entry, ...db.activityLogs].slice(0, 120);
}

export class LocalDemoDataService implements IDataService {
  async loadDatabase(): Promise<MindSpaceDatabase> {
    return readLocalDB();
  }

  async getTasks(): Promise<Task[]> {
    return readLocalDB().tasks;
  }

  async createTask(input: Partial<Task> & { title: string }): Promise<Task> {
    const db = readLocalDB();
    const now = new Date().toISOString();
    const task: Task = {
      id: input.id || createId('task'),
      title: input.title.trim(),
      description: input.description || '',
      priority: input.priority || 'Medium',
      status: input.status || 'To Do',
      dueDate: input.dueDate ?? null,
      reminderAt: input.reminderAt ?? null,
      projectId: input.projectId ?? null,
      tags: input.tags || [],
      estimatedMinutes: input.estimatedMinutes ?? null,
      scheduledBlock: input.scheduledBlock ?? null,
      postponeCount: input.postponeCount ?? 0,
      completedAt: input.status === 'Done' ? now : null,
      sourceBrainDumpId: input.sourceBrainDumpId ?? null,
      isFocusToday: input.isFocusToday ?? false,
      createdAt: input.createdAt || now,
      updatedAt: now,
      archived: input.archived ?? false,
    };
    const existingIdx = db.tasks.findIndex((t) => t.id === task.id);
    if (existingIdx !== -1) {
      db.tasks[existingIdx] = task;
    } else {
      db.tasks = [task, ...db.tasks];
      appendActivity(db, 'created', 'task', task.id, task.title);
    }
    writeLocalDB(db);
    return task;
  }

  async updateTask(id: string, patch: Partial<Task>): Promise<Task> {
    const db = readLocalDB();
    const idx = db.tasks.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('Task not found');
    const prev = db.tasks[idx];
    const now = new Date().toISOString();
    const nextStatus = patch.status ?? prev.status;
    const becameDone = prev.status !== 'Done' && nextStatus === 'Done';
    const updated: Task = {
      ...prev,
      ...patch,
      completedAt: nextStatus === 'Done' ? patch.completedAt || prev.completedAt || now : null,
      updatedAt: now,
    };
    db.tasks[idx] = updated;
    appendActivity(db, becameDone ? 'completed' : patch.archived ? 'archived' : 'updated', 'task', updated.id, updated.title);
    writeLocalDB(db);
    return updated;
  }

  async deleteTask(id: string): Promise<void> {
    const db = readLocalDB();
    const existing = db.tasks.find((t) => t.id === id);
    db.tasks = db.tasks.filter((t) => t.id !== id);
    db.subtasks = db.subtasks.filter((s) => s.taskId !== id);
    if (existing) appendActivity(db, 'deleted', 'task', id, existing.title);
    writeLocalDB(db);
  }

  async getSubtasks(taskId?: string): Promise<Subtask[]> {
    const all = readLocalDB().subtasks;
    return taskId ? all.filter((s) => s.taskId === taskId) : all;
  }

  async upsertSubtask(subtask: Partial<Subtask> & { taskId: string; title: string }): Promise<Subtask> {
    const db = readLocalDB();
    const now = new Date().toISOString();
    if (subtask.id) {
      const idx = db.subtasks.findIndex((s) => s.id === subtask.id);
      if (idx !== -1) {
        db.subtasks[idx] = { ...db.subtasks[idx], ...subtask, updatedAt: now };
        writeLocalDB(db);
        return db.subtasks[idx];
      }
    }
    const created: Subtask = {
      id: subtask.id || createId('sub'),
      taskId: subtask.taskId,
      title: subtask.title.trim(),
      completed: subtask.completed ?? false,
      order: subtask.order ?? db.subtasks.filter((s) => s.taskId === subtask.taskId).length,
      createdAt: now,
      updatedAt: now,
      archived: false,
    };
    db.subtasks.push(created);
    writeLocalDB(db);
    return created;
  }

  async deleteSubtask(id: string): Promise<void> {
    const db = readLocalDB();
    db.subtasks = db.subtasks.filter((s) => s.id !== id);
    writeLocalDB(db);
  }

  async getNotes(): Promise<Note[]> {
    return readLocalDB().notes;
  }

  async createNote(input: Partial<Note> & { title: string }): Promise<Note> {
    const db = readLocalDB();
    const now = new Date().toISOString();
    const note: Note = {
      id: input.id || createId('note'),
      title: input.title.trim() || 'Untitled note',
      content: input.content || '',
      tags: input.tags || [],
      pinned: input.pinned ?? false,
      projectId: input.projectId ?? null,
      isJournalEntry: input.isJournalEntry ?? false,
      journalDate: input.journalDate ?? null,
      aiSummary: input.aiSummary,
      aiKeyPoints: input.aiKeyPoints,
      createdAt: input.createdAt || now,
      updatedAt: now,
      archived: input.archived ?? false,
    };
    const existingIdx = db.notes.findIndex((n) => n.id === note.id);
    if (existingIdx !== -1) {
      db.notes[existingIdx] = note;
    } else {
      db.notes = [note, ...db.notes];
      appendActivity(db, 'created', 'note', note.id, note.title);
    }
    writeLocalDB(db);
    return note;
  }

  async updateNote(id: string, patch: Partial<Note>): Promise<Note> {
    const db = readLocalDB();
    const idx = db.notes.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error('Note not found');
    const updated: Note = {
      ...db.notes[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    db.notes[idx] = updated;
    appendActivity(db, patch.archived ? 'archived' : 'updated', 'note', updated.id, updated.title);
    writeLocalDB(db);
    return updated;
  }

  async deleteNote(id: string): Promise<void> {
    const db = readLocalDB();
    const existing = db.notes.find((n) => n.id === id);
    db.notes = db.notes.filter((n) => n.id !== id);
    if (existing) appendActivity(db, 'deleted', 'note', id, existing.title);
    writeLocalDB(db);
  }

  async getIdeas(): Promise<Idea[]> {
    return readLocalDB().ideas;
  }

  async createIdea(input: Partial<Idea> & { title: string }): Promise<Idea> {
    const db = readLocalDB();
    const now = new Date().toISOString();
    const idea: Idea = {
      id: input.id || createId('idea'),
      title: input.title.trim(),
      description: input.description || '',
      problemStatement: input.problemStatement || '',
      proposedSolution: input.proposedSolution || '',
      supportingLinks: input.supportingLinks || [],
      tags: input.tags || [],
      status: input.status || 'Captured',
      projectId: input.projectId ?? null,
      aiExpansion: input.aiExpansion,
      createdAt: input.createdAt || now,
      updatedAt: now,
      archived: input.archived ?? false,
    };
    const existingIdx = db.ideas.findIndex((i) => i.id === idea.id);
    if (existingIdx !== -1) {
      db.ideas[existingIdx] = idea;
    } else {
      db.ideas = [idea, ...db.ideas];
      appendActivity(db, 'created', 'idea', idea.id, idea.title);
    }
    writeLocalDB(db);
    return idea;
  }

  async updateIdea(id: string, patch: Partial<Idea>): Promise<Idea> {
    const db = readLocalDB();
    const idx = db.ideas.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error('Idea not found');
    const updated: Idea = { ...db.ideas[idx], ...patch, updatedAt: new Date().toISOString() };
    db.ideas[idx] = updated;
    appendActivity(db, 'updated', 'idea', updated.id, updated.title);
    writeLocalDB(db);
    return updated;
  }

  async deleteIdea(id: string): Promise<void> {
    const db = readLocalDB();
    const existing = db.ideas.find((i) => i.id === id);
    db.ideas = db.ideas.filter((i) => i.id !== id);
    if (existing) appendActivity(db, 'deleted', 'idea', id, existing.title);
    writeLocalDB(db);
  }

  async getProjects(): Promise<Project[]> {
    return readLocalDB().projects;
  }

  async createProject(input: Partial<Project> & { name: string }): Promise<Project> {
    const db = readLocalDB();
    const now = new Date().toISOString();
    const project: Project = {
      id: input.id || createId('proj'),
      name: input.name.trim(),
      description: input.description || '',
      status: input.status || 'Active',
      startDate: input.startDate ?? getLocalDateKey(),
      targetDate: input.targetDate ?? null,
      tags: input.tags || [],
      milestones: input.milestones || [],
      lastReviewedAt: now,
      aiSummary: input.aiSummary,
      createdAt: input.createdAt || now,
      updatedAt: now,
      archived: input.archived ?? false,
    };
    const existingIdx = db.projects.findIndex((p) => p.id === project.id);
    if (existingIdx !== -1) {
      db.projects[existingIdx] = project;
    } else {
      db.projects = [project, ...db.projects];
      appendActivity(db, 'created', 'project', project.id, project.name);
    }
    writeLocalDB(db);
    return project;
  }

  async updateProject(id: string, patch: Partial<Project>): Promise<Project> {
    const db = readLocalDB();
    const idx = db.projects.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Project not found');
    const updated: Project = { ...db.projects[idx], ...patch, updatedAt: new Date().toISOString() };
    db.projects[idx] = updated;
    appendActivity(db, patch.archived ? 'archived' : 'updated', 'project', updated.id, updated.name);
    writeLocalDB(db);
    return updated;
  }

  async deleteProject(id: string): Promise<void> {
    const db = readLocalDB();
    const existing = db.projects.find((p) => p.id === id);
    db.projects = db.projects.filter((p) => p.id !== id);
    db.projectLinks = db.projectLinks.filter((l) => l.projectId !== id);
    const now = new Date().toISOString();
    db.tasks = db.tasks.map((t) => (t.projectId === id ? { ...t, projectId: null, updatedAt: now } : t));
    db.notes = db.notes.map((n) => (n.projectId === id ? { ...n, projectId: null, updatedAt: now } : n));
    db.ideas = db.ideas.map((i) => (i.projectId === id ? { ...i, projectId: null, updatedAt: now } : i));
    if (existing) appendActivity(db, 'deleted', 'project', id, existing.name);
    writeLocalDB(db);
  }

  async getProjectLinks(projectId?: string): Promise<ProjectLink[]> {
    const links = readLocalDB().projectLinks;
    return projectId ? links.filter((l) => l.projectId === projectId) : links;
  }

  async addProjectLink(link: Omit<ProjectLink, 'id' | 'createdAt' | 'updatedAt' | 'archived'>): Promise<ProjectLink> {
    const db = readLocalDB();
    // Prevent duplicate relationships
    const duplicate = db.projectLinks.find(
      (l) => l.projectId === link.projectId && l.targetType === link.targetType && l.targetId === link.targetId
    );
    if (duplicate) return duplicate;
    const now = new Date().toISOString();
    const created: ProjectLink = {
      ...link,
      id: createId('plink'),
      createdAt: now,
      updatedAt: now,
      archived: false,
    };
    db.projectLinks.push(created);
    writeLocalDB(db);
    return created;
  }

  async removeProjectLink(id: string): Promise<void> {
    const db = readLocalDB();
    db.projectLinks = db.projectLinks.filter((l) => l.id !== id);
    writeLocalDB(db);
  }

  async getBrainDumps(): Promise<BrainDump[]> {
    return readLocalDB().brainDumps;
  }

  async saveBrainDump(input: Partial<BrainDump> & { content: string }): Promise<BrainDump> {
    const db = readLocalDB();
    const now = new Date().toISOString();
    const dump: BrainDump = {
      id: input.id || createId('dump'),
      content: input.content.trim(),
      urls: input.urls || [],
      attachments: input.attachments || [],
      organised: input.organised ?? false,
      sourceVoice: input.sourceVoice ?? false,
      ...(input.suggestions ? { suggestions: input.suggestions, aiSummary: input.aiSummary || '' } : {}),
      createdAt: input.createdAt || now,
      updatedAt: now,
      archived: input.archived ?? false,
    };
    const existingIdx = db.brainDumps.findIndex((b) => b.id === dump.id);
    if (existingIdx !== -1) {
      db.brainDumps[existingIdx] = dump;
    } else {
      db.brainDumps = [dump, ...db.brainDumps];
      appendActivity(db, 'created', 'brainDump', dump.id, dump.content);
    }
    writeLocalDB(db);
    return dump;
  }

  async updateBrainDump(id: string, patch: Partial<BrainDump>): Promise<BrainDump> {
    const db = readLocalDB();
    const idx = db.brainDumps.findIndex((b) => b.id === id);
    if (idx === -1) throw new Error('Brain dump not found');
    const before = db.brainDumps[idx];
    const updated: BrainDump = { ...before, ...patch, updatedAt: new Date().toISOString() };
    db.brainDumps[idx] = updated;
    // Suggestion edits aren't worth a timeline entry; finishing a review, archiving or rewording is.
    if (patch.organised && !before.organised) appendActivity(db, 'organised', 'brainDump', updated.id, updated.content);
    else if (patch.archived) appendActivity(db, 'archived', 'brainDump', updated.id, updated.content);
    else if (patch.content !== undefined) appendActivity(db, 'updated', 'brainDump', updated.id, updated.content);
    writeLocalDB(db);
    return updated;
  }

  async deleteBrainDump(id: string): Promise<void> {
    const db = readLocalDB();
    const existing = db.brainDumps.find((b) => b.id === id);
    db.brainDumps = db.brainDumps.filter((b) => b.id !== id);
    if (existing) appendActivity(db, 'deleted', 'brainDump', id, existing.content);
    writeLocalDB(db);
  }

  async getReviews(): Promise<Review[]> {
    return readLocalDB().reviews;
  }

  async saveReview(input: Partial<Review> & { type: 'daily' | 'weekly'; dateKey: string }): Promise<Review> {
    const db = readLocalDB();
    const now = new Date().toISOString();
    const existingIdx = db.reviews.findIndex((r) => r.type === input.type && r.dateKey === input.dateKey);
    const record: Review = {
      id: existingIdx !== -1 ? db.reviews[existingIdx].id : input.id || createId('rev'),
      type: input.type,
      dateKey: input.dateKey,
      reflection: input.reflection || '',
      aiSummary: input.aiSummary || '',
      keyAccomplishments: input.keyAccomplishments || [],
      attentionAreas: input.attentionAreas || [],
      nextSuggestions: input.nextSuggestions || [],
      ...(input.goalStatuses ? { goalStatuses: input.goalStatuses } : {}),
      statsSnapshot: input.statsSnapshot || {
        completedCount: 0,
        pendingCount: 0,
        overdueCount: 0,
        ideasCaptured: 0,
      },
      createdAt: existingIdx !== -1 ? db.reviews[existingIdx].createdAt : now,
      updatedAt: now,
      archived: false,
    };
    if (existingIdx !== -1) {
      db.reviews[existingIdx] = record;
    } else {
      db.reviews = [record, ...db.reviews];
    }
    appendActivity(db, 'created', input.type === 'daily' ? 'dailyReview' : 'weeklyReview', record.id, `${input.type === 'daily' ? 'Daily' : 'Weekly'} Review · ${input.dateKey}`);
    writeLocalDB(db);
    return record;
  }

  async getConversations(): Promise<AIConversation[]> {
    return readLocalDB().aiConversations;
  }

  async saveConversation(conv: AIConversation): Promise<AIConversation> {
    const db = readLocalDB();
    const idx = db.aiConversations.findIndex((c) => c.id === conv.id);
    const updated = { ...conv, updatedAt: new Date().toISOString() };
    if (idx !== -1) {
      db.aiConversations[idx] = updated;
    } else {
      db.aiConversations = [updated, ...db.aiConversations];
    }
    writeLocalDB(db);
    return updated;
  }

  async deleteConversation(id: string): Promise<void> {
    const db = readLocalDB();
    db.aiConversations = db.aiConversations.filter((c) => c.id !== id);
    writeLocalDB(db);
  }

  async saveGoalOrHabit<K extends 'goals' | 'habits'>(
    kind: K,
    input: Partial<MindSpaceDatabase[K][number]> & { name: string }
  ): Promise<MindSpaceDatabase[K][number]> {
    const db = readLocalDB();
    const list = db[kind] as Array<Goal | Habit>;
    const now = new Date().toISOString();
    const idx = input.id ? list.findIndex((r) => r.id === input.id) : -1;
    const defaults =
      kind === 'goals'
        ? { why: '', targetDate: null, status: 'Active' }
        : { timesPerWeek: 7, goalId: null, checkins: [] };
    const record = {
      ...defaults,
      ...(idx !== -1 ? list[idx] : { id: createId(kind === 'goals' ? 'goal' : 'habit'), createdAt: now, archived: false }),
      ...input,
      updatedAt: now,
    } as Goal & Habit;
    // A new habit tick reads as "completed" in the timeline; untick and edits as "updated".
    const ticked = kind === 'habits' && idx !== -1 && record.checkins.length > (list[idx] as Habit).checkins.length;
    if (idx !== -1) list[idx] = record;
    else list.unshift(record);
    appendActivity(db, ticked ? 'completed' : idx !== -1 ? 'updated' : 'created', kind === 'goals' ? 'goal' : 'habit', record.id, record.name);
    writeLocalDB(db);
    return record;
  }

  async deleteGoalOrHabit(kind: 'goals' | 'habits', id: string): Promise<void> {
    const db = readLocalDB();
    const existing = (db[kind] as Array<Goal | Habit>).find((r) => r.id === id);
    if (kind === 'goals') {
      db.goals = db.goals.filter((g) => g.id !== id);
      // Unlink rather than delete what pointed at it.
      db.projects = db.projects.map((p) => (p.goalId === id ? { ...p, goalId: null } : p));
      db.habits = db.habits.map((h) => (h.goalId === id ? { ...h, goalId: null } : h));
    } else {
      db.habits = db.habits.filter((h) => h.id !== id);
    }
    if (existing) appendActivity(db, 'deleted', kind === 'goals' ? 'goal' : 'habit', id, existing.name);
    writeLocalDB(db);
  }

  /** Create or update work lines in one write (one line, or a batch like "move all to today"). */
  async saveWorkItems(inputs: Array<Partial<WorkItem> & { text: string }>): Promise<WorkItem[]> {
    const db = readLocalDB();
    const now = new Date().toISOString();
    const saved = inputs.map((input) => {
      const idx = input.id ? db.workItems.findIndex((w) => w.id === input.id) : -1;
      const record: WorkItem = {
        kind: 'task',
        status: 'open',
        date: getLocalDateKey(),
        doneAt: null,
        blockReason: '',
        carriedFrom: null,
        subtasks: [],
        ...(idx !== -1 ? db.workItems[idx] : { id: createId('work'), createdAt: now, archived: false }),
        ...input,
        updatedAt: now,
      } as WorkItem;
      if (idx !== -1) db.workItems[idx] = record;
      else db.workItems.push(record);
      return record;
    });
    writeLocalDB(db);
    return saved;
  }

  async deleteWorkItem(id: string): Promise<void> {
    const db = readLocalDB();
    db.workItems = db.workItems.filter((w) => w.id !== id);
    writeLocalDB(db);
  }

  async getSettings(): Promise<Settings> {
    return readLocalDB().settings;
  }

  async updateSettings(patch: Partial<Settings>): Promise<Settings> {
    const db = readLocalDB();
    db.settings = {
      ...db.settings,
      ...patch,
      dashboardWidgets: {
        ...db.settings.dashboardWidgets,
        ...(patch.dashboardWidgets || {}),
      },
      updatedAt: new Date().toISOString(),
    };
    writeLocalDB(db);
    return db.settings;
  }

  async globalSearch(query: string): Promise<GlobalSearchResult[]> {
    const db = readLocalDB();
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const results: GlobalSearchResult[] = [];

    db.brainDumps.forEach((b) => {
      if (b.content.toLowerCase().includes(q) || b.urls.some((u) => u.toLowerCase().includes(q))) {
        results.push({
          id: b.id,
          type: 'brainDump',
          title: b.content.split('\n')[0].slice(0, 70) || 'Brain Dump',
          snippet: b.content.slice(0, 140),
          date: b.createdAt,
        });
      }
    });

    db.tasks.forEach((t) => {
      if (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
      ) {
        results.push({
          id: t.id,
          type: 'task',
          title: t.title,
          snippet: t.description || `${t.status} · ${t.priority} priority`,
          date: t.dueDate || t.createdAt,
          projectId: t.projectId,
        });
      }
    });

    db.notes.forEach((n) => {
      if (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((tag) => tag.toLowerCase().includes(q))
      ) {
        results.push({
          id: n.id,
          type: 'note',
          title: n.title,
          snippet: n.content.replace(/[#*`]/g, '').slice(0, 140),
          date: n.updatedAt,
          projectId: n.projectId,
        });
      }
    });

    db.ideas.forEach((i) => {
      if (
        i.title.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.problemStatement.toLowerCase().includes(q) ||
        i.proposedSolution.toLowerCase().includes(q) ||
        i.tags.some((tag) => tag.toLowerCase().includes(q))
      ) {
        results.push({
          id: i.id,
          type: 'idea',
          title: i.title,
          snippet: i.description || i.problemStatement.slice(0, 140),
          date: i.updatedAt,
          projectId: i.projectId,
        });
      }
    });

    db.projects.forEach((p) => {
      if (p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.tags.some((t) => t.toLowerCase().includes(q))) {
        results.push({
          id: p.id,
          type: 'project',
          title: p.name,
          snippet: p.description || p.status,
          date: p.updatedAt,
          projectId: p.id,
        });
      }
    });

    db.reviews.forEach((r) => {
      if (
        r.dateKey.toLowerCase().includes(q) ||
        r.reflection.toLowerCase().includes(q) ||
        r.aiSummary.toLowerCase().includes(q)
      ) {
        results.push({
          id: r.id,
          type: r.type === 'daily' ? 'dailyReview' : 'weeklyReview',
          title: `${r.type === 'daily' ? 'Daily' : 'Weekly'} Review · ${r.dateKey}`,
          snippet: r.reflection || r.aiSummary,
          date: r.updatedAt,
        });
      }
    });

    db.aiConversations.forEach((c) => {
      if (
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
      ) {
        results.push({
          id: c.id,
          type: 'aiConversation',
          title: c.title,
          snippet: c.messages[c.messages.length - 1]?.content.slice(0, 140) || '',
          date: c.updatedAt,
        });
      }
    });

    return results;
  }

  async resetDemoData(): Promise<MindSpaceDatabase> {
    const seeded = createSeedDatabase();
    writeLocalDB(seeded);
    return seeded;
  }

  async clearToEmptyWorkspace(settingsPatch?: Partial<Settings>): Promise<MindSpaceDatabase> {
    const current = readLocalDB();
    const empty = createEmptyDatabase({
      ...current.settings,
      ...(settingsPatch || {}),
    });
    writeLocalDB(empty);
    return empty;
  }
}

export class SheetsSyncError<T = unknown> extends Error {
  localResult: T;
  constructor(message: string, localResult: T) {
    super(message);
    this.name = 'SheetsSyncError';
    this.localResult = localResult;
  }
}

export async function callAppsScript(scriptUrl: string, payload: Record<string, unknown>) {
  const res = await fetch('/api/sheets/proxy', {
    method: 'POST',
    headers: await apiHeaders(),
    body: JSON.stringify({ scriptUrl, payload }),
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || 'Google Sheets sync failed');
  }
  return data;
}

export class GoogleSheetsDataService extends LocalDemoDataService {
  private scriptUrl: string;

  constructor(scriptUrl: string) {
    super();
    this.scriptUrl = scriptUrl;
  }

  async syncSnapshotToSheet(db: MindSpaceDatabase): Promise<string> {
    const res = await callAppsScript(this.scriptUrl, {
      action: 'syncAll',
      collections: {
        BrainDump: db.brainDumps,
        Tasks: db.tasks,
        Subtasks: db.subtasks,
        Notes: db.notes,
        Ideas: db.ideas,
        Projects: db.projects,
        ProjectLinks: db.projectLinks,
        Reviews: db.reviews,
        AIHistory: db.aiConversations,
        Settings: [db.settings],
        ActivityLog: db.activityLogs,
        Goals: db.goals,
        Habits: db.habits,
        WorkLog: db.workItems,
      },
    });
    return res.syncedAt || new Date().toISOString();
  }

  async loadFromSheet(): Promise<MindSpaceDatabase | null> {
    const res = await callAppsScript(this.scriptUrl, { action: 'loadAll' });
    const d = res.data;
    if (!d) return null;
    const base = readLocalDB();
    const merged: MindSpaceDatabase = {
      goals: Array.isArray(d.Goals) ? d.Goals : base.goals,
      habits: Array.isArray(d.Habits) ? d.Habits : base.habits,
      workItems: Array.isArray(d.WorkLog) ? d.WorkLog : base.workItems,
      brainDumps: Array.isArray(d.BrainDump) ? d.BrainDump : base.brainDumps,
      tasks: Array.isArray(d.Tasks) ? d.Tasks : base.tasks,
      subtasks: Array.isArray(d.Subtasks) ? d.Subtasks : base.subtasks,
      notes: Array.isArray(d.Notes) ? d.Notes : base.notes,
      ideas: Array.isArray(d.Ideas) ? d.Ideas : base.ideas,
      projects: Array.isArray(d.Projects) ? d.Projects : base.projects,
      projectLinks: Array.isArray(d.ProjectLinks) ? d.ProjectLinks : base.projectLinks,
      reviews: Array.isArray(d.Reviews) ? d.Reviews : base.reviews,
      aiConversations: Array.isArray(d.AIHistory) ? d.AIHistory : base.aiConversations,
      settings: d.Settings?.[0]
        ? {
            ...base.settings,
            ...d.Settings[0],
            storageMode: 'sheets',
            appsScriptUrl: this.scriptUrl,
            lastSyncedAt: new Date().toISOString(),
          }
        : { ...base.settings, storageMode: 'sheets', appsScriptUrl: this.scriptUrl },
      activityLogs: Array.isArray(d.ActivityLog) ? d.ActivityLog : base.activityLogs,
    };
    writeLocalDB(merged);
    return merged;
  }

  private async mirrorUpsert<T>(sheet: string, record: T): Promise<T> {
    try {
      await callAppsScript(this.scriptUrl, { action: 'upsert', sheet, record });
      return record;
    } catch (err) {
      throw new SheetsSyncError(err instanceof Error ? err.message : 'Google Sheets sync failed', record);
    }
  }

  private async mirrorDelete(sheet: string, id: string): Promise<void> {
    try {
      await callAppsScript(this.scriptUrl, { action: 'delete', sheet, id });
    } catch (err) {
      throw new SheetsSyncError(err instanceof Error ? err.message : 'Google Sheets sync failed', undefined);
    }
  }

  override async createTask(input: Partial<Task> & { title: string }): Promise<Task> {
    const created = await super.createTask(input);
    return this.mirrorUpsert('Tasks', created);
  }

  override async updateTask(id: string, patch: Partial<Task>): Promise<Task> {
    const updated = await super.updateTask(id, patch);
    return this.mirrorUpsert('Tasks', updated);
  }

  override async deleteTask(id: string): Promise<void> {
    const subtasksToDelete = (await super.getSubtasks(id)).map((s) => s.id);
    await super.deleteTask(id);
    await this.mirrorDelete('Tasks', id);
    for (const subId of subtasksToDelete) {
      await this.mirrorDelete('Subtasks', subId);
    }
  }

  override async upsertSubtask(subtask: Partial<Subtask> & { taskId: string; title: string }): Promise<Subtask> {
    const saved = await super.upsertSubtask(subtask);
    return this.mirrorUpsert('Subtasks', saved);
  }

  override async deleteSubtask(id: string): Promise<void> {
    await super.deleteSubtask(id);
    await this.mirrorDelete('Subtasks', id);
  }

  override async createNote(input: Partial<Note> & { title: string }): Promise<Note> {
    const created = await super.createNote(input);
    return this.mirrorUpsert('Notes', created);
  }

  override async updateNote(id: string, patch: Partial<Note>): Promise<Note> {
    const updated = await super.updateNote(id, patch);
    return this.mirrorUpsert('Notes', updated);
  }

  override async deleteNote(id: string): Promise<void> {
    await super.deleteNote(id);
    await this.mirrorDelete('Notes', id);
  }

  override async createIdea(input: Partial<Idea> & { title: string }): Promise<Idea> {
    const created = await super.createIdea(input);
    return this.mirrorUpsert('Ideas', created);
  }

  override async updateIdea(id: string, patch: Partial<Idea>): Promise<Idea> {
    const updated = await super.updateIdea(id, patch);
    return this.mirrorUpsert('Ideas', updated);
  }

  override async deleteIdea(id: string): Promise<void> {
    await super.deleteIdea(id);
    await this.mirrorDelete('Ideas', id);
  }

  override async createProject(input: Partial<Project> & { name: string }): Promise<Project> {
    const created = await super.createProject(input);
    return this.mirrorUpsert('Projects', created);
  }

  override async updateProject(id: string, patch: Partial<Project>): Promise<Project> {
    const updated = await super.updateProject(id, patch);
    return this.mirrorUpsert('Projects', updated);
  }

  override async deleteProject(id: string): Promise<void> {
    const linksToDelete = (await super.getProjectLinks(id)).map((l) => l.id);
    await super.deleteProject(id);
    await this.mirrorDelete('Projects', id);
    for (const linkId of linksToDelete) {
      await this.mirrorDelete('ProjectLinks', linkId);
    }
  }

  override async addProjectLink(link: Omit<ProjectLink, 'id' | 'createdAt' | 'updatedAt' | 'archived'>): Promise<ProjectLink> {
    const created = await super.addProjectLink(link);
    return this.mirrorUpsert('ProjectLinks', created);
  }

  override async removeProjectLink(id: string): Promise<void> {
    await super.removeProjectLink(id);
    await this.mirrorDelete('ProjectLinks', id);
  }

  override async saveBrainDump(input: Partial<BrainDump> & { content: string }): Promise<BrainDump> {
    const created = await super.saveBrainDump(input);
    return this.mirrorUpsert('BrainDump', created);
  }

  override async updateBrainDump(id: string, patch: Partial<BrainDump>): Promise<BrainDump> {
    const updated = await super.updateBrainDump(id, patch);
    return this.mirrorUpsert('BrainDump', updated);
  }

  override async deleteBrainDump(id: string): Promise<void> {
    await super.deleteBrainDump(id);
    await this.mirrorDelete('BrainDump', id);
  }

  override async saveReview(input: Partial<Review> & { type: 'daily' | 'weekly'; dateKey: string }): Promise<Review> {
    const saved = await super.saveReview(input);
    return this.mirrorUpsert('Reviews', saved);
  }

  override async saveConversation(conv: AIConversation): Promise<AIConversation> {
    const saved = await super.saveConversation(conv);
    return this.mirrorUpsert('AIHistory', saved);
  }

  override async deleteConversation(id: string): Promise<void> {
    await super.deleteConversation(id);
    await this.mirrorDelete('AIHistory', id);
  }

  override async updateSettings(patch: Partial<Settings>): Promise<Settings> {
    const updated = await super.updateSettings(patch);
    return this.mirrorUpsert('Settings', updated);
  }
}

export function saveOfflineDraft(content: string): void {
  localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ content, savedAt: new Date().toISOString() }));
}

export function getOfflineDraft(): { content: string; savedAt: string } | null {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearOfflineDraft(): void {
  localStorage.removeItem(DRAFT_STORAGE_KEY);
}
