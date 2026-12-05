import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, Printer } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { AppShell } from '../../components/app/AppShell.tsx';
import { SecondaryButton, SkeletonRows, TactileButton } from '../../components/ui/CaliboPrimitives.tsx';
import { StatusChip } from '../../components/app/StatusChip.tsx';
import { formatDateWithYear, formatShortDate, getIstToday, getIstYearMonth } from '../../shared/date.ts';
import { formatPercentage } from '../../shared/percentage.ts';

export type ReportMode = 'daily' | 'monthly' | 'learner' | 'batches';

const TITLES: Record<ReportMode, string> = {
  daily: 'Daily Attendance Reports',
  monthly: 'Monthly Attendance Reports',
  learner: 'Individual Learner Reports',
  batches: 'Batch-wise Report',
};

export function AdminReportsPage({ mode }: { mode: ReportMode }) {
  const navigate = useNavigate();
  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);
  const [learners, setLearners] = useState<Array<{ id: number; name: string; code: string }>>([]);
  const [batchId, setBatchId] = useState<number>(0);
  const [learnerId, setLearnerId] = useState<number>(0);
  const [date, setDate] = useState(getIstToday());
  const [month, setMonth] = useState(getIstYearMonth());
  const [report, setReport] = useState<any>(null);

  useEffect(() => {
    apiFetch<{ batches: Array<{ id: number; name: string }> }>('/api/admin/batches?status=ALL')
      .then((d) => {
        setBatches(d.batches);
        if (d.batches[0]) setBatchId(d.batches[0].id);
      })
      .catch(() => {});
    apiFetch<{ learners: Array<{ id: number; name: string; code: string }> }>('/api/admin/learners?status=ALL')
      .then((d) => {
        setLearners(d.learners);
        if (d.learners[0]) setLearnerId(d.learners[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if ((mode === 'daily' || mode === 'monthly') && !batchId) return;
    if (mode === 'learner' && !learnerId) return;
    setReport(null);
    const url =
      mode === 'daily'
        ? `/api/admin/reports/daily?batchId=${batchId}&date=${date}`
        : mode === 'monthly'
        ? `/api/admin/reports/monthly?batchId=${batchId}&month=${month}`
        : mode === 'learner'
        ? `/api/admin/reports/learner?learnerId=${learnerId}&month=${month}`
        : `/api/admin/reports/batches?month=${month}`;
    apiFetch(url).then(setReport).catch(() => {});
  }, [mode, batchId, learnerId, date, month]);

  const exportUrl = (format: 'xlsx' | 'csv') =>
    `/api/admin/reports/export?type=${mode}&format=${format}&batchId=${batchId}&month=${month}&date=${date}`;

  return (
    <AppShell
      title={TITLES[mode]}
      subtitle="Verified academy totals exported straight from the live register."
      primaryAction={
        mode === 'learner' ? (
          <TactileButton disabled={!report} onClick={() => window.print()}>
            <Printer className="w-4 h-4" />
            Print summary
          </TactileButton>
        ) : report ? (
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
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 no-print">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['monthly', 'Monthly', '/admin/reports/monthly'],
              ['daily', 'Daily', '/admin/reports/daily'],
              ['learner', 'Individual learner', '/admin/reports/learner'],
              ['batches', 'Batch-wise', '/admin/reports/batches'],
            ] as const
          ).map(([k, label, to]) => (
            <button
              key={k}
              type="button"
              onClick={() => navigate(to)}
              className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium border cursor-pointer ${
                mode === k ? 'bg-[var(--ink)] text-white border-[var(--ink)]' : 'bg-[var(--sheet)] text-[var(--ink-2)] border-[var(--rule)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(mode === 'daily' || mode === 'monthly') && (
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
          {mode === 'learner' && (
            <select
              aria-label="Select learner"
              value={learnerId}
              onChange={(e) => setLearnerId(Number(e.target.value))}
              className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
            >
              {learners.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.code})
                </option>
              ))}
            </select>
          )}
          {mode === 'daily' ? (
            <input
              type="date"
              aria-label="Report date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
            />
          ) : (
            <input
              type="month"
              aria-label="Report month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
            />
          )}
          {mode !== 'learner' &&
            (report ? (
              <a href={exportUrl('csv')}>
                <SecondaryButton>CSV</SecondaryButton>
              </a>
            ) : (
              <SecondaryButton disabled>CSV</SecondaryButton>
            ))}
        </div>
      </div>

      {!report ? (
        <SkeletonRows count={6} />
      ) : mode === 'monthly' ? (
        <div className="space-y-4">
          {report.unmarkedDaysCount > 0 && (
            <div className="rounded-[8px] border border-[var(--rule)] bg-[var(--accent-soft)] px-4 py-2.5 text-[14px]">
              Includes {report.unmarkedDaysCount} working day{report.unmarkedDaysCount > 1 ? 's' : ''} not yet fully marked.
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
              <p className="text-[12px] text-[var(--ink-3)]">Batch %</p>
              <p className="text-[24px] font-code font-medium mt-1">{formatPercentage(report.summaryTotals.percentage)}</p>
            </div>
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
              <p className="text-[12px] text-[var(--ink-3)]">Present</p>
              <p className="text-[22px] font-code font-medium mt-1">{report.summaryTotals.present}</p>
            </div>
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
              <p className="text-[12px] text-[var(--ink-3)]">Late</p>
              <p className="text-[22px] font-code font-medium mt-1">{report.summaryTotals.late}</p>
            </div>
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
              <p className="text-[12px] text-[var(--ink-3)]">Absent</p>
              <p className="text-[22px] font-code font-medium mt-1">{report.summaryTotals.absent}</p>
            </div>
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
              <p className="text-[12px] text-[var(--ink-3)]">On leave</p>
              <p className="text-[22px] font-code font-medium mt-1">{report.summaryTotals.onLeave}</p>
            </div>
          </div>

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
                  <th className="py-3 px-3 font-medium text-right">Countable</th>
                  <th className="py-3 px-4 font-medium text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)] text-[14px]">
                {report.learnerRows.map((r: any) => (
                  <tr key={r.learnerId} className="hover:bg-[var(--paper)]">
                    <td className="py-3 px-4">
                      <Link to={`/admin/learners/${r.learnerId}`} className="font-medium hover:underline">
                        {r.name}
                      </Link>
                      <span className="block text-[12px] font-code text-[var(--ink-3)]">{r.code}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-code">{r.workingDays}</td>
                    <td className="py-3 px-3 text-right font-code">{r.present}</td>
                    <td className="py-3 px-3 text-right font-code">{r.late}</td>
                    <td className="py-3 px-3 text-right font-code">{r.absent}</td>
                    <td className="py-3 px-3 text-right font-code">{r.onLeave}</td>
                    <td className="py-3 px-3 text-right font-code">{r.countable}</td>
                    <td className="py-3 px-4 text-right font-code font-medium">{formatPercentage(r.percentage)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : mode === 'daily' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
              <p className="text-[12px] text-[var(--ink-3)]">Present</p>
              <p className="text-[22px] font-code font-medium mt-1">{report.totals.present}</p>
            </div>
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
              <p className="text-[12px] text-[var(--ink-3)]">Late</p>
              <p className="text-[22px] font-code font-medium mt-1">{report.totals.late}</p>
            </div>
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
              <p className="text-[12px] text-[var(--ink-3)]">Absent</p>
              <p className="text-[22px] font-code font-medium mt-1">{report.totals.absent}</p>
            </div>
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
              <p className="text-[12px] text-[var(--ink-3)]">On leave</p>
              <p className="text-[22px] font-code font-medium mt-1">{report.totals.onLeave}</p>
            </div>
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
              <p className="text-[12px] text-[var(--ink-3)]">Not marked</p>
              <p className="text-[22px] font-code font-medium mt-1">{report.totals.notMarked}</p>
            </div>
          </div>

          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
            {report.rows.map((r: any) => (
              <div key={r.learnerId} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-[15px] font-medium">{r.name}</p>
                  <p className="text-[12px] text-[var(--ink-3)] font-code">
                    {r.code} {r.markedBy ? `· Marked by ${r.markedBy}` : ''} {r.note ? `· ${r.note}` : ''}
                  </p>
                </div>
                <StatusChip status={r.status} />
              </div>
            ))}
          </div>
        </div>
      ) : mode === 'learner' ? (
        <div className="space-y-6">
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-[20px] font-medium">{report.learner.name}</h2>
                <p className="text-[13px] font-code text-[var(--ink-3)] mt-0.5">
                  {report.learner.code} · {report.learner.email}
                </p>
                <p className="text-[13px] text-[var(--ink-2)] mt-2">
                  Batches:{' '}
                  {report.assignments.map((a: any) => `${a.batch_name} (${formatDateWithYear(a.start_date)} – ${a.end_date ? formatDateWithYear(a.end_date) : 'Present'})`).join(' · ')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[12px] text-[var(--ink-3)]">Month attendance</p>
                <p className="text-[32px] font-code font-medium">{formatPercentage(report.stats.percentage)}</p>
                <p className="text-[12px] font-code text-[var(--ink-2)]">
                  {report.stats.present}P · {report.stats.late}L · {report.stats.absent}A · {report.stats.onLeave}OL
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
            {report.history.length === 0 ? (
              <p className="p-6 text-[14px] text-[var(--ink-3)]">No attendance entries for {month}.</p>
            ) : (
              report.history.map((h: any) => (
                <div key={`${h.date}-${h.batch_code}`} className="px-5 py-3 flex items-center justify-between text-[14px]">
                  <div>
                    <span className="font-medium">{formatShortDate(h.date)}</span>
                    <span className="text-[var(--ink-3)] ml-2">{h.batch_name}</span>
                  </div>
                  <StatusChip status={h.status} compact />
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--tint)] border-b border-[var(--rule)] text-[13px] text-[var(--ink-2)]">
                <th className="py-3 px-4 font-medium">Batch</th>
                <th className="py-3 px-3 font-medium">Trainer</th>
                <th className="py-3 px-3 font-medium text-right">Learners</th>
                <th className="py-3 px-3 font-medium text-right">Present</th>
                <th className="py-3 px-3 font-medium text-right">Late</th>
                <th className="py-3 px-3 font-medium text-right">Absent</th>
                <th className="py-3 px-3 font-medium text-right">On leave</th>
                <th className="py-3 px-4 font-medium text-right">Average %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)] text-[14px]">
              {report.rows.map((r: any) => (
                <tr key={r.batchId} className="hover:bg-[var(--paper)]">
                  <td className="py-3 px-4">
                    <Link to={`/admin/batches/${r.batchId}`} className="font-medium hover:underline">
                      {r.name}
                    </Link>
                    <span className="block text-[12px] font-code text-[var(--ink-3)]">{r.code}</span>
                  </td>
                  <td className="py-3 px-3 text-[var(--ink-2)]">{r.trainerName}</td>
                  <td className="py-3 px-3 text-right font-code">{r.learners}</td>
                  <td className="py-3 px-3 text-right font-code">{r.present}</td>
                  <td className="py-3 px-3 text-right font-code">{r.late}</td>
                  <td className="py-3 px-3 text-right font-code">{r.absent}</td>
                  <td className="py-3 px-3 text-right font-code">{r.onLeave}</td>
                  <td className="py-3 px-4 text-right font-code font-medium">{formatPercentage(r.percentage)}</td>
                </tr>
              ))}
              <tr className="bg-[var(--tint)] font-medium text-[14px]">
                <td className="py-3 px-4" colSpan={2}>Academy total (weighted)</td>
                <td className="py-3 px-3 text-right font-code">{report.totals.learners}</td>
                <td className="py-3 px-3 text-right font-code">{report.totals.present}</td>
                <td className="py-3 px-3 text-right font-code">{report.totals.late}</td>
                <td className="py-3 px-3 text-right font-code">{report.totals.absent}</td>
                <td className="py-3 px-3 text-right font-code">{report.totals.onLeave}</td>
                <td className="py-3 px-4 text-right font-code">{formatPercentage(report.totals.percentage)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
