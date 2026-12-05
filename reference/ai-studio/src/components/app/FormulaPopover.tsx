import { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { formatPercentage } from '../../shared/percentage.ts';

export interface FormulaStats {
  present: number;
  late: number;
  absent: number;
  onLeave: number;
  pending?: number;
  notMarked: number;
  attended: number;
  countable: number;
  percentage: number | null;
}

export function FormulaPopover({
  stats,
  label = 'How is this counted?',
}: {
  stats: FormulaStats;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[13px] text-[var(--ink-2)] hover:text-[var(--ink)] underline underline-offset-4 cursor-pointer"
      >
        <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
        <span>{label}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Attendance percentage formula"
          className="absolute left-0 top-full mt-2 z-40 w-[300px] sm:w-[340px] rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4 text-left"
          style={{ boxShadow: 'var(--shadow-float)' }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[14px] font-medium text-[var(--ink)]">How your percentage is counted</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close formula"
              className="p-1 rounded-full hover:bg-[var(--tint)] text-[var(--ink-2)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[13px] text-[var(--ink-2)] mb-3">
            (Present + Late) divided by (Present + Late + Absent). Approved leave, holidays, pending leave, and unmarked days are left out.
          </p>
          <div className="rounded-[6px] bg-[var(--paper)] border border-[var(--rule)] p-3 font-code text-[13px] space-y-1">
            <div className="flex justify-between">
              <span className="text-[var(--ink-2)]">Attended (P + L)</span>
              <span>
                {stats.present} + {stats.late} = {stats.attended}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--ink-2)]">Countable (P + L + A)</span>
              <span>
                {stats.present} + {stats.late} + {stats.absent} = {stats.countable}
              </span>
            </div>
            <div className="border-t border-[var(--rule)] pt-1.5 mt-1.5 flex justify-between font-medium text-[var(--ink)]">
              <span>Result</span>
              <span>
                {stats.countable > 0 ? `${stats.attended} ÷ ${stats.countable} = ${formatPercentage(stats.percentage)}` : '— (no marked days yet)'}
              </span>
            </div>
          </div>
          <p className="text-[12px] text-[var(--ink-3)] mt-2.5">
            Excluded: {stats.onLeave} approved leave · {stats.pending ?? 0} pending · {stats.notMarked} not marked
          </p>
        </div>
      )}
    </div>
  );
}
