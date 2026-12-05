import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { AppShell } from '../../components/app/AppShell.tsx';
import { SkeletonRows, TactileButton } from '../../components/ui/CaliboPrimitives.tsx';
import { formatHeaderDate, formatShortDate } from '../../shared/date.ts';
import { formatPercentage } from '../../shared/percentage.ts';

interface TrainerDashboardData {
  today: string;
  stats: {
    assignedBatches: number;
    learnersCount: number;
    presentToday: number;
    presentOnlyToday: number;
    lateToday: number;
    absentToday: number;
    onLeaveToday: number;
    pendingLeavesCount: number;
  };
  needsYou: {
    unmarkedBatches: Array<{ id: number; name: string; markedTodayCount: number; eligibleTodayCount: number }>;
    pendingLeavesCount: number;
  };
  batches: Array<{
    id: number;
    code: string;
    name: string;
    course: string;
    status: string;
    isPrimary: boolean;
    learnerCount: number;
    percentage: number | null;
    needsMarkingToday: boolean;
    markedTodayCount: number;
    eligibleTodayCount: number;
  }>;
  pendingLeaves: Array<{
    id: number;
    code: string;
    leave_type: string;
    from_date: string;
    to_date: string;
    reason: string;
    learner_name: string;
    batch_name: string;
    isOverdue: boolean;
    learnerPercentage: number | null;
  }>;
}

export function TrainerHomePage() {
  const [data, setData] = useState<TrainerDashboardData | null>(null);

  useEffect(() => {
    apiFetch<TrainerDashboardData>('/api/trainer/dashboard').then(setData).catch(() => {});
  }, []);

  const nextBatch = data?.needsYou.unmarkedBatches[0] || data?.batches[0];
  const markHref = nextBatch ? `/trainer/mark?batchId=${nextBatch.id}` : '/trainer/mark';

  return (
    <AppShell
      title="Trainer Dashboard"
      subtitle={data ? formatHeaderDate(data.today) : undefined}
      primaryAction={
        <Link to={markHref}>
          <TactileButton>Mark attendance</TactileButton>
        </Link>
      }
      stickyBottomAction={
        <Link to={markHref}>
          <TactileButton fullWidth>
            {data?.needsYou.unmarkedBatches[0]
              ? `Mark today: ${data.needsYou.unmarkedBatches[0].name}`
              : 'Mark attendance'}
          </TactileButton>
        </Link>
      }
    >
      {!data ? (
        <SkeletonRows count={5} />
      ) : (
        <div className="space-y-12">
          {/* Needs-you bar */}
          {(data.needsYou.unmarkedBatches.length > 0 || data.needsYou.pendingLeavesCount > 0) && (
            <section className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {data.needsYou.unmarkedBatches.map((b) => (
                  <Link
                    key={b.id}
                    to={`/trainer/mark?batchId=${b.id}`}
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-soft)] border border-[var(--rule)] px-3.5 py-1.5 text-[14px] text-[var(--ink)] hover:bg-[var(--accent)]/40 transition-colors"
                  >
                    <Clock className="w-4 h-4" />
                    <span>
                      {b.name} not marked today ({b.markedTodayCount}/{b.eligibleTodayCount})
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                ))}
                {data.needsYou.pendingLeavesCount > 0 && (
                  <Link
                    to="/trainer/leaves"
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--tint)] px-3.5 py-1.5 text-[14px] text-[var(--ink)] hover:bg-[var(--rule)] transition-colors"
                  >
                    <span>{data.needsYou.pendingLeavesCount} leave request{data.needsYou.pendingLeavesCount > 1 ? 's' : ''} waiting</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            </section>
          )}

          {/* BRD 4.2 Numbers */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6 pb-8 border-b border-[var(--rule)]">
            {[
              ['Assigned batches', data.stats.assignedBatches, 'Active cohorts'],
              ['Learners', data.stats.learnersCount, 'In your batches'],
              ['Present today', data.stats.presentToday, `${data.stats.lateToday} late`],
              ['Absent today', data.stats.absentToday, 'Marked absent'],
              ['Approved leave', data.stats.onLeaveToday, 'Today'],
              ['Pending leave', data.stats.pendingLeavesCount, 'Needs decision'],
            ].map(([label, val, hint]) => (
              <div key={String(label)}>
                <p className="text-[13px] text-[var(--ink-3)]">{label}</p>
                <p className="text-[32px] leading-[36px] font-[380] font-code tabular-nums text-[var(--ink)] mt-1">{val}</p>
                <p className="text-[12px] text-[var(--ink-2)] mt-1">{hint}</p>
              </div>
            ))}
          </section>

          {/* Batch-wise % bars */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[15px] font-[560] text-[var(--ink)]">Batch attendance</h2>
                <Link to="/trainer/batches" className="text-[13px] text-[var(--ink-2)] hover:text-[var(--ink)] underline underline-offset-4">
                  All batches
                </Link>
              </div>
              <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
                {data.batches.map((b) => (
                  <div key={b.id} className="px-4 py-4">
                    <div className="flex items-center justify-between gap-4">
                      <Link to={`/trainer/batches/${b.id}`} className="text-[15px] font-medium text-[var(--ink)] hover:underline">
                        {b.name}
                      </Link>
                      <span className="font-code tabular-nums text-[15px] font-medium text-[var(--ink)]">
                        {formatPercentage(b.percentage)}
                      </span>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-[var(--tint)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--ink)]"
                        style={{ width: `${b.percentage ?? 0}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[12px] text-[var(--ink-2)]">
                      <span>
                        {b.learnerCount} learners · {b.course}
                      </span>
                      {b.needsMarkingToday ? (
                        <Link to={`/trainer/mark?batchId=${b.id}`} className="text-[var(--ink)] font-medium underline underline-offset-4">
                          Mark today
                        </Link>
                      ) : b.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 text-[var(--st-present-text)]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Submitted today
                        </span>
                      ) : (
                        <span>{b.status}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Leave requests waiting */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[15px] font-[560] text-[var(--ink)]">Leave requests waiting</h2>
                <Link to="/trainer/leaves" className="text-[13px] text-[var(--ink-2)] hover:text-[var(--ink)] underline underline-offset-4">
                  Open inbox
                </Link>
              </div>
              {data.pendingLeaves.length === 0 ? (
                <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] px-5 py-10 text-center text-[14px] text-[var(--ink-2)]">
                  No leave requests waiting. You are caught up.
                </div>
              ) : (
                <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
                  {data.pendingLeaves.map((lv) => (
                    <Link
                      key={lv.id}
                      to={`/trainer/leaves/${lv.id}`}
                      className="px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--paper)] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[15px] font-medium text-[var(--ink)]">{lv.learner_name}</span>
                          {lv.isOverdue && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--st-absent-tint)] text-[var(--st-absent-text)]">
                              Starts today
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] text-[var(--ink-2)] mt-0.5">
                          {lv.batch_name} · {formatShortDate(lv.from_date)}
                          {lv.to_date !== lv.from_date ? ` – ${formatShortDate(lv.to_date)}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-[13px] font-code text-[var(--ink)]">{formatPercentage(lv.learnerPercentage)}</span>
                        <span className="block text-[12px] text-[var(--ink-3)]">Current %</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
