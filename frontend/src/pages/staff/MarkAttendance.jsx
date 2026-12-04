// REFERENCE SCREEN — the pattern for every other screen: useApi for loading, local draft state,
// one clear primary action, friendly errors, and a server that re-checks every rule.
import { useEffect, useMemo, useState } from "react";
import { CalendarOff, ChevronLeft, ChevronRight, Clock, Lock, Search, Sparkles, Users } from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useApi } from "../../lib/useApi";
import { addDays, nice, relativeDay, todayIso } from "../../lib/dates";
import {
  Avatar, Button, Chip, cx, EmptyState, ErrorBox, Field, PageHeader, Spinner, STATUS, useToast,
} from "../../components/ui";

const CHOICES = ["PRESENT", "LATE", "ABSENT"];
const KEYS = { p: "PRESENT", l: "LATE", a: "ABSENT" };
const LAST_BATCH = "calibo.lastBatch";

export default function MarkAttendance() {
  const { user } = useAuth();
  const isAdmin = user.role === "ADMIN";
  const toast = useToast();

  const batches = useApi("/api/attendance/my-batches");
  const [batchId, setBatchId] = useState(() => Number(localStorage.getItem(LAST_BATCH)) || null);
  const [date, setDate] = useState(todayIso());
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState({});
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  // pick a valid batch once the list arrives
  useEffect(() => {
    const list = batches.data || [];
    if (list.length && !list.some((b) => b.id === batchId)) setBatchId(list[0].id);
  }, [batches.data, batchId]);
  useEffect(() => { if (batchId) localStorage.setItem(LAST_BATCH, String(batchId)); }, [batchId]);

  const roster = useApi(batchId ? "/api/attendance/roster" : null, { batch_id: batchId, date });
  const rows = roster.data?.rows || [];

  // draft starts from what the server has
  useEffect(() => {
    const d = {};
    rows.forEach((r) => { if (r.status && !r.approved_leave_id) d[r.learner_id] = r.status; });
    setDraft(d);
    setReason("");
  }, [roster.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const editable = rows.filter((r) => !r.approved_leave_id);
  const dirty = editable.filter((r) => draft[r.learner_id] && draft[r.learner_id] !== r.status);
  const changesExisting = dirty.some((r) => r.status);
  const unmarked = editable.filter((r) => !draft[r.learner_id]).length;

  // warn before leaving with unsaved marks
  useEffect(() => {
    if (!dirty.length) return;
    const h = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty.length]);

  const counts = useMemo(() => {
    const c = { PRESENT: 0, LATE: 0, ABSENT: 0, ON_LEAVE: 0 };
    rows.forEach((r) => {
      const s = r.approved_leave_id ? "ON_LEAVE" : draft[r.learner_id];
      if (s) c[s] += 1;
    });
    return c;
  }, [rows, draft]);

  const visible = rows.filter((r) =>
    !query || `${r.full_name} ${r.learner_code}`.toLowerCase().includes(query.toLowerCase()));

  const set = (id, status) => setDraft((d) => ({ ...d, [id]: status }));
  const markAllPresent = () =>
    setDraft((d) => {
      const next = { ...d };
      editable.forEach((r) => { if (!next[r.learner_id]) next[r.learner_id] = "PRESENT"; });
      return next;
    });

  const save = async () => {
    setSaving(true);
    try {
      const entries = editable.filter((r) => draft[r.learner_id]).map((r) => ({ learner_id: r.learner_id, status: draft[r.learner_id] }));
      const res = await api("/api/attendance/mark", {
        method: "POST",
        body: { batch_id: batchId, date, entries, reason: reason.trim() || null },
      });
      const parts = [res.created && `${res.created} marked`, res.updated && `${res.updated} updated`].filter(Boolean);
      toast(parts.length ? `Saved · ${parts.join(", ")}` : "Nothing changed");
      roster.reload();
    } catch (err) {
      toast(err.message, "bad");
    } finally {
      setSaving(false);
    }
  };

  const today = todayIso();
  const r = roster.data;
  const pastDeadline = r && !isAdmin && today > r.trainer_edit_deadline;
  const canSave = dirty.length > 0 && !saving && !pastDeadline && (!isAdmin || !changesExisting || reason.trim().length >= 3);

  if (batches.loading) return <Spinner label="Loading your batches" />;
  if (batches.error) return <ErrorBox error={batches.error} onRetry={batches.reload} />;
  if (!batches.data.length)
    return <EmptyState icon={Users} title="No batches assigned yet">Once an admin assigns you to a batch, it will show up here.</EmptyState>;

  return (
    <div className="pb-28">
      <PageHeader eyebrow={relativeDay(date)} title="Mark attendance">
        Tap a status for each learner, then submit. Approved leave is filled in for you.
      </PageHeader>

      {/* batch + date controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" role="tablist" aria-label="Batch">
          {batches.data.map((b) => (
            <button
              key={b.id} role="tab" aria-selected={b.id === batchId}
              onClick={() => setBatchId(b.id)}
              className={cx("whitespace-nowrap rounded-full border px-4 py-2 transition",
                b.id === batchId ? "border-ink bg-ink text-white" : "border-line hover:border-ink")}
            >
              {b.name}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 self-start rounded-full border border-line p-1">
          <button className="rounded-full p-2 hover:bg-muted" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><ChevronLeft className="size-4" /></button>
          <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)}
                 className="bg-transparent px-2 font-mono text-[13px] outline-none" aria-label="Attendance date" />
          <button className="rounded-full p-2 hover:bg-muted disabled:opacity-30" disabled={date >= today}
                  onClick={() => setDate(addDays(date, 1))} aria-label="Next day"><ChevronRight className="size-4" /></button>
        </div>
      </div>

      <div className="mt-8">
        {roster.loading && !r && <Spinner label="Loading learners" />}
        <ErrorBox error={roster.error} onRetry={roster.reload} />

        {r && !r.is_working_day && (
          <EmptyState icon={CalendarOff} title="No class on this day">
            {nice(date, { weekday: "long", day: "numeric", month: "long" })} is a holiday, a weekend off, or outside the batch dates.
          </EmptyState>
        )}

        {r && r.is_working_day && (
          <>
            {/* summary strip */}
            <div className="grid grid-cols-5 gap-2 sm:gap-3">
              {[...CHOICES, "ON_LEAVE"].map((s) => (
                <div key={s} className="card px-2.5 py-2 sm:px-4 sm:py-3">
                  <p className="label-sm sm:label text-ink-soft flex items-center gap-1.5 sm:gap-2">
                    <span className={cx("size-2 shrink-0 rounded-full", STATUS[s].dot)} />
                    <span className="sm:hidden">{STATUS[s].short}</span><span className="hidden sm:inline">{STATUS[s].label}</span>
                  </p>
                  <p className="mt-1 font-display text-[20px] sm:text-[25px] leading-none">{counts[s]}</p>
                </div>
              ))}
              <div className="card px-2.5 py-2 sm:px-4 sm:py-3">
                <p className="label-sm sm:label text-ink-soft"><span className="sm:hidden">Left</span><span className="hidden sm:inline">Not marked</span></p>
                <p className={cx("mt-1 font-display text-[20px] sm:text-[25px] leading-none", unmarked && "text-late")}>{unmarked}</p>
              </div>
            </div>

            {(r.already_submitted || pastDeadline) && (
              <p className="mt-4 flex items-center gap-2 label text-ink-soft">
                <Clock className="size-3.5" />
                {pastDeadline
                  ? "This day is past the trainer edit window. Ask an admin for corrections."
                  : isAdmin ? "Already submitted. Changes need a reason and are logged."
                  : `Already submitted. You can still edit until ${nice(r.trainer_edit_deadline)}.`}
              </p>
            )}

            {/* toolbar */}
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative sm:w-72">
                <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-quiet" aria-hidden />
                <input className="field pl-10" placeholder="Search learner" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search learner" />
              </div>
              <div className="flex items-center gap-3">
                <span className="hidden md:inline label text-quiet">Tip: focus a row and press P, L or A</span>
                <Button variant="secondary" size="sm" onClick={markAllPresent} disabled={!unmarked || pastDeadline}>
                  <Sparkles className="size-4" /> Mark the rest present
                </Button>
              </div>
            </div>

            {/* roster */}
            <ul className="mt-4 card divide-y divide-line">
              {visible.length === 0 && <li className="p-8 text-center text-ink-soft">No learner matches “{query}”.</li>}
              {visible.map((row) => (
                <RosterRow key={row.learner_id} row={row} value={draft[row.learner_id]} onChange={set} disabled={pastDeadline} />
              ))}
            </ul>

            {isAdmin && changesExisting && (
              <div className="mt-6 max-w-xl">
                <Field label="Reason for correction" hint="Saved to the audit log with your name and the time.">
                  <input className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Trainer marked wrong learner" />
                </Field>
              </div>
            )}
          </>
        )}
      </div>

      {/* sticky submit bar */}
      {r?.is_working_day && editable.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6 py-3">
            <p className="text-ink-soft">
              {dirty.length
                ? <><span className="text-ink">{dirty.length} change{dirty.length > 1 ? "s" : ""}</span> not saved{unmarked ? ` · ${unmarked} still unmarked` : ""}</>
                : r.already_submitted ? "All saved" : `${editable.length - unmarked} of ${editable.length} marked`}
            </p>
            <Button onClick={save} loading={saving} disabled={!canSave}>
              {r.already_submitted ? "Save changes" : "Submit attendance"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function RosterRow({ row, value, onChange, disabled }) {
  const locked = !!row.approved_leave_id;
  const onKey = (e) => {
    const s = KEYS[e.key.toLowerCase()];
    if (s && !locked && !disabled) { e.preventDefault(); onChange(row.learner_id, s); }
  };
  return (
    <li tabIndex={0} onKeyDown={onKey}
        className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between outline-none focus-visible:bg-muted">
      <div className="flex items-center gap-3 min-w-0">
        <Avatar name={row.full_name} />
        <div className="min-w-0">
          <p className="truncate">{row.full_name}</p>
          <p className="flex flex-wrap items-center gap-2 label-sm text-ink-soft">
            <span className="font-mono">{row.learner_code}</span>
            {row.pending_leave_id && <Chip tone="accent">Leave pending</Chip>}
            {row.half_day_leave && <Chip tone="info">Half-day leave</Chip>}
          </p>
        </div>
      </div>

      {locked ? (
        <span className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full bg-leave-bg px-4 py-2 text-leave">
          <Lock className="size-3.5" /> On approved leave
        </span>
      ) : (
        <div className="grid grid-cols-3 gap-1 rounded-full border border-line p-1 sm:w-[300px]" role="radiogroup" aria-label={`Attendance for ${row.full_name}`}>
          {CHOICES.map((s) => {
            const active = value === s;
            return (
              <button
                key={s} role="radio" aria-checked={active} disabled={disabled}
                onClick={() => onChange(row.learner_id, s)}
                className={cx("rounded-full py-2 text-[13px] transition",
                  active ? cx(STATUS[s].bg, STATUS[s].text, "font-medium") : "text-ink-soft hover:bg-muted")}
              >
                {STATUS[s].label}
              </button>
            );
          })}
        </div>
      )}
    </li>
  );
}
