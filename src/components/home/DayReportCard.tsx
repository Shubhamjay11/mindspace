import React, { useEffect, useRef, useState } from 'react';
import { History, Loader2, Moon, Sparkles, ThumbsUp, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { writeDayReportWithAI } from '../../services/aiService';
import { Review } from '../../types/mindspace';
import { addDaysToDateKey, formatReadableDate, getLocalDateKey } from '../../utils/date';
import { dayFacts, dayReportDue } from '../../utils/insights';
import { BottomSheet } from '../ui/BottomSheet';
import { STANDING_TONE } from '../screens/GoalsScreen';

const isReport = (r: Review) => r.type === 'daily' && Boolean(r.aiSummary);

const timeLabel = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

export const DayReportCard: React.FC = () => {
  const { db, saveReview, navigateTo } = useApp();
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const autoTried = useRef<string | null>(null);

  const todayKey = getLocalDateKey();
  const reports = db.reviews.filter(isReport).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const latest = reports.find((r) => r.dateKey === todayKey || r.dateKey === addDaysToDateKey(todayKey, -1));
  const due = dayReportDue(db);
  const reportTime = db.settings.dayReportTime || '21:00';

  const write = async (dateKey: string) => {
    if (writing) return;
    setWriting(true);
    setError('');
    try {
      const facts = dayFacts(db, dateKey);
      const res = await writeDayReportWithAI(facts, dateKey);
      await saveReview({
        type: 'daily',
        dateKey,
        aiSummary: res.standing,
        keyAccomplishments: res.wentWell || [],
        attentionAreas: res.toImprove || [],
        goalStatuses: facts.goals,
        statsSnapshot: {
          completedCount: facts.finishedToday.length,
          pendingCount: facts.plannedTodayNotDone.length,
          overdueCount: facts.overdue.length,
          ideasCaptured: facts.ideasToday.length,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not write the report.');
    } finally {
      setWriting(false);
    }
  };

  // Write it once, automatically, when it's due.
  useEffect(() => {
    if (due && autoTried.current !== due) {
      autoTried.current = due;
      write(due);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due]);

  return (
    <section aria-labelledby="report-heading" className="rounded-[28px] bg-mood-soft p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="report-heading" className="font-display text-[20px] font-extrabold text-ink">
            Your Day Report
          </h3>
          {latest && <p className="text-[13px] font-bold text-mood-ink">{latest.dateKey === todayKey ? 'Today' : 'Yesterday'} · {formatReadableDate(latest.dateKey)}</p>}
        </div>
        {reports.length > 0 && (
          <button type="button" onClick={() => setHistoryOpen(true)} className="min-h-[44px] -mr-2 px-3 rounded-2xl text-[14px] font-bold text-mood-ink hover:bg-surface/60 inline-flex items-center gap-1.5">
            <History className="w-4 h-4" /> Past reports
          </button>
        )}
      </div>

      {writing ? (
        <p className="mt-4 flex items-center gap-2 text-[15px] font-semibold text-ink-2">
          <Loader2 className="w-5 h-5 animate-spin text-mood-ink" /> Looking back at your day…
        </p>
      ) : latest ? (
        <ReportBody report={latest} />
      ) : (
        <div className="mt-3 flex items-start gap-3">
          <Moon className="w-5 h-5 mt-0.5 shrink-0 text-mood-ink" />
          <p className="text-[15px] text-ink-2">
            Arrives each evening after {timeLabel(reportTime)}: what you did well, what to improve, and where you stand on your goals.
          </p>
        </div>
      )}

      {error && !writing && (
        <div className="mt-3 rounded-2xl bg-surface/70 px-4 py-3">
          <p className="text-[14px] font-semibold text-goals-ink">{error}</p>
          {/sign in|verify/i.test(error) && (
            <button type="button" onClick={() => navigateTo('settings', { focusSection: 'cloud-sync' })} className="mt-1 text-[14px] font-bold text-accent-ink hover:underline">
              Go to sign-in
            </button>
          )}
        </div>
      )}

      {!writing && (!latest || (error && latest.dateKey !== todayKey)) && (
        <button
          type="button"
          onClick={() => write(todayKey)}
          className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-surface px-4 text-[14px] font-bold text-mood-ink"
        >
          <Sparkles className="w-4 h-4" /> {error ? 'Try again' : 'Write today’s report now'}
        </button>
      )}

      <BottomSheet open={historyOpen} onClose={() => setHistoryOpen(false)} title="Past Day Reports">
        <ul className="space-y-5">
          {reports.map((r) => (
            <li key={r.id} className="rounded-[20px] bg-subtle p-4">
              <p className="text-[13px] font-extrabold text-mood-ink">{formatReadableDate(r.dateKey)}</p>
              <ReportBody report={r} compact />
            </li>
          ))}
        </ul>
      </BottomSheet>
    </section>
  );
};

const ReportBody: React.FC<{ report: Review; compact?: boolean }> = ({ report, compact }) => (
  <div className={compact ? 'mt-1 space-y-3' : 'mt-3 space-y-4'}>
    <p className={`${compact ? 'text-[15px]' : 'text-[17px]'} font-bold text-ink leading-snug`}>{report.aiSummary}</p>
    <div className={`grid gap-3 ${compact ? '' : 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2'}`}>
      {report.keyAccomplishments.length > 0 && (
        <div className={compact ? '' : 'rounded-[20px] bg-surface/70 p-4'}>
          <p className="flex items-center gap-1.5 text-[13px] font-extrabold text-health-ink">
            <ThumbsUp className="w-4 h-4" /> What you did well
          </p>
          <ul className="mt-1.5 space-y-1.5 text-[15px] text-ink">
            {report.keyAccomplishments.map((p) => (
              <li key={p} className="flex gap-2">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-health" />
                {p}
              </li>
            ))}
          </ul>
        </div>
      )}
      {report.attentionAreas.length > 0 && (
        <div className={compact ? '' : 'rounded-[20px] bg-surface/70 p-4'}>
          <p className="flex items-center gap-1.5 text-[13px] font-extrabold text-goals-ink">
            <TrendingUp className="w-4 h-4" /> What to improve
          </p>
          <ul className="mt-1.5 space-y-1.5 text-[15px] text-ink">
            {report.attentionAreas.map((p) => (
              <li key={p} className="flex gap-2">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-goals" />
                {p}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
    {report.goalStatuses && report.goalStatuses.length > 0 && (
      <div>
        <p className="text-[13px] font-extrabold text-ink-2">Your goals</p>
        <ul className="mt-1.5 space-y-1.5">
          {report.goalStatuses.map((g) => (
            <li key={g.goalId} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[15px]">
              <span className="font-bold text-ink">{g.name}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-extrabold ${STANDING_TONE[g.status]}`}>
                {g.status === 'on track' ? 'On track' : g.status === 'behind' ? 'Behind' : 'No activity'}
              </span>
              <span className="text-[13px] text-muted">{g.reason}</span>
            </li>
          ))}
        </ul>
      </div>
    )}
  </div>
);
