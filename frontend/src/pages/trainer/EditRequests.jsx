// Trainer · Requests (V5TRequests). "Ask the admin to fix a day outside my edit window, and see what came of it."
// The form: batch, class day, optionally one learner and the mark they should have, and a note.
// The API stores batch, date and a note, so the learner and mark are written into the note.
// Arriving with ?batch=&date= (from History or a closed Roll call) fills the form for that day.
// Data: /api/attendance/my-batches, /api/attendance/roster (who was marked what), /api/requests.
import { useEffect, useId, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import OutlinedInput from "@mui/material/OutlinedInput";
import Typography from "@mui/material/Typography";
import { Check, Clock, X } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import { Segmented } from "../../ui/Controls";
import { DatePill, DropdownPill, IconSquare, Initials, SectionHead, StatusText } from "../../ui/bits";
import { EmptyLine, ErrorState, TableSkeleton } from "../../ui/States";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { addDays, nice, parseIso, timeAgo, todayIso } from "../../lib/dates";
import { shortBatchName } from "../../lib/labels";

const WORD = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent", ON_LEAVE: "On leave" };
const STATE = {
  PENDING: { word: "Waiting", tone: "late", icon: Clock },
  RESOLVED: { word: "Done", tone: "here", icon: Check },
  DISMISSED: { word: "Dismissed", tone: "away", icon: X },
};

/** The batch's last class day before today (weekdays: 0 = Monday), from its current schedule. */
function lastClassDay(weekdays = []) {
  for (let i = 1; i <= 7; i += 1) {
    const d = addDays(todayIso(), -i);
    if (weekdays.includes((parseIso(d).getDay() + 6) % 7)) return d;
  }
  return addDays(todayIso(), -1);
}

function AskForm({ batches, initial, onSent }) {
  const noteId = useId();
  const [batch, setBatch] = useState(initial.batch || (batches[0] ? String(batches[0].id) : ""));
  const [date, setDate] = useState(initial.date || addDays(todayIso(), -1));
  // Until the trainer picks a date, start on the batch's last class day, not simply yesterday.
  const [picked, setPicked] = useState(Boolean(initial.date));
  const schedules = useApi(picked ? null : "/api/batches");
  useEffect(() => {
    const b = schedules.data?.find((x) => String(x.id) === batch);
    if (!picked && b) setDate(lastClassDay(b.weekdays_today));
  }, [schedules.data, batch, picked]);
  const [who, setWho] = useState("");
  const [mark, setMark] = useState("PRESENT");
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);
  const { busy, run } = useAction();
  const roster = useApi(batch && date ? "/api/attendance/roster" : null, { batch_id: batch, date });

  useEffect(() => setWho(""), [batch, date]);
  const rows = useMemo(() => (roster.data?.rows || []).filter((r) => !r.approved_leave_id), [roster.data]);
  const learner = rows.find((r) => String(r.learner_id) === who);
  const notClassDay = roster.data && !roster.data.is_working_day;

  const send = async () => {
    const text = note.trim();
    if (!batch) return setError("Pick the batch.");
    if (date > todayIso()) return setError("That day hasn't happened yet.");
    if (notClassDay) return setError("There was no class that day.");
    if (!learner && text.length < 3) return setError("Say what needs changing, e.g. “Sai was late, not absent”.");
    if (learner && learner.status === mark && !text) return setError(`${learner.full_name} is already ${WORD[mark]}. Pick the right mark.`);
    const change = learner ? `${learner.full_name}: ${learner.status ? WORD[learner.status] : "not marked"} → ${WORD[mark]}.` : "";
    const body = { batch_id: Number(batch), date, note: [change, text].filter(Boolean).join(" ").slice(0, 500) };
    const res = await run(() => api("/api/requests/old-day-mark", { method: "POST", body }), "Sent to the admin");
    if (res.ok) {
      setNote("");
      setWho("");
      setError(null);
      onSent();
    }
  };

  return (
    <Box component="form" onSubmit={(e) => (e.preventDefault(), send())} sx={(t) => ({ border: `1px solid ${t.colors.line}`, borderRadius: `${t.radii.card}px`, p: { xs: 4, sm: 5 }, display: "grid", gap: 3.5 })}>
      <Box sx={{ display: "flex", gap: 1.5, "& > *": { flex: 1, minWidth: 0 } }}>
        {batches.length > 1 && <DropdownPill label="Batch" value={batch} onChange={setBatch} stretch options={batches.map((b) => ({ value: String(b.id), label: shortBatchName(b.name) }))} />}
        <DatePill label="Class day" value={date} onChange={(d) => { setPicked(true); setDate(d); }} max={todayIso()} stretch display={nice(date)} />
      </Box>
      {roster.data?.is_working_day && rows.length > 0 && (
        <DropdownPill
          label="Learner"
          value={who}
          onChange={setWho}
          stretch
          options={[{ value: "", label: "Whole day / several learners" }, ...rows.map((r) => ({ value: String(r.learner_id), label: r.full_name }))]}
        />
      )}
      {learner && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 3, flexWrap: "wrap" }}>
          <Initials name={learner.full_name} size={34} />
          <Box sx={{ flex: 1, minWidth: 120 }}>
            <Typography sx={{ fontWeight: 600, fontSize: 15 }}>{learner.full_name}</Typography>
            <Typography variant="caption" component="p">
              Marked {learner.status ? WORD[learner.status] : "nothing"} →
            </Typography>
          </Box>
          <Segmented name={learner.full_name} value={mark} onChange={setMark} />
        </Box>
      )}
      {notClassDay && (
        <Typography variant="body2" sx={{ color: "lateText" }}>
          No class that day. Pick a class day.
        </Typography>
      )}
      <Box>
        <OutlinedInput
          id={noteId}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setError(null);
          }}
          multiline
          minRows={2}
          fullWidth
          error={Boolean(error)}
          inputProps={{ maxLength: 400, "aria-label": "What needs changing" }}
          placeholder={learner ? "Why? e.g. came at 10:05" : "What needs changing?"}
        />
        {error && (
          <Typography role="alert" sx={{ fontSize: 13, color: "warnText", mt: 1.5 }}>
            {error}
          </Typography>
        )}
      </Box>
      <Button type="submit" variant="contained" size="large" fullWidth disabled={busy}>
        {busy ? "Sending…" : "Send to admin"}
      </Button>
    </Box>
  );
}

function Sent({ list }) {
  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
  if (!list.data) return <TableSkeleton rows={3} />;
  const rows = list.data.filter((r) => r.type === "OLD_DAY_MARK");
  if (!rows.length) return <EmptyLine>Your requests show here.</EmptyLine>;
  return (
    <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
      {rows.map((r) => {
        const s = STATE[r.status] || STATE.PENDING;
        return (
          <Box key={r.id} component="li" sx={(t) => ({ display: "flex", alignItems: "flex-start", gap: 3, py: 3, borderBottom: `1px solid ${t.colors.line2}` })}>
            <IconSquare icon={s.icon} size={36} tone={r.status === "PENDING" ? "ink" : r.status === "RESOLVED" ? "ink" : "stone"} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600, fontSize: 15, overflowWrap: "anywhere" }}>
                {nice(r.target_date)} · {r.batch_name || "Batch"}
              </Typography>
              <Typography variant="caption" component="p" sx={{ overflowWrap: "anywhere" }}>
                {r.note} · sent {timeAgo(r.created_at)}
              </Typography>
              {r.resolution_note && (
                <Typography variant="caption" component="p" sx={{ color: "ink2", overflowWrap: "anywhere" }}>
                  {r.resolved_by_name || "Admin"}: “{r.resolution_note}”
                </Typography>
              )}
            </Box>
            <StatusText tone={s.tone} sx={{ fontSize: 13 }}>
              {s.word}
            </StatusText>
          </Box>
        );
      })}
    </Box>
  );
}

export default function EditRequests() {
  const [params, setParams] = useSearchParams();
  const initial = useMemo(() => ({ batch: params.get("batch") || "", date: params.get("date") || "" }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const batches = useApi("/api/attendance/my-batches");
  const list = useApi("/api/requests");
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    if (params.get("date")) setParams({}, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PageHeader title="Requests" />
      <Typography variant="body2" sx={{ mt: { xs: -2.5, sm: -3.5 }, mb: 4 }}>
        Ask the admin to fix a closed day
      </Typography>
      <Box sx={{ display: "grid", gap: 7, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 880px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", alignItems: "start" } }}>
        <Box sx={{ minWidth: 0, maxWidth: 560 }}>
          {batches.error ? (
            <ErrorState error={batches.error} onRetry={batches.reload} />
          ) : !batches.data ? (
            <TableSkeleton rows={3} />
          ) : !batches.data.length ? (
            <EmptyLine>No batch assigned yet.</EmptyLine>
          ) : (
            <AskForm
              key={formKey}
              batches={batches.data}
              initial={initial}
              onSent={() => {
                list.reload();
                setFormKey((k) => k + 1);
              }}
            />
          )}
        </Box>
        <Box component="section" aria-labelledby="sent-h" sx={{ minWidth: 0 }}>
          <SectionHead title="Sent" id="sent-h" />
          <Sent list={list} />
        </Box>
      </Box>
    </>
  );
}
