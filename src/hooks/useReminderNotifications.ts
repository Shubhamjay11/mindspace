import { useEffect } from 'react';
import { Task } from '../types/mindspace';
import { getLocalDateKey } from '../utils/date';

const SENT_KEY = 'mindspace_reminders_sent';

/** When a task's reminder should fire, or null. reminderAt is an ISO time or "HH:mm" on its due day (today if none). */
export function reminderTime(task: Task, now = new Date()): Date | null {
  if (!task.reminderAt || task.status === 'Done' || task.archived) return null;
  if (task.reminderAt.includes('T')) {
    const d = new Date(task.reminderAt);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const m = task.reminderAt.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const day = task.dueDate || getLocalDateKey(now);
  const d = new Date(`${day}T${m[1].padStart(2, '0')}:${m[2]}:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function readSent(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SENT_KEY) || '{}');
  } catch {
    return {};
  }
}

/**
 * Shows a system notification when a reminder comes due.
 * ponytail: checks every 30s while the app is open or backgrounded; reminders while the app is fully closed
 * need server push (FCM + a scheduler), not built yet.
 */
export function useReminderNotifications(tasks: Task[]) {
  useEffect(() => {
    if (typeof Notification === 'undefined') return;
    const check = async () => {
      if (Notification.permission !== 'granted') return;
      const now = new Date();
      const sent = readSent();
      for (const task of tasks) {
        const at = reminderTime(task, now);
        if (!at || at > now || now.getTime() - at.getTime() > 12 * 3600000) continue;
        const key = `${task.id}@${at.toISOString()}`;
        if (sent[key]) continue;
        sent[key] = now.toISOString();
        const reg = await navigator.serviceWorker?.getRegistration();
        const options = { body: task.dueDate ? `Due ${task.dueDate}` : 'Reminder', tag: key, icon: '/pwa-192x192.png' };
        if (reg) await reg.showNotification(task.title, options);
        else new Notification(task.title, options);
      }
      // Keep the list short: forget anything older than two days.
      const cutoff = now.getTime() - 2 * 86400000;
      Object.keys(sent).forEach((k) => new Date(sent[k]).getTime() < cutoff && delete sent[k]);
      localStorage.setItem(SENT_KEY, JSON.stringify(sent));
    };
    check();
    const timer = window.setInterval(check, 30000);
    return () => window.clearInterval(timer);
  }, [tasks]);
}
