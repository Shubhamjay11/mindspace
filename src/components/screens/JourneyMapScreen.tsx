import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  FileText,
  FolderKanban,
  Home,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { NavigationOptions } from '../../context/AppContext';
import { ScreenId } from '../../types/mindspace';

interface JourneyFlowItem {
  id: string;
  goal: string;
  startingScreen: string;
  steps: Array<{
    label: string;
    detail: string;
    targetScreen: ScreenId;
    options?: NavigationOptions;
  }>;
  outcome: string;
}

const CLIENT_JOURNEY_FLOWS: JourneyFlowItem[] = [
  {
    id: 'quick-task',
    goal: 'Add a single task in 3 seconds',
    startingScreen: 'Home',
    steps: [
      { label: '1. Home → Quick Capture', detail: 'Keep mode on "Quick Task", type task title or speak via mic', targetScreen: 'home' },
      { label: '2. Click "Add Task"', detail: 'Instantly creates a Task due Today', targetScreen: 'tasks' },
    ],
    outcome: 'Appears immediately in Home → Today’s Focus and Tasks → Today.',
  },
  {
    id: 'messy-dump',
    goal: 'Empty a busy mind with multiple thoughts',
    startingScreen: 'Brain Dump',
    steps: [
      { label: '1. Brain Dump', detail: 'Write, dictate, or attach URLs/files freely without formatting', targetScreen: 'brain-dump' },
      { label: '2. Organise with AI', detail: 'Gemini splits text into Tasks, Reminders, Notes, Ideas & Projects', targetScreen: 'ai-organise' },
      { label: '3. Approve & Save', detail: 'Edit any item and approve individually or click Approve All', targetScreen: 'tasks' },
    ],
    outcome: 'Original dump stays archived in Brain Dump; approved items move to Tasks, Notes & Ideas.',
  },
  {
    id: 'single-dump-to-task',
    goal: 'Convert any Brain Dump entry directly into a Task',
    startingScreen: 'Brain Dump',
    steps: [
      { label: '1. Brain Dump', detail: 'Write thought or scroll to any saved entry card', targetScreen: 'brain-dump' },
      { label: '2. Click "Add as Task" / "To Task"', detail: 'Bypasses AI review and creates a Task right away', targetScreen: 'tasks' },
    ],
    outcome: 'Task is saved immediately in Tasks and linked back to the original dump.',
  },
  {
    id: 'daily-journal',
    goal: 'Write a daily reflection or mindfulness journal',
    startingScreen: 'Journal',
    steps: [
      { label: '1. Open Journal', detail: 'Pick a mindfulness prompt, tap how your mind feels, or use Voice Reflect', targetScreen: 'journal' },
      { label: '2. Save Reflection', detail: 'Stores dated entry with mood tag for monthly browsing', targetScreen: 'notes-ideas', options: { notesIdeasTab: 'notes' } },
    ],
    outcome: 'Saved in Journal history and automatically tagged #journal inside Notes & Ideas.',
  },
  {
    id: 'idea-to-project',
    goal: 'Grow a raw spark into a full Project',
    startingScreen: 'Notes & Ideas',
    steps: [
      { label: '1. Notes & Ideas → Ideas', detail: 'Capture problem/solution or run Expand with AI', targetScreen: 'notes-ideas', options: { notesIdeasTab: 'ideas' } },
      { label: '2. Promote to Project', detail: 'Convert directly into a Project with milestones & linked tasks', targetScreen: 'projects' },
    ],
    outcome: 'Tracks tasks, notes, links, milestones, and progress percentage in one workspace.',
  },
  {
    id: 'plan-day',
    goal: 'Time-block today and execute calmly',
    startingScreen: 'Daily Planner',
    steps: [
      { label: '1. Daily Planner', detail: 'Assign today’s unscheduled tasks to hourly blocks (08:00–19:00)', targetScreen: 'planner' },
      { label: '2. AI Daily Plan (optional)', detail: 'Ask AI Companion to build a realistic schedule from pending tasks', targetScreen: 'ai-companion', options: { aiPrompt: 'Create a realistic time-blocked daily plan for today based on my pending and overdue tasks.' } },
    ],
    outcome: 'Gives you a calm hour-by-hour plan and lets you check tasks off as you go.',
  },
  {
    id: 'wrap-up',
    goal: 'Review my day or week and carry tasks forward',
    startingScreen: 'Daily / Weekly Review',
    steps: [
      { label: '1. Daily Review', detail: 'Triage unfinished/overdue tasks (Done, Tomorrow, or Drop)', targetScreen: 'daily-review' },
      { label: '2. Weekly Review', detail: 'Spot chronically postponed tasks and project momentum with AI summary', targetScreen: 'weekly-review' },
    ],
    outcome: 'Saves historical review snapshots and prepares tomorrow cleanly.',
  },
  {
    id: 'sync-cloud',
    goal: 'Sync across devices or Google Sheets',
    startingScreen: 'Settings',
    steps: [
      { label: '1. Settings → Cloud Account', detail: 'Sign up with Email & Password, verify email, and push/pull Firestore', targetScreen: 'settings', options: { focusSection: 'cloud-sync' } },
      { label: '2. Or Apps Script URL', detail: 'Connect your own Google Sheet without OAuth approval', targetScreen: 'settings', options: { focusSection: 'apps-script' } },
    ],
    outcome: 'All 12 MindSpace collections stay backed up and synced everywhere.',
  },
];

interface ScreenCatalogEntry {
  id: ScreenId;
  stage: 'Capture' | 'Organise' | 'Execute' | 'Reflect & System';
  name: string;
  icon: React.FC<{ className?: string }>;
  whenToUse: string;
  clientActions: string[];
  connectsTo: string;
  options?: NavigationOptions;
}

const SCREEN_CATALOG: ScreenCatalogEntry[] = [
  {
    id: 'home',
    stage: 'Capture',
    name: 'Home Dashboard',
    icon: Home,
    whenToUse: 'Your daily starting point to capture something fast and see your top 3 priorities.',
    clientActions: [
      'Use Quick Capture in Task, Brain Dump, or Journal mode',
      'Check off Today’s Focus tasks or cycle priority',
      'Read AI Insights and open Recent Activity items',
    ],
    connectsTo: 'Tasks, Brain Dump, Journal, Daily Planner',
  },
  {
    id: 'brain-dump',
    stage: 'Capture',
    name: 'Brain Dump',
    icon: Brain,
    whenToUse: 'When your head is full of scattered thoughts, links, voice notes, or files.',
    clientActions: [
      'Write or dictate long multi-thought text (auto-saves draft offline)',
      'Attach URLs or file references',
      'Click "Add as Task", "Save Draft", or "Organise with AI"',
    ],
    connectsTo: 'AI Organise Review, Tasks',
  },
  {
    id: 'ai-organise',
    stage: 'Organise',
    name: 'AI Organise Review',
    icon: Sparkles,
    whenToUse: 'Right after dumping messy thoughts so Gemini splits them cleanly for your approval.',
    clientActions: [
      'Change category (Task, Reminder, Note, Idea, Learning, Project Info)',
      'Resolve missing dates or duplicate warnings',
      'Create linked projects inline and click Approve & Save or Approve All',
    ],
    connectsTo: 'Tasks, Notes & Ideas, Projects',
  },
  {
    id: 'tasks',
    stage: 'Execute',
    name: 'Tasks',
    icon: CheckSquare,
    whenToUse: 'Managing all actionable to-dos, deadlines, subtasks, and reminders.',
    clientActions: [
      'Filter by Today, Upcoming, Overdue, All, Waiting For, Someday, Completed',
      'Switch between List, Kanban board, and 14-day Calendar views',
      'Quick-add tasks or edit subtasks, time estimates, and reminders',
    ],
    connectsTo: 'Projects, Daily Planner, Home Focus',
  },
  {
    id: 'journal',
    stage: 'Reflect & System',
    name: 'Daily Journal',
    icon: BookOpen,
    whenToUse: 'Daily mindfulness check-in, gratitude, mood tracking, and voice reflection.',
    clientActions: [
      'Cycle daily mindfulness prompts and insert into your entry',
      'Tag how your mind feels (Calm, Focused, Grateful, Tired, Scattered)',
      'Browse and filter past reflections by month',
    ],
    connectsTo: 'Notes & Ideas (Journal filter), Daily Review',
  },
  {
    id: 'notes-ideas',
    stage: 'Organise',
    name: 'Notes & Ideas',
    icon: FileText,
    whenToUse: 'Writing structured notes, checklists, learnings, and nurturing raw ideas.',
    clientActions: [
      'Filter notes by All, Journal, Learning, Project Info, or Thoughts',
      'Run AI Note actions (Summarise, Extract Tasks, Key Points, Related Notes)',
      'Expand Ideas with AI and promote an Idea directly into a Task or Project',
    ],
    connectsTo: 'Tasks, Projects, Journal',
  },
  {
    id: 'projects',
    stage: 'Organise',
    name: 'Projects',
    icon: FolderKanban,
    whenToUse: 'Grouping multi-step initiatives with milestones, linked notes, ideas, and resources.',
    clientActions: [
      'Create projects with target dates, milestones, and external links',
      'Link existing Tasks, Notes, and Ideas into one workspace',
      'Generate an AI Project Summary & suggested next actions',
    ],
    connectsTo: 'Tasks, Notes & Ideas, Weekly Review',
  },
  {
    id: 'planner',
    stage: 'Execute',
    name: 'Daily Planner',
    icon: CalendarClock,
    whenToUse: 'Turning today’s pending tasks into a calm hour-by-hour schedule.',
    clientActions: [
      'Assign unscheduled today tasks to 08:00–19:00 time blocks',
      'Ask AI Companion to auto-build a realistic time-blocked plan',
      'Switch cleanly to Journal if reflecting mid-day',
    ],
    connectsTo: 'Tasks, Journal, AI Companion',
  },
  {
    id: 'ai-companion',
    stage: 'Execute',
    name: 'AI Companion',
    icon: Sparkles,
    whenToUse: 'Asking questions across your whole workspace and getting actionable proposals.',
    clientActions: [
      'Ask "What should I focus on today?" or "Summarise active projects"',
      'Approve or dismiss AI-proposed Tasks, Notes, Ideas, or date updates',
      'Click referenced records to jump directly to the source item',
    ],
    connectsTo: 'All Workspace Records',
  },
  {
    id: 'daily-review',
    stage: 'Reflect & System',
    name: 'Daily Review',
    icon: CalendarDays,
    whenToUse: 'End-of-day wrap up to clear overdue items and reflect calmly.',
    clientActions: [
      'One-tap Done, Move to Tomorrow, or Drop on unfinished tasks',
      'Write evening reflection and generate AI Daily Summary',
      'Save daily snapshot to historical archive',
    ],
    connectsTo: 'Tasks, Weekly Review',
  },
  {
    id: 'weekly-review',
    stage: 'Reflect & System',
    name: 'Weekly Review',
    icon: CalendarRange,
    whenToUse: 'Weekly reset to spot postponed tasks and check project progress.',
    clientActions: [
      'Inspect tasks postponed 2+ times and active project completion bars',
      'Generate AI Weekly Summary & next-week priorities',
      'Save weekly review snapshot',
    ],
    connectsTo: 'Projects, Tasks',
  },
  {
    id: 'search',
    stage: 'Reflect & System',
    name: 'Global Search',
    icon: Search,
    whenToUse: 'Finding anything instantly across tasks, brain dumps, notes, ideas, projects, and AI chats.',
    clientActions: [
      'Instant keyword search with category, project, and date filters',
      'Toggle AI Semantic Search to find conceptually related records',
    ],
    connectsTo: 'Every Screen in MindSpace',
  },
  {
    id: 'settings',
    stage: 'Reflect & System',
    name: 'Settings & Sync',
    icon: Settings,
    whenToUse: 'Configuring Cloud Account sync, Google Sheets, theme, JSON backup, or restarting onboarding.',
    clientActions: [
      'Sign up / sign in with MindSpace Cloud Account (Firestore multi-device sync)',
      'Connect Google Sheet via Apps Script URL or Google OAuth',
      'Export/import JSON backup, toggle Light/Dark theme, or launch Welcome Tour',
    ],
    connectsTo: 'Cloud Firestore, Google Sheets, Local Storage',
  },
];

export const JourneyMapScreen: React.FC = () => {
  const { navigateTo } = useApp();
  const [selectedFlowId, setSelectedFlowId] = useState<string>(CLIENT_JOURNEY_FLOWS[0].id);
  const [stageFilter, setStageFilter] = useState<'All' | ScreenCatalogEntry['stage']>('All');

  const activeFlow =
    CLIENT_JOURNEY_FLOWS.find((f) => f.id === selectedFlowId) || CLIENT_JOURNEY_FLOWS[0];

  const visibleScreens =
    stageFilter === 'All'
      ? SCREEN_CATALOG
      : SCREEN_CATALOG.filter((s) => s.stage === stageFilter);

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#7C5CFC]">App Mind Map &amp; User Journey</p>
          <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 mt-0.5 text-balance">
            How every screen in MindSpace connects.
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
            Pick what you want to do below to see the exact screen path from click to saved outcome, or click any screen node to jump straight there.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('home')}
          className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
        >
          Back to Home
        </button>
      </section>

      {/* 1. Visual 4-Stage Mind Map Overview */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Core MindSpace Flow (Capture → Organise → Execute → Reflect)
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Click any node in the map to open that screen immediately.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            {
              stage: '01. Capture',
              summary: 'Get things out of your head fast',
              nodes: [
                { screen: 'home' as ScreenId, title: 'Quick Capture (Home)', note: '1-line Task, Dump, or Journal' },
                { screen: 'brain-dump' as ScreenId, title: 'Brain Dump', note: 'Long messy thoughts, voice, URLs' },
                { screen: 'journal' as ScreenId, title: 'Daily Journal', note: 'Mindful check-in & prompts' },
              ],
            },
            {
              stage: '02. Organise',
              summary: 'Sort thoughts into real structure',
              nodes: [
                { screen: 'ai-organise' as ScreenId, title: 'AI Organise Review', note: 'Splits Brain Dump automatically' },
                { screen: 'notes-ideas' as ScreenId, title: 'Notes & Ideas', note: 'Markdown notes & idea pipeline' },
                { screen: 'projects' as ScreenId, title: 'Projects', note: 'Milestones, links & grouped work' },
              ],
            },
            {
              stage: '03. Plan & Do',
              summary: 'Focus on what matters today',
              nodes: [
                { screen: 'tasks' as ScreenId, title: 'Tasks', note: 'List, Kanban & 14-day Calendar' },
                { screen: 'planner' as ScreenId, title: 'Daily Planner', note: '08:00–19:00 hour time-blocking' },
                { screen: 'ai-companion' as ScreenId, title: 'AI Companion', note: 'Ask workspace & approve actions' },
              ],
            },
            {
              stage: '04. Reflect & Sync',
              summary: 'Close loops and keep data safe',
              nodes: [
                { screen: 'daily-review' as ScreenId, title: 'Daily Review', note: 'Triage unfinished & evening reflection' },
                { screen: 'weekly-review' as ScreenId, title: 'Weekly Review', note: 'Postponed tasks & momentum' },
                { screen: 'settings' as ScreenId, title: 'Settings & Sync', note: 'Cloud Account, Sheets & backups' },
              ],
            },
          ].map((col) => (
            <div
              key={col.stage}
              className="rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] p-3.5 space-y-3"
            >
              <div className="pb-2 border-b border-[#E6E3DC] dark:border-[#2A2D36]">
                <p className="text-xs font-semibold text-[#7C5CFC]">{col.stage}</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{col.summary}</p>
              </div>
              <div className="space-y-2">
                {col.nodes.map((node) => (
                  <button
                    key={node.screen}
                    type="button"
                    onClick={() => navigateTo(node.screen)}
                    className="w-full text-left p-2.5 rounded-xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] hover:border-[#7C5CFC] transition-colors group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-[#7C5CFC]">
                        {node.title}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#7C5CFC] shrink-0" />
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {node.note}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Quick Capture vs Brain Dump vs Journal Clarity Strip */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-5 space-y-3">
        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Quick Capture vs. Brain Dump vs. Journal — Which one should I use?
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Quick Capture (on Home)
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Best for <strong>one fast line</strong>. Switch between <strong>Quick Task</strong> (goes straight to Tasks), <strong>Brain Dump</strong>, or <strong>Journal</strong> right from Home.
            </p>
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="text-xs font-medium text-[#7C5CFC] hover:underline inline-flex items-center gap-1"
            >
              Open Home <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Brain Dump (Dedicated Screen)
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Best when your mind has <strong>many scattered thoughts</strong>, voice memos, links, or files. Click <strong>Add as Task</strong> for 1 task, or <strong>Organise with AI</strong> to auto-split everything.
            </p>
            <button
              type="button"
              onClick={() => navigateTo('brain-dump')}
              className="text-xs font-medium text-[#7C5CFC] hover:underline inline-flex items-center gap-1"
            >
              Open Brain Dump <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Daily Journal (Dedicated Screen)
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Best for <strong>mindful reflection</strong>. Features daily prompts, mood tags, voice reflect, and monthly history synced with Notes &amp; Ideas.
            </p>
            <button
              type="button"
              onClick={() => navigateTo('journal')}
              className="text-xs font-medium text-[#7C5CFC] hover:underline inline-flex items-center gap-1"
            >
              Open Journal <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </section>

      {/* 3. Interactive Client-to-Action Path Finder */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Client-to-Action Journey Finder
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Select a goal on the left to trace the exact clicks and saved outcome on the right.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-1.5">
            {CLIENT_JOURNEY_FLOWS.map((flow) => {
              const selected = flow.id === activeFlow.id;
              return (
                <button
                  key={flow.id}
                  type="button"
                  onClick={() => setSelectedFlowId(flow.id)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-left text-xs font-medium transition-colors flex items-center justify-between gap-2 ${
                    selected
                      ? 'bg-[#7C5CFC] text-white'
                      : 'bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-zinc-700 dark:text-zinc-200 hover:border-[#7C5CFC]/60'
                  }`}
                >
                  <span>{flow.goal}</span>
                  <span className={`text-[11px] shrink-0 ${selected ? 'text-white/80' : 'text-zinc-400'}`}>
                    {flow.startingScreen}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6E3DC] dark:border-[#2A2D36]">
              <div>
                <p className="text-xs text-[#7C5CFC] font-medium">Selected Journey</p>
                <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {activeFlow.goal}
                </h4>
              </div>
              <button
                type="button"
                onClick={() =>
                  navigateTo(activeFlow.steps[0].targetScreen, activeFlow.steps[0].options)
                }
                className="min-h-[38px] px-3.5 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                Start Here <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {activeFlow.steps.map((step, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => navigateTo(step.targetScreen, step.options)}
                  className="w-full text-left p-3 rounded-xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] hover:border-[#7C5CFC] transition-colors flex items-start justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {step.label}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {step.detail}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#7C5CFC] shrink-0">Go</span>
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-[#E6E3DC] dark:border-[#2A2D36] text-xs">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">Saved Outcome: </span>
              <span className="text-zinc-600 dark:text-zinc-300">{activeFlow.outcome}</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Complete Screen-Wise Reference */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              All MindSpace Screens ({visibleScreens.length})
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Every screen, what you can do there, and where it connects.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36]">
            {(['All', 'Capture', 'Organise', 'Execute', 'Reflect & System'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStageFilter(st)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  stageFilter === st
                    ? 'bg-[#7C5CFC] text-white'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleScreens.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.id}
                className="rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 text-[#7C5CFC] shrink-0" />
                      <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {item.name}
                      </h4>
                    </div>
                    <span className="text-[11px] font-medium text-zinc-500 shrink-0">
                      {item.stage}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {item.whenToUse}
                  </p>

                  <ul className="space-y-1 text-xs text-zinc-500 dark:text-zinc-400 list-disc list-inside">
                    {item.clientActions.map((act, i) => (
                      <li key={i}>{act}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2.5 border-t border-[#E6E3DC] dark:border-[#2A2D36] flex items-center justify-between gap-2 text-xs">
                  <span className="text-zinc-500 truncate">
                    Connects to: <span className="text-zinc-700 dark:text-zinc-200">{item.connectsTo}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => navigateTo(item.id, item.options)}
                    className="min-h-[34px] px-3 rounded-lg bg-[#F2EEFF] dark:bg-[#7C5CFC]/20 text-[#5B3CE0] dark:text-[#C4B5FD] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    Open <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
