import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { AppShell } from '../../components/app/AppShell.tsx';
import { StatusChip } from '../../components/app/StatusChip.tsx';
import { FormulaPopover, FormulaStats } from '../../components/app/FormulaPopover.tsx';
import { EmptyState, SkeletonRows } from '../../components/ui/CaliboPrimitives.tsx';
import {
  formatIstTime,
  formatMonthYear,
  formatShortDate,
  getIstYearMonth,
  getWeekday,
} from '../../shared/date.ts';
import { formatPercentage } from '../../shared/percentage.ts';

function shiftMonth(yearMonth: string, delta: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function MyAttendancePage() {
  const [month, setMonth] = useState(getIstYearMonth());
  const [data, setData] = useState<{
    yearMonth: string;
    stats: FormulaStats & { workingDays: number };
    rows: Array<{
      date: string;
      status: string;
      marked_at: string;
      updated_at: string | null;
      batch_name: string;
      marked_by_name: string;
      updated_by_name: string | null;
      leave_code: string | null;
    }>;
  } | null>(null);

  useEffect(() => {
    setData(null);
    apiFetch<typeof data>(`/api/learner/attendance?month=${month}`).then(setData).catch(() => {});
  }, [month]);

  const lateDays = data?.rows.filter((r) => r.status === 'LATE') || [];

  return (
    <AppShell title="My Attendance" subtitle="Day-by-day record and monthly totals.">
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--rule)] bg-[var(--sheet)] px-2 py-1">
          <button type="button" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month" className="p-1.5 rounded-full hover:bg-[var(--tint)] cursor-pointer">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-[14px] font-medium px-2 min-w-[130px] text-center">{formatMonthYear(month)}</span>
          <button type="button" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Next month" className="p-1.5 rounded-full hover:bg-[var(--tint)] cursor-pointer">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          aria-label="Choose month"
          className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
        />
      </div>

      {!data ? (
        <SkeletonRows count={6} />
      ) : (
        <div className="space-y-8">
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5 flex flex-wrap items-center justify-between gap-6">
            <div>
              <p className="text-[13px] text-[var(--ink-3)]">Monthly percentage</p>
              <div className="flex items-baseline gap-3 mt-1">
                <span className="text-[32px] font-code tabular-nums text-[var(--ink)]">
                  {formatPercentage(data.stats.percentage)}
                </span>
                <FormulaPopover stats={data.stats} />
              </div>
            </div>
            <div className="flex flex-wrap gap-6 text-[14px]">
              <div>
                <span className="text-[var(--ink-3)] block text-[12px]">Present</span>
                <span className="font-code">{data.stats.present}</span>
              </div>
              <div>
                <span className="text-[var(--ink-3)] block text-[12px]">Late</span>
                <span className="font-code">{data.stats.late}</span>
              </div>
              <div>
                <span className="text-[var(--ink-3)] block text-[12px]">Absent</span>
                <span className="font-code">{data.stats.absent}</span>
              </div>
              <div>
                <span className="text-[var(--ink-3)] block text-[12px]">On leave</span>
                <span className="font-code">{data.stats.onLeave}</span>
              </div>
              <div>
                <span className="text-[var(--ink-3)] block text-[12px]">Not marked</span>
                <span className="font-code">{data.stats.notMarked}</span>
              </div>
            </div>
          </div>

          {lateDays.length > 0 && (
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] px-5 py-3.5 text-[14px] text-[var(--ink-2)]">
              Late days this month ({lateDays.length}):{' '}
              <span className="text-[var(--ink)] font-code">
                {lateDays.map((d) => formatShortDate(d.date)).join(' · ')}
              </span>
            </div>
          )}

          {data.rows.length === 0 ? (
            <EmptyState
              icon={<ChevronRight className="w-5 h-5" />}
              title="No marked days in this month"
              description="Attendance records appear here as your trainer marks each class day."
            />
          ) : (
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
              {data.rows.map((row) => (
                <div key={row.date} className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[15px] font-medium text-[var(--ink)]">{formatShortDate(row.date)}</p>
                    <p className="text-[13px] text-[var(--ink-2)]">
                      {row.batch_name} · Marked by {row.updated_by_name || row.marked_by_name} at{' '}
                      {formatIstTime(row.updated_at || row.marked_at)}
                      {row.leave_code ? ` · Leave ${row.leave_code}` : ''}
                    </p>
                  </div>
                  <StatusChip status={row.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

interface CalendarDay {
  date: string;
  status: string;
  batchName?: string | null;
  markedBy?: string;
  markedAt?: string;
  leaveCode?: string | null;
  reason?: string | null;
  wasCorrected?: boolean;
}

export function MonthlyCalendarPage() {
  const [month, setMonth] = useState(getIstYearMonth());
  const [data, setData] = useState<{
    yearMonth: string;
    today: string;
    stats: FormulaStats;
    days: CalendarDay[];
  } | null>(null);
  const [selectedDay, setSelectedDay] = useState<CalendarDay | null>(null);

  useEffect(() => {
    setData(null);
    setSelectedDay(null);
    apiFetch<typeof data>(`/api/learner/calendar?month=${month}`).then(setData).catch(() => {});
  }, [month]);

  const cellStyle = (status: string) => {
    switch (status) {
      case 'PRESENT':
        return { bg: 'var(--st-present-tint)', text: 'var(--st-present-text)', label: 'Present' };
      case 'LATE':
        return { bg: 'var(--st-late-tint)', text: 'var(--st-late-text)', label: 'Late' };
      case 'ABSENT':
        return { bg: 'var(--st-absent-tint)', text: 'var(--st-absent-text)', label: 'Absent' };
      case 'ON_LEAVE':
        return { bg: 'var(--st-leave-tint)', text: 'var(--st-leave-text)', label: 'Leave' };
      case 'PENDING_LEAVE':
        return { bg: 'var(--accent-soft)', text: 'var(--st-late-text)', label: 'Pending' };
      case 'HOLIDAY':
        return { bg: 'var(--st-holiday-tint)', text: 'var(--st-holiday-text)', label: 'Off' };
      default:
        return { bg: 'transparent', text: 'var(--ink-3)', label: '' };
    }
  };

  const firstWeekday = data && data.days.length > 0 ? (getWeekday(data.days[0].date) + 6) % 7 : 0;

  return (
    <AppShell title="Monthly Attendance Calendar" subtitle="Tap any day to see who marked it and when.">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--rule)] bg-[var(--sheet)] px-2 py-1">
          <button type="button" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month" className="p-1.5 rounded-full hover:bg-[var(--tint)] cursor-pointer">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-[14px] font-medium px-2 min-w-[130px] text-center">{formatMonthYear(month)}</span>
          <button type="button" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Next month" className="p-1.5 rounded-full hover:bg-[var(--tint)] cursor-pointer">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {data && (
          <div className="flex items-center gap-3">
            <span className="text-[20px] font-code tabular-nums font-medium">{formatPercentage(data.stats.percentage)}</span>
            <FormulaPopover stats={data.stats} />
          </div>
        )}
      </div>

      {!data ? (
        <SkeletonRows count={6} />
      ) : (
        <div className="space-y-6">
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 md:p-5">
            <div className="grid grid-cols-7 gap-1.5 text-center text-[12px] text-[var(--ink-3)] mb-2">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`pad-${i}`} />
              ))}
              {data.days.map((day) => {
                const st = cellStyle(day.status);
                const isToday = day.date === data.today;
                const isSelected = selectedDay?.date === day.date;
                const dayNum = Number(day.date.slice(8));
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`min-h-[54px] md:min-h-[64px] rounded-[6px] p-1.5 flex flex-col items-start justify-between text-left border transition-colors cursor-pointer ${
                      day.status === 'NOT_MARKED' ? 'border-dashed border-[var(--rule-strong)]' : 'border-[var(--rule)]'
                    }`}
                    style={{
                      backgroundColor: st.bg,
                      outline: isSelected ? '2px solid var(--ink)' : isToday ? '2px solid var(--accent)' : undefined,
                      outlineOffset: '-2px',
                    }}
                  >
                    <span className="text-[12px] font-code text-[var(--ink)]">{dayNum}</span>
                    {st.label && (
                      <span className="text-[11px] font-medium truncate w-full" style={{ color: st.text }}>
                        {st.label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="mt-5 pt-4 border-t border-[var(--rule)] flex flex-wrap gap-3">
              <StatusChip status="PRESENT" compact />
              <StatusChip status="LATE" compact />
              <StatusChip status="ABSENT" compact />
              <StatusChip status="ON_LEAVE" compact />
              <StatusChip status="HOLIDAY" compact />
              <StatusChip status="NOT_MARKED" compact />
            </div>
          </div>

          {selectedDay && (
            <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-[15px] font-medium text-[var(--ink)]">{formatShortDate(selectedDay.date)}</p>
                <p className="text-[13px] text-[var(--ink-2)] mt-1">
                  {selectedDay.batchName ? `${selectedDay.batchName} · ` : ''}
                  {selectedDay.markedBy
                    ? `Marked by ${selectedDay.markedBy} at ${formatIstTime(selectedDay.markedAt)}`
                    : selectedDay.reason || (selectedDay.leaveCode ? `Leave ${selectedDay.leaveCode}` : 'No mark recorded')}
                  {selectedDay.wasCorrected ? ' · Admin corrected' : ''}
                </p>
              </div>
              <StatusChip status={selectedDay.status} />
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
