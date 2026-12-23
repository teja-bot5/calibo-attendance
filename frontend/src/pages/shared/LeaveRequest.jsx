// One leave request, for whoever decides it (V5TLeaveNote): learner, a blue card with dates, length,
// reason and document, their past leave this term, what happened so far, a note to the learner, and
// Approve / Reject (or, for an admin, Revoke an approved leave with a reason for the audit log).
import { useEffect, useId, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import OutlinedInput from "@mui/material/OutlinedInput";
import Typography from "@mui/material/Typography";
import Sheet from "../../ui/Sheet";
import { Initials, StatusText } from "../../ui/bits";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { dayIst, nice, parseIso, whenIst } from "../../lib/dates";

export const LEAVE_WORD = {
  PENDING: { word: "Waiting", tone: "late" },
  APPROVED: { word: "Approved", tone: "here" },
  REJECTED: { word: "Rejected", tone: "away" },
  CANCELLED: { word: "Cancelled", tone: "away" },
  REVOKED: { word: "Revoked", tone: "warn" },
};
const ACTION_WORD = { SUBMITTED: "Applied", APPROVED: "Approved", REJECTED: "Rejected", CANCELLED: "Cancelled", REVOKED: "Revoked" };
const short = (d) => nice(d, { weekday: "short", day: "numeric", month: "short" });
const days = (l) => Math.round((parseIso(l.to_date) - parseIso(l.from_date)) / 86400000) + 1;
// Length in class days of the learner's batch (the API counts them); calendar days only if it doesn't say.
export const leaveLength = (l) => {
  if (l.leave_type === "HALF_DAY") return "½ day";
  const n = l.class_day_count ?? days(l);
  const unit = l.class_day_count != null ? "class day" : "day";
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
};
// One format everywhere: "Fri 18 Dec – Sun 20 Dec".
export const leaveDates = (l) => (l.from_date === l.to_date ? short(l.from_date) : `${short(l.from_date)} – ${short(l.to_date)}`);
const halfWord = (l) => (l.half === "FIRST_HALF" ? "Half day · first half" : l.half === "SECOND_HALF" ? "Half day · second half" : "Half day");

/** Approve straight from a list (no note). Returns decide(leave, approve). */
export function useDecide(onDone) {
  const { busy, run } = useAction();
  const decide = async (leave, approve, remarks = null) => {
    const res = await run(
      () => api(`/api/leaves/${leave.id}/decision`, { method: "POST", body: { approve, remarks: remarks?.trim() || null } }),
      approve ? `Leave approved for ${leave.learner_name?.split(" ")[0] || "the learner"}` : "Leave rejected",
    );
    if (res.ok) onDone?.();
    return res.ok;
  };
  return { busy, decide };
}

function History({ id }) {
  const state = useApi(`/api/leaves/${id}/history`);
  if (!state.data?.length) return null;
  return (
    <Box>
      <Typography component="h3" sx={{ fontSize: 15, fontWeight: 700, mb: 1.5 }}>
        What happened
      </Typography>
      <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: 1.5 }}>
        {state.data.map((h, i) => (
          <Box component="li" key={i}>
            <Typography sx={{ fontSize: 13 }}>
              {ACTION_WORD[h.action] || h.action}
              {h.actor_name ? ` by ${h.actor_name}` : ""} · <Box component="span" sx={{ color: "muted2" }}>{whenIst(h.at)}</Box>
            </Typography>
            {h.remarks && <Typography sx={{ fontSize: 13, color: "muted2" }}>“{h.remarks}”</Typography>}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function PastLeave({ leave }) {
  const state = useApi(`/api/leaves`, { learner_id: leave.learner_id, status: "APPROVED", batch_id: leave.batch_id });
  const past = (state.data || []).filter((l) => l.id !== leave.id);
  if (!state.data) return null;
  return (
    <Box>
      <Typography component="h3" sx={{ fontSize: 15, fontWeight: 700 }}>
        Past leave
      </Typography>
      <Typography sx={{ fontSize: 13, color: "muted2", mt: 0.5 }}>
        {past.length
          ? `${past.length} approved in this batch · ${past.slice(0, 3).map((l) => nice(l.from_date, { weekday: "short", day: "numeric", month: "short" })).join(", ")}`
          : "No approved leave in this batch before"}
      </Typography>
    </Box>
  );
}

/** leave: the request (or null). canDecide: this person may approve / decline. isAdmin: may revoke. */
export default function LeaveRequest({ leave, onClose, onDone, canDecide, isAdmin, startDeclining }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);
  const { busy, decide } = useDecide(onDone);
  const { busy: revoking, run } = useAction();
  const id = useId();
  const errorRef = useRef(null);
  useEffect(() => {
    setNote("");
    setError(null);
  }, [leave?.id]);
  // The note sits at the end of a scrolling sheet: bring a new error fully above the pinned buttons.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [error]);
  if (!leave) return <Sheet open={false} onClose={onClose} title="" />;

  const pending = leave.status === "PENDING";
  const revocable = isAdmin && leave.status === "APPROVED";
  const first = leave.learner_name?.split(" ")[0] || "the learner";
  const revoke = async () => {
    if (note.trim().length < 3) return setError("Say why you're revoking it. It goes into the audit log.");
    const res = await run(() => api(`/api/leaves/${leave.id}/revoke`, { method: "POST", body: { remarks: note.trim() } }), "Leave revoked");
    if (res.ok) onDone?.();
    return undefined;
  };
  const rows = [
    ["Dates", leave.from_date === leave.to_date ? short(leave.from_date) : `${short(leave.from_date)} – ${short(leave.to_date)}`],
    ["Length", leave.leave_type === "HALF_DAY" ? halfWord(leave) : leaveLength(leave)],
    ["Reason", leave.reason],
    leave.document_url && [
      "Document",
      <Box key="d" component="a" href={leave.document_url} target="_blank" rel="noreferrer" sx={{ color: "ink", fontWeight: 600 }}>
        Open link ↗
      </Box>,
    ],
    !pending && ["Status", <StatusText key="s" tone={LEAVE_WORD[leave.status].tone}>{LEAVE_WORD[leave.status].word}</StatusText>],
  ].filter(Boolean);

  const actions =
    pending && canDecide ? (
      <>
        <Button disabled={busy} onClick={() => decide(leave, true, note)}>
          Approve
        </Button>
        <Button
          variant="outlined"
          disabled={busy}
          onClick={() => (note.trim() ? decide(leave, false, note) : setError(`Add a short note so ${first} knows why.`))}
        >
          Reject
        </Button>
      </>
    ) : revocable ? (
      <Button variant="outlined" disabled={revoking} onClick={revoke}>
        Revoke leave
      </Button>
    ) : null;

  return (
    <Sheet
      open
      onClose={onClose}
      title="Leave request"
      full
      desk="side"
      width={460}
      actions={actions}
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 3 }}>
          <Initials name={leave.learner_name} size={48} />
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }} noWrap>
              {leave.learner_name}
            </Typography>
            <Typography sx={{ fontSize: 12, color: "muted" }} noWrap>
              {leave.batch_name} · sent {nice(dayIst(leave.submitted_at), { day: "numeric", month: "short" })}
            </Typography>
          </Box>
        </Box>
        <Box component="dl" sx={(t) => ({ m: 0, bgcolor: "blue", borderRadius: `${t.radii.card}px`, px: 4.5, py: 1.5 })}>
          {rows.map(([k, v], i) => (
            <Box key={k} sx={(t) => ({ display: "flex", justifyContent: "space-between", gap: 4, py: 2.25, borderTop: i ? `1px solid ${t.colors.blueLine}` : 0 })}>
              <Typography component="dt" sx={{ fontSize: 13, color: "muted2", flex: "none" }}>
                {k}
              </Typography>
              <Typography component="dd" sx={{ m: 0, fontSize: 13, fontWeight: 600, textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>
                {v}
              </Typography>
            </Box>
          ))}
        </Box>
        <PastLeave leave={leave} />
        <History id={leave.id} />
        {((pending && canDecide) || revocable) && (
          <Box>
            <Typography component="label" htmlFor={id} sx={{ display: "block", fontSize: 15, fontWeight: 700, mb: 2 }}>
              {revocable ? "Why revoke it" : `Note to ${first}`}
            </Typography>
            <OutlinedInput
              id={id}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setError(null);
              }}
              multiline
              minRows={2}
              fullWidth
              autoFocus={Boolean(startDeclining)}
              error={Boolean(error)}
              inputProps={{ maxLength: 500 }}
              placeholder={revocable ? "The On leave days go back to unmarked" : "Okay, please catch up on the notes"}
            />
            {!revocable && !error && (
              <Typography sx={{ fontSize: 13, color: "muted", mt: 1.5 }}>Optional when you approve. Needed when you reject.</Typography>
            )}
            {error && (
              <Typography ref={errorRef} role="alert" sx={{ fontSize: 13, color: "warnText", mt: 1.5, mb: 2, scrollMarginBottom: 24 }}>
                {error}
              </Typography>
            )}
          </Box>
        )}
        {pending && !canDecide && <Typography variant="body2">The academy admin decides leave. You&apos;ll see their decision here.</Typography>}
      </Box>
    </Sheet>
  );
}
