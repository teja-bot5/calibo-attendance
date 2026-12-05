// Leaves · trainer and admin. "Which leave requests are waiting for a decision?"
// Waiting first; a row opens a sheet with the request, its history and the decision.
// Who may decide comes from server config LEAVE_APPROVERS; the screen only reflects it.
// Admin can also revoke an approved leave (that unlocks its On leave days).
import { useEffect, useState } from "react";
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
import { BatchSelect, FilterBar, Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { whenIst } from "../../lib/dates";
import { LEAVE_STATUS, leaveWhen } from "../../lib/labels";

const ACTION_WORD = { SUBMITTED: "Applied", APPROVED: "Approved", REJECTED: "Rejected", CANCELLED: "Cancelled", REVOKED: "Revoked" };

function LeaveHistory({ id }) {
  const state = useApi(`/api/leaves/${id}/history`);
  if (!state.data) return null;
  return (
    <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: 3 }}>
      {state.data.map((h, i) => (
        <Box component="li" key={i}>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
            {ACTION_WORD[h.action]}
            {h.actor_name ? ` by ${h.actor_name}` : ""} · {whenIst(h.at)}
          </Typography>
          {h.remarks && (
            <Typography variant="body2" color="text.secondary">
              “{h.remarks}”
            </Typography>
          )}
        </Box>
      ))}
    </Box>
  );
}

function Detail({ label, children }) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body1" sx={{ mt: 0.5, textWrap: "pretty" }}>
        {children}
      </Typography>
    </Box>
  );
}

function DecisionSheet({ leave, onClose, onDone, canDecide, isAdmin }) {
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState(null);
  const { busy, run } = useAction();
  const open = Boolean(leave);
  useEffect(() => {
    setRemarks("");
    setError(null);
  }, [leave?.id]);
  if (!leave) return <Sheet open={false} onClose={onClose} title="" />;

  const pending = leave.status === "PENDING";
  const revocable = isAdmin && leave.status === "APPROVED";

  const decide = async (approve) => {
    const res = await run(
      () => api(`/api/leaves/${leave.id}/decision`, { method: "POST", body: { approve, remarks: remarks.trim() || null } }),
      approve ? "Leave approved" : "Leave rejected",
    );
    if (res.ok) onDone();
  };
  const revoke = async () => {
    if (remarks.trim().length < 3) return setError("Say why you're revoking it. It goes into the audit log.");
    const res = await run(() => api(`/api/leaves/${leave.id}/revoke`, { method: "POST", body: { remarks: remarks.trim() } }), "Leave revoked");
    if (res.ok) onDone();
  };

  const actions =
    pending && canDecide ? (
      <>
        <Button variant="contained" disabled={busy} onClick={() => decide(true)}>
          Approve
        </Button>
        <Button variant="outlined" disabled={busy} onClick={() => decide(false)} sx={{ minHeight: 48 }}>
          Reject
        </Button>
      </>
    ) : revocable ? (
      <Button variant="outlined" disabled={busy} onClick={revoke} sx={{ minHeight: 48, color: "status.absent.ink" }}>
        Revoke leave
      </Button>
    ) : null;

  return (
    <Sheet open={open} onClose={onClose} title={leave.learner_name} subline={leave.batch_name} actions={actions}>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <Tag tone={LEAVE_TONE[leave.status]} label={LEAVE_STATUS[leave.status]} />
        </Box>
        <Detail label="When">{leaveWhen(leave)}</Detail>
        <Detail label="Reason">{leave.reason}</Detail>
        {leave.document_url && (
          <Detail label="Document">
            <a href={leave.document_url} target="_blank" rel="noreferrer">
              Open the attached document
            </a>
          </Detail>
        )}
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            History
          </Typography>
          <LeaveHistory id={leave.id} />
        </Box>
        {((pending && canDecide) || revocable) && (
          <TextField
            label={revocable ? "Why revoke it" : "Note to the learner (optional)"}
            value={remarks}
            onChange={(e) => {
              setRemarks(e.target.value);
              setError(null);
            }}
            multiline
            minRows={2}
            fullWidth
            error={Boolean(error)}
            helperText={error || (revocable ? "The On leave days go back to unmarked for the trainer to mark." : undefined)}
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
        )}
        {pending && !canDecide && (
          <Typography variant="body2" color="text.secondary">
            In this academy the admin decides leave. You'll see the decision here.
          </Typography>
        )}
      </Box>
    </Sheet>
  );
}

export default function LeavesDesk({ role }) {
  const isAdmin = role === "admin";
  const [params, setParams] = useSearchParams();
  const view = params.get("view") || "waiting";
  const batch = params.get("batch") || "";
  const [open, setOpen] = useState(null);
  const batches = useApi(isAdmin ? "/api/batches" : "/api/attendance/my-batches");
  const trainerDash = useApi(isAdmin ? null : "/api/dashboard/trainer");
  const canDecide = isAdmin || Boolean(trainerDash.data?.can_decide_leave);
  const list = useApi("/api/leaves", { status: view === "waiting" ? "PENDING" : undefined, batch_id: batch || undefined });

  useEffect(() => {
    document.title = "Leaves · Calibo Attendance";
  }, []);

  const set = (k, v) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (v) n.set(k, v);
      else n.delete(k);
      return n;
    }, { replace: true });

  const rows = (list.data || []).filter((l) => (view === "waiting" ? l.status === "PENDING" : l.status !== "PENDING"));

  return (
    <>
      <PageHeader
        title="Leaves"
        subline={
          canDecide
            ? isAdmin
              ? "Leave requests from every batch."
              : "Leave requests from your batches. Approved leave locks those days as On leave."
            : "Leave requests from your batches. The admin decides them."
        }
      />
      <FilterBar>
        <Segmented
          label="Show"
          value={view}
          onChange={(v) => set("view", v === "waiting" ? "" : v)}
          options={[
            { value: "waiting", label: "Waiting" },
            { value: "decided", label: "Decided" },
          ]}
        />
        {(batches.data?.length || 0) > 1 && (
          <BatchSelect batches={batches.data} value={batch} onChange={(v) => set("batch", v)} allLabel="All batches" sx={{ flex: { xs: "1 1 100%", sm: "0 1 280px" } }} />
        )}
      </FilterBar>
      <Box sx={{ maxWidth: 840 }}>
        <Async state={list} loading={<LoadingRows rows={4} height={72} />}>
          {() =>
            rows.length ? (
              <ListCard>
                {rows.map((l) => (
                  <Row
                    key={l.id}
                    onClick={() => setOpen(l)}
                    chevron
                    primary={l.learner_name}
                    secondary={
                      <>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                          {leaveWhen(l)}
                          {isAdmin || (batches.data?.length || 0) > 1 ? ` · ${l.batch_name}` : ""}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: "60ch" }}>
                          {l.reason}
                        </Typography>
                      </>
                    }
                    end={view === "decided" ? <Tag tone={LEAVE_TONE[l.status]} label={LEAVE_STATUS[l.status]} /> : null}
                  />
                ))}
              </ListCard>
            ) : (
              <EmptyState>
                {view === "waiting"
                  ? "No leave requests are waiting. New ones appear here as learners apply."
                  : "Decided, cancelled and revoked leave will appear here."}
              </EmptyState>
            )
          }
        </Async>
      </Box>
      <DecisionSheet
        leave={open}
        onClose={() => setOpen(null)}
        canDecide={canDecide}
        isAdmin={isAdmin}
        onDone={() => {
          setOpen(null);
          list.reload();
        }}
      />
    </>
  );
}
