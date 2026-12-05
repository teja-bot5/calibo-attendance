export type DisplayStatus =
  | 'PRESENT'
  | 'LATE'
  | 'ABSENT'
  | 'ON_LEAVE'
  | 'HOLIDAY'
  | 'NON_WORKING'
  | 'PENDING_LEAVE'
  | 'NOT_MARKED'
  | 'UPCOMING'
  | 'OUTSIDE_BATCH';

const CONFIG: Record<
  DisplayStatus,
  { label: string; short: string; text: string; bg: string; dot: string; dashed?: boolean }
> = {
  PRESENT: {
    label: 'Present',
    short: 'P',
    text: 'var(--st-present-text)',
    bg: 'var(--st-present-tint)',
    dot: 'var(--st-present-dot)',
  },
  LATE: {
    label: 'Late',
    short: 'L',
    text: 'var(--st-late-text)',
    bg: 'var(--st-late-tint)',
    dot: 'var(--st-late-dot)',
  },
  ABSENT: {
    label: 'Absent',
    short: 'A',
    text: 'var(--st-absent-text)',
    bg: 'var(--st-absent-tint)',
    dot: 'var(--st-absent-dot)',
  },
  ON_LEAVE: {
    label: 'On leave',
    short: 'OL',
    text: 'var(--st-leave-text)',
    bg: 'var(--st-leave-tint)',
    dot: 'var(--st-leave-dot)',
  },
  HOLIDAY: {
    label: 'Holiday',
    short: 'H',
    text: 'var(--st-holiday-text)',
    bg: 'var(--st-holiday-tint)',
    dot: 'var(--st-holiday-dot)',
  },
  NON_WORKING: {
    label: 'Off day',
    short: '—',
    text: 'var(--st-holiday-text)',
    bg: 'var(--st-holiday-tint)',
    dot: 'var(--st-holiday-dot)',
  },
  PENDING_LEAVE: {
    label: 'Leave pending',
    short: 'LP',
    text: 'var(--st-late-text)',
    bg: 'var(--accent-soft)',
    dot: 'var(--st-late-dot)',
  },
  NOT_MARKED: {
    label: 'Not marked',
    short: 'NM',
    text: 'var(--ink-2)',
    bg: 'transparent',
    dot: 'var(--ink-3)',
    dashed: true,
  },
  UPCOMING: {
    label: 'Upcoming',
    short: '·',
    text: 'var(--ink-3)',
    bg: 'transparent',
    dot: 'var(--rule-strong)',
    dashed: true,
  },
  OUTSIDE_BATCH: {
    label: 'Not enrolled',
    short: '—',
    text: 'var(--ink-3)',
    bg: 'transparent',
    dot: 'var(--rule)',
  },
};

export function StatusChip({
  status,
  compact = false,
}: {
  status: DisplayStatus | string;
  compact?: boolean;
}) {
  const cfg = CONFIG[status as DisplayStatus] ?? CONFIG.NOT_MARKED;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full whitespace-nowrap shrink-0 font-medium ${
        compact ? 'px-2 py-0.5 text-[12px]' : 'px-2.5 py-1 text-[13px]'
      }`}
      style={{
        color: cfg.text,
        backgroundColor: cfg.bg,
        border: cfg.dashed ? '1px dashed var(--rule-strong)' : '1px solid transparent',
      }}
    >
      {!cfg.dashed && (
        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: cfg.dot }} />
      )}
      <span>{cfg.label}</span>
    </span>
  );
}
