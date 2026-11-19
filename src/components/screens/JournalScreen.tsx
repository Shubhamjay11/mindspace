import React from 'react';
import { CalendarClock, FileText, Map } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatReadableDate, getLocalDateKey } from '../../utils/date';
import { PlannerJournal } from '../planner/PlannerJournal';

export const JournalScreen: React.FC = () => {
  const { navigateTo } = useApp();
  const todayKey = getLocalDateKey();

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-end gap-4">

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigateTo('planner')}
            className="min-h-[40px] px-3.5 py-2 rounded-2xl border border-hairline bg-white dark:bg-surface text-[13px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <CalendarClock className="w-3.5 h-3.5 text-accent" />
            Daily Planner
          </button>
          <button
            type="button"
            onClick={() => navigateTo('notes-ideas', { notesIdeasTab: 'notes' })}
            className="min-h-[40px] px-3.5 py-2 rounded-2xl border border-hairline bg-white dark:bg-surface text-[13px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            All Notes
          </button>
          <button
            type="button"
            onClick={() => navigateTo('journey-map')}
            className="min-h-[40px] px-3.5 py-2 rounded-2xl border border-hairline bg-white dark:bg-surface text-[13px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Map className="w-3.5 h-3.5" />
            App Map
          </button>
        </div>
      </section>

      <PlannerJournal />
    </div>
  );
};
