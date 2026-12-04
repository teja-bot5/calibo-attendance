"""Attendance percentage — BRD section 5.6. Pure function, no database, fully unit-tested.

    Attendance % = (Present + Late) / Countable working days × 100

    Present, Late   -> attended
    Absent          -> not attended
    Approved leave  -> excluded from countable days
    Pending leave   -> excluded until the leave is decided ("attendance remains pending")
    Holidays / non-working days -> never in `working_dates` to begin with
    Not marked yet  -> excluded (a trainer forgetting to mark must not count as Absent)

When every working day is marked, countable = working − approved leave − pending leave,
which is exactly the BRD formula (22 − 2 = 20 → 18/20 = 90%).

Assumption (confirm with mentor): a HALF_DAY leave does not change the day's status.
The trainer marks the other half as Present/Late/Absent as usual; the leave is kept for history.
"""
from collections.abc import Iterable, Mapping
from dataclasses import asdict, dataclass
from datetime import date

from app.models.enums import AttendanceStatus as S


@dataclass(frozen=True)
class AttendanceSummary:
    working_days: int
    present: int
    late: int
    absent: int
    on_leave: int
    pending_leave: int
    unmarked: int
    countable_days: int
    attended: int
    percentage: float | None  # None when nothing is countable yet (show "—", not 0%)

    def as_dict(self) -> dict:
        return asdict(self)


def summarize(
    working_dates: Iterable[date],
    statuses: Mapping[date, S],
    pending_leave_dates: Iterable[date] = (),
) -> AttendanceSummary:
    pending = set(pending_leave_dates)
    present = late = absent = on_leave = pending_n = unmarked = working = 0

    for d in working_dates:
        working += 1
        s = statuses.get(d)
        if s == S.ON_LEAVE:
            on_leave += 1
        elif d in pending:
            pending_n += 1
        elif s == S.PRESENT:
            present += 1
        elif s == S.LATE:
            late += 1
        elif s == S.ABSENT:
            absent += 1
        else:
            unmarked += 1

    attended = present + late
    countable = attended + absent
    pct = round(attended / countable * 100, 2) if countable else None
    return AttendanceSummary(working, present, late, absent, on_leave, pending_n, unmarked, countable, attended, pct)


def combine(summaries: Iterable[AttendanceSummary]) -> AttendanceSummary:
    """Add several learners' summaries together (batch / academy totals).

    The combined percentage is total attended / total countable — i.e. weighted by days,
    so a learner who joined late doesn't skew the batch average.
    """
    fields = ["working_days", "present", "late", "absent", "on_leave", "pending_leave", "unmarked",
              "countable_days", "attended"]
    totals = dict.fromkeys(fields, 0)
    for s in summaries:
        for f in fields:
            totals[f] += getattr(s, f)
    pct = round(totals["attended"] / totals["countable_days"] * 100, 2) if totals["countable_days"] else None
    return AttendanceSummary(**totals, percentage=pct)
