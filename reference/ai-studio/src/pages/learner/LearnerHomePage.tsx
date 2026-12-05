import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Smartphone, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { AppShell } from '../../components/app/AppShell.tsx';
import { CountUpPercentage, SkeletonRows, TactileButton } from '../../components/ui/CaliboPrimitives.tsx';
import { StatusChip } from '../../components/app/StatusChip.tsx';
import { FormulaPopover } from '../../components/app/FormulaPopover.tsx';
import { formatHeaderDate, formatIstTime, formatShortDate } from '../../shared/date.ts';
import { usePWAInstall } from '../../hooks/usePWAInstall.ts';

interface LearnerDashboardData {
  today: string;
  learner: { name: string; code: string };
  activeBatch: { batch_id: number; batch_code: string; batch_name: string; course: string } | null;
  stats: {
    workingDays: number;
    present: number;
    late: number;
    absent: number;
    onLeave: number;
    pending: number;
    notMarked: number;
    attended: number;
    countable: number;
    percentage: number | null;
  };
  todayStatus: {
    status: string;
    markedBy: string | null;
    markedAt: string | null;
    isWorkingDay: boolean;
    nonWorkingReason: string | null;
  };
  last10Days: Array<{ date: string; status: string; note?: string | null }>;
  pendingLeaves: Array<{
    id: number;
    code: string;
    leave_type: string;
    from_date: string;
    to_date: string;
    status: string;
  }>;
}

export function LearnerHomePage() {
  const [data, setData] = useState<LearnerDashboardData | null>(null);
  const [error, setError] = useState('');
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [installDismissed, setInstallDismissed] = useState(() => {
    try {
      return localStorage.getItem('calibo_install_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [showIosGuide, setShowIosGuide] = useState(false);

  const load = () => {
    setError('');
    apiFetch<LearnerDashboardData>('/api/learner/dashboard')
      .then(setData)
      .catch((err) => setError((err as Error).message));
  };

  useEffect(() => {
    load();
  }, []);

  const dismissInstall = () => {
    setInstallDismissed(true);
    try {
      localStorage.setItem('calibo_install_dismissed', '1');
    } catch {
      // ignore
    }
  };

  const primaryCta = (
    <Link to="/learner/leaves/new">
      <TactileButton fullWidth>Apply for leave</TactileButton>
    </Link>
  );

  return (
    <AppShell
      title="Learner Dashboard"
      subtitle={
        data
          ? `${data.learner.name} · ${data.learner.code}${data.activeBatch ? ` · ${data.activeBatch.batch_name} (${data.activeBatch.course})` : ''}`
          : undefined
      }
      primaryAction={
        <Link to="/learner/leaves/new">
          <TactileButton>Apply for leave</TactileButton>
        </Link>
      }
      stickyBottomAction={primaryCta}
    >
      {error ? (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-6">
          <p className="text-[14px] text-[var(--danger)]">{error}</p>
          <button type="button" onClick={load} className="mt-3 text-[14px] underline cursor-pointer">
            Try again
          </button>
        </div>
      ) : !data ? (
        <SkeletonRows count={5} />
      ) : (
        <div className="space-y-12">
          {/* One-time phone install prompt on Learner home (Fix F10) */}
          {!isInstalled && !installDismissed && (isInstallable || isIOS) && (
            <div className="md:hidden rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Smartphone className="w-5 h-5 text-[var(--ink-2)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-[var(--ink)]">Add Calibo to your home screen</p>
                  <p className="text-[12px] text-[var(--ink-2)]">Open attendance in one tap</p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => (isInstallable ? void install() : setShowIosGuide(true))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--ink)] text-white text-[13px] font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  Install
                </button>
                <button type="button" onClick={dismissInstall} aria-label="Dismiss install prompt" className="p-1.5 text-[var(--ink-3)]">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {showIosGuide && (
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 text-[14px] text-[var(--ink-2)]">
              Tap the Share icon in Safari, then choose <strong>Add to Home Screen</strong>.
            </div>
          )}

          {/* 1st: Today's status (Serial position: most-asked question first) */}
          <section className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5 md:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[13px] text-[var(--ink-3)]">{formatHeaderDate(data.today)}</p>
                <div className="flex items-center gap-3 mt-1.5">
                  <StatusChip status={data.todayStatus.status} />
                  <span className="text-[14px] text-[var(--ink-2)]">
                    {data.todayStatus.markedBy
                      ? `Marked by ${data.todayStatus.markedBy} at ${formatIstTime(data.todayStatus.markedAt)}`
                      : data.todayStatus.nonWorkingReason
                      ? data.todayStatus.nonWorkingReason
                      : 'Not marked yet today'}
                  </span>
                </div>
              </div>
              <Link
                to="/learner/calendar"
                className="text-[14px] text-[var(--ink)] hover:underline underline-offset-4 shrink-0"
              >
                Open monthly calendar
              </Link>
            </div>
          </section>

          {/* 2nd: Overall attendance % with count-up once per day & formula */}
          <section>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[var(--rule)]">
              <div>
                <p className="text-[13px] text-[var(--ink-3)] mb-2">Overall attendance</p>
                <div className="text-[56px] leading-[56px] font-[360] tracking-[-0.03em] tabular-nums text-[var(--ink)]">
                  <CountUpPercentage
                    value={data.stats.percentage}
                    animateOnceKey={`calibo_pct_seen_${data.today}_${data.learner.code}`}
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="text-[14px] text-[var(--ink-2)]">
                    {data.stats.countable > 0
                      ? `${data.stats.attended} of ${data.stats.countable} marked days`
                      : 'Your attendance appears after your first class'}
                  </span>
                  <FormulaPopover stats={data.stats} />
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-5 gap-6">
                {[
                  ['Working', data.stats.workingDays],
                  ['Present', data.stats.present],
                  ['Late', data.stats.late],
                  ['Absent', data.stats.absent],
                  ['On leave', data.stats.onLeave],
                ].map(([label, val]) => (
                  <div key={String(label)}>
                    <p className="text-[13px] text-[var(--ink-3)]">{label}</p>
                    <p className="text-[20px] font-code tabular-nums text-[var(--ink)] mt-0.5">{val}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 3rd: Last 10 days strip */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[15px] font-[560] text-[var(--ink)]">Last 10 days</h2>
              <Link to="/learner/attendance" className="text-[13px] text-[var(--ink-2)] hover:text-[var(--ink)] underline underline-offset-4">
                Full list
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {data.last10Days.map((d) => (
                <div
                  key={d.date}
                  className="rounded-[8px] border border-[var(--rule)] bg-[var(--sheet)] px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="text-[13px] font-code text-[var(--ink-2)]">{formatShortDate(d.date)}</span>
                  <StatusChip status={d.status} compact />
                </div>
              ))}
            </div>
          </section>

          {/* Pending leave applications */}
          {data.pendingLeaves.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[15px] font-[560] text-[var(--ink)]">Pending leave applications</h2>
                <Link to="/learner/leaves" className="text-[13px] text-[var(--ink-2)] hover:text-[var(--ink)] underline underline-offset-4">
                  All applications
                </Link>
              </div>
              <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
                {data.pendingLeaves.map((lv) => (
                  <Link
                    key={lv.id}
                    to={`/learner/leaves/${lv.id}`}
                    className="px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--paper)] transition-colors"
                  >
                    <div>
                      <p className="text-[15px] font-medium text-[var(--ink)]">
                        {formatShortDate(lv.from_date)}
                        {lv.to_date !== lv.from_date ? ` – ${formatShortDate(lv.to_date)}` : ''}
                      </p>
                      <p className="text-[13px] text-[var(--ink-2)]">
                        {lv.code} · {lv.leave_type === 'HALF_DAY' ? 'Half day' : 'Full day'}
                      </p>
                    </div>
                    <StatusChip status="PENDING_LEAVE" />
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </AppShell>
  );
}
