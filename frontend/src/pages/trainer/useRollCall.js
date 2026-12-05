// Roll-call state for one batch and date, from GET /api/attendance/roster and saved with
// POST /api/attendance/mark. Everyone not yet marked starts present; approved leave is fixed
// (the server sets ON_LEAVE and refuses to change it) and is never sent.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { serverTime, timeIst, todayIso } from "../../lib/dates";

const NEXT = { present: "late", late: "absent", absent: "present" };
const FROM_API = { PRESENT: "present", LATE: "late", ABSENT: "absent", ON_LEAVE: "leave" };
const TO_API = { present: "PRESENT", late: "LATE", absent: "ABSENT" };

const marksFrom = (rows) =>
  Object.fromEntries(rows.map((r) => [r.learner_id, r.approved_leave_id ? "leave" : FROM_API[r.status] || "present"]));

const lastSaved = (rows) => {
  const times = rows.map((r) => r.marked_at).filter(Boolean).map(serverTime);
  return times.length ? new Date(Math.max(...times)) : null;
};

export function useRollCall(batchId, date) {
  const { user } = useAuth();
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [marks, setMarks] = useState({});
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  // Set when this person signs in this visit: "Signed by <name> · 9:41".
  const [signedNow, setSignedNow] = useState(null);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await api("/api/attendance/roster", { params: { batch_id: batchId, date } });
      setMarks(marksFrom(data.rows));
      setEditing(false);
      setState({ data, error: null, loading: false });
    } catch (error) {
      setState({ data: null, error, loading: false });
    }
  }, [batchId, date]);

  useEffect(() => {
    if (batchId) load();
  }, [batchId, load]);

  const roster = state.data;
  const submitted = Boolean(roster?.already_submitted);
  const signed = submitted && !editing;
  // Trainers can change a day until its edit deadline (settings: trainer edit window).
  const canEdit = Boolean(roster) && todayIso() <= roster.trainer_edit_deadline;

  const learners = useMemo(
    () =>
      (roster?.rows || []).map((r) => ({
        id: r.learner_id,
        name: r.full_name,
        onLeave: Boolean(r.approved_leave_id),
        leavePending: Boolean(r.pending_leave_id),
        halfDay: r.half_day_leave,
      })),
    [roster],
  );

  const counts = useMemo(() => {
    const c = { present: 0, late: 0, absent: 0, leave: 0 };
    Object.values(marks).forEach((s) => (c[s] += 1));
    return c;
  }, [marks]);

  const cycle = (id) => {
    if (signed || marks[id] === "leave") return;
    setMarks((m) => ({ ...m, [id]: NEXT[m[id]] }));
  };

  const sign = async () => {
    const entries = learners.filter((l) => !l.onLeave).map((l) => ({ learner_id: l.id, status: TO_API[marks[l.id]] }));
    if (!entries.length) return false;
    setSaving(true);
    try {
      await api("/api/attendance/mark", { method: "POST", body: { batch_id: Number(batchId), date, entries } });
      setSignedNow({ by: user?.full_name, at: timeIst(new Date()) });
      await load();
      return true;
    } catch (e) {
      // Someone else saved first, or leave was approved meanwhile: show what's saved now.
      if (e.status === 409) await load();
      return false;
    } finally {
      setSaving(false);
    }
  };

  const reopen = () => setEditing(true);
  const cancelEdit = () => {
    setMarks(marksFrom(roster.rows));
    setEditing(false);
  };

  const savedAt = roster ? lastSaved(roster.rows) : null;

  return {
    ...state,
    reload: load,
    roster,
    learners,
    marks,
    counts,
    cycle,
    sign,
    reopen,
    cancelEdit,
    saving,
    submitted,
    signed,
    editing,
    canEdit,
    signedNow,
    savedAt: savedAt ? timeIst(savedAt) : null,
  };
}
