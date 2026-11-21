// Calls the AI routes directly (skipping sign-in) with sample data, to check the prompts against Gemini.
// Run: VERCEL=1 npx tsx scripts/try-ai.ts   (needs GEMINI_API_KEY in .env)
import app from '../server';

type Handler = (req: unknown, res: unknown) => Promise<void>;
const routes = (app as unknown as { _router: { stack: Array<{ route?: { path: string; stack: Array<{ handle: Handler }> } }> } })._router.stack;

function call(path: string, body: unknown): Promise<{ status: number; json: any }> {
  const layer = routes.find((l) => l.route?.path === path);
  if (!layer?.route) throw new Error(`No route ${path}`);
  return new Promise((resolve) => {
    let status = 200;
    const res = {
      status(s: number) {
        status = s;
        return res;
      },
      json(json: unknown) {
        resolve({ status, json });
      },
    };
    layer.route!.stack[0].handle({ body }, res);
  });
}

const ctx = {
  existingProjects: [{ id: 'p1', name: 'ILP', status: 'Active' }],
  existingTasks: [
    { id: 't_dash', title: 'Finish the ILP dashboard', status: 'To Do', dueDate: '2026-11-21' },
    { id: 't_api', title: 'API integration', status: 'In Progress', dueDate: null },
  ],
  existingHabits: [{ id: 'h_gym', name: 'Gym' }],
  existingGoals: [],
  currentDate: 'Sat Nov 21 2026 18:00:00',
};
const text =
  'I finished the ILP dashboard today. Went to the gym for 45 minutes. I want to gain 5 kg by March. Remind me to finish the API integration tomorrow at 10. Feeling productive today. Idea: a voice-first grocery list.';

const organise = await call('/api/ai/organise', { text, ...ctx });
console.log('ORGANISE', organise.status);
for (const i of organise.json.items || []) console.log(' -', i.category, '|', i.title, '|', i.targetTaskId || i.habitId || i.dueDate || i.mood || '');

const remind = (organise.json.items || []).find((i: any) => i.category === 'Reminder' || i.category === 'Task');
if (remind) {
  const rw = await call('/api/ai/organise', { text, ...ctx, rewrite: { item: remind, instruction: 'make it due Friday and high priority' } });
  console.log('REWRITE', rw.status, rw.json.items?.length, rw.json.items?.[0]?.title, rw.json.items?.[0]?.dueDate, rw.json.items?.[0]?.priority);
}

const report = await call('/api/ai/day-report', {
  currentDate: '2026-11-21',
  facts: {
    finishedToday: ['Finish the ILP dashboard'],
    finishedThisWeekCount: 6,
    plannedTodayNotDone: ['Call the dentist'],
    overdue: [{ title: 'Portfolio case study', dueDate: '2026-11-12' }],
    habits: [{ name: 'Gym', doneToday: true, thisWeek: 4, target: 5, streakDays: 4 }],
    goals: [
      { goalId: 'g1', name: 'Gain 5 kg', status: 'on track', reason: '4 habit ticks in 2 weeks' },
      { goalId: 'g2', name: 'AI PM', status: 'no activity', reason: 'Nothing done for it in 2 weeks' },
    ],
    journalToday: { title: 'Daily Reflection', tags: ['journal', 'productive'], snippet: 'Feeling productive today.' },
    capturesToday: 2,
    ideasToday: ['Voice-first grocery list'],
  },
});
console.log('DAY REPORT', report.status, JSON.stringify(report.json, null, 1));

const ask = await call('/api/ai/ask', {
  question: 'What did I finish between 1 and 15 Nov?',
  currentDate: 'Sat Nov 21 2026',
  records: [
    { id: 't1', type: 'task', title: 'Ship login page', status: 'Done', completedAt: '2026-11-03' },
    { id: 't2', type: 'task', title: 'Write blog post', status: 'Done', completedAt: '2026-11-14' },
    { id: 't3', type: 'task', title: 'Plan offsite', status: 'Done', completedAt: '2026-11-18' },
    { id: 'n1', type: 'journal', title: 'Daily Reflection', date: '2026-11-10', text: 'Tired but happy.' },
  ],
});
console.log('ASK', ask.status, ask.json.answer, ask.json.sources?.map((s: any) => s.id));
process.exit(0);
