import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FileText, Paperclip, Trash2, Upload } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { useToast } from '../../lib/toastContext.tsx';
import { AppShell } from '../../components/app/AppShell.tsx';
import { EmptyState, SecondaryButton, SkeletonRows, StampBadge, TactileButton } from '../../components/ui/CaliboPrimitives.tsx';
import { addDays, formatIstDateTime, formatShortDate, getIstToday } from '../../shared/date.ts';

export function ApplyLeavePage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const tomorrow = addDays(getIstToday(), 1);
  const [leaveType, setLeaveType] = useState<'FULL_DAY' | 'HALF_DAY'>('FULL_DAY');
  const [fromDate, setFromDate] = useState(tomorrow);
  const [toDate, setToDate] = useState(tomorrow);
  const [reason, setReason] = useState('');
  const [workingDays, setWorkingDays] = useState<number>(1);
  const [minDate, setMinDate] = useState(addDays(getIstToday(), -2));
  const [maxDate, setMaxDate] = useState(addDays(getIstToday(), 90));
  const [batchName, setBatchName] = useState('');
  const [hasActiveBatch, setHasActiveBatch] = useState<boolean | null>(null);
  const [doc, setDoc] = useState<{ name: string; mime: string; data: string; size: number } | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<{ activeBatch: { batch_name: string } | null; minDate: string; maxDate: string }>('/api/learner/leaves/context')
      .then((ctx) => {
        setHasActiveBatch(Boolean(ctx.activeBatch));
        if (ctx.activeBatch) setBatchName(ctx.activeBatch.batch_name);
        if (ctx.minDate) setMinDate(ctx.minDate);
        if (ctx.maxDate) setMaxDate(ctx.maxDate);
        if (ctx.minDate && ctx.maxDate) {
          setFromDate((prev) => {
            const clamped = prev < ctx.minDate ? ctx.minDate : prev > ctx.maxDate ? ctx.maxDate : prev;
            setToDate((prevTo) => {
              const nextTo = prevTo < clamped ? clamped : prevTo > ctx.maxDate ? ctx.maxDate : prevTo;
              return nextTo;
            });
            return clamped;
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (hasActiveBatch === false) {
      setWorkingDays(0);
      return;
    }
    apiFetch<{ workingDays: number }>('/api/learner/leaves/preview-days', {
      method: 'POST',
      json: { leaveType, fromDate, toDate: leaveType === 'HALF_DAY' ? fromDate : toDate },
    })
      .then((d) => setWorkingDays(d.workingDays))
      .catch(() => {});
  }, [leaveType, fromDate, toDate, hasActiveBatch]);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Supporting document must be 2 MB or smaller.');
      return;
    }
    if (!['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'].includes(file.type)) {
      setError('Upload a PDF or JPG/PNG image only.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setDoc({ name: file.name, mime: file.type, data: String(reader.result || ''), size: file.size });
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (reason.trim().length < 5) {
      setError('Reason must be at least 5 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ id: number; code: string }>('/api/learner/leaves', {
        method: 'POST',
        json: {
          leaveType,
          fromDate,
          toDate: leaveType === 'HALF_DAY' ? fromDate : toDate,
          reason,
          documentName: doc?.name || null,
          documentMime: doc?.mime || null,
          documentData: doc?.data || null,
          documentSize: doc?.size || null,
        },
      });
      showToast(`Leave request ${res.code} submitted.`);
      navigate(`/learner/leaves/${res.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Apply for Leave" subtitle={batchName ? `Leave slip for ${batchName}` : 'Submit a leave request to your trainer and admin.'}>
      <form
        onSubmit={handleSubmit}
        className="max-w-[560px] rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-hidden"
      >
        <div className="h-2 perforated-top bg-[var(--sheet)]" aria-hidden="true" />
        <div className="p-6 space-y-5">
          {hasActiveBatch === false && (
            <div role="status" className="rounded-[6px] border border-[var(--rule-strong)] bg-[var(--tint)] px-3.5 py-2.5 text-[14px] text-[var(--ink)]">
              You are not currently enrolled in an active batch. Contact your admin to enroll before applying for leave.
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-[6px] bg-[var(--danger-soft)] px-3.5 py-2.5 text-[14px] text-[var(--danger)]">
              {error}
            </div>
          )}

          <div>
            <label className="block text-[13px] text-[var(--ink-2)] mb-2">Leave type</label>
            <div className="inline-flex p-1 rounded-full bg-[var(--tint)] border border-[var(--rule)]">
              {(['FULL_DAY', 'HALF_DAY'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setLeaveType(t)}
                  className={`px-4 py-1.5 rounded-full text-[14px] font-medium transition-colors cursor-pointer ${
                    leaveType === t ? 'bg-[var(--sheet)] text-[var(--ink)]' : 'text-[var(--ink-2)]'
                  }`}
                >
                  {t === 'FULL_DAY' ? 'Full day' : 'Half day'}
                </button>
              ))}
            </div>
            {leaveType === 'HALF_DAY' && (
              <p className="text-[12px] text-[var(--ink-3)] mt-1.5">
                Half-day leave records your request; your trainer still marks the half attended.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="leave-from" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
                {leaveType === 'HALF_DAY' ? 'Date' : 'From date'}
              </label>
              <input
                id="leave-from"
                type="date"
                required
                min={minDate}
                max={maxDate}
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  if (e.target.value > toDate) setToDate(e.target.value);
                }}
                className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[15px]"
              />
            </div>

            {leaveType === 'FULL_DAY' && (
              <div>
                <label htmlFor="leave-to" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
                  To date
                </label>
                <input
                  id="leave-to"
                  type="date"
                  required
                  min={fromDate}
                  max={maxDate}
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[15px]"
                />
              </div>
            )}
          </div>

          <div className="rounded-[6px] bg-[var(--paper)] border border-[var(--rule)] px-3.5 py-2.5 text-[14px] text-[var(--ink)] flex items-center justify-between">
            <span>Working days covered</span>
            <span className="font-code font-medium">
              {workingDays} working day{workingDays === 1 ? '' : 's'}
            </span>
          </div>

          <div>
            <label htmlFor="leave-reason" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
              Reason (at least 5 characters)
            </label>
            <textarea
              id="leave-reason"
              rows={3}
              required
              minLength={5}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why you need leave..."
              className="w-full rounded-[6px] border border-[var(--rule-strong)] px-3 py-2.5 text-[15px]"
            />
          </div>

          <div>
            <label className="block text-[13px] text-[var(--ink-2)] mb-1.5">
              Supporting document (optional, PDF or JPG/PNG up to 2 MB)
            </label>
            {doc ? (
              <div className="flex items-center justify-between rounded-[6px] border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-2.5 text-[14px]">
                <span className="flex items-center gap-2 truncate">
                  <Paperclip className="w-4 h-4 text-[var(--ink-2)] shrink-0" />
                  <span className="truncate">{doc.name}</span>
                </span>
                <button type="button" onClick={() => setDoc(null)} className="text-[var(--danger)] p-1 cursor-pointer" aria-label="Remove document">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 rounded-[6px] border border-dashed border-[var(--rule-strong)] bg-[var(--paper)] px-4 py-4 text-[14px] text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Choose PDF or image file</span>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                  className="sr-only"
                />
              </label>
            )}
          </div>

          <div className="pt-2 flex items-center gap-3">
            <TactileButton type="submit" loading={submitting} disabled={hasActiveBatch === false || workingDays === 0}>
              Submit leave request
            </TactileButton>
            <SecondaryButton onClick={() => navigate('/learner/leaves')}>Cancel</SecondaryButton>
          </div>
        </div>
      </form>
    </AppShell>
  );
}

interface LeaveItem {
  id: number;
  code: string;
  leave_type: string;
  from_date: string;
  to_date: string;
  reason: string;
  document_name: string | null;
  status: string;
  applied_at: string;
  decided_at: string | null;
  decided_by_name: string | null;
  remarks: string | null;
  batch_name: string;
}

export function MyLeavesPage() {
  const [leaves, setLeaves] = useState<LeaveItem[] | null>(null);
  const { showToast } = useToast();

  const load = () => {
    apiFetch<{ leaves: LeaveItem[] }>('/api/learner/leaves')
      .then((d) => setLeaves(d.leaves))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleCancel = async (id: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await apiFetch(`/api/learner/leaves/${id}/cancel`, { method: 'POST' });
      showToast('Leave request cancelled.');
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <AppShell
      title="My Leave Applications"
      subtitle="Every leave request you have submitted."
      primaryAction={
        <Link to="/learner/leaves/new">
          <TactileButton>Apply for leave</TactileButton>
        </Link>
      }
      stickyBottomAction={
        <Link to="/learner/leaves/new">
          <TactileButton fullWidth>Apply for leave</TactileButton>
        </Link>
      }
    >
      {!leaves ? (
        <SkeletonRows count={4} />
      ) : leaves.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No leave applications yet"
          description="Apply here whenever you need planned or medical leave instead of messaging on WhatsApp."
          action={
            <Link to="/learner/leaves/new">
              <TactileButton>Apply for leave</TactileButton>
            </Link>
          }
        />
      ) : (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
          {leaves.map((lv) => (
            <Link
              key={lv.id}
              to={`/learner/leaves/${lv.id}`}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--paper)] transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-[15px] font-medium text-[var(--ink)]">
                    {formatShortDate(lv.from_date)}
                    {lv.to_date !== lv.from_date ? ` – ${formatShortDate(lv.to_date)}` : ''}
                  </span>
                  <span className="text-[13px] font-code text-[var(--ink-3)]">{lv.code}</span>
                  <StampBadge status={lv.status} />
                </div>
                <p className="text-[14px] text-[var(--ink-2)] mt-1 truncate">{lv.reason}</p>
                {lv.remarks && (
                  <p className="text-[13px] text-[var(--ink)] mt-1">
                    Note from {lv.decided_by_name || 'reviewer'}: {lv.remarks}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-[12px] text-[var(--ink-3)] font-code">{formatIstDateTime(lv.applied_at)}</span>
                {lv.status === 'PENDING' && (
                  <SecondaryButton onClick={(e) => handleCancel(lv.id, e)}>
                    Cancel
                  </SecondaryButton>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </AppShell>
  );
}

export function LeaveDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [leave, setLeave] = useState<(LeaveItem & { hasDocument: boolean; workingDaysCount: number; revoked_at?: string | null; revoke_reason?: string | null; revoked_by_name?: string | null }) | null>(null);

  const load = () => {
    apiFetch<{ leave: typeof leave }>(`/api/learner/leaves/${id}`)
      .then((d) => setLeave(d.leave))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleCancel = async () => {
    try {
      await apiFetch(`/api/learner/leaves/${id}/cancel`, { method: 'POST' });
      showToast('Leave request cancelled.');
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <AppShell title="Leave Application Details" subtitle="Status, dates, and reviewer remarks.">
      <div className="mb-4">
        <button type="button" onClick={() => navigate('/learner/leaves')} className="text-[14px] text-[var(--ink-2)] hover:text-[var(--ink)] underline underline-offset-4 cursor-pointer">
          Back to My Leave Applications
        </button>
      </div>
      {!leave ? (
        <SkeletonRows count={4} />
      ) : (
        <div className="max-w-[600px] rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-hidden">
          <div className="h-2 perforated-top bg-[var(--sheet)]" aria-hidden="true" />
          <div className="p-6 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[13px] font-code text-[var(--ink-3)]">{leave.code}</p>
                <h2 className="text-[20px] font-medium text-[var(--ink)] mt-1">
                  {formatShortDate(leave.from_date)}
                  {leave.to_date !== leave.from_date ? ` – ${formatShortDate(leave.to_date)}` : ''}
                </h2>
                <p className="text-[14px] text-[var(--ink-2)] mt-0.5">
                  {leave.batch_name} · {leave.leave_type === 'HALF_DAY' ? 'Half day' : 'Full day'} · {leave.workingDaysCount} working day{leave.workingDaysCount === 1 ? '' : 's'}
                </p>
              </div>
              <StampBadge status={leave.status} />
            </div>

            <div>
              <p className="text-[13px] text-[var(--ink-3)] mb-1">Reason</p>
              <p className="text-[15px] text-[var(--ink)]">{leave.reason}</p>
            </div>

            {leave.hasDocument && (
              <div>
                <p className="text-[13px] text-[var(--ink-3)] mb-1">Supporting document</p>
                <a
                  href={`/api/common/leaves/${leave.id}/document`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 text-[14px] text-[var(--ink)] underline underline-offset-4"
                >
                  <Paperclip className="w-4 h-4" />
                  <span>{leave.document_name}</span>
                </a>
              </div>
            )}

            <div className="border-t border-[var(--rule)] pt-4 space-y-2 text-[14px]">
              <p className="text-[13px] text-[var(--ink-3)]">Timeline</p>
              <p>Submitted on {formatIstDateTime(leave.applied_at)}</p>
              {leave.decided_at && (
                <p>
                  {leave.status === 'APPROVED' ? 'Approved' : leave.status === 'REJECTED' ? 'Rejected' : 'Decided'} by{' '}
                  {leave.decided_by_name} on {formatIstDateTime(leave.decided_at)}
                </p>
              )}
              {leave.remarks && (
                <div className="rounded-[6px] bg-[var(--paper)] border border-[var(--rule)] p-3 mt-2">
                  <span className="text-[12px] text-[var(--ink-3)] block">Remarks</span>
                  <span>{leave.remarks}</span>
                </div>
              )}
              {leave.revoked_at && (
                <div className="rounded-[6px] bg-[var(--danger-soft)] p-3 mt-2 text-[var(--danger)]">
                  Revoked by {leave.revoked_by_name || 'admin'} on {formatIstDateTime(leave.revoked_at)}: {leave.revoke_reason}
                </div>
              )}
            </div>

            {leave.status === 'PENDING' && (
              <div className="pt-2">
                <SecondaryButton danger onClick={handleCancel}>
                  Cancel leave request
                </SecondaryButton>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
