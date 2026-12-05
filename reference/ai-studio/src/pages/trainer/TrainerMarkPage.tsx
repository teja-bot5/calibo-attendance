import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Lock, AlertCircle, CheckCircle2, Send } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { useToast } from '../../lib/toastContext.tsx';
import { AppShell } from '../../components/app/AppShell.tsx';
import { HoldToSubmitButton, SecondaryButton, SkeletonRows } from '../../components/ui/CaliboPrimitives.tsx';
import { formatIstTime, formatShortDate, getIstToday } from '../../shared/date.ts';

type MarkChoice = 'PRESENT' | 'LATE' | 'ABSENT';

interface RosterEntry {
  learnerId: number;
  code: string;
  name: string;
  status: MarkChoice | 'ON_LEAVE' | null;
  lockedByLeave: boolean;
  leaveInfo: { code: string; approvedByName: string | null } | null;
  pendingLeaveInfo: { code: string; fromDate: string; toDate: string } | null;
}

interface RosterResponse {
  batch: { id: number; code: string; name: string; course: string; class_start_time: string; start_date: string; end_date: string };
  date: string;
  today: string;
  dayCheck: { isWorking: boolean; reason: string | null };
  canEdit: boolean;
  lockReason: string | null;
  editWindowDays: number;
  editUntilDate: string;
  lateAfterMinutes: number;
  lastMarkedAt: string | null;
  lastMarkedBy: string | null;
  roster: RosterEntry[];
}

export function TrainerMarkPage() {
  const [params, setParams] = useSearchParams();
  const { showToast } = useToast();

  const [batches, setBatches] = useState<Array<{ id: number; name: string; status: string }>>([]);
  const [batchId, setBatchId] = useState<number>(() => {
    const q = Number(params.get('batchId'));
    if (q) return q;
    const saved = Number(sessionStorage.getItem('calibo_last_batch'));
    return saved || 0;
  });
  const [date, setDate] = useState<string>(() => params.get('date') || getIstToday());
  const [data, setData] = useState<RosterResponse | null>(null);
  const [marks, setMarks] = useState<Record<number, MarkChoice>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Admin edit request modal when past edit window
  const [reqOpen, setReqOpen] = useState(false);
  const [reqNote, setReqNote] = useState('');
  const [sendingReq, setSendingReq] = useState(false);

  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    apiFetch<{ batches: Array<{ id: number; name: string; status: string }> }>('/api/trainer/batches')
      .then((res) => {
        const active = res.batches.filter((b) => b.status === 'ACTIVE');
        const list = active.length > 0 ? active : res.batches;
        setBatches(list);
        if (!batchId && list.length > 0) {
          setBatchId(list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const loadRoster = (bId: number, d: string) => {
    if (!bId) return;
    setLoading(true);
    setError('');
    try {
      sessionStorage.setItem('calibo_last_batch', String(bId));
    } catch {
      // ignore
    }
    apiFetch<RosterResponse>(`/api/trainer/mark/roster?batchId=${bId}&date=${d}`)
      .then((res) => {
        setData(res);
        const init: Record<number, MarkChoice> = {};
        for (const r of res.roster) {
          if (!r.lockedByLeave && (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'ABSENT')) {
            init[r.learnerId] = r.status;
          }
        }
        setMarks(init);
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (batchId) {
      setParams({ batchId: String(batchId), date }, { replace: true });
      loadRoster(batchId, date);
    }
  }, [batchId, date]);

  const setChoice = (learnerId: number, choice: MarkChoice) => {
    if (!data?.canEdit) return;
    setMarks((prev) => ({ ...prev, [learnerId]: choice }));
  };

  // Signature Moment #2: Mark the rest present top-to-bottom
  const markRestPresent = () => {
    if (!data?.canEdit) return;
    const unmarkedIds = data.roster
      .filter((r) => !r.lockedByLeave && !marks[r.learnerId])
      .map((r) => r.learnerId);
    if (unmarkedIds.length === 0) return;

    unmarkedIds.forEach((id, idx) => {
      setTimeout(() => {
        setMarks((prev) => (prev[id] ? prev : { ...prev, [id]: 'PRESENT' }));
      }, idx * 20);
    });
  };

  const handleRowKey = (e: React.KeyboardEvent, idx: number, entry: RosterEntry) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      rowRefs.current[idx + 1]?.focus();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      rowRefs.current[idx - 1]?.focus();
      return;
    }
    if (!data?.canEdit || entry.lockedByLeave) return;
    const k = e.key.toLowerCase();
    if (k === 'p') setChoice(entry.learnerId, 'PRESENT');
    else if (k === 'l') setChoice(entry.learnerId, 'LATE');
    else if (k === 'a') setChoice(entry.learnerId, 'ABSENT');
  };

  const handleSubmit = async () => {
    if (!data) return;
    const entries = data.roster
      .filter((r) => !r.lockedByLeave && marks[r.learnerId])
      .map((r) => ({ learnerId: r.learnerId, status: marks[r.learnerId] }));
    if (entries.length === 0) {
      showToast('Mark at least one learner before submitting.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ updatedCount: number; roster: RosterResponse }>('/api/trainer/mark', {
        method: 'POST',
        json: { batchId, date, entries },
      });
      setData(res.roster);
      const p = entries.filter((x) => x.status === 'PRESENT').length;
      const l = entries.filter((x) => x.status === 'LATE').length;
      const a = entries.filter((x) => x.status === 'ABSENT').length;
      showToast(`Saved · ${p} present, ${l} late, ${a} absent`);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAskAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingReq(true);
    try {
      await apiFetch('/api/trainer/request-admin-mark', {
        method: 'POST',
        json: { batchId, date, note: reqNote },
      });
      setReqOpen(false);
      setReqNote('');
      showToast('Request sent to the academy admin.');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSendingReq(false);
    }
  };

  const roster = data?.roster || [];
  const lockedCount = roster.filter((r) => r.lockedByLeave).length;
  const markedCount = roster.filter((r) => r.lockedByLeave || Boolean(marks[r.learnerId])).length;
  const unmarkedCount = Math.max(0, roster.length - markedCount);
  const pCount = roster.filter((r) => !r.lockedByLeave && marks[r.learnerId] === 'PRESENT').length;
  const lCount = roster.filter((r) => !r.lockedByLeave && marks[r.learnerId] === 'LATE').length;
  const aCount = roster.filter((r) => !r.lockedByLeave && marks[r.learnerId] === 'ABSENT').length;

  return (
    <AppShell
      title="Mark Attendance"
      subtitle={
        data
          ? `${data.batch.name} · Late after ${data.lateAfterMinutes} min past ${data.batch.class_start_time} · Editable until ${formatShortDate(data.editUntilDate)}`
          : 'Pick a batch and date to mark roll call.'
      }
    >
      {/* Sticky top controls */}
      <div className="sticky top-[56px] z-20 bg-[var(--paper)] pb-4 pt-1 border-b border-[var(--rule)] mb-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Select batch"
              value={batchId}
              onChange={(e) => setBatchId(Number(e.target.value))}
              className="h-[42px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px] font-medium"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              aria-label="Select date"
              max={getIstToday()}
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="h-[42px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
            />
          </div>

          {data?.canEdit && unmarkedCount > 0 && (
            <SecondaryButton onClick={markRestPresent}>Mark the rest present ({unmarkedCount})</SecondaryButton>
          )}
        </div>

        {/* Live tally */}
        {data && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
            <div className="flex flex-wrap items-center gap-3 font-code tabular-nums">
              <span className="text-[var(--st-present-text)]">{pCount} P</span>
              <span className="text-[var(--st-late-text)]">{lCount} L</span>
              <span className="text-[var(--st-absent-text)]">{aCount} A</span>
              {lockedCount > 0 && <span className="text-[var(--st-leave-text)]">{lockedCount} Leave</span>}
              {unmarkedCount > 0 && <span className="text-[var(--ink-2)]">· {unmarkedCount} not marked</span>}
            </div>
            {data.lastMarkedAt && (
              <span className="text-[12px] text-[var(--ink-3)] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--st-present-text)]" />
                Submitted {formatIstTime(data.lastMarkedAt)} by {data.lastMarkedBy}
              </span>
            )}
          </div>
        )}
      </div>

      {error ? (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-6 text-[14px] text-[var(--danger)]">
          {error}
        </div>
      ) : loading ? (
        <SkeletonRows count={8} />
      ) : data ? (
        <div className="space-y-6">
          {!data.canEdit && data.lockReason && (
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-[14px] text-[var(--ink)]">
                <AlertCircle className="w-4 h-4 mt-0.5 text-[var(--ink-2)] shrink-0" />
                <span>{data.lockReason}</span>
              </div>
              {data.dayCheck.isWorking && data.date <= data.today && (
                <SecondaryButton onClick={() => setReqOpen(true)}>
                  <Send className="w-3.5 h-3.5" />
                  Ask admin to change
                </SecondaryButton>
              )}
            </div>
          )}

          {/* Roll call roster */}
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
            {roster.length === 0 ? (
              <p className="px-5 py-8 text-center text-[14px] text-[var(--ink-2)]">
                No active learners assigned to this batch on {formatShortDate(date)}.
              </p>
            ) : (
              roster.map((entry, idx) => {
                const chosen = marks[entry.learnerId];
                const initials = entry.name
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase();

                return (
                  <div
                    key={entry.learnerId}
                    ref={(el) => {
                      rowRefs.current[idx] = el;
                    }}
                    tabIndex={0}
                    onKeyDown={(e) => handleRowKey(e, idx, entry)}
                    className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      entry.lockedByLeave ? 'bg-[var(--paper)]/70' : 'hover:bg-[var(--paper)]/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-full bg-[var(--tint)] text-[var(--ink)] text-[12px] font-medium flex items-center justify-center shrink-0">
                        {initials}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[15px] font-medium text-[var(--ink)] truncate">{entry.name}</span>
                          <span className="text-[12px] font-code text-[var(--ink-3)]">{entry.code}</span>
                          {entry.pendingLeaveInfo && !entry.lockedByLeave && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--st-late-text)]">
                              Leave pending ({entry.pendingLeaveInfo.code})
                            </span>
                          )}
                        </div>
                        {entry.lockedByLeave && (
                          <p className="text-[12px] text-[var(--st-leave-text)] flex items-center gap-1 mt-0.5">
                            <Lock className="w-3 h-3" />
                            <span>
                              On leave · approved{entry.leaveInfo?.approvedByName ? ` by ${entry.leaveInfo.approvedByName}` : ''}. Only an admin can revoke.
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    {entry.lockedByLeave ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-medium bg-[var(--st-leave-tint)] text-[var(--st-leave-text)] self-start sm:self-auto">
                        <Lock className="w-3.5 h-3.5" />
                        On leave
                      </span>
                    ) : (
                      <div
                        role="radiogroup"
                        aria-label={`Attendance for ${entry.name}`}
                        className="inline-grid grid-cols-3 gap-1 p-1 rounded-full bg-[var(--tint)] border border-[var(--rule)] self-start sm:self-auto"
                      >
                        {(
                          [
                            ['PRESENT', 'Present', 'var(--st-present-tint)', 'var(--st-present-text)'],
                            ['LATE', 'Late', 'var(--st-late-tint)', 'var(--st-late-text)'],
                            ['ABSENT', 'Absent', 'var(--st-absent-tint)', 'var(--st-absent-text)'],
                          ] as const
                        ).map(([val, label, activeBg, activeText]) => {
                          const active = chosen === val;
                          return (
                            <button
                              key={val}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              disabled={!data.canEdit}
                              onClick={() => setChoice(entry.learnerId, val)}
                              className={`min-h-[40px] sm:min-h-[36px] px-3.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                                !data.canEdit ? 'opacity-60 cursor-not-allowed' : ''
                              }`}
                              style={{
                                backgroundColor: active ? activeBg : 'transparent',
                                color: active ? activeText : 'var(--ink-2)',
                              }}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <p className="text-[12px] text-[var(--ink-3)] hidden md:block">
            Keyboard shortcut: press P, L, or A on any focused row, and ↑ / ↓ to move between learners.
          </p>

          {/* Submit bar */}
          {data.canEdit && roster.length > 0 && (
            <div className="sticky bottom-[64px] md:bottom-4 z-20 rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ boxShadow: 'var(--shadow-float)' }}>
              <span className="text-[14px] text-[var(--ink)] font-code tabular-nums">
                {markedCount} of {roster.length} marked
              </span>
              <HoldToSubmitButton
                label="Hold to submit attendance"
                loading={submitting}
                disabled={markedCount === 0}
                onComplete={handleSubmit}
              />
            </div>
          )}
        </div>
      ) : null}

      {reqOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div onClick={() => setReqOpen(false)} className="fixed inset-0 bg-black/30" />
          <form
            onSubmit={handleAskAdmin}
            className="relative z-10 w-full max-w-md rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5 space-y-4"
            style={{ boxShadow: 'var(--shadow-float)' }}
          >
            <h3 className="text-[16px] font-medium">Ask admin to mark or change {formatShortDate(date)}</h3>
            <p className="text-[13px] text-[var(--ink-2)]">
              This day is past the {data?.editWindowDays}-day trainer edit window. Tell the admin which learner(s) need updating.
            </p>
            <textarea
              rows={3}
              required
              minLength={3}
              value={reqNote}
              onChange={(e) => setReqNote(e.target.value)}
              placeholder="Example: Mark Aditya Menon Late (arrived 10:15 AM)."
              className="w-full rounded-[6px] border border-[var(--rule-strong)] px-3 py-2 text-[14px]"
            />
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setReqOpen(false)}>Cancel</SecondaryButton>
              <button type="submit" disabled={sendingReq} className="px-5 py-2 rounded-full bg-[var(--ink)] text-white text-[14px] font-medium cursor-pointer">
                {sendingReq ? 'Sending…' : 'Send request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
