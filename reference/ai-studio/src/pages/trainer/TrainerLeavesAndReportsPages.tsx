import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Download, FileText, Paperclip } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { useToast } from '../../lib/toastContext.tsx';
import { AppShell } from '../../components/app/AppShell.tsx';
import { DetailSheet } from '../../components/app/DetailSheet.tsx';
import { EmptyState, SecondaryButton, SkeletonRows, StampBadge, TactileButton } from '../../components/ui/CaliboPrimitives.tsx';
import { StatusChip } from '../../components/app/StatusChip.tsx';
import { formatIstDateTime, formatShortDate, getIstToday, getIstYearMonth } from '../../shared/date.ts';
import { formatPercentage } from '../../shared/percentage.ts';

interface TrainerLeaveRow {
  id: number;
  code: string;
  learner_id: number;
  learner_name: string;
  learner_code: string;
  batch_id: number;
  batch_name: string;
  leave_type: string;
  from_date: string;
  to_date: string;
  reason: string;
  status: string;
  applied_at: string;
  hasDocument: boolean;
  isOverdue: boolean;
  learnerStats: { percentage: number | null };
}

interface LeaveDetailData {
  leave: {
    id: number;
    code: string;
    learner_name: string;
    learner_code: string;
    batch_name: string;
    leave_type: string;
    from_date: string;
    to_date: string;
    reason: string;
    status: string;
    applied_at: string;
    decided_at: string | null;
    decided_by_name: string | null;
    remarks: string | null;
    hasDocument: boolean;
    document_name: string | null;
    workingDaysCount: number;
  };
  learnerStats: { percentage: number | null; present: number; late: number; absent: number; countable: number };
  pastLeaves: Array<{ id: number; code: string; from_date: string; to_date: string; status: string }>;
}

export function TrainerLeavesPage() {
  const { id: paramId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [statusTab, setStatusTab] = useState('PENDING');
  const [batchFilter, setBatchFilter] = useState<number | ''>('');
  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);
  const [leaves, setLeaves] = useState<TrainerLeaveRow[] | null>(null);
  const [counts, setCounts] = useState({ PENDING: 0, APPROVED: 0, REJECTED: 0, CANCELLED: 0 });
  const [selectedId, setSelectedId] = useState<number | null>(paramId ? Number(paramId) : null);
  const [detail, setDetail] = useState<LeaveDetailData | null>(null);
  const [remarks, setRemarks] = useState('');
  const [deciding, setDeciding] = useState(false);

  useEffect(() => {
    apiFetch<{ batches: Array<{ id: number; name: string }> }>('/api/trainer/batches')
      .then((d) => setBatches(d.batches))
      .catch(() => {});
  }, []);

  const loadList = () => {
    const q = new URLSearchParams({ status: statusTab });
    if (batchFilter) q.set('batchId', String(batchFilter));
    apiFetch<{ leaves: TrainerLeaveRow[]; counts: typeof counts }>(`/api/trainer/leaves?${q.toString()}`)
      .then((d) => {
        setLeaves(d.leaves);
        setCounts(d.counts);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadList();
  }, [statusTab, batchFilter]);

  useEffect(() => {
    if (paramId) setSelectedId(Number(paramId));
  }, [paramId]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    setRemarks('');
    apiFetch<LeaveDetailData>(`/api/trainer/leaves/${selectedId}`).then(setDetail).catch(() => {});
  }, [selectedId]);

  const handleDecide = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!selectedId) return;
    setDeciding(true);
    try {
      await apiFetch(`/api/trainer/leaves/${selectedId}/decide`, {
        method: 'POST',
        json: { decision, remarks },
      });
      showToast(decision === 'APPROVED' ? 'Leave approved.' : 'Leave rejected.');
      setSelectedId(null);
      if (paramId) navigate('/trainer/leaves');
      loadList();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setDeciding(false);
    }
  };

  return (
    <AppShell title={paramId ? 'Approve/Reject Leave' : 'Leave Requests'} subtitle="Review leave requests for your assigned batches.">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap gap-1.5">
          {(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusTab(tab)}
              className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium border transition-colors cursor-pointer ${
                statusTab === tab
                  ? 'bg-[var(--ink)] text-white border-[var(--ink)]'
                  : 'bg-[var(--sheet)] text-[var(--ink-2)] border-[var(--rule)] hover:bg-[var(--tint)]'
              }`}
            >
              {tab.charAt(0) + tab.slice(1).toLowerCase()} ({counts[tab]})
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by batch"
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value ? Number(e.target.value) : '')}
          className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
        >
          <option value="">All my batches</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {!leaves ? (
        <SkeletonRows count={5} />
      ) : leaves.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No leave requests waiting"
          description="You are all caught up for this filter."
        />
      ) : (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
          {leaves.map((lv) => (
            <div
              key={lv.id}
              onClick={() => setSelectedId(lv.id)}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--paper)] transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-[15px] font-medium text-[var(--ink)]">{lv.learner_name}</span>
                  <span className="text-[12px] font-code text-[var(--ink-3)]">{lv.code}</span>
                  <StampBadge status={lv.status} />
                  {lv.isOverdue && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--st-absent-tint)] text-[var(--st-absent-text)]">
                      Starts today
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-[var(--ink-2)] mt-1">
                  {lv.batch_name} · {formatShortDate(lv.from_date)}
                  {lv.to_date !== lv.from_date ? ` – ${formatShortDate(lv.to_date)}` : ''} · Current {formatPercentage(lv.learnerStats.percentage)}
                </p>
                <p className="text-[14px] text-[var(--ink)] mt-1 truncate">{lv.reason}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <SecondaryButton onClick={() => setSelectedId(lv.id)}>Review</SecondaryButton>
              </div>
            </div>
          ))}
        </div>
      )}

      <DetailSheet
        open={Boolean(selectedId)}
        onClose={() => {
          setSelectedId(null);
          if (paramId) navigate('/trainer/leaves');
        }}
        title={detail ? `${detail.leave.learner_name} · ${detail.leave.code}` : 'Leave details'}
        subtitle={detail ? `${detail.leave.batch_name} · ${detail.leave.workingDaysCount} working day(s)` : undefined}
        footer={
          detail?.leave.status === 'PENDING' ? (
            <div className="grid grid-cols-2 gap-3">
              <SecondaryButton
                danger
                disabled={deciding || remarks.trim().length < 2}
                onClick={() => handleDecide('REJECTED')}
              >
                Reject leave
              </SecondaryButton>
              <TactileButton fullWidth loading={deciding} onClick={() => handleDecide('APPROVED')}>
                Approve leave
              </TactileButton>
            </div>
          ) : undefined
        }
      >
        {detail && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] text-[var(--ink-3)]">Dates</p>
                <p className="text-[16px] font-medium mt-0.5">
                  {formatShortDate(detail.leave.from_date)}
                  {detail.leave.to_date !== detail.leave.from_date ? ` – ${formatShortDate(detail.leave.to_date)}` : ''}
                </p>
              </div>
              <StampBadge status={detail.leave.status} />
            </div>

            <div>
              <p className="text-[13px] text-[var(--ink-3)] mb-1">Reason</p>
              <p className="text-[15px] text-[var(--ink)]">{detail.leave.reason}</p>
            </div>

            {detail.leave.hasDocument && (
              <a
                href={`/api/common/leaves/${detail.leave.id}/document`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-[14px] text-[var(--ink)] underline underline-offset-4"
              >
                <Paperclip className="w-4 h-4" />
                <span>{detail.leave.document_name}</span>
              </a>
            )}

            <div className="rounded-[8px] border border-[var(--rule)] bg-[var(--paper)] p-4 flex items-center justify-between">
              <div>
                <p className="text-[13px] text-[var(--ink-3)]">Learner's current attendance</p>
                <p className="text-[22px] font-code tabular-nums font-medium mt-0.5">
                  {formatPercentage(detail.learnerStats.percentage)}
                </p>
              </div>
              <p className="text-[13px] text-[var(--ink-2)] font-code">
                {detail.learnerStats.present + detail.learnerStats.late} / {detail.learnerStats.countable} days
              </p>
            </div>

            {detail.pastLeaves.length > 0 && (
              <div>
                <p className="text-[13px] text-[var(--ink-3)] mb-2">Past leaves (last 3)</p>
                <div className="divide-y divide-[var(--rule)] border border-[var(--rule)] rounded-[8px]">
                  {detail.pastLeaves.map((pl) => (
                    <div key={pl.id} className="px-3.5 py-2.5 flex items-center justify-between text-[13px]">
                      <span>
                        {pl.code} · {formatShortDate(pl.from_date)}
                      </span>
                      <StampBadge status={pl.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detail.leave.status === 'PENDING' ? (
              <div>
                <label htmlFor="tr-remarks" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
                  Remarks (required if rejecting; optional on approval)
                </label>
                <textarea
                  id="tr-remarks"
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder={`Tell ${detail.leave.learner_name.split(' ')[0]} why (they'll see this)`}
                  className="w-full rounded-[6px] border border-[var(--rule-strong)] px-3 py-2 text-[14px]"
                />
              </div>
            ) : (
              <div className="text-[13px] text-[var(--ink-2)]">
                Decided by {detail.leave.decided_by_name} on {formatIstDateTime(detail.leave.decided_at)}
                {detail.leave.remarks && <p className="mt-1 text-[var(--ink)]">Remarks: {detail.leave.remarks}</p>}
              </div>
            )}
          </div>
        )}
      </DetailSheet>
    </AppShell>
  );
}

export function TrainerReportsPage() {
  const [tab, setTab] = useState<'monthly' | 'daily' | 'batches'>('monthly');
  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);
  const [batchId, setBatchId] = useState(0);
  const [month, setMonth] = useState(getIstYearMonth());
  const [date, setDate] = useState(getIstToday());
  const [report, setReport] = useState<any>(null);

  useEffect(() => {
    apiFetch<{ batches: Array<{ id: number; name: string }> }>('/api/trainer/batches')
      .then((d) => {
        setBatches(d.batches);
        if (d.batches[0]) setBatchId(d.batches[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (tab !== 'batches' && !batchId) return;
    setReport(null);
    const url =
      tab === 'monthly'
        ? `/api/trainer/reports/monthly?batchId=${batchId}&month=${month}`
        : tab === 'daily'
        ? `/api/trainer/reports/daily?batchId=${batchId}&date=${date}`
        : `/api/trainer/reports/batches?month=${month}`;
    apiFetch(url).then(setReport).catch(() => {});
  }, [tab, batchId, month, date]);

  const exportUrl = (format: 'xlsx' | 'csv') =>
    `/api/trainer/reports/export?type=${tab}&format=${format}&batchId=${batchId}&month=${month}&date=${date}`;

  return (
    <AppShell
      title="Batch Attendance Reports"
      subtitle="Reports scoped to your assigned batches."
      primaryAction={
        report ? (
          <a href={exportUrl('xlsx')}>
            <TactileButton>
              <Download className="w-4 h-4" />
              Export Excel
            </TactileButton>
          </a>
        ) : (
          <TactileButton disabled>
            <Download className="w-4 h-4" />
            Export Excel
          </TactileButton>
        )
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex gap-1.5">
          {(
            [
              ['monthly', 'Monthly'],
              ['daily', 'Daily'],
              ['batches', 'Batch-wise'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-4 py-1.5 rounded-full text-[13px] font-medium border cursor-pointer ${
                tab === k ? 'bg-[var(--ink)] text-white border-[var(--ink)]' : 'bg-[var(--sheet)] text-[var(--ink-2)] border-[var(--rule)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {tab !== 'batches' && (
            <select
              aria-label="Select batch"
              value={batchId}
              onChange={(e) => setBatchId(Number(e.target.value))}
              className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          {tab === 'daily' ? (
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
            />
          ) : (
            <input
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
            />
          )}
          {report ? (
            <a href={exportUrl('csv')}>
              <SecondaryButton>CSV</SecondaryButton>
            </a>
          ) : (
            <SecondaryButton disabled>CSV</SecondaryButton>
          )}
        </div>
      </div>

      {!report ? (
        <SkeletonRows count={6} />
      ) : tab === 'monthly' ? (
        <div className="space-y-4">
          {report.unmarkedDaysCount > 0 && (
            <div className="rounded-[8px] border border-[var(--rule)] bg-[var(--accent-soft)] px-4 py-2.5 text-[14px] text-[var(--ink)]">
              Includes {report.unmarkedDaysCount} working day{report.unmarkedDaysCount > 1 ? 's' : ''} not yet fully marked.
            </div>
          )}
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--tint)] border-b border-[var(--rule)] text-[13px] text-[var(--ink-2)]">
                  <th className="py-3 px-4 font-medium">Learner</th>
                  <th className="py-3 px-3 font-medium text-right">Work</th>
                  <th className="py-3 px-3 font-medium text-right">Present</th>
                  <th className="py-3 px-3 font-medium text-right">Late</th>
                  <th className="py-3 px-3 font-medium text-right">Absent</th>
                  <th className="py-3 px-3 font-medium text-right">Leave</th>
                  <th className="py-3 px-4 font-medium text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)] text-[14px]">
                {report.learnerRows.map((r: any) => (
                  <tr key={r.learnerId} className="hover:bg-[var(--paper)]">
                    <td className="py-3 px-4">
                      <span className="font-medium text-[var(--ink)]">{r.name}</span>
                      <span className="block text-[12px] font-code text-[var(--ink-3)]">{r.code}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-code">{r.workingDays}</td>
                    <td className="py-3 px-3 text-right font-code">{r.present}</td>
                    <td className="py-3 px-3 text-right font-code">{r.late}</td>
                    <td className="py-3 px-3 text-right font-code">{r.absent}</td>
                    <td className="py-3 px-3 text-right font-code">{r.onLeave}</td>
                    <td className="py-3 px-4 text-right font-code font-medium">{formatPercentage(r.percentage)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'daily' ? (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
          {report.rows.map((r: any) => (
            <div key={r.learnerId} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <div>
                <p className="text-[15px] font-medium">{r.name}</p>
                <p className="text-[12px] font-code text-[var(--ink-3)]">{r.code}</p>
              </div>
              <StatusChip status={r.status} />
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--tint)] border-b border-[var(--rule)] text-[13px] text-[var(--ink-2)]">
                <th className="py-3 px-4 font-medium">Batch</th>
                <th className="py-3 px-3 font-medium text-right">Learners</th>
                <th className="py-3 px-3 font-medium text-right">Present</th>
                <th className="py-3 px-3 font-medium text-right">Absent</th>
                <th className="py-3 px-3 font-medium text-right">On leave</th>
                <th className="py-3 px-4 font-medium text-right">Average %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)] text-[14px]">
              {report.rows.map((r: any) => (
                <tr key={r.batchId}>
                  <td className="py-3 px-4 font-medium">{r.name}</td>
                  <td className="py-3 px-3 text-right font-code">{r.learners}</td>
                  <td className="py-3 px-3 text-right font-code">{r.present + r.late}</td>
                  <td className="py-3 px-3 text-right font-code">{r.absent}</td>
                  <td className="py-3 px-3 text-right font-code">{r.onLeave}</td>
                  <td className="py-3 px-4 text-right font-code font-medium">{formatPercentage(r.percentage)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
