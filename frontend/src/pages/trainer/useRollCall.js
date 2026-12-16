// Roll-call state for one batch and date, from GET /api/attendance/roster and saved with
// POST /api/attendance/mark. Everyone not yet marked starts present; approved leave is fixed
// (the server sets ON_LEAVE and refuses to change it) and is never sent.
// Before saving, the roster is read again: if a co-trainer saved this day after it was opened,
// the screen shows what they changed (conflict) instead of silently overwriting it.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { serverTime, timeIst, todayIso } from "../../lib/dates";

const marksFrom = (rows) => Object.fromEntries(rows.map((r) => [r.learner_id, r.approved_leave_id ? "ON_LEAVE" : r.status || "PRESENT"]));
const lastSave = (rows) => {
  const saved = rows.filter((r) => r.saved_at).sort((a, b) => serverTime(b.saved_at) - serverTime(a.saved_at));
  return saved.length ? { at: timeIst(new Date(serverTime(saved[0].saved_at))), by: saved[0].saved_by_name } : null;
};

/** batchActive: false for a closed or inactive batch, which is read-only. */
export function useRollCall(batchId, date, batchActive = true) {
  const { user } = useAuth();
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [marks, setMarks] = useState({});
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(null);

  const take = useCallback((data) => {
    setMarks(marksFrom(data.rows));
    setConflict(null);
    setState({ data, error: null, loading: false });
  }, []);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      take(await api("/api/attendance/roster", { params: { batch_id: batchId, date } }));
    } catch (error) {
      setState({ data: null, error, loading: false });
    }
  }, [batchId, date, take]);

  useEffect(() => {
    if (batchId) load();
  }, [batchId, load]);

  const roster = state.data;
  // Submitted = every learner to mark has a saved mark. The server's already_submitted is true for any
  // row, and approving a leave writes an On leave row, which must not hide the Submit button.
  const submitted = Boolean(roster) && roster.rows.filter((r) => !r.approved_leave_id).every((r) => r.status);
  // Trainers can change a day until its edit deadline (settings: trainer edit window), and only in an
  // active batch: a completed or inactive batch is read-only.
  const canEdit = Boolean(roster) && batchActive && todayIso() <= roster.trainer_edit_deadline;
  const baseline = useMemo(() => (roster ? marksFrom(roster.rows) : {}), [roster]);

  const learners = useMemo(
    () =>
      (roster?.rows || []).map((r) => ({
        id: r.learner_id,
        name: r.full_name,
        code: r.learner_code,
        onLeave: Boolean(r.approved_leave_id),
        leavePending: Boolean(r.pending_leave_id),
        halfDay: r.half_day_leave,
      })),
    [roster],
  );

  const counts = useMemo(() => {
    const c = { PRESENT: 0, LATE: 0, ABSENT: 0, ON_LEAVE: 0 };
    Object.values(marks).forEach((s) => (c[s] += 1));
    return c;
  }, [marks]);
  const changed = learners.filter((l) => !l.onLeave && marks[l.id] !== baseline[l.id]).length;
  const dirty = !submitted || changed > 0;

  const setMark = (id, status) => {
    if (!canEdit || marks[id] === "ON_LEAVE") return;
    setMarks((m) => ({ ...m, [id]: status }));
  };
  const markAll = () => {
    if (!canEdit) return;
    setMarks((m) => Object.fromEntries(Object.entries(m).map(([id, s]) => [id, s === "ON_LEAVE" ? s : "PRESENT"])));
  };

  const save = async () => {
    const entries = learners.filter((l) => !l.onLeave).map((l) => ({ learner_id: l.id, status: marks[l.id] }));
    if (!entries.length) return false;
    setSaving(true);
    try {
      await api("/api/attendance/mark", { method: "POST", body: { batch_id: Number(batchId), date, entries } });
      await load();
      return true;
    } catch (e) {
      // Leave approved meanwhile, or two saves at once: show what's saved now (the API toasts why).
      if (e.status === 409) await load();
      return false;
    } finally {
      setSaving(false);
    }
  };

  /** Submit; first check nobody saved this day since it was opened. `force` keeps my marks anyway. */
  const submit = async (force = false) => {
    if (!force) {
      let fresh;
      try {
        fresh = await api("/api/attendance/roster", { params: { batch_id: batchId, date } });
      } catch {
        fresh = null;
      }
      if (fresh) {
        const before = Object.fromEntries(roster.rows.map((r) => [r.learner_id, r]));
        const theirs = fresh.rows.filter((r) => {
          const b = before[r.learner_id];
          return r.saved_at && (!b || r.saved_at !== b.saved_at) && !r.approved_leave_id;
        });
        const changes = theirs
          .filter((r) => (before[r.learner_id]?.status || "PRESENT") !== r.status || marks[r.learner_id] !== r.status)
          .map((r) => ({ id: r.learner_id, name: r.full_name, from: before[r.learner_id]?.status || null, to: r.status, mine: marks[r.learner_id] }));
        if (theirs.length) {
          const who = lastSave(theirs);
          setConflict({ by: who?.by, at: who?.at, changes, fresh });
          return false;
        }
      }
    }
    setConflict(null);
    return save();
  };

  /** Take the co-trainer's version (their saved marks replace mine on screen). */
  const takeTheirs = () => conflict && take(conflict.fresh);

  return {
    ...state,
    reload: load,
    roster,
    learners,
    marks,
    counts,
    setMark,
    markAll,
    submit,
    takeTheirs,
    conflict,
    dismissConflict: () => setConflict(null),
    saving,
    submitted,
    canEdit,
    dirty,
    changed,
    lastSaved: roster ? lastSave(roster.rows) : null,
    me: user?.full_name,
  };
}
