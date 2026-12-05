import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Calendar, Check, Copy, FileText, Lock, Paperclip, SlidersHorizontal, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '../../lib/api.ts';
import { useToast } from '../../lib/toastContext.tsx';
import { AppShell } from '../../components/app/AppShell.tsx';
import { DetailSheet } from '../../components/app/DetailSheet.tsx';
import { EmptyState, SecondaryButton, SkeletonRows, StampBadge, TactileButton } from '../../components/ui/CaliboPrimitives.tsx';
import { StatusChip } from '../../components/app/StatusChip.tsx';
import { formatDateWithYear, formatIstDateTime, formatShortDate, formatWeekdaysSummary, getIstToday, getIstYearMonth, WEEKDAY_LABELS } from '../../shared/date.ts';
import { formatPercentage } from '../../shared/percentage.ts';

export function AdminAttendancePage() {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'day' | 'learner' | 'month' | 'audit'>('day');
  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);
  const [batchId, setBatchId] = useState<number>(Number(searchParams.get('batchId') || 0));
  const [date, setDate] = useState<string>(searchParams.get('date') || getIstToday());
  const [month, setMonth] = useState<string>(getIstYearMonth());

  const [rosterData, setRosterData] = useState<any>(null);
  const [draft, setDraft] = useState<Record<number, 'PRESENT' | 'LATE' | 'ABSENT'>>({});
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const [monthlyData, setMonthlyData] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[] | null>(null);

  useEffect(() => {
    apiFetch<{ batches: Array<{ id: number; name: string }> }>('/api/admin/batches?status=ALL')
      .then((d) => {
        setBatches(d.batches);
        if (!batchId && d.batches[0]) setBatchId(d.batches[0].id);
      })
      .catch(() => {});
  }, []);

  const loadRoster = () => {
    if (!batchId) return;
    apiFetch<any>(`/api/admin/attendance/roster?batchId=${batchId}&date=${date}`)
      .then((d) => {
        setRosterData(d);
        const init: Record<number, 'PRESENT' | 'LATE' | 'ABSENT'> = {};
        for (const r of d.roster) {
          if (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'ABSENT') init[r.learnerId] = r.status;
        }
        setDraft(init);
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (tab === 'day') loadRoster();
    if ((tab === 'learner' || tab === 'month') && batchId) {
      apiFetch(`/api/admin/reports/monthly?batchId=${batchId}&month=${month}`).then(setMonthlyData).catch(() => {});
    }
    if (tab === 'audit') {
      apiFetch<{ logs: any[] }>(`/api/admin/attendance/audit-log${batchId ? `?batchId=${batchId}` : ''}`)
        .then((d) => setAuditLogs(d.logs))
        .catch(() => {});
    }
  }, [tab, batchId, date, month]);

  const handleSave = async () => {
    if (!rosterData) return;
    const entries = rosterData.roster
      .filter((r: any) => !r.lockedByLeave && draft[r.learnerId])
      .map((r: any) => ({ learnerId: r.learnerId, status: draft[r.learnerId] }));
    if (entries.length === 0) {
      showToast('Select statuses before saving.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/admin/attendance/mark', {
        method: 'POST',
        json: { batchId, date, reason, entries },
      });
      showToast('Attendance register saved.');
      setReason('');
      loadRoster();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Attendance Management"
      subtitle="View, mark, or correct attendance with full audit history."
      primaryAction={
        tab === 'day' && rosterData?.canEdit ? (
          <TactileButton loading={saving} onClick={handleSave}>
            Save register
          </TactileButton>
        ) : undefined
      }
      stickyBottomAction={
        tab === 'day' && rosterData?.canEdit ? (
          <TactileButton fullWidth loading={saving} onClick={handleSave}>
            Save register
          </TactileButton>
        ) : undefined
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['day', 'By day'],
              ['learner', 'By learner'],
              ['month', 'By month'],
              ['audit', 'Audit log'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium border cursor-pointer ${
                tab === k ? 'bg-[var(--ink)] text-white border-[var(--ink)]' : 'bg-[var(--sheet)] text-[var(--ink-2)] border-[var(--rule)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
          {tab === 'day' && (
            <input
              type="date"
              aria-label="Attendance date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
            />
          )}
          {(tab === 'learner' || tab === 'month') && (
            <input
              type="month"
              aria-label="Select month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
            />
          )}
        </div>
      </div>

      {tab === 'day' && (
        !rosterData ? (
          <SkeletonRows count={6} />
        ) : (
          <div className="space-y-4">
            {rosterData.lockReason && (
              <div className="rounded-[12px] border border-[var(--rule-strong)] bg-[var(--tint)] px-4 py-3 text-[14px]">
                {rosterData.lockReason}
              </div>
            )}

            {rosterData.canEdit && (
              <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <label htmlFor="admin-corr-reason" className="text-[13px] text-[var(--ink-2)] shrink-0">
                  Correction reason (required when changing an existing mark):
                </label>
                <input
                  id="admin-corr-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Corrected biometric check-in time"
                  className="flex-1 h-[38px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
                />
              </div>
            )}

            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
              {rosterData.roster.map((r: any) => {
                const current = draft[r.learnerId];
                return (
                  <div key={r.learnerId} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-[15px] font-medium text-[var(--ink)]">{r.name}</p>
                      <p className="text-[12px] font-code text-[var(--ink-3)]">{r.code}</p>
                    </div>
                    {r.lockedByLeave ? (
                      <div className="flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-[var(--st-leave-text)]" />
                        <StatusChip status="ON_LEAVE" />
                        {r.leaveInfo && (
                          <Link to={`/admin/leaves?id=${r.leaveInfo.id}`} className="text-[12px] underline text-[var(--ink-2)]">
                            Revoke leave
                          </Link>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {(['PRESENT', 'LATE', 'ABSENT'] as const).map((st) => {
                          const active = current === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              disabled={!rosterData.canEdit}
                              onClick={() => setDraft((prev) => ({ ...prev, [r.learnerId]: st }))}
                              className={`px-3 py-1.5 rounded-full text-[13px] font-medium border cursor-pointer ${
                                active
                                  ? 'bg-[var(--ink)] text-white border-[var(--ink)]'
                                  : 'bg-[var(--sheet)] text-[var(--ink-2)] border-[var(--rule)] hover:bg-[var(--tint)]'
                              }`}
                            >
                              {st.charAt(0) + st.slice(1).toLowerCase()}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}

      {tab === 'learner' && monthlyData && (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--tint)] border-b border-[var(--rule)] text-[13px] text-[var(--ink-2)]">
                <th className="py-3 px-4 font-medium">Learner</th>
                <th className="py-3 px-3 font-medium text-right">Present</th>
                <th className="py-3 px-3 font-medium text-right">Late</th>
                <th className="py-3 px-3 font-medium text-right">Absent</th>
                <th className="py-3 px-3 font-medium text-right">On leave</th>
                <th className="py-3 px-4 font-medium text-right">%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)] text-[14px]">
              {monthlyData.learnerRows.map((r: any) => (
                <tr key={r.learnerId} className="hover:bg-[var(--paper)]">
                  <td className="py-3 px-4">
                    <Link to={`/admin/learners/${r.learnerId}`} className="font-medium hover:underline">
                      {r.name}
                    </Link>
                    <span className="block text-[12px] font-code text-[var(--ink-3)]">{r.code}</span>
                  </td>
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
      )}

      {tab === 'month' && monthlyData && (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="bg-[var(--tint)] border-b border-[var(--rule)] text-[var(--ink-2)]">
                <th className="py-2.5 px-3 font-medium sticky left-0 bg-[var(--tint)] z-10 min-w-[150px]">Learner</th>
                {monthlyData.dayDates.map((d: string) => (
                  <th key={d} className="py-2.5 px-1.5 font-code text-center">
                    {d.slice(8, 10)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)]">
              {monthlyData.dayGridRows.map((row: any) => (
                <tr key={row.learnerId}>
                  <td className="py-2 px-3 font-medium sticky left-0 bg-[var(--sheet)] z-10 border-r border-[var(--rule)] whitespace-nowrap">
                    {row.name}
                  </td>
                  {monthlyData.dayDates.map((d: string) => {
                    const code = String(row.cells[d] ?? '—');
                    const cellColor =
                      code === 'P'
                        ? 'text-[var(--st-present-text)] font-medium'
                        : code === 'L'
                        ? 'text-[var(--st-late-text)] font-medium'
                        : code === 'A'
                        ? 'text-[var(--st-absent-text)] font-medium'
                        : code === 'OL'
                        ? 'text-[var(--st-leave-text)] font-medium'
                        : 'text-[var(--ink-3)]';
                    return (
                      <td key={d} className="py-2 px-1 text-center font-code">
                        <button
                          type="button"
                          onClick={() => {
                            setDate(d);
                            setTab('day');
                          }}
                          className={`hover:underline cursor-pointer ${cellColor}`}
                        >
                          {code}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        !auditLogs ? (
          <SkeletonRows count={5} />
        ) : auditLogs.length === 0 ? (
          <EmptyState icon={<FileText className="w-5 h-5" />} title="No audit log entries" description="Changes to attendance appear here automatically." />
        ) : (
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
            {auditLogs.map((al) => (
              <div key={al.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px]">
                <div>
                  <p className="font-medium text-[var(--ink)]">
                    {al.learner_name} · {formatShortDate(al.date)} ({al.batch_name})
                  </p>
                  <p className="text-[var(--ink-2)] mt-0.5">
                    {al.old_status ? `${al.old_status} → ${al.new_status}` : `Marked ${al.new_status}`} · {al.reason || '—'}
                  </p>
                </div>
                <div className="text-[12px] font-code text-[var(--ink-3)] shrink-0">
                  {al.changed_by_name} · {formatIstDateTime(al.changed_at)}
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </AppShell>
  );
}

export function AdminLeavesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const [statusTab, setStatusTab] = useState(searchParams.get('status') || 'PENDING');
  const [batchFilter, setBatchFilter] = useState<string>('');
  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);
  const [leaves, setLeaves] = useState<any[] | null>(null);
  const [counts, setCounts] = useState({ PENDING: 0, APPROVED: 0, REJECTED: 0, CANCELLED: 0 });
  const [selectedId, setSelectedId] = useState<number | null>(searchParams.get('id') ? Number(searchParams.get('id')) : null);
  const [detail, setDetail] = useState<any>(null);
  const [remarks, setRemarks] = useState('');
  const [revokeReason, setRevokeReason] = useState('');
  const [showRevoke, setShowRevoke] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch<{ batches: Array<{ id: number; name: string }> }>('/api/admin/batches?status=ALL')
      .then((d) => setBatches(d.batches))
      .catch(() => {});
  }, []);

  const loadList = () => {
    const q = new URLSearchParams({ status: statusTab });
    if (batchFilter) q.set('batchId', batchFilter);
    apiFetch<{ leaves: any[]; counts: typeof counts }>(`/api/admin/leaves?${q.toString()}`)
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
    if (!selectedId) {
      setDetail(null);
      return;
    }
    setRemarks('');
    setRevokeReason('');
    setShowRevoke(false);
    apiFetch(`/api/admin/leaves/${selectedId}`).then(setDetail).catch(() => {});
  }, [selectedId]);

  const handleDecide = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!selectedId) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/leaves/${selectedId}/decide`, { method: 'POST', json: { decision, remarks } });
      showToast(decision === 'APPROVED' ? 'Leave approved.' : 'Leave rejected.');
      setSelectedId(null);
      setSearchParams({});
      loadList();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (!selectedId) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/leaves/${selectedId}/revoke`, { method: 'POST', json: { reason: revokeReason } });
      showToast('Approved leave revoked.');
      setSelectedId(null);
      setSearchParams({});
      loadList();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title="Leave Management" subtitle="Review, approve, reject, or revoke learner leave requests.">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap gap-1.5">
          {(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusTab(tab)}
              className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium border cursor-pointer ${
                statusTab === tab ? 'bg-[var(--ink)] text-white border-[var(--ink)]' : 'bg-[var(--sheet)] text-[var(--ink-2)] border-[var(--rule)]'
              }`}
            >
              {tab.charAt(0) + tab.slice(1).toLowerCase()} ({counts[tab]})
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by batch"
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value)}
          className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
        >
          <option value="">All batches</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
      </div>

      {!leaves ? (
        <SkeletonRows count={5} />
      ) : leaves.length === 0 ? (
        <EmptyState icon={<FileText className="w-5 h-5" />} title="No leave requests here" description="No applications match the selected status and batch." />
      ) : (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
          {leaves.map((lv) => (
            <div
              key={lv.id}
              onClick={() => setSelectedId(lv.id)}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--paper)] cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-[15px] font-medium">{lv.learner_name}</span>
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
              <SecondaryButton onClick={() => setSelectedId(lv.id)}>Review</SecondaryButton>
            </div>
          ))}
        </div>
      )}

      <DetailSheet
        open={Boolean(selectedId)}
        onClose={() => {
          setSelectedId(null);
          setSearchParams({});
        }}
        title={detail ? `${detail.leave.learner_name} · ${detail.leave.code}` : 'Leave details'}
        subtitle={detail ? `${detail.leave.batch_name} · ${detail.leave.workingDaysCount} working day(s)` : undefined}
        footer={
          detail?.leave.status === 'PENDING' ? (
            <div className="grid grid-cols-2 gap-3">
              <SecondaryButton danger disabled={busy || remarks.trim().length < 2} onClick={() => handleDecide('REJECTED')}>
                Reject leave
              </SecondaryButton>
              <TactileButton fullWidth loading={busy} onClick={() => handleDecide('APPROVED')}>
                Approve leave
              </TactileButton>
            </div>
          ) : detail?.leave.status === 'APPROVED' && showRevoke ? (
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setShowRevoke(false)}>Cancel</SecondaryButton>
              <SecondaryButton danger disabled={busy || revokeReason.trim().length < 3} onClick={handleRevoke}>
                Confirm revoke
              </SecondaryButton>
            </div>
          ) : undefined
        }
      >
        {detail && (
          <div className="space-y-5">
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
              <p className="text-[15px]">{detail.leave.reason}</p>
            </div>
            {detail.leave.hasDocument && (
              <a
                href={`/api/common/leaves/${detail.leave.id}/document`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-[14px] underline underline-offset-4"
              >
                <Paperclip className="w-4 h-4" />
                <span>{detail.leave.document_name}</span>
              </a>
            )}
            <div className="rounded-[8px] border border-[var(--rule)] bg-[var(--paper)] p-3.5 flex items-center justify-between">
              <span className="text-[13px] text-[var(--ink-2)]">Current attendance</span>
              <span className="text-[18px] font-code font-medium">{formatPercentage(detail.learnerStats.percentage)}</span>
            </div>

            {detail.pastLeaves.length > 0 && (
              <div>
                <p className="text-[13px] text-[var(--ink-3)] mb-2">Past leaves (last 3)</p>
                <div className="divide-y divide-[var(--rule)] border border-[var(--rule)] rounded-[8px]">
                  {detail.pastLeaves.map((pl: any) => (
                    <div key={pl.id} className="px-3.5 py-2 flex items-center justify-between text-[13px]">
                      <span>{pl.code} · {formatShortDate(pl.from_date)}</span>
                      <StampBadge status={pl.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detail.leave.status === 'PENDING' && (
              <div>
                <label htmlFor="adm-lv-remarks" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
                  Remarks (required if rejecting)
                </label>
                <textarea
                  id="adm-lv-remarks"
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full rounded-[6px] border border-[var(--rule-strong)] px-3 py-2 text-[14px]"
                />
              </div>
            )}

            {detail.leave.status === 'APPROVED' && (
              <div className="pt-2 border-t border-[var(--rule)] space-y-3">
                {!showRevoke ? (
                  <SecondaryButton danger onClick={() => setShowRevoke(true)}>
                    Revoke approved leave
                  </SecondaryButton>
                ) : (
                  <div>
                    <label htmlFor="revoke-reason" className="block text-[13px] text-[var(--danger)] mb-1">
                      Reason for revoking (clears "On leave" days back to unmarked)
                    </label>
                    <input
                      id="revoke-reason"
                      value={revokeReason}
                      onChange={(e) => setRevokeReason(e.target.value)}
                      placeholder="e.g. Learner attended class instead"
                      className="w-full h-[40px] rounded-[6px] border border-[var(--danger)] px-3 text-[14px]"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </DetailSheet>
    </AppShell>
  );
}

export function AdminHolidaysPage() {
  const { showToast } = useToast();
  const [holidays, setHolidays] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);

  const [date, setDate] = useState(getIstToday());
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'OFF' | 'EXTRA_CLASS'>('OFF');
  const [batchId, setBatchId] = useState<number | ''>('');
  const [holidayWarning, setHolidayWarning] = useState<string | null>(null);

  const [schedBatchId, setSchedBatchId] = useState<number>(0);
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [effectiveFrom, setEffectiveFrom] = useState(getIstToday());
  const [schedWarning, setSchedWarning] = useState<string | null>(null);

  const load = () => {
    apiFetch<{ holidays: any[]; schedules: any[] }>('/api/admin/holidays')
      .then((d) => {
        setHolidays(d.holidays);
        setSchedules(d.schedules);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
    apiFetch<{ batches: Array<{ id: number; name: string }> }>('/api/admin/batches?status=ACTIVE')
      .then((d) => {
        setBatches(d.batches);
        if (d.batches[0]) setSchedBatchId(d.batches[0].id);
      })
      .catch(() => {});
  }, []);

  const submitHoliday = async (confirm = false) => {
    try {
      await apiFetch('/api/admin/holidays', {
        method: 'POST',
        json: { batchId: batchId || null, date, name, kind, confirm },
      });
      showToast(kind === 'EXTRA_CLASS' ? 'Extra class day added.' : 'Holiday added.');
      setName('');
      setHolidayWarning(null);
      load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.data?.requiresConfirm) {
        setHolidayWarning(String(err.data.warning));
      } else {
        showToast((err as Error).message, 'error');
      }
    }
  };

  const submitSchedule = async (confirm = false) => {
    if (!schedBatchId || weekdays.length === 0) return;
    try {
      await apiFetch('/api/admin/schedules', {
        method: 'POST',
        json: { batchId: schedBatchId, weekdays: weekdays.join(','), effectiveFrom, confirm },
      });
      showToast('Batch schedule updated.');
      setSchedWarning(null);
      load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.data?.requiresConfirm) {
        setSchedWarning(String(err.data.warning));
      } else {
        showToast((err as Error).message, 'error');
      }
    }
  };

  return (
    <AppShell title="Holidays & Schedule" subtitle="Define academy holidays, extra class days, and batch working weekdays.">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5 space-y-4">
          <h2 className="text-[18px] font-medium">Add holiday or extra class</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="h-date" className="block text-[13px] text-[var(--ink-2)] mb-1">Date</label>
              <input id="h-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-[40px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
            </div>
            <div>
              <label htmlFor="h-kind" className="block text-[13px] text-[var(--ink-2)] mb-1">Type</label>
              <select id="h-kind" value={kind} onChange={(e) => setKind(e.target.value as any)} className="w-full h-[40px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]">
                <option value="OFF">Holiday (off day)</option>
                <option value="EXTRA_CLASS">Extra class (working)</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="h-name" className="block text-[13px] text-[var(--ink-2)] mb-1">Title</label>
            <input id="h-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Republic Day or Sunday Workshop" className="w-full h-[40px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
          </div>
          <div>
            <label htmlFor="h-batch" className="block text-[13px] text-[var(--ink-2)] mb-1">Scope</label>
            <select id="h-batch" value={batchId} onChange={(e) => setBatchId(e.target.value ? Number(e.target.value) : '')} className="w-full h-[40px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]">
              <option value="">All batches (academy-wide)</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          {holidayWarning && (
            <div className="rounded-[8px] border border-[var(--danger)] bg-[var(--danger-soft)] p-3 text-[13px]">
              <p className="font-medium text-[var(--danger)]">{holidayWarning}</p>
              <div className="mt-2 flex gap-2">
                <SecondaryButton onClick={() => setHolidayWarning(null)}>Cancel</SecondaryButton>
                <TactileButton onClick={() => submitHoliday(true)}>Confirm holiday anyway</TactileButton>
              </div>
            </div>
          )}
          <TactileButton onClick={() => submitHoliday(false)} disabled={name.trim().length < 2}>
            Save date
          </TactileButton>

          <div className="pt-4 border-t border-[var(--rule)] divide-y divide-[var(--rule)]">
            {holidays.map((h) => (
              <div key={h.id} className="py-2.5 flex items-center justify-between gap-2 text-[14px]">
                <div>
                  <span className="font-medium">{h.name}</span>
                  <span className="block text-[12px] text-[var(--ink-2)]">
                    {formatShortDate(h.date)} · {h.kind === 'EXTRA_CLASS' ? 'Extra class' : 'Holiday'} · {h.batch_name || 'All batches'}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Remove holiday"
                  onClick={async () => {
                    await apiFetch(`/api/admin/holidays/${h.id}`, { method: 'DELETE' });
                    showToast('Removed.');
                    load();
                  }}
                  className="p-2 text-[var(--ink-3)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5 space-y-4">
          <h2 className="text-[18px] font-medium">Change batch working days</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="s-batch" className="block text-[13px] text-[var(--ink-2)] mb-1">Batch</label>
              <select id="s-batch" value={schedBatchId} onChange={(e) => setSchedBatchId(Number(e.target.value))} className="w-full h-[40px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]">
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="s-eff" className="block text-[13px] text-[var(--ink-2)] mb-1">Effective from</label>
              <input id="s-eff" type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} className="w-full h-[40px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
            </div>
          </div>
          <div>
            <p className="text-[13px] text-[var(--ink-2)] mb-2">Working weekdays</p>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
                const active = weekdays.includes(wd);
                return (
                  <button
                    key={wd}
                    type="button"
                    onClick={() => setWeekdays((p) => (p.includes(wd) ? p.filter((x) => x !== wd) : [...p, wd]))}
                    className={`px-3 py-1.5 rounded-full text-[13px] border cursor-pointer ${
                      active ? 'bg-[var(--ink)] text-white border-[var(--ink)]' : 'bg-[var(--sheet)] text-[var(--ink-2)] border-[var(--rule)]'
                    }`}
                  >
                    {WEEKDAY_LABELS[wd]}
                  </button>
                );
              })}
            </div>
          </div>
          {schedWarning && (
            <div className="rounded-[8px] border border-[var(--danger)] bg-[var(--danger-soft)] p-3 text-[13px]">
              <p className="font-medium text-[var(--danger)]">{schedWarning}</p>
              <div className="mt-2 flex gap-2">
                <SecondaryButton onClick={() => setSchedWarning(null)}>Cancel</SecondaryButton>
                <TactileButton onClick={() => submitSchedule(true)}>Confirm schedule change</TactileButton>
              </div>
            </div>
          )}
          <SecondaryButton onClick={() => submitSchedule(false)}>Update batch schedule</SecondaryButton>

          <div className="pt-4 border-t border-[var(--rule)] divide-y divide-[var(--rule)]">
            {schedules.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between text-[13px]">
                <span>
                  <strong>{s.batch_name}</strong> · {formatWeekdaysSummary(s.weekdays)}
                </span>
                <span className="font-code text-[var(--ink-3)]">From {formatDateWithYear(s.effective_from)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export function AdminSettingsPage() {
  const { showToast } = useToast();
  const [trainerEditWindowDays, setTrainerEditWindowDays] = useState(3);
  const [pastLeaveWindowDays, setPastLeaveWindowDays] = useState(2);
  const [lateAfterMinutes, setLateAfterMinutes] = useState(15);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{ trainerEditWindowDays: number; pastLeaveWindowDays: number; lateAfterMinutes: number }>('/api/admin/settings')
      .then((d) => {
        setTrainerEditWindowDays(d.trainerEditWindowDays);
        setPastLeaveWindowDays(d.pastLeaveWindowDays);
        setLateAfterMinutes(d.lateAfterMinutes);
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        json: { trainerEditWindowDays, pastLeaveWindowDays, lateAfterMinutes },
      });
      showToast('Attendance rules saved.');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Attendance Settings" subtitle="Configure academy-wide register and leave rules.">
      <form onSubmit={handleSave} className="max-w-xl rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-6 space-y-5">
        <div>
          <label htmlFor="set-edit" className="block text-[14px] font-medium text-[var(--ink)]">
            Trainer edit window (days)
          </label>
          <p className="text-[13px] text-[var(--ink-2)] mb-2">
            Trainers can mark or edit attendance up to this many days after the class date. Older days require an Admin.
          </p>
          <input
            id="set-edit"
            type="number"
            min={0}
            max={30}
            value={trainerEditWindowDays}
            onChange={(e) => setTrainerEditWindowDays(Number(e.target.value))}
            className="w-32 h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 font-code text-[15px]"
          />
        </div>

        <div>
          <label htmlFor="set-leave" className="block text-[14px] font-medium text-[var(--ink)]">
            Backdated leave window (days)
          </label>
          <p className="text-[13px] text-[var(--ink-2)] mb-2">
            Learners can submit a leave request for up to this many past days.
          </p>
          <input
            id="set-leave"
            type="number"
            min={0}
            max={30}
            value={pastLeaveWindowDays}
            onChange={(e) => setPastLeaveWindowDays(Number(e.target.value))}
            className="w-32 h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 font-code text-[15px]"
          />
        </div>

        <div>
          <label htmlFor="set-late" className="block text-[14px] font-medium text-[var(--ink)]">
            Late grace period (minutes)
          </label>
          <p className="text-[13px] text-[var(--ink-2)] mb-2">
            Displayed as guidance on the trainer mark attendance screen.
          </p>
          <input
            id="set-late"
            type="number"
            min={1}
            max={120}
            value={lateAfterMinutes}
            onChange={(e) => setLateAfterMinutes(Number(e.target.value))}
            className="w-32 h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 font-code text-[15px]"
          />
        </div>

        <TactileButton type="submit" loading={saving}>Save rules</TactileButton>
      </form>
    </AppShell>
  );
}

export function AdminRequestsPage() {
  const { showToast } = useToast();
  const [requests, setRequests] = useState<any[] | null>(null);
  const [tempInfo, setTempInfo] = useState<{ email: string; tempPassword: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = () => {
    apiFetch<{ requests: any[] }>('/api/admin/requests').then((d) => setRequests(d.requests)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleResolve = async (r: any, action: 'RESOLVE' | 'DISMISS') => {
    try {
      const res = await apiFetch<{ tempPassword: string | null }>(`/api/admin/requests/${r.id}/resolve`, {
        method: 'POST',
        json: { action },
      });
      if (res.tempPassword) {
        setTempInfo({ email: r.target_user_email || r.requester_identifier, tempPassword: res.tempPassword });
      } else {
        showToast(action === 'RESOLVE' ? 'Request resolved.' : 'Request dismissed.');
      }
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <AppShell title="Requests" subtitle="Password reset requests and trainer requests to edit older attendance.">
      {!requests ? (
        <SkeletonRows count={4} />
      ) : requests.length === 0 ? (
        <EmptyState icon={<SlidersHorizontal className="w-5 h-5" />} title="No open requests" description="Password resets and trainer edit requests appear here." />
      ) : (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
          {requests.map((r) => {
            let details: { note?: string; identifier?: string } = {};
            try {
              details = r.details_json ? JSON.parse(r.details_json) : {};
            } catch {
              details = {};
            }
            return (
            <div key={r.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[15px] font-medium">
                    {r.type === 'PASSWORD_RESET' ? 'Password reset' : 'Older day mark request'}
                  </span>
                  <span className="text-[12px] px-2 py-0.5 rounded-full bg-[var(--tint)] text-[var(--ink)]">
                    {r.status.charAt(0) + r.status.slice(1).toLowerCase()}
                  </span>
                </div>
                <p className="text-[13px] text-[var(--ink-2)] mt-1">
                  {r.type === 'PASSWORD_RESET'
                    ? `For ${r.target_user_name || details.identifier || 'user'}`
                    : `${r.requested_by_name} · ${r.batch_name || 'Batch'} on ${r.target_date ? formatShortDate(r.target_date) : ''}`}
                </p>
                {details.note && <p className="text-[14px] text-[var(--ink)] mt-1">{details.note}</p>}
                <p className="text-[12px] text-[var(--ink-3)] font-code mt-1">{formatIstDateTime(r.created_at)}</p>
              </div>
              {r.status === 'PENDING' && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {r.type === 'OLD_DAY_MARK' && r.batch_id && r.target_date && (
                    <Link to={`/admin/attendance?batchId=${r.batch_id}&date=${r.target_date}`}>
                      <SecondaryButton>Open register</SecondaryButton>
                    </Link>
                  )}
                  <SecondaryButton onClick={() => handleResolve(r, 'DISMISS')}>Dismiss</SecondaryButton>
                  <TactileButton onClick={() => handleResolve(r, 'RESOLVE')}>
                    {r.type === 'PASSWORD_RESET' ? 'Issue temp password' : 'Mark resolved'}
                  </TactileButton>
                </div>
              )}
            </div>
            );
          })}
        </div>
      )}

      <DetailSheet
        open={Boolean(tempInfo)}
        onClose={() => setTempInfo(null)}
        title="Temporary password issued"
        subtitle="Copy and share this with the user."
        footer={<TactileButton fullWidth onClick={() => setTempInfo(null)}>Done</TactileButton>}
      >
        {tempInfo && (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--paper)] p-4">
              <p className="text-[13px] text-[var(--ink-2)]">{tempInfo.email}</p>
              <p className="text-[22px] font-code font-medium mt-2 select-all">{tempInfo.tempPassword}</p>
            </div>
            <SecondaryButton
              onClick={async () => {
                await navigator.clipboard.writeText(tempInfo.tempPassword);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy password'}
            </SecondaryButton>
          </div>
        )}
      </DetailSheet>
    </AppShell>
  );
}
