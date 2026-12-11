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
import DataTable, { CellStack } from "../../components/DataTable";
import { BatchLabel } from "../../components/Chips";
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
        <Button variant="outlined" disabled={busy} onClick={() => decide(false)}>
          Reject
        </Button>
      </>
    ) : revocable ? (
      <Button variant="outlined" disabled={busy} onClick={revoke} sx={{ color: "status.absent.ink" }}>
        Revoke leave
      </Button>
    ) : null;

  return (
    <Sheet open={open} onClose={onClose} title={leave.learner_name} subline={<BatchLabel batchId={leave.batch_id} name={leave.batch_name} />} actions={actions}>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {!pending && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
            <Tag tone={LEAVE_TONE[leave.status]} label={LEAVE_STATUS[leave.status]} />
          </Box>
        )}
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
            What happened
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
            The admin decides leave here. You'll see their decision on this request.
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
  const open_ = rows.find((l) => l.id === open) || null;
  const many = isAdmin || (batches.data?.length || 0) > 1;
  const n = rows.length;
  const title =
    !list.data || view !== "waiting"
      ? "Leaves"
      : n
        ? canDecide
          ? `${n} ${n === 1 ? "leave needs" : "leaves need"} you.`
          : `${n} ${n === 1 ? "leave is" : "leaves are"} waiting.`
        : "No leave waiting.";

  return (
    <>
      <PageHeader
        title={title}
        subline={
          canDecide
            ? "Approving a leave marks those days On leave, so they don't count against attendance"
            : "The admin decides leave. You'll see each decision here"
        }
      />
      <FilterBar
        sheet={
          (batches.data?.length || 0) > 1 ? (
            <BatchSelect batches={batches.data} value={batch} onChange={(v) => set("batch", v)} allLabel="All batches" sx={{ minWidth: 240 }} />
          ) : undefined
        }
        sheetCount={batch ? 1 : 0}
      >
        <Segmented
          label="Show"
          value={view}
          onChange={(v) => set("view", v === "waiting" ? "" : v)}
          options={[
            { value: "waiting", label: "Waiting" },
            { value: "decided", label: "Decided" },
          ]}
        />
      </FilterBar>
      <Async state={list} loading={<LoadingRows rows={4} height={64} label="Loading leave requests" />}>
        {() =>
          rows.length ? (
            <DataTable
              label="Leave requests"
              rows={rows}
              rowKey={(l) => l.id}
              onRowClick={(l) => setOpen(l.id)}
              columns={[
                {
                  key: "who",
                  label: "Learner",
                  render: (l) => <CellStack primary={l.learner_name} secondary={many ? <BatchLabel batchId={l.batch_id} name={l.batch_name} /> : undefined} />,
                },
                { key: "when", label: "When", render: (l) => leaveWhen(l) },
                {
                  key: "reason",
                  label: "Reason",
                  render: (l) => (
                    <Box component="span" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", maxWidth: "40ch" }}>
                      {l.reason}
                    </Box>
                  ),
                },
                { key: "asked", label: "Applied", nowrap: true, render: (l) => whenIst(l.submitted_at) },
                ...(view === "decided" ? [{ key: "status", label: "Decision", render: (l) => <Tag tone={LEAVE_TONE[l.status]} label={LEAVE_STATUS[l.status]} /> }] : []),
              ]}
              card={(l) => ({
                primary: l.learner_name,
                secondary: (
                  <>
                    <Typography variant="body2" color="text.secondary" component="div" sx={{ mt: 0.5, display: "flex", flexWrap: "wrap", columnGap: 2 }}>
                      <span>{leaveWhen(l)}</span>
                      {many && <BatchLabel batchId={l.batch_id} name={l.batch_name} />}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {l.reason}
                    </Typography>
                  </>
                ),
                end: view === "decided" ? <Tag tone={LEAVE_TONE[l.status]} label={LEAVE_STATUS[l.status]} /> : undefined,
              })}
            />
          ) : view === "waiting" ? (
            <EmptyState action={{ label: "See decided leave", onClick: () => set("view", "decided") }}>
              Leave requests appear here as learners apply, with the days and their reason.
            </EmptyState>
          ) : (
            <EmptyState>Approved, rejected, cancelled and revoked leave will appear here.</EmptyState>
          )
        }
      </Async>
      <DecisionSheet
        leave={open_}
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
