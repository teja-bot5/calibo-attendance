import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../../lib/api.ts';
import { AppShell } from '../../components/app/AppShell.tsx';
import { EmptyState, SecondaryButton, SkeletonRows, TactileButton } from '../../components/ui/CaliboPrimitives.tsx';
import { StatusChip } from '../../components/app/StatusChip.tsx';
import { formatDateWithYear, formatIstTime, formatMonthYear, formatShortDate, getIstYearMonth } from '../../shared/date.ts';
import { formatPercentage } from '../../shared/percentage.ts';
import { CheckCircle2, Users } from 'lucide-react';

export function TrainerBatchesPage() {
  const [batches, setBatches] = useState<Array<{
    id: number;
    code: string;
    name: string;
    course: string;
    start_date: string;
    end_date: string;
    status: string;
    isPrimary: boolean;
    learnerCount: number;
    stats: { percentage: number | null };
  }> | null>(null);

  useEffect(() => {
    apiFetch<{ batches: typeof batches }>('/api/trainer/batches')
      .then((d) => setBatches(d.batches))
      .catch(() => {});
  }, []);

  return (
    <AppShell title="My Assigned Batches" subtitle="Cohorts assigned to you.">
      {!batches ? (
        <SkeletonRows count={4} />
      ) : batches.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="No batches assigned yet"
          description="Ask the academy admin to assign you to a batch."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {batches.map((b) => (
            <div key={b.id} className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-code text-[var(--ink-3)]">{b.code}</span>
                  <span className="text-[12px] text-[var(--ink-2)]">{b.isPrimary ? 'Primary trainer' : 'Co-trainer'} · {b.status}</span>
                </div>
                <Link to={`/trainer/batches/${b.id}`} className="block text-[18px] font-medium text-[var(--ink)] mt-1 hover:underline">
                  {b.name}
                </Link>
                <p className="text-[14px] text-[var(--ink-2)]">{b.course}</p>
                <p className="text-[13px] text-[var(--ink-3)] mt-2">
                  {formatDateWithYear(b.start_date)} – {formatDateWithYear(b.end_date)} · {b.learnerCount} learners
                </p>
              </div>
              <div className="pt-3 border-t border-[var(--rule)] flex items-center justify-between">
                <span className="text-[20px] font-code tabular-nums font-medium">{formatPercentage(b.stats.percentage)}</span>
                <div className="flex gap-2">
                  <Link to={`/trainer/batches/${b.id}`}>
                    <SecondaryButton>Learners</SecondaryButton>
                  </Link>
                  {b.status === 'ACTIVE' && (
                    <Link to={`/trainer/mark?batchId=${b.id}`}>
                      <TactileButton>Mark</TactileButton>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}

export function TrainerBatchDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState<{
    batch: { id: number; code: string; name: string; course: string; status: string };
    stats: { percentage: number | null };
    learners: Array<{
      id: number;
      code: string;
      name: string;
      email: string;
      mobile: string;
      isActive: boolean;
      stats: { percentage: number | null; present: number; late: number; absent: number };
    }>;
  } | null>(null);

  useEffect(() => {
    apiFetch<typeof data>(`/api/trainer/batches/${id}`).then(setData).catch(() => {});
  }, [id]);

  return (
    <AppShell
      title="Batch Learner List"
      subtitle={data ? `${data.batch.name} (${data.batch.code}) · Batch attendance ${formatPercentage(data.stats.percentage)}` : undefined}
      primaryAction={
        data?.batch.status === 'ACTIVE' ? (
          <Link to={`/trainer/mark?batchId=${data.batch.id}`}>
            <TactileButton>Mark attendance</TactileButton>
          </Link>
        ) : undefined
      }
    >
      {!data ? (
        <SkeletonRows count={6} />
      ) : (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-hidden">
          <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3 bg-[var(--tint)] border-b border-[var(--rule)] text-[13px] text-[var(--ink-2)]">
            <div className="col-span-4">Learner</div>
            <div className="col-span-3">Email</div>
            <div className="col-span-2">Phone</div>
            <div className="col-span-2 text-right">Attendance %</div>
            <div className="col-span-1 text-right">Status</div>
          </div>
          <div className="divide-y divide-[var(--rule)]">
            {data.learners.map((l) => (
              <div key={l.id} className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center">
                <div className="md:col-span-4">
                  <p className="text-[15px] font-medium text-[var(--ink)]">{l.name}</p>
                  <p className="text-[12px] font-code text-[var(--ink-3)]">{l.code}</p>
                </div>
                <div className="md:col-span-3 text-[13px] text-[var(--ink-2)] truncate">{l.email}</div>
                <div className="md:col-span-2 text-[13px] font-code text-[var(--ink-2)]">{l.mobile || '—'}</div>
                <div className="md:col-span-2 md:text-right font-code tabular-nums text-[15px] font-medium">
                  {formatPercentage(l.stats.percentage)}
                </div>
                <div className="md:col-span-1 md:text-right text-[12px] text-[var(--ink-2)]">
                  {l.isActive ? 'Active' : 'Inactive'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </AppShell>
  );
}

export function TrainerHistoryPage() {
  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);
  const [batchId, setBatchId] = useState(0);
  const [month, setMonth] = useState(getIstYearMonth());
  const [days, setDays] = useState<Array<{
    date: string;
    eligible: number;
    present: number;
    late: number;
    absent: number;
    onLeave: number;
    notMarked: number;
    submitted: boolean;
    markedBy: string | null;
    markedAt: string | null;
  }> | null>(null);

  useEffect(() => {
    apiFetch<{ batches: Array<{ id: number; name: string }> }>('/api/trainer/batches')
      .then((res) => {
        setBatches(res.batches);
        if (res.batches[0]) setBatchId(res.batches[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!batchId) return;
    setDays(null);
    apiFetch<{ days: typeof days }>(`/api/trainer/history?batchId=${batchId}&month=${month}`)
      .then((res) => setDays(res.days))
      .catch(() => {});
  }, [batchId, month]);

  return (
    <AppShell title="Attendance History" subtitle="Past class days for your batches. Tap a day to open or request a fix.">
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <select
          aria-label="Select batch"
          value={batchId}
          onChange={(e) => setBatchId(Number(e.target.value))}
          className="h-[42px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
        >
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <input
          type="month"
          aria-label="Select month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="h-[42px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
        />
        <span className="text-[13px] text-[var(--ink-2)]">{formatMonthYear(month)}</span>
      </div>

      {!days ? (
        <SkeletonRows count={6} />
      ) : days.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="No working days in this month"
          description="Try selecting a different month or batch."
        />
      ) : (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
          {days.map((d) => (
            <Link
              key={d.date}
              to={`/trainer/mark?batchId=${batchId}&date=${d.date}`}
              className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--paper)] transition-colors"
            >
              <div>
                <p className="text-[15px] font-medium text-[var(--ink)]">{formatShortDate(d.date)}</p>
                <p className="text-[13px] text-[var(--ink-2)]">
                  {d.markedBy ? `Marked by ${d.markedBy} at ${formatIstTime(d.markedAt)}` : 'Not marked yet'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[13px] font-code tabular-nums text-[var(--ink-2)]">
                  {d.present} P · {d.late} L · {d.absent} A · {d.onLeave} OL
                  {d.notMarked > 0 ? ` · ${d.notMarked} unmarked` : ''}
                </span>
                {d.submitted ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-[var(--st-present-tint)] text-[var(--st-present-text)]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Submitted</span>
                  </span>
                ) : (
                  <StatusChip status="NOT_MARKED" compact />
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </AppShell>
  );
}
