// Learner · Leaves. "What happened to my leave requests?" plus one action: apply for leave.
// The apply sheet previews which class days the leave would cover (or why it can't be applied)
// before sending. A waiting request can be cancelled.
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag, { LEAVE_TONE } from "../../components/Tag";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { nice, todayIso } from "../../lib/dates";
import { LEAVE_STATUS, leaveWhen } from "../../lib/labels";

function Preview({ type, from, to }) {
  const [state, setState] = useState(null);
  const seq = useRef(0);
  useEffect(() => {
    if (!from || !to || to < from) {
      setState(null);
      return undefined;
    }
    const id = ++seq.current;
    const timer = setTimeout(() => {
      api("/api/leaves/preview", { method: "POST", body: { leave_type: type, from_date: from, to_date: to }, quiet: true })
        .then((r) => id === seq.current && setState(r))
        .catch((e) => id === seq.current && setState({ ok: false, problem: e.message }));
    }, 250);
    return () => clearTimeout(timer);
  }, [type, from, to]);

  if (!state) return null;
  const tone = state.ok ? "text.primary" : "status.absent.ink";
  return (
    <Box
      role="status"
      sx={(t) => ({ p: 4, borderRadius: `${t.radius.control}px`, bgcolor: state.ok ? "sunken" : t.tokens.status.absent.tint })}
    >
      <Typography variant="body1" sx={{ color: tone, fontWeight: 500 }}>
        {state.ok
          ? state.class_day_count
            ? `Covers ${state.class_day_count} class ${state.class_day_count === 1 ? "day" : "days"}`
            : "No class days in these dates"
          : state.problem}
      </Typography>
      {state.ok && state.class_day_count > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1, textWrap: "pretty" }}>
          {state.class_days.map((d) => nice(d)).join(" · ")}
        </Typography>
      )}
    </Box>
  );
}

function ApplySheet({ open, onClose, onDone }) {
  const [type, setType] = useState("FULL_DAY");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [doc, setDoc] = useState("");
  const [errors, setErrors] = useState({});
  const { busy, run } = useAction();

  useEffect(() => {
    if (!open) return;
    setType("FULL_DAY");
    setFrom("");
    setTo("");
    setReason("");
    setDoc("");
    setErrors({});
  }, [open]);

  const half = type === "HALF_DAY";
  const end = half ? from : to;

  const submit = async () => {
    const e = {};
    if (!from) e.from = "Pick the first day.";
    if (!half && !to) e.to = "Pick the last day.";
    if (!half && from && to && to < from) e.to = "The last day can't be before the first.";
    if (reason.trim().length < 5) e.reason = "Give a short reason (at least 5 characters).";
    if (doc.trim() && !/^https?:\/\//i.test(doc.trim())) e.doc = "Paste a full link starting with https://";
    setErrors(e);
    if (Object.keys(e).length) return;
    const res = await run(
      () =>
        api("/api/leaves", {
          method: "POST",
          body: { leave_type: type, from_date: from, to_date: end, reason: reason.trim(), document_url: doc.trim() || null },
        }),
      "Leave request sent",
    );
    if (res.ok) onDone();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Apply for leave"
      subline="Your trainer or the admin decides it. You'll get a notification."
      actions={
        <Button variant="contained" onClick={submit} disabled={busy}>
          {busy ? "Sending…" : "Send leave request"}
        </Button>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <Segmented
          label="Leave type"
          value={type}
          onChange={setType}
          options={[
            { value: "FULL_DAY", label: "Full day" },
            { value: "HALF_DAY", label: "Half day" },
          ]}
        />
        <Box sx={{ display: "grid", gridTemplateColumns: half ? "1fr" : "1fr 1fr", gap: 3 }}>
          <TextField
            label={half ? "Day" : "From"}
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              if (!to || to < e.target.value) setTo(e.target.value);
            }}
            error={Boolean(errors.from)}
            helperText={errors.from}
            fullWidth
          />
          {!half && (
            <TextField
              label="To"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              slotProps={{ htmlInput: { min: from || undefined } }}
              error={Boolean(errors.to)}
              helperText={errors.to}
              fullWidth
            />
          )}
        </Box>
        {half && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: -2 }}>
            A half day doesn't change that day's mark. Your trainer still marks you.
          </Typography>
        )}
        <Preview type={type} from={from} to={end} />
        <TextField
          label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          multiline
          minRows={3}
          fullWidth
          error={Boolean(errors.reason)}
          helperText={errors.reason}
          slotProps={{ htmlInput: { maxLength: 1000 } }}
        />
        <TextField
          label="Link to a document (optional)"
          value={doc}
          onChange={(e) => setDoc(e.target.value)}
          placeholder="https://"
          fullWidth
          error={Boolean(errors.doc)}
          helperText={errors.doc || "A medical note or letter in Drive, for example."}
          slotProps={{ htmlInput: { inputMode: "url", autoCapitalize: "none", spellCheck: false } }}
        />
      </Box>
    </Sheet>
  );
}

function LeaveSheet({ leave, onClose, onDone }) {
  const { busy, run } = useAction();
  if (!leave) return <Sheet open={false} onClose={onClose} title="" />;
  const cancel = async () => {
    const res = await run(() => api(`/api/leaves/${leave.id}/cancel`, { method: "POST" }), "Leave request cancelled");
    if (res.ok) onDone();
  };
  const note = leave.status === "REVOKED" ? leave.revoke_reason : leave.decision_remarks;
  return (
    <Sheet
      open
      onClose={onClose}
      title={leaveWhen(leave)}
      subline={`Applied ${nice(leave.submitted_at.slice(0, 10))}`}
      actions={
        leave.status === "PENDING" ? (
          <Button variant="outlined" onClick={cancel} disabled={busy} sx={{ minHeight: 48 }}>
            Cancel this request
          </Button>
        ) : null
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <Box>
          <Tag tone={LEAVE_TONE[leave.status]} label={LEAVE_STATUS[leave.status]} />
          {leave.decided_by_name && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              {leave.status === "REVOKED" ? "Revoked" : "Decided"} by {leave.decided_by_name}
            </Typography>
          )}
        </Box>
        <Box>
          <Typography variant="body2" color="text.secondary">
            Your reason
          </Typography>
          <Typography variant="body1" sx={{ mt: 0.5 }}>
            {leave.reason}
          </Typography>
        </Box>
        {note && (
          <Box>
            <Typography variant="body2" color="text.secondary">
              Their note
            </Typography>
            <Typography variant="body1" sx={{ mt: 0.5 }}>
              “{note}”
            </Typography>
          </Box>
        )}
      </Box>
    </Sheet>
  );
}

export default function LearnerLeaves() {
  const [params, setParams] = useSearchParams();
  const applying = params.get("apply") === "1";
  const [open, setOpen] = useState(null);
  const list = useApi("/api/leaves");

  useEffect(() => {
    document.title = "Leaves · Calibo Attendance";
  }, []);

  const setApplying = (v) => setParams(v ? { apply: "1" } : {}, { replace: !v });
  const upcoming = (list.data || []).filter((l) => l.to_date >= todayIso() || l.status === "PENDING");
  const past = (list.data || []).filter((l) => !upcoming.includes(l));

  const rows = (ls) => (
    <ListCard>
      {ls.map((l) => (
        <Row
          key={l.id}
          onClick={() => setOpen(l)}
          chevron
          primary={
            <Typography variant="body1" sx={{ fontWeight: 500, textWrap: "pretty" }}>
              {leaveWhen(l)}
            </Typography>
          }
          secondary={l.reason}
          end={<Tag tone={LEAVE_TONE[l.status]} label={LEAVE_STATUS[l.status]} />}
        />
      ))}
    </ListCard>
  );

  return (
    <>
      <PageHeader
        title="Leaves"
        actions={
          <Button variant="contained" onClick={() => setApplying(true)} sx={{ display: { xs: "none", md: "inline-flex" } }}>
            Apply for leave
          </Button>
        }
      />
      <Button variant="contained" fullWidth onClick={() => setApplying(true)} sx={{ display: { md: "none" }, mb: 6 }}>
        Apply for leave
      </Button>
      <Box sx={{ maxWidth: 720 }}>
        <Async state={list} loading={<LoadingRows rows={3} />}>
          {(all) =>
            !all.length ? (
              <EmptyState>Your leave requests will appear here once you apply.</EmptyState>
            ) : (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {upcoming.length > 0 && (
                  <Box>
                    <Typography variant="h3" component="h2" sx={{ mb: 3 }}>
                      Upcoming and waiting
                    </Typography>
                    {rows(upcoming)}
                  </Box>
                )}
                {past.length > 0 && (
                  <Box>
                    <Typography variant="h3" component="h2" sx={{ mb: 3 }}>
                      Past
                    </Typography>
                    {rows(past)}
                  </Box>
                )}
              </Box>
            )
          }
        </Async>
      </Box>
      <ApplySheet
        open={applying}
        onClose={() => setApplying(false)}
        onDone={() => {
          setApplying(false);
          list.reload();
        }}
      />
      <LeaveSheet
        leave={open}
        onClose={() => setOpen(null)}
        onDone={() => {
          setOpen(null);
          list.reload();
        }}
      />
    </>
  );
}
