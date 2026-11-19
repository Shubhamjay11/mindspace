import React from 'react';
import { ArrowRight, Flag, Gauge, Link2, ListChecks, Scale, Search, Sun, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ScreenId } from '../../types/mindspace';

// Honest preview for destinations that are designed but not built yet.
const PLANNED = {
  goals: {
    title: 'Goals',
    intro: 'Say what you want to achieve. MindSpace links your tasks, projects and habits to it and shows whether you are moving towards it.',
    hero: 'bg-goals-soft text-goals-ink',
    icon: Flag,
    what: [
      { icon: Flag, text: 'Goals with a reason, a target date and milestones' },
      { icon: Link2, text: 'Tasks, projects and habits linked to each goal' },
      { icon: TrendingUp, text: 'Goal alignment: is your recent activity moving you forward?' },
    ],
    meanwhile: { label: 'Open Projects', to: 'projects' as ScreenId },
  },
  insights: {
    title: 'Insights',
    intro: 'Patterns from your own records, each with its evidence and time period, and "Not enough data" instead of guesses.',
    hero: 'bg-mood-soft text-mood-ink',
    icon: Gauge,
    what: [
      { icon: Sun, text: 'Three things going well and three to improve' },
      { icon: Search, text: 'Every insight shows the records behind it' },
      { icon: Scale, text: 'A life scorecard across health, work, growth and more' },
    ],
    meanwhile: { label: 'Open the Weekly Review', to: 'weekly-review' as ScreenId },
  },
};

export const PlannedScreen: React.FC<{ id: keyof typeof PLANNED }> = ({ id }) => {
  const { navigateTo } = useApp();
  const page = PLANNED[id];
  const Icon = page.icon;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className={`rounded-[28px] p-6 sm:p-8 ${page.hero}`}>
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface shadow-[var(--shadow-card)]">
          <Icon className="w-7 h-7" />
        </span>
        <h1 className="mt-5 font-display text-[30px] font-extrabold text-ink">{page.title}</h1>
        <p className="mt-2 max-w-[52ch] text-[16px] leading-relaxed text-ink-2">{page.intro}</p>
        <span className="mt-4 inline-flex rounded-full bg-surface px-3 py-1 text-[13px] font-extrabold">Coming soon</span>
      </section>

      <section className="card p-5 sm:p-6" aria-labelledby="planned-what">
        <h2 id="planned-what" className="font-display text-[18px] font-extrabold text-ink">What you'll see here</h2>
        <ul className="mt-4 space-y-3">
          {page.what.map(({ icon: I, text }) => (
            <li key={text} className="flex items-center gap-3 rounded-2xl bg-subtle px-4 py-3">
              <I className="w-5 h-5 shrink-0 text-ink-2" />
              <span className="text-[15px] font-semibold text-ink">{text}</span>
            </li>
          ))}
        </ul>
      </section>

      <button
        type="button"
        onClick={() => navigateTo(page.meanwhile.to)}
        className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-accent px-5 text-[15px] font-extrabold text-white shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none"
      >
        <ListChecks className="w-4 h-4" />
        {page.meanwhile.label}
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
};
