import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Calendar, ChevronLeft, ChevronRight, Layers, MoreHorizontal, Users } from 'lucide-react';
import { apiFetch, ApiError } from '../../lib/api.ts';
import { useToast } from '../../lib/toastContext.tsx';
import { AppShell } from '../../components/app/AppShell.tsx';
import { DetailSheet } from '../../components/app/DetailSheet.tsx';
import { EmptyState, SecondaryButton, SkeletonRows, TactileButton } from '../../components/ui/CaliboPrimitives.tsx';
import { StatusChip } from '../../components/app/StatusChip.tsx';
import { addDays, formatDateWithYear, formatShortDate, formatWeekdaysSummary, getIstToday, WEEKDAY_LABELS } from '../../shared/date.ts';
import { formatPercentage } from '../../shared/percentage.ts';

interface BatchSummary {
  id: number;
  code: string;
  name: string;
  course: string;
  start_date: string;
  end_date: string;
  class_start_time: string;
  status: string;
  currentWeekdays: string;
  learnerCount: number;
  trainers: Array<{ id: number; name: string; isPrimary: number }>;
  stats: { percentage: number | null; present: number; late: number; absent: number; onLeave: number; notMarked: number };
}

export function AdminBatchesListPage() {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED' | 'INACTIVE'>('ACTIVE');
  const [batches, setBatches] = useState<BatchSummary[] | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [course, setCourse] = useState('');
  const [startDate, setStartDate] = useState(getIstToday());
  const [endDate, setEndDate] = useState(addDays(getIstToday(), 90));
  const [classStartTime, setClassStartTime] = useState('09:30');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [saving, setSaving] = useState(false);

  const load = () => {
    apiFetch<{ batches: BatchSummary[] }>(`/api/admin/batches?status=${statusFilter}`)
      .then((d) => setBatches(d.batches))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const toggleWeekday = (wd: number) => {
    setWeekdays((prev) => (prev.includes(wd) ? prev.filter((x) => x !== wd) : [...prev, wd]));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (weekdays.length === 0) {
      showToast('Pick at least one working day.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/admin/batches', {
        method: 'POST',
        json: {
          name,
          course,
          startDate,
          endDate,
          classStartTime,
          weekdays: weekdays.join(','),
        },
      });
      showToast('Batch created.');
      setCreateOpen(false);
      setName('');
      setCourse('');
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Batch Management"
      subtitle="Manage courses, dates, trainers, and enrolled learners."
      primaryAction={<TactileButton onClick={() => setCreateOpen(true)}>Create batch</TactileButton>}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap gap-1.5">
          {(['ACTIVE', 'COMPLETED', 'INACTIVE', 'ALL'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium border cursor-pointer ${
                statusFilter === st ? 'bg-[var(--ink)] text-white border-[var(--ink)]' : 'bg-[var(--sheet)] text-[var(--ink-2)] border-[var(--rule)]'
              }`}
            >
              {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/assignments/trainers">
            <SecondaryButton>Assign trainers</SecondaryButton>
          </Link>
          <Link to="/admin/assignments/learners">
            <SecondaryButton>Assign / transfer learners</SecondaryButton>
          </Link>
        </div>
      </div>

      {!batches ? (
        <SkeletonRows count={4} />
      ) : batches.length === 0 ? (
        <EmptyState
          icon={<Layers className="w-5 h-5" />}
          title="No batches in this view"
          description="Create a batch to start assigning trainers and learners."
          action={<TactileButton onClick={() => setCreateOpen(true)}>Create batch</TactileButton>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {batches.map((b) => (
            <Link
              key={b.id}
              to={`/admin/batches/${b.id}`}
              className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5 hover:border-[var(--rule-strong)] transition-colors block"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[12px] font-code text-[var(--ink-3)]">{b.code}</span>
                  <h2 className="text-[18px] font-medium text-[var(--ink)] mt-0.5">{b.name}</h2>
                  <p className="text-[14px] text-[var(--ink-2)]">{b.course}</p>
                </div>
                <span className="text-[22px] font-code tabular-nums font-medium">{formatPercentage(b.stats.percentage)}</span>
              </div>

              <div className="mt-4 pt-3 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--ink-2)]">
                <span>
                  {formatDateWithYear(b.start_date)} – {formatDateWithYear(b.end_date)}
                </span>
                <span>{formatWeekdaysSummary(b.currentWeekdays)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[13px] text-[var(--ink-2)]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  {b.learnerCount} learners · {b.trainers.map((t) => t.name).join(', ') || 'No trainer'}
                </span>
                <span className="text-[12px] px-2 py-0.5 rounded-full bg-[var(--tint)] text-[var(--ink)]">
                  {b.status.charAt(0) + b.status.slice(1).toLowerCase()}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <DetailSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create batch"
        subtitle="Set up a new training cohort."
        footer={
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setCreateOpen(false)}>Cancel</SecondaryButton>
            <TactileButton type="submit" form="create-batch-form" loading={saving}>
              Save batch
            </TactileButton>
          </div>
        }
      >
        <form id="create-batch-form" onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="b-name" className="block text-[13px] text-[var(--ink-2)] mb-1">
              Batch name
            </label>
            <input
              id="b-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. AI Agents Cohort 03"
              className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
            />
          </div>
          <div>
            <label htmlFor="b-course" className="block text-[13px] text-[var(--ink-2)] mb-1">
              Course
            </label>
            <input
              id="b-course"
              required
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              placeholder="e.g. Applied AI Engineering"
              className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="b-start" className="block text-[13px] text-[var(--ink-2)] mb-1">
                Start date
              </label>
              <input
                id="b-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
              />
            </div>
            <div>
              <label htmlFor="b-end" className="block text-[13px] text-[var(--ink-2)] mb-1">
                End date
              </label>
              <input
                id="b-end"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="b-time" className="block text-[13px] text-[var(--ink-2)] mb-1">
              Class start time (IST)
            </label>
            <input
              id="b-time"
              type="time"
              required
              value={classStartTime}
              onChange={(e) => setClassStartTime(e.target.value)}
              className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
            />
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
                    onClick={() => toggleWeekday(wd)}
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
        </form>
      </DetailSheet>
    </AppShell>
  );
}

export function AdminBatchDetailPage() {
  const { id } = useParams();
  const { showToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'overview' | 'learners' | 'grid' | 'schedule'>('grid');
  const [gridEnd, setGridEnd] = useState<string>('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [blockers, setBlockers] = useState<{ pendingLeaves: any[]; unmarkedDates: string[] } | null>(null);

  const [editName, setEditName] = useState('');
  const [editCourse, setEditCourse] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const load = (targetGridEnd?: string) => {
    const q = targetGridEnd ?? gridEnd;
    const url = q ? `/api/admin/batches/${id}?gridEnd=${q}` : `/api/admin/batches/${id}`;
    apiFetch<any>(url)
      .then((d) => {
        setData(d);
        setGridEnd(d.gridEnd);
        setEditName(d.batch.name);
        setEditCourse(d.batch.course);
        setEditStart(d.batch.start_date);
        setEditEnd(d.batch.end_date);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleStatusChange = async (status: 'ACTIVE' | 'COMPLETED' | 'INACTIVE') => {
    setMoreOpen(false);
    setBlockers(null);
    try {
      await apiFetch(`/api/admin/batches/${id}/status`, { method: 'POST', json: { status } });
      showToast(`Batch marked ${status.toLowerCase()}.`);
      load();
    } catch (err) {
      if (err instanceof ApiError && err.data?.blockers) {
        setBlockers(err.data.blockers as { pendingLeaves: any[]; unmarkedDates: string[] });
      }
      showToast((err as Error).message, 'error');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEdit(true);
    try {
      await apiFetch(`/api/admin/batches/${id}`, {
        method: 'PATCH',
        json: { name: editName, course: editCourse, startDate: editStart, endDate: editEnd },
      });
      showToast('Batch updated.');
      setEditOpen(false);
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  if (!data) {
    return (
      <AppShell title="Batch Details">
        <SkeletonRows count={6} />
      </AppShell>
    );
  }

  return (
    <AppShell
      title={data.batch.name}
      subtitle={`${data.batch.code} · ${data.batch.course} · ${formatDateWithYear(data.batch.start_date)} – ${formatDateWithYear(data.batch.end_date)}`}
      primaryAction={
        <div className="flex items-center gap-2">
          <Link to={`/admin/attendance?batchId=${id}`}>
            <TactileButton>Open attendance register</TactileButton>
          </Link>
          <div className="relative">
            <SecondaryButton onClick={() => setMoreOpen((v) => !v)}>
              <MoreHorizontal className="w-4 h-4" />
              More
            </SecondaryButton>
            {moreOpen && (
              <div
                className="absolute right-0 top-full mt-2 w-52 rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] py-1.5 z-40"
                style={{ boxShadow: 'var(--shadow-float)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    setEditOpen(true);
                  }}
                  className="w-full text-left px-3.5 py-2 text-[14px] hover:bg-[var(--paper)] cursor-pointer"
                >
                  Edit batch details
                </button>
                {data.batch.status === 'ACTIVE' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStatusChange('COMPLETED')}
                      className="w-full text-left px-3.5 py-2 text-[14px] hover:bg-[var(--paper)] cursor-pointer"
                    >
                      Mark as completed
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange('INACTIVE')}
                      className="w-full text-left px-3.5 py-2 text-[14px] text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                    >
                      Deactivate batch
                    </button>
                  </>
                )}
                {data.batch.status !== 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange('ACTIVE')}
                    className="w-full text-left px-3.5 py-2 text-[14px] hover:bg-[var(--paper)] cursor-pointer"
                  >
                    Reopen batch
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      }
    >
      {blockers && (
        <div className="mb-6 rounded-[12px] border border-[var(--danger)] bg-[var(--danger-soft)] p-4 text-[14px]">
          <p className="font-medium text-[var(--danger)]">Cannot complete batch yet</p>
          {blockers.pendingLeaves.length > 0 && (
            <p className="mt-1">
              Pending leaves ({blockers.pendingLeaves.length}): {blockers.pendingLeaves.map((l) => l.code).join(', ')}{' '}
              <Link to="/admin/leaves" className="underline">
                Review leaves
              </Link>
            </p>
          )}
          {blockers.unmarkedDates.length > 0 && (
            <p className="mt-1">
              Unmarked working days ({blockers.unmarkedDates.length}): {blockers.unmarkedDates.slice(0, 5).join(', ')}
              {blockers.unmarkedDates.length > 5 ? '…' : ''}{' '}
              <Link to={`/admin/attendance?batchId=${id}&date=${blockers.unmarkedDates[0]}`} className="underline">
                Mark missing day
              </Link>
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 mb-6">
        {(
          [
            ['grid', 'Attendance grid'],
            ['learners', `Learners (${data.learners.length})`],
            ['overview', 'Overview'],
            ['schedule', 'Schedule & holidays'],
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

      {tab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
            <p className="text-[13px] text-[var(--ink-2)]">Batch attendance</p>
            <p className="text-[32px] font-code tabular-nums font-medium mt-1">{formatPercentage(data.stats.percentage)}</p>
            <p className="text-[13px] text-[var(--ink-3)] mt-1">
              {data.stats.present}P · {data.stats.late}L · {data.stats.absent}A · {data.stats.onLeave}OL
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5 md:col-span-2">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[14px] font-medium">Assigned trainers</p>
              <Link to="/admin/assignments/trainers" className="text-[13px] underline text-[var(--ink-2)]">
                Manage trainers
              </Link>
            </div>
            {data.trainers.length === 0 ? (
              <p className="text-[14px] text-[var(--ink-3)]">No trainers assigned yet.</p>
            ) : (
              <div className="divide-y divide-[var(--rule)]">
                {data.trainers.map((t: any) => (
                  <div key={t.id} className="py-2 flex items-center justify-between text-[14px]">
                    <span>
                      {t.name} <span className="font-code text-[12px] text-[var(--ink-3)]">{t.code}</span>
                    </span>
                    {t.isPrimary === 1 && (
                      <span className="text-[12px] px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--ink)]">Primary</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'learners' && (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--tint)] border-b border-[var(--rule)] text-[13px] text-[var(--ink-2)]">
                <th className="py-3 px-4 font-medium">Learner</th>
                <th className="py-3 px-3 font-medium">Joined</th>
                <th className="py-3 px-3 font-medium text-right">Present</th>
                <th className="py-3 px-3 font-medium text-right">Late</th>
                <th className="py-3 px-3 font-medium text-right">Absent</th>
                <th className="py-3 px-4 font-medium text-right">%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)] text-[14px]">
              {data.learners.map((l: any) => (
                <tr key={l.id} className="hover:bg-[var(--paper)]">
                  <td className="py-3 px-4">
                    <Link to={`/admin/learners/${l.id}`} className="font-medium hover:underline">
                      {l.name}
                    </Link>
                    <span className="block text-[12px] font-code text-[var(--ink-3)]">{l.code}</span>
                  </td>
                  <td className="py-3 px-3 font-code text-[13px]">{formatShortDate(l.joinDate)}</td>
                  <td className="py-3 px-3 text-right font-code">{l.stats.present}</td>
                  <td className="py-3 px-3 text-right font-code">{l.stats.late}</td>
                  <td className="py-3 px-3 text-right font-code">{l.stats.absent}</td>
                  <td className="py-3 px-4 text-right font-code font-medium">{formatPercentage(l.stats.percentage)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'grid' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] text-[var(--ink-2)]">
              2-week window: {formatShortDate(data.gridStart)} – {formatShortDate(data.gridEnd)}
            </span>
            <div className="flex gap-2">
              <SecondaryButton onClick={() => load(addDays(data.gridStart, -1))}>
                <ChevronLeft className="w-4 h-4" />
                Earlier 2 weeks
              </SecondaryButton>
              <SecondaryButton onClick={() => load(addDays(data.gridEnd, 14))}>
                Later 2 weeks
                <ChevronRight className="w-4 h-4" />
              </SecondaryButton>
            </div>
          </div>

          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--tint)] border-b border-[var(--rule)] text-[12px] text-[var(--ink-2)]">
                  <th className="py-2.5 px-4 font-medium sticky left-0 bg-[var(--tint)] z-10 min-w-[160px]">Learner</th>
                  {data.gridDates.map((d: string) => (
                    <th key={d} className="py-2.5 px-2 font-code text-center whitespace-nowrap">
                      {d.slice(8, 10)}/{d.slice(5, 7)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)] text-[13px]">
                {data.grid.map((row: any) => (
                  <tr key={row.learnerId}>
                    <td className="py-2.5 px-4 font-medium sticky left-0 bg-[var(--sheet)] z-10 border-r border-[var(--rule)] whitespace-nowrap">
                      {row.name}
                    </td>
                    {row.cells.map((c: any) => (
                      <td key={c.date} className="py-2 px-1.5 text-center">
                        {!c.isWorking ? (
                          <span className="text-[12px] text-[var(--ink-3)]">—</span>
                        ) : c.status ? (
                          <Link
                            to={`/admin/attendance?batchId=${id}&date=${c.date}`}
                            className="inline-block"
                            title={`${row.name} · ${c.date}`}
                          >
                            <StatusChip status={c.status} compact />
                          </Link>
                        ) : (
                          <Link
                            to={`/admin/attendance?batchId=${id}&date=${c.date}`}
                            className="inline-block text-[11px] text-[var(--ink-3)] border border-dashed border-[var(--rule-strong)] rounded-full px-2 py-0.5"
                          >
                            NM
                          </Link>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'schedule' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[16px] font-medium">Working day schedules</h3>
              <Link to="/admin/holidays" className="text-[13px] underline text-[var(--ink-2)]">
                Edit schedule
              </Link>
            </div>
            <div className="divide-y divide-[var(--rule)]">
              {data.schedules.map((s: any) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between text-[14px]">
                  <span>{formatWeekdaysSummary(s.weekdays)}</span>
                  <span className="text-[12px] font-code text-[var(--ink-3)]">From {formatDateWithYear(s.effective_from)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[16px] font-medium">Holidays & extra classes</h3>
              <Link to="/admin/holidays" className="text-[13px] underline text-[var(--ink-2)]">
                Manage holidays
              </Link>
            </div>
            {data.holidays.length === 0 ? (
              <p className="text-[14px] text-[var(--ink-3)]">No holidays or extra classes recorded.</p>
            ) : (
              <div className="divide-y divide-[var(--rule)]">
                {data.holidays.map((h: any) => (
                  <div key={h.id} className="py-2.5 flex items-center justify-between text-[14px]">
                    <span className="inline-flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-[var(--ink-3)]" />
                      {h.name}
                    </span>
                    <span className="text-[12px] font-code text-[var(--ink-2)]">
                      {formatShortDate(h.date)} · {h.kind === 'EXTRA_CLASS' ? 'Extra class' : 'Holiday'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <DetailSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit batch"
        footer={
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setEditOpen(false)}>Cancel</SecondaryButton>
            <TactileButton type="submit" form="edit-batch-form" loading={savingEdit}>
              Save changes
            </TactileButton>
          </div>
        }
      >
        <form id="edit-batch-form" onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label htmlFor="eb-name" className="block text-[13px] text-[var(--ink-2)] mb-1">
              Batch name
            </label>
            <input
              id="eb-name"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
            />
          </div>
          <div>
            <label htmlFor="eb-course" className="block text-[13px] text-[var(--ink-2)] mb-1">
              Course
            </label>
            <input
              id="eb-course"
              required
              value={editCourse}
              onChange={(e) => setEditCourse(e.target.value)}
              className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="eb-start" className="block text-[13px] text-[var(--ink-2)] mb-1">
                Start date
              </label>
              <input
                id="eb-start"
                type="date"
                required
                value={editStart}
                onChange={(e) => setEditStart(e.target.value)}
                className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
              />
            </div>
            <div>
              <label htmlFor="eb-end" className="block text-[13px] text-[var(--ink-2)] mb-1">
                End date
              </label>
              <input
                id="eb-end"
                type="date"
                required
                value={editEnd}
                onChange={(e) => setEditEnd(e.target.value)}
                className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
              />
            </div>
          </div>
          <p className="text-[12px] text-[var(--ink-3)]">
            Note: Start and end dates cannot be shortened past days where attendance is already marked.
          </p>
        </form>
      </DetailSheet>
    </AppShell>
  );
}
