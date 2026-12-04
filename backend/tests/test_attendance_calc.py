from datetime import date, timedelta

from app.models.enums import AttendanceStatus as S
from app.services.attendance_calc import combine, summarize


def days(n, start=date(2026, 12, 1)):
    return [start + timedelta(days=i) for i in range(n)]


def test_brd_example_is_90_percent():
    """BRD 5.6: 22 working days, 16 present, 2 late, 2 absent, 2 approved leave -> 90%."""
    d = days(22)
    statuses = {}
    for i, x in enumerate(d):
        statuses[x] = S.PRESENT if i < 16 else S.LATE if i < 18 else S.ABSENT if i < 20 else S.ON_LEAVE
    s = summarize(d, statuses)
    assert (s.working_days, s.present, s.late, s.absent, s.on_leave) == (22, 16, 2, 2, 2)
    assert s.countable_days == 20
    assert s.percentage == 90.0


def test_pending_leave_is_excluded_until_decided():
    d = days(4)
    s = summarize(d, {d[0]: S.PRESENT, d[1]: S.ABSENT, d[2]: S.ABSENT}, pending_leave_dates=[d[2], d[3]])
    assert s.pending_leave == 2
    assert s.countable_days == 2
    assert s.percentage == 50.0


def test_unmarked_days_do_not_count_as_absent():
    d = days(5)
    s = summarize(d, {d[0]: S.PRESENT})
    assert s.unmarked == 4
    assert s.percentage == 100.0


def test_nothing_countable_gives_none_not_zero():
    d = days(2)
    s = summarize(d, {d[0]: S.ON_LEAVE, d[1]: S.ON_LEAVE})
    assert s.percentage is None


def test_combine_is_weighted_by_days():
    a = summarize(days(10), dict.fromkeys(days(10), S.PRESENT))      # 10/10
    b = summarize(days(2), {days(2)[0]: S.ABSENT, days(2)[1]: S.ABSENT})  # 0/2
    assert combine([a, b]).percentage == round(10 / 12 * 100, 2)
