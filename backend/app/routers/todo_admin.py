"""Admin management — YOUR NEXT MODULE (BRD 3.3 – 3.5, 11 'Admin Screens').

Follow routers/attendance.py: thin router -> require_roles(Role.ADMIN) -> service in app/services/.
Put the logic in app/services/admin_service.py so it can be unit-tested like the attendance service.

Batches   (prefix /api/batches)
  GET    /                       list (filter: status, q)        -> include learner_count, trainer names
  POST   /                       create; code auto = BAT-001, BAT-002 ... ; name unique; start <= end
  GET    /{id}                   details + learners (current) + trainers
  PATCH  /{id}                   update name/course/dates/status (ACTIVE | COMPLETED | INACTIVE)
  POST   /{id}/trainers          {trainer_id, is_primary}          -> TrainerBatch
  DELETE /{id}/trainers/{tid}

Trainers  (prefix /api/trainers)
  GET / ; POST / (creates User role=TRAINER + Trainer, code TRN-001, temp password, must_change_password=True)
  PATCH /{id} ; POST /{id}/activate ; POST /{id}/deactivate (set User.is_active)

Learners  (prefix /api/learners)
  GET / (filter batch_id, status, q) ; POST / (User role=LEARNER + Learner, code LRN-0001)
  PATCH /{id} ; activate / deactivate
  POST /{id}/assign    {batch_id, start_date}
        - if learner has an open LearnerBatch -> 409 "use transfer"
  POST /{id}/transfer  {to_batch_id, effective_date}
        - close current link: end_date = effective_date - 1 day
        - open new link: start_date = effective_date
        - do it in ONE transaction; the partial unique index guarantees one active batch
        - never move old attendance/leave rows: they keep their old batch_id (history!)
  POST /bulk-import    CSV upload (name,email,mobile,batch) — huge time saver for Calibo; do it if time allows

Holidays  (prefix /api/holidays)  GET (?year=) / POST {date,name,batch_id|null} / DELETE /{id}

Passwords: generate a readable temp password (e.g. 'Calibo@' + 4 digits), return it ONCE in the
create response so the admin can share it. Never store or log it in plain text.
"""
