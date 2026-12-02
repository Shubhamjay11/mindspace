import { WorkItem } from '../types/mindspace';
import { addDaysToDateKey, formatReadableDate } from './date';

const TAG_RE = /#[\w-]+/g;
export const tagsOf = (text: string) => (text.match(TAG_RE) || []).map((t) => t.slice(1).toLowerCase());
export const stripTags = (text: string) => text.replace(/\s*#[\w-]+/g, '').trim();
/** "Yesterday" = the last earlier day with finished work, so Monday's standup picks up Friday. */
export function buildStandup(items: WorkItem[], todayKey: string): string {
  const live = items.filter((w) => !w.archived);
  const prev = [...new Set(live.filter((w) => w.date < todayKey && w.status === 'done').map((w) => w.date))].sort().pop();
  const line = (w: WorkItem) => `• ${stripTags(w.text)}`;
  const done = prev ? live.filter((w) => w.date === prev && w.status === 'done').map(line) : [];
  const today = live.filter((w) => w.date === todayKey && w.kind === 'task' && w.status === 'open').map(line);
  const blocked = live.filter((w) => w.status === 'blocked').map((w) => line(w) + (w.blockReason ? ` (${w.blockReason})` : ''));
  const label = prev ? (prev === addDaysToDateKey(todayKey, -1) ? 'Yesterday' : formatReadableDate(prev)) : 'Yesterday';
  return `${label}:\n${done.join('\n') || '• Nothing logged'}\n\nToday:\n${today.join('\n') || '• Nothing planned yet'}\n\nBlockers:\n${blocked.join('\n') || '• None'}`;
}
