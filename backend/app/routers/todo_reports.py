"""Dashboards + reports — build after admin management (BRD 3.2, 3.8, 4.2, 4.6, 5.2).

Everything here is built from ONE function: attendance_service.learner_summary(...)
and attendance_calc.combine(...) for totals. Never compute percentages anywhere else,
so every screen agrees with every report.

Dashboards (prefix /api/dashboard)
  GET /admin    learners, trainers, active batches, today present/absent/on-leave/unmarked,
                pending leaves, academy % (combine over all active learners, this month)
  GET /trainer  his batches, learners, today's summary per batch, pending leaves, batch-wise %
  GET /learner  profile + batch + summary (whole batch so far) + pending leaves + last 10 days

Reports (prefix /api/reports) — each with ?format=json|csv|xlsx
  GET /daily?batch_id&date            roster + counts (PRESENT/ABSENT/LATE/ON_LEAVE/unmarked)
  GET /monthly?batch_id&month=2026-12 per learner: working, present, late, absent, leave, countable, %
  GET /learner/{id}?month=            details, batch, date-wise history, monthly %, leave history
  GET /batch-wise?month=              per batch: learners, present, absent, leave, average %

CSV: Python's csv module + StreamingResponse. XLSX: `openpyxl` (add to requirements).
Scope: trainers only their batches (ensure_batch_access), learners only themselves.
Performance: for a monthly batch report, load attendance rows for the whole batch+month in ONE
query and group in Python — don't call learner_summary in a loop with N queries if it gets slow.
"""
