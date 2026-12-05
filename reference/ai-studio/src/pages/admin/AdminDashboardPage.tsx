import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { useToast } from '../../lib/toastContext.tsx';
import { AppShell } from '../../components/app/AppShell.tsx';
import { DetailSheet } from '../../components/app/DetailSheet.tsx';
import { SecondaryButton, SkeletonRows, StampBadge, TactileButton } from '../../components/ui/CaliboPrimitives.tsx';
import { formatHeaderDate, formatIstDateTime, formatIstTime, formatShortDate } from '../../shared/date.ts';
import { formatPercentage } from '../../shared/percentage.ts';

interface DashboardData {
  today: string;
  stats: {
    learnersCount: number;
    trainersCount: number;
    activeBatchesCount: number;
    presentToday: number;
    presentOnlyToday: number;
    lateToday: number;
    absentToday: number;
    onLeaveToday: number;
    pendingLeavesCount: number;
    pendingRequestsCount: number;
    academyPercentage: number | null;
    academyLastMonthPercentage: number | null;
  };
  needsYou: {
    unmarkedBatches: Array<{ batchId: number; code: string; name: string; trainerName: string; notMarkedCount: number }>;
    pendingLeavesCount: number;
    pendingRequestsCount: number;
  };
  todayByBatch: Array<{
    batchId: number;
    code: string;
    name: string;
    trainerName: string;
    isWorkingToday: boolean;
    nonWorkingReason: string | null;
    eligibleLearners: number;
    markedCount: number;
    notMarkedCount: number;
    isFullyMarked: boolean;
    present: number;
    late: number;
    absent: number;
    onLeave: number;
    lastMarkedAt: string | null;
  }>;
  pendingLeaves: Array<{
    id: number;
    code: string;
    leave_type: string;
    from_date: string;
    to_date: string;
    reason: string;
    learner_id: number;
    learner_name: string;
    learner_code: string;
    batch_id: number;
    batch_name: string;
    isOverdue: boolean;
    learnerPercentage: number | null;
  }>;
  trend: Array<{ date: string; percentage: number | null; countable: number }>;
  recentActivity: Array<{ id: number; verb: string; object_type: string; object_id: string; summary: string; created_at: string }>;
}

function TrendSvgChart({ points }: { points: Array<{ date: string; percentage: number | null; countable: number }> }) {
  const valid = points
    .map((p, idx) => ({ ...p, idx }))
    .filter((p): p is { date: string; percentage: number; countable: number; idx: number } => p.percentage !== null);

  if (valid.length === 0) {
    return (
      <div className="h-[180px] flex items-center justify-center text-[14px] text-[var(--ink-3)]">
        No marked working days in the last 30 days.
      </div>
    );
  }

  const width = 680;
  const height = 180;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const toX = (idx: number) => padL + (points.length <= 1 ? innerW / 2 : (idx / (points.length - 1)) * innerW);
  const toY = (pct: number) => padT + innerH - (Math.max(0, Math.min(100, pct)) / 100) * innerH;

  const pathD = valid.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.idx).toFixed(1)} ${toY(p.percentage).toFixed(1)}`).join(' ');

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[480px] h-[180px]" role="img" aria-label="30-day attendance trend">
        {[0, 50, 75, 100].map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="var(--rule)" strokeWidth="1" strokeDasharray={tick === 75 ? '3 3' : undefined} />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--ink-3)" className="font-code">
                {tick}%
              </text>
            </g>
          );
        })}

        <path d={pathD} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

        {valid.map((p) => (
          <g key={p.date}>
            <circle cx={toX(p.idx)} cy={toY(p.percentage)} r="3.5" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.75">
              <title>{`${formatShortDate(p.date)}: ${p.percentage}% (${p.countable} marked)`}</title>
            </circle>
          </g>
        ))}

        {/* X axis start, middle, end labels */}
        {[0, Math.floor((points.length - 1) / 2), points.length - 1]
          .filter((idx, i, arr) => points[idx] && arr.indexOf(idx) === i)
          .map((idx) => (
            <text key={idx} x={toX(idx)} y={height - 6} textAnchor="middle" fontSize="11" fill="var(--ink-3)">
              {formatShortDate(points[idx].date)}
            </text>
          ))}
      </svg>
    </div>
  );
}

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [selectedLeaveId, setSelectedLeaveId] = useState<number | null>(null);
  const [leaveDetail, setLeaveDetail] = useState<any>(null);
  const [remarks, setRemarks] = useState('');
  const [deciding, setDeciding] = useState(false);

  const load = () => {
    apiFetch<DashboardData>('/api/admin/dashboard').then(setData).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!selectedLeaveId) {
      setLeaveDetail(null);
      return;
    }
    setRemarks('');
    apiFetch(`/api/admin/leaves/${selectedLeaveId}`).then(setLeaveDetail).catch(() => {});
  }, [selectedLeaveId]);

  const handleDecideLeave = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!selectedLeaveId) return;
    setDeciding(true);
    try {
      await apiFetch(`/api/admin/leaves/${selectedLeaveId}/decide`, {
        method: 'POST',
        json: { decision, remarks },
      });
      showToast(decision === 'APPROVED' ? 'Leave approved.' : 'Leave rejected.');
      setSelectedLeaveId(null);
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setDeciding(false);
    }
  };

  if (!data) {
    return (
      <AppShell title="Admin Dashboard" subtitle="Loading academy register…">
        <SkeletonRows count={6} />
      </AppShell>
    );
  }

  const hasNeedsYou =
    data.needsYou.unmarkedBatches.length > 0 || data.needsYou.pendingLeavesCount > 0 || data.needsYou.pendingRequestsCount > 0;

  return (
    <AppShell
      title="Admin Dashboard"
      subtitle={`${formatHeaderDate(data.today)} · Calibo AI Academy`}
      primaryAction={
        <TactileButton onClick={() => navigate('/admin/reports/monthly')}>View monthly report</TactileButton>
      }
    >
      <div className="space-y-8">
        {/* Needs-you bar (E1) */}
        {hasNeedsYou && (
          <section
            aria-label="Needs your attention"
            className="rounded-[12px] border border-[var(--rule-strong)] bg-[var(--accent-soft)] px-5 py-4 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[var(--ink)] shrink-0 mt-0.5" />
              <div className="text-[14px] text-[var(--ink)] space-y-1">
                <p className="font-medium">Needs you today</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[var(--ink-2)]">
                  {data.needsYou.unmarkedBatches.length > 0 && (
                    <Link to={`/admin/attendance?batchId=${data.needsYou.unmarkedBatches[0].batchId}&date=${data.today}`} className="underline text-[var(--ink)]">
                      {data.needsYou.unmarkedBatches.length} batch{data.needsYou.unmarkedBatches.length > 1 ? 'es' : ''} not marked yet
                    </Link>
                  )}
                  {data.needsYou.pendingLeavesCount > 0 && (
                    <Link to="/admin/leaves" className="underline text-[var(--ink)]">
                      {data.needsYou.pendingLeavesCount} pending leave{data.needsYou.pendingLeavesCount > 1 ? 's' : ''}
                    </Link>
                  )}
                  {data.needsYou.pendingRequestsCount > 0 && (
                    <Link to="/admin/requests" className="underline text-[var(--ink)]">
                      {data.needsYou.pendingRequestsCount} open request{data.needsYou.pendingRequestsCount > 1 ? 's' : ''}
                    </Link>
                  )}
                </div>
              </div>
            </div>
            <Link to="/admin/leaves">
              <SecondaryButton>Review queue</SecondaryButton>
            </Link>
          </section>
        )}

        {/* 8 BRD Metrics */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
            <p className="text-[13px] text-[var(--ink-2)]">Academy % this month</p>
            <p className="text-[28px] font-code tabular-nums font-medium mt-1">
              {formatPercentage(data.stats.academyPercentage)}
            </p>
            <p className="text-[12px] text-[var(--ink-3)] mt-1">
              Last month: <span className="font-code">{formatPercentage(data.stats.academyLastMonthPercentage)}</span>
            </p>
          </div>
          <Link to="/admin/learners" className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 hover:bg-[var(--paper)] transition-colors">
            <p className="text-[13px] text-[var(--ink-2)]">Total learners</p>
            <p className="text-[28px] font-code tabular-nums font-medium mt-1">{data.stats.learnersCount}</p>
            <p className="text-[12px] text-[var(--ink-3)] mt-1">{data.stats.trainersCount} active trainers</p>
          </Link>
          <Link to="/admin/batches" className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 hover:bg-[var(--paper)] transition-colors">
            <p className="text-[13px] text-[var(--ink-2)]">Active batches</p>
            <p className="text-[28px] font-code tabular-nums font-medium mt-1">{data.stats.activeBatchesCount}</p>
            <p className="text-[12px] text-[var(--ink-3)] mt-1">Running this term</p>
          </Link>
          <Link to="/admin/attendance" className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 hover:bg-[var(--paper)] transition-colors">
            <p className="text-[13px] text-[var(--ink-2)]">Present today</p>
            <p className="text-[28px] font-code tabular-nums font-medium mt-1 text-[var(--st-present-text)]">
              {data.stats.presentToday}
            </p>
            <p className="text-[12px] text-[var(--ink-3)] mt-1">Includes {data.stats.lateToday} late</p>
          </Link>
          <Link to="/admin/reports/daily" className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 hover:bg-[var(--paper)] transition-colors">
            <p className="text-[13px] text-[var(--ink-2)]">Absent today</p>
            <p className="text-[24px] font-code tabular-nums font-medium mt-1 text-[var(--st-absent-text)]">
              {data.stats.absentToday}
            </p>
          </Link>
          <Link to="/admin/leaves?status=APPROVED" className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 hover:bg-[var(--paper)] transition-colors">
            <p className="text-[13px] text-[var(--ink-2)]">On leave today</p>
            <p className="text-[24px] font-code tabular-nums font-medium mt-1 text-[var(--st-leave-text)]">
              {data.stats.onLeaveToday}
            </p>
          </Link>
          <Link to="/admin/leaves" className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 hover:bg-[var(--paper)] transition-colors">
            <p className="text-[13px] text-[var(--ink-2)]">Pending leaves</p>
            <p className="text-[24px] font-code tabular-nums font-medium mt-1">{data.stats.pendingLeavesCount}</p>
          </Link>
          <Link to="/admin/requests" className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 hover:bg-[var(--paper)] transition-colors">
            <p className="text-[13px] text-[var(--ink-2)]">Trainer requests</p>
            <p className="text-[24px] font-code tabular-nums font-medium mt-1">{data.stats.pendingRequestsCount}</p>
          </Link>
        </section>

        {/* Today by batch */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[18px] font-medium">Today by batch</h2>
            <Link to="/admin/attendance" className="text-[13px] text-[var(--ink-2)] hover:text-[var(--ink)] underline underline-offset-4">
              Open register
            </Link>
          </div>
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
            {data.todayByBatch.map((b) => {
              const totalBar = Math.max(1, b.eligibleLearners);
              const wP = (b.present / totalBar) * 100;
              const wL = (b.late / totalBar) * 100;
              const wOL = (b.onLeave / totalBar) * 100;
              const wA = (b.absent / totalBar) * 100;
              return (
                <Link
                  key={b.batchId}
                  to={`/admin/attendance?batchId=${b.batchId}&date=${data.today}`}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--paper)] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-[15px] font-medium text-[var(--ink)]">{b.name}</span>
                      <span className="text-[12px] font-code text-[var(--ink-3)]">{b.code}</span>
                      {!b.isWorkingToday ? (
                        <span className="text-[12px] px-2 py-0.5 rounded-full bg-[var(--st-holiday-tint)] text-[var(--st-holiday-text)]">
                          {b.nonWorkingReason || 'Off day'}
                        </span>
                      ) : b.isFullyMarked ? (
                        <span className="inline-flex items-center gap-1 text-[12px] text-[var(--st-present-text)]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Submitted {b.lastMarkedAt ? formatIstTime(b.lastMarkedAt) : ''}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[12px] px-2 py-0.5 rounded-full border border-dashed border-[var(--rule-strong)] text-[var(--ink-2)]">
                          <Clock className="w-3 h-3" />
                          Not marked ({b.notMarkedCount} left)
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] text-[var(--ink-2)] mt-0.5">
                      Trainer: {b.trainerName} · {b.eligibleLearners} learners
                    </p>
                  </div>

                  {b.isWorkingToday && b.eligibleLearners > 0 && (
                    <div className="sm:w-[240px] shrink-0">
                      <div className="h-2.5 rounded-full bg-[var(--tint)] overflow-hidden flex">
                        <div style={{ width: `${wP}%`, backgroundColor: 'var(--st-present-dot)' }} />
                        <div style={{ width: `${wL}%`, backgroundColor: 'var(--st-late-dot)' }} />
                        <div style={{ width: `${wOL}%`, backgroundColor: 'var(--st-leave-dot)' }} />
                        <div style={{ width: `${wA}%`, backgroundColor: 'var(--st-absent-dot)' }} />
                      </div>
                      <p className="text-[12px] font-code text-[var(--ink-2)] mt-1 text-right">
                        {b.present}P · {b.late}L · {b.onLeave}OL · {b.absent}A
                      </p>
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        </section>

        {/* 30-day attendance trend */}
        <section className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[18px] font-medium">30-day attendance trend</h2>
            <span className="text-[12px] text-[var(--ink-3)]">Daily academy % (75% dashed line for reference)</span>
          </div>
          <TrendSvgChart points={data.trend} />
        </section>

        {/* Pending leaves + Recent activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[18px] font-medium">Pending leave requests</h2>
              <Link to="/admin/leaves" className="text-[13px] text-[var(--ink-2)] hover:text-[var(--ink)] inline-flex items-center gap-1">
                <span>All leaves</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {data.pendingLeaves.length === 0 ? (
              <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-6 text-[14px] text-[var(--ink-2)]">
                No pending leave requests right now.
              </div>
            ) : (
              <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
                {data.pendingLeaves.map((lv) => (
                  <button
                    key={lv.id}
                    type="button"
                    onClick={() => setSelectedLeaveId(lv.id)}
                    className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[var(--paper)] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14px] font-medium text-[var(--ink)]">{lv.learner_name}</span>
                        <span className="text-[12px] font-code text-[var(--ink-3)]">{lv.code}</span>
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
                    <span className="text-[13px] font-code text-[var(--ink-2)] shrink-0">
                      {formatPercentage(lv.learnerPercentage)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-[18px] font-medium mb-3">Recent activity</h2>
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
              {data.recentActivity.map((act) => (
                <div key={act.id} className="px-4 py-3 text-[13px]">
                  <p className="text-[var(--ink)]">{act.summary}</p>
                  <p className="text-[12px] text-[var(--ink-3)] font-code mt-0.5">{formatIstDateTime(act.created_at)}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Inline Leave Review DetailSheet */}
      <DetailSheet
        open={Boolean(selectedLeaveId)}
        onClose={() => setSelectedLeaveId(null)}
        title={leaveDetail ? `${leaveDetail.leave.learner_name} · ${leaveDetail.leave.code}` : 'Leave details'}
        subtitle={leaveDetail ? `${leaveDetail.leave.batch_name} · ${leaveDetail.leave.workingDaysCount} working day(s)` : undefined}
        footer={
          leaveDetail?.leave.status === 'PENDING' ? (
            <div className="grid grid-cols-2 gap-3">
              <SecondaryButton danger disabled={deciding || remarks.trim().length < 2} onClick={() => handleDecideLeave('REJECTED')}>
                Reject leave
              </SecondaryButton>
              <TactileButton fullWidth loading={deciding} onClick={() => handleDecideLeave('APPROVED')}>
                Approve leave
              </TactileButton>
            </div>
          ) : undefined
        }
      >
        {leaveDetail && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] text-[var(--ink-3)]">Leave dates</p>
                <p className="text-[16px] font-medium mt-0.5">
                  {formatShortDate(leaveDetail.leave.from_date)}
                  {leaveDetail.leave.to_date !== leaveDetail.leave.from_date ? ` – ${formatShortDate(leaveDetail.leave.to_date)}` : ''}
                </p>
              </div>
              <StampBadge status={leaveDetail.leave.status} />
            </div>
            <div>
              <p className="text-[13px] text-[var(--ink-3)] mb-1">Reason</p>
              <p className="text-[15px] text-[var(--ink)]">{leaveDetail.leave.reason}</p>
            </div>
            <div className="rounded-[8px] border border-[var(--rule)] bg-[var(--paper)] p-3.5 flex items-center justify-between">
              <span className="text-[13px] text-[var(--ink-2)]">Current attendance</span>
              <span className="text-[18px] font-code font-medium">{formatPercentage(leaveDetail.learnerStats.percentage)}</span>
            </div>
            {leaveDetail.leave.status === 'PENDING' && (
              <div>
                <label htmlFor="dash-leave-remarks" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
                  Remarks (required if rejecting)
                </label>
                <textarea
                  id="dash-leave-remarks"
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional note on approval; required on rejection"
                  className="w-full rounded-[6px] border border-[var(--rule-strong)] px-3 py-2 text-[14px]"
                />
              </div>
            )}
          </div>
        )}
      </DetailSheet>
    </AppShell>
  );
}
