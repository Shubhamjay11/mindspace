import React from 'react';
import {
  BookOpen,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  FileText,
  FolderKanban,
  ListChecks,
  Map,
  MessageCircle,
  PenLine,
  Search,
  Settings as SettingsIcon,
} from 'lucide-react';
import { ScreenId } from '../../types/mindspace';
import { formatReadableDate, getWeekKey } from '../../utils/date';

type Tone = 'tasks' | 'health' | 'goals' | 'mood' | 'learn' | 'neutral';

const TONES: Record<Tone, { band: string; tile: string; dot: string }> = {
  tasks: { band: 'bg-tasks-soft', tile: 'text-tasks-ink', dot: 'bg-tasks' },
  health: { band: 'bg-health-soft', tile: 'text-health-ink', dot: 'bg-health' },
  goals: { band: 'bg-goals-soft', tile: 'text-goals-ink', dot: 'bg-goals' },
  mood: { band: 'bg-mood-soft', tile: 'text-mood-ink', dot: 'bg-mood' },
  learn: { band: 'bg-learn-soft', tile: 'text-learn-ink', dot: 'bg-learn' },
  neutral: { band: 'bg-subtle', tile: 'text-ink-2', dot: 'bg-zinc-400' },
};

// One line per screen in the product's own words; dated where the screen is about a day or week.
const SCREENS: Partial<Record<ScreenId, { title: string; line: string; icon: React.FC<{ className?: string }>; tone: Tone; date?: 'day' | 'week' }>> = {
  tasks: { title: 'Tasks', line: 'Everything you plan to do, by day, status and project.', icon: CheckSquare, tone: 'tasks' },
  projects: { title: 'Projects', line: 'Bigger pieces of work, their tasks, notes and milestones.', icon: FolderKanban, tone: 'goals' },
  'notes-ideas': { title: 'Notes & Ideas', line: 'What you learn and what you might build next.', icon: FileText, tone: 'learn' },
  journal: { title: 'Journal', line: 'Pause, check in and write about your day.', icon: BookOpen, tone: 'mood', date: 'day' },
  planner: { title: 'Daily Planner', line: 'Give today’s tasks a time.', icon: CalendarClock, tone: 'tasks', date: 'day' },
  'daily-review': { title: 'Daily Review', line: 'Close today, move what’s left, and set up tomorrow.', icon: CalendarDays, tone: 'health', date: 'day' },
  'weekly-review': { title: 'Weekly Review', line: 'What moved, what kept slipping, and what to change next week.', icon: CalendarRange, tone: 'health', date: 'week' },
  'ai-companion': { title: 'Companion', line: 'Ask about your own tasks, notes and projects.', icon: MessageCircle, tone: 'mood' },
  'brain-dump': { title: 'Capture', line: 'Drop thoughts, voice notes and links. Sort them later with AI.', icon: PenLine, tone: 'health' },
  'ai-organise': { title: 'Review suggestions', line: 'Check what AI found before anything is saved.', icon: ListChecks, tone: 'health' },
  search: { title: 'Search', line: 'Find anything you’ve saved, by word or by meaning.', icon: Search, tone: 'neutral' },
  settings: { title: 'Settings', line: 'Your name, theme, sync and backups.', icon: SettingsIcon, tone: 'neutral' },
  'journey-map': { title: 'App map', line: 'How every screen connects, from click to saved result.', icon: Map, tone: 'neutral' },
};

export function hasScreenHeader(screen: ScreenId) {
  return Boolean(SCREENS[screen]);
}

export const ScreenHeader: React.FC<{ screen: ScreenId }> = ({ screen }) => {
  const cfg = SCREENS[screen];
  if (!cfg) return null;
  const tone = TONES[cfg.tone];
  const Icon = cfg.icon;
  const date = cfg.date === 'day' ? formatReadableDate(new Date()) : cfg.date === 'week' ? `Week ${getWeekKey().split('-W')[1]}` : null;
  return (
    <header className={`relative mb-6 overflow-hidden rounded-[28px] px-5 py-5 sm:px-7 sm:py-6 ${tone.band}`}>
      {/* Soft shapes in the area colour give each place its own feel. */}
      <span aria-hidden="true" className={`absolute -right-8 -top-10 h-36 w-36 rounded-full opacity-[0.14] ${tone.dot}`} />
      <span aria-hidden="true" className={`absolute right-20 -bottom-12 h-24 w-24 rounded-full opacity-[0.10] ${tone.dot}`} />
      <div className="relative flex items-center gap-4">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface shadow-[var(--shadow-card)] ${tone.tile}`}>
          <Icon className="w-6 h-6" />
        </span>
        <div className="min-w-0">
          {date && <p className={`text-[13px] font-extrabold ${tone.tile}`}>{date}</p>}
          <h1 className="font-display text-[24px] sm:text-[28px] leading-tight font-extrabold text-ink">{cfg.title}</h1>
          <p className="mt-0.5 text-[15px] text-ink-2">{cfg.line}</p>
        </div>
      </div>
    </header>
  );
};
