// Trainer · Approvals and Admin · Leaves (V5TApprovals*, V5ALeaves). Tabs Waiting · N / Approved /
// Rejected / All, a batch filter, a date range (leave that overlaps it) and a name search.
// ?learner=ID shows one learner's leave history (opened from Learners and Reports). Desktop: a table with Approve / Reject pills.
// Phone and tablet: one card per request with the two buttons. Opening a request shows the details,
// past leave, what happened and a note to the learner. Approving marks those days On leave.
import { useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import { SegTabs } from "../../ui/Controls";
import { DatePill, DropdownPill, Initials, Pill, StatusText, Tag, Truncate } from "../../ui/bits";
import { EmptyState, ErrorState, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { dayIst, nice, todayIso } from "../../lib/dates";
import LeaveRequest, { LEAVE_WORD, leaveDates, leaveLength, useDecide } from "./LeaveRequest";

const VIEWS = { waiting: ["PENDING"], approved: ["APPROVED"], declined: ["REJECTED"], closed: ["CANCELLED", "REVOKED"], all: ["PENDING", "APPROVED", "REJECTED", "CANCELLED", "REVOKED"] };
const sent = (l) => {
  const d = dayIst(l.submitted_at);
  return d === todayIso() ? "sent today" : `sent ${nice(d, { day: "numeric", month: "short" })}`;
};

function RequestCard({ l, canDecide, busy, onApprove, onDecline, onOpen }) {
  return (
    <Box
      component="li"
      sx={(t) => ({ listStyle: "none", border: `1px solid ${t.colors.line}`, borderRadius: `${t.radii.card}px`, p: 4, minWidth: 0 })}
    >
      <Box component="button" type="button" onClick={onOpen} aria-label={`Open ${l.learner_name}'s request`} sx={(t) => ({ all: "unset", display: "block", width: "100%", cursor: "pointer", borderRadius: 2, "&:focus-visible": { outline: `2px solid ${t.colors.ink}` } })}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 3 }}>
          <Initials name={l.learner_name} size={40} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Truncate sx={{ fontWeight: 600, fontSize: 15 }}>{l.learner_name}</Truncate>
            <Truncate variant="caption" component="p">
              {l.batch_name} · {sent(l)}
            </Truncate>
          </Box>
          <Tag tone="butter">{leaveLength(l)}</Tag>
        </Box>
        <Box sx={{ display: "flex", justifyContent: "space-between", gap: 3, mt: 3 }}>
          <Typography sx={{ fontSize: 13, color: "muted2", flex: "none" }}>{leaveDates(l)}</Typography>
          <Typography sx={{ fontSize: 13, fontWeight: 600, textAlign: "right", minWidth: 0, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
            {l.reason}
          </Typography>
        </Box>
      </Box>
      {l.status === "PENDING" && canDecide ? (
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2, mt: 3.5 }}>
          <Button onClick={onApprove} disabled={busy} sx={{ height: 44 }}>
            Approve
          </Button>
          <Button variant="outlined" onClick={onDecline} disabled={busy} sx={{ height: 44 }}>
            Reject
          </Button>
        </Box>
      ) : (
        <Box sx={{ mt: 2.5 }}>
          <StatusText tone={LEAVE_WORD[l.status].tone}>{LEAVE_WORD[l.status].word}</StatusText>
        </Box>
      )}
    </Box>
  );
}

export default function LeavesDesk({ role }) {
  const isAdmin = role === "admin";
  const mode = useMode();
  const [params, setParams] = useSearchParams();
  const learner = params.get("learner") || "";
  const view = VIEWS[params.get("view")] ? params.get("view") : learner ? "all" : "waiting";
  const batch = params.get("batch") || "";
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  // /trainer/leaves/{id} (a notification link) opens that request.
  const routeId = Number(useParams()["*"]) || null;
  const navigate = useNavigate();
  const [picked, setPicked] = useState(null);
  const open = picked ?? routeId;
  const setOpen = (id) => {
    setPicked(id);
    if (id === null && routeId) navigate(`/${isAdmin ? "admin" : "trainer"}/leaves`, { replace: true });
  };
  const [declining, setDeclining] = useState(false);
  const [q, setQ] = useState("");
  const batches = useApi(isAdmin ? "/api/batches" : "/api/attendance/my-batches");
  const trainerDash = useApi(isAdmin ? null : "/api/dashboard/trainer");
  const canDecide = isAdmin || Boolean(trainerDash.data?.can_decide_leave);
  const list = useApi("/api/leaves", { batch_id: batch || undefined, learner_id: learner || undefined, start: from || undefined, end: to || undefined });
  // The Waiting count ignores the learner and date filters; the name comes from their leave or their record.
  const waiting = useApi("/api/leaves", { status: "PENDING", batch_id: batch || undefined });
  const who = useApi(learner && list.data && !list.data.length ? `/api/learners/${learner}` : null);
  const learnerName = learner ? list.data?.[0]?.learner_name || who.data?.full_name : null;
  const { busy, decide } = useDecide(() => {
    list.reload();
    waiting.reload();
  });

  const set = (k, v) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v) n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true },
    );

  const all = list.data || [];
  const waitingN = waiting.data?.length ?? 0;
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all
      .filter((l) => VIEWS[view].includes(l.status))
      .filter((l) => !needle || l.learner_name?.toLowerCase().includes(needle) || l.reason.toLowerCase().includes(needle))
      .sort((a, b) => (view === "waiting" ? a.from_date.localeCompare(b.from_date) : b.from_date.localeCompare(a.from_date)));
  }, [all, view, q]);
  const openLeave = all.find((l) => l.id === open) || null;
  const many = isAdmin || (batches.data?.length || 0) > 1;

  const tabs = (
    <SegTabs
      label="Show"
      chips={mode === "phone"}
      value={view}
      onChange={(v) => set("view", v === (learner ? "all" : "waiting") ? "" : v)}
      options={[
        { value: "waiting", label: `Waiting${waiting.data ? ` · ${waitingN}` : ""}` },
        { value: "approved", label: "Approved" },
        { value: "declined", label: "Rejected" },
        { value: "closed", label: "Cancelled" },
        { value: "all", label: "All" },
      ]}
    />
  );
  const batchPill = many ? (
    <DropdownPill
      label="Batch"
      value={batch}
      onChange={(v) => set("batch", v)}
      options={[{ value: "", label: "All batches" }, ...(batches.data || []).map((b) => ({ value: String(b.id), label: b.name }))]}
    />
  ) : null;

  const short = (d) => nice(d, { day: "numeric", month: "short" });
  const dates = (
    <Box role="group" aria-label="Leave dates" sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
      <DatePill label="From" value={from} max={to || undefined} display={from ? `From ${short(from)}` : "From any date"} onChange={(v) => set("from", v)} />
      <DatePill label="To" value={to} min={from || undefined} display={to ? `To ${short(to)}` : "To any date"} onChange={(v) => set("to", v)} />
      {(from || to) && (
        <Pill
          onClick={() =>
            setParams(
              (p) => {
                const n = new URLSearchParams(p);
                n.delete("from");
                n.delete("to");
                return n;
              },
              { replace: true },
            )
          }
          sx={{ bgcolor: "transparent", border: 0, textDecoration: "underline", textUnderlineOffset: 3 }}
        >
          Clear dates
        </Pill>
      )}
    </Box>
  );

  const openRow = (l, decline = false) => {
    setDeclining(decline);
    setOpen(l.id);
  };

  let body;
  if (list.error) body = <ErrorState error={list.error} onRetry={list.reload} />;
  else if (!list.data) body = <TableSkeleton rows={3} />;
  else if (!rows.length)
    body = (
      <EmptyState title={learner && view === "all" ? "No leave yet" : view === "waiting" ? "Nothing waiting" : "Nothing here yet"}>
        {learner && view === "all"
          ? from || to
            ? "No leave from this learner in these dates."
            : "This learner hasn't applied for leave."
          : from || to
            ? "No leave in these dates. Clear the dates to see more."
            : view === "waiting"
          ? canDecide
            ? "When a learner applies for leave, it shows up here for you to approve."
            : "Leave requests from your batches show here. The academy admin decides them."
          : q
            ? `No request matches “${q}”.`
            : "Decided requests show here."}
      </EmptyState>
    );
  else if (mode === "desk")
    body = (
      <DataTable
        label="Leave requests"
        rows={rows}
        onRowClick={(l) => openRow(l)}
        lead={(l) => ({ name: l.learner_name, title: l.learner_name, sub: `${l.batch_name} · ${sent(l)}` })}
        leadLabel="Learner"
        leadWidth="1.8fr"
        columns={[
          { key: "date", label: "Date", width: "1.1fr", render: (l) => leaveDates(l) },
          { key: "len", label: "Length", width: "0.7fr", render: (l) => leaveLength(l) },
          { key: "reason", label: "Reason", width: "1.6fr", render: (l) => <Truncate title={l.reason} sx={{ fontSize: 14 }}>{l.reason}</Truncate> },
          {
            key: "act",
            label: view === "waiting" ? "" : "Status",
            width: view === "waiting" && canDecide ? "1.3fr" : "0.9fr",
            align: view === "waiting" && canDecide ? "right" : "left",
            render: (l) =>
              l.status === "PENDING" && canDecide ? (
                <Box sx={{ display: "flex", gap: 1.5 }} onClick={(e) => e.stopPropagation()}>
                  <Pill dark height={32} disabled={busy} onClick={() => decide(l, true)}>
                    Approve
                  </Pill>
                  <Pill height={32} disabled={busy} onClick={() => openRow(l, true)}>
                    Reject
                  </Pill>
                </Box>
              ) : (
                <StatusText tone={LEAVE_WORD[l.status].tone}>{LEAVE_WORD[l.status].word}</StatusText>
              ),
          },
        ]}
      />
    );
  else
    body = (
      <Box component="ul" sx={{ m: 0, p: 0, display: "grid", gap: 2.5, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 760px)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } }}>
        {rows.map((l) => (
          <RequestCard key={l.id} l={l} canDecide={canDecide} busy={busy} onApprove={() => decide(l, true)} onDecline={() => openRow(l, true)} onOpen={() => openRow(l)} />
        ))}
      </Box>
    );

  return (
    <>
      <PageHeader title={isAdmin ? "Leaves" : "Approvals"} pills={mode === "phone" ? undefined : batchPill} search={{ value: q, onChange: setQ, placeholder: "Search learner", label: "Search leave requests" }} />
      {learner && (
        <Box sx={(t) => ({ display: "flex", alignItems: "center", gap: 3, flexWrap: "wrap", bgcolor: "stone", borderRadius: `${t.radii.banner}px`, px: 4, py: 2.5, mb: 4 })}>
          <Typography sx={{ fontSize: 14, fontWeight: 700, flex: "1 1 auto" }}>Leave history · {learnerName || "this learner"}</Typography>
          <Pill height={32} onClick={() => set("learner", "")} sx={{ fontSize: 12 }}>
            Show every learner
          </Pill>
        </Box>
      )}
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", mb: 4 }}>
        {tabs}
        {mode === "phone" && batchPill}
        <Box sx={{ ml: { xs: 0, md: "auto" } }}>{dates}</Box>
      </Box>
      {!canDecide && view === "waiting" && rows.length > 0 && (
        <Typography variant="body2" sx={{ mb: 3 }}>
          The academy admin decides leave here. You&apos;ll see each decision.
        </Typography>
      )}
      {body}
      <LeaveRequest
        leave={openLeave}
        onClose={() => setOpen(null)}
        onDone={() => {
          setOpen(null);
          list.reload();
        }}
        canDecide={canDecide}
        isAdmin={isAdmin}
        startDeclining={declining}
      />
    </>
  );
}
