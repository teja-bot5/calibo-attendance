// Admin · Leaves & requests (V5ALeaves). Tabs Waiting · N / Approved / Rejected / Revoked / Cancelled,
// a batch filter and search. The table approves in one tap, rejects or revokes through the leave sheet
// (shared LeaveRequest: note, reason for a revoke). Requests (closed-day corrections, password resets)
// sit in a column on the right on desktop, under the leaves elsewhere.
// Who may decide is the server's LEAVE_APPROVERS setting; the API answers 403 when the admin can't.
import { useMemo, useState } from "react";
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import { SegTabs } from "../../ui/Controls";
import { DropdownPill, Initials, Pill, SectionHead, StatusText, Tag, Truncate } from "../../ui/bits";
import { EmptyLine, EmptyState, ErrorState, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import LeaveRequest, { LEAVE_WORD, leaveDates, leaveLength, useDecide } from "../shared/LeaveRequest";
import RequestSheet, { REQ_KIND, reqSub, reqTitle } from "./_parts/RequestSheet";
import TempPassword from "./_parts/TempPassword";

const VIEWS = { waiting: "PENDING", approved: "APPROVED", rejected: "REJECTED", revoked: "REVOKED", cancelled: "CANCELLED" };
const WORD = { ...LEAVE_WORD, REJECTED: { ...LEAVE_WORD.REJECTED, word: "Rejected" } };

function LeaveCard({ l, busy, onApprove, onReject, onOpen }) {
  return (
    <Box component="li" sx={(t) => ({ listStyle: "none", border: `1px solid ${t.colors.line}`, borderRadius: `${t.radii.card}px`, p: 4, minWidth: 0 })}>
      <Box component="button" type="button" onClick={onOpen} aria-label={`Open ${l.learner_name}'s leave`} sx={(t) => ({ all: "unset", display: "block", width: "100%", cursor: "pointer", borderRadius: 2, "&:focus-visible": { outline: `2px solid ${t.colors.ink}` } })}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 3 }}>
          <Initials name={l.learner_name} size={40} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Truncate sx={{ fontWeight: 600, fontSize: 15 }}>{l.learner_name}</Truncate>
            <Truncate variant="caption" component="p">
              {leaveDates(l)}
            </Truncate>
          </Box>
          <Tag tone="butter">{leaveLength(l)}</Tag>
        </Box>
        <Typography sx={{ fontSize: 13, color: "muted2", mt: 2.5, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{l.reason}</Typography>
        <Truncate variant="caption" component="p" sx={{ mt: 0.5 }}>
          {l.batch_name}
        </Truncate>
      </Box>
      {l.status === "PENDING" ? (
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2, mt: 3.5 }}>
          <Button onClick={onApprove} disabled={busy} sx={{ height: 44 }}>
            Approve
          </Button>
          <Button variant="outlined" onClick={onReject} disabled={busy} sx={{ height: 44 }}>
            Reject
          </Button>
        </Box>
      ) : (
        <Box sx={{ mt: 2.5, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <StatusText tone={WORD[l.status].tone}>{WORD[l.status].word}</StatusText>
          {l.status === "APPROVED" && (
            <Pill height={32} onClick={onOpen}>
              Revoke
            </Pill>
          )}
        </Box>
      )}
    </Box>
  );
}

function RequestCard({ r, onOpen }) {
  const kind = REQ_KIND[r.type] || { word: "Request", tone: "stone", act: "Open" };
  return (
    <Box component="li" sx={(t) => ({ listStyle: "none", border: `1px solid ${t.colors.line}`, borderRadius: `${t.radii.card}px`, p: 4, minWidth: 0 })}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2 }}>
        <Tag tone={kind.tone}>{kind.word}</Tag>
        <Pill dark height={32} onClick={onOpen} aria-label={`${kind.act}: ${reqTitle(r)}`}>
          {kind.act}
        </Pill>
      </Box>
      <Typography sx={{ fontSize: 15, fontWeight: 700, mt: 3, overflowWrap: "anywhere" }}>{reqTitle(r)}</Typography>
      <Typography sx={{ fontSize: 13, color: "muted", mt: 0.5, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{reqSub(r) || " "}</Typography>
    </Box>
  );
}

export default function AdminLeaves() {
  const mode = useMode();
  const [params, setParams] = useSearchParams();
  const view = VIEWS[params.get("view")] ? params.get("view") : "waiting";
  const batch = params.get("batch") || "";
  // /admin/leaves/{id} (a notification link) opens that leave.
  const routeId = Number(useParams()["*"]) || null;
  const navigate = useNavigate();
  const [picked, setPicked] = useState(null);
  const open = picked ?? routeId;
  const setOpen = (id) => {
    setPicked(id);
    if (id === null && routeId) navigate("/admin/leaves", { replace: true });
  };
  const [declining, setDeclining] = useState(false);
  const [q, setQ] = useState("");
  const [reqOpen, setReqOpen] = useState(null);
  const [temp, setTemp] = useState(null);
  const batches = useApi("/api/batches");
  const list = useApi("/api/leaves", { batch_id: batch || undefined });
  const reqs = useApi("/api/requests", { status: "PENDING" });
  const { busy, decide } = useDecide(() => list.reload());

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
  const waitingN = all.filter((l) => l.status === "PENDING").length;
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all
      .filter((l) => l.status === VIEWS[view])
      .filter((l) => !needle || l.learner_name?.toLowerCase().includes(needle) || l.reason.toLowerCase().includes(needle))
      .sort((a, b) => (view === "waiting" ? a.from_date.localeCompare(b.from_date) : b.from_date.localeCompare(a.from_date)));
  }, [all, view, q]);
  const openLeave = all.find((l) => l.id === open) || null;
  const openReq = (reqs.data || []).find((r) => r.id === reqOpen) || null;
  const openRow = (l, reject = false) => {
    setDeclining(reject);
    setOpen(l.id);
  };

  const tabs = (
    <SegTabs
      label="Show"
      chips
      value={view}
      onChange={(v) => set("view", v === "waiting" ? "" : v)}
      options={[
        { value: "waiting", label: `Waiting${list.data ? ` · ${waitingN}` : ""}` },
        { value: "approved", label: "Approved" },
        { value: "rejected", label: "Rejected" },
        { value: "revoked", label: "Revoked" },
        { value: "cancelled", label: "Cancelled" },
      ]}
    />
  );
  const batchPill = (
    <DropdownPill
      label="Batch"
      value={batch}
      onChange={(v) => set("batch", v)}
      options={[{ value: "", label: "All batches" }, ...(batches.data || []).map((b) => ({ value: String(b.id), label: b.name }))]}
      stretch={mode === "phone"}
    />
  );

  let body;
  if (list.error) body = <ErrorState error={list.error} onRetry={list.reload} />;
  else if (!list.data) body = <TableSkeleton rows={4} />;
  else if (!rows.length)
    body = (
      <EmptyState title={view === "waiting" ? "Nothing waiting" : "Nothing here"}>
        {q ? `No leave matches “${q}”.` : view === "waiting" ? "When a learner applies for leave, it shows up here to approve or reject." : `${WORD[VIEWS[view]].word} leave shows here.`}
      </EmptyState>
    );
  else if (mode === "phone")
    body = (
      <Box component="ul" sx={{ m: 0, p: 0, display: "grid", gap: 2.5 }}>
        {rows.map((l) => (
          <LeaveCard key={l.id} l={l} busy={busy} onApprove={() => decide(l, true)} onReject={() => openRow(l, true)} onOpen={() => openRow(l)} />
        ))}
      </Box>
    );
  else
    body = (
      <DataTable
        label="Leave"
        rows={rows}
        rowKey={(l) => l.id}
        onRowClick={(l) => openRow(l)}
        lead={(l) => ({ name: l.learner_name, title: l.learner_name, sub: l.batch_name })}
        leadLabel="Learner"
        leadWidth="1.45fr"
        columns={[
          { key: "date", label: "Dates", width: "1.25fr", render: (l) => <Box component="span" sx={{ whiteSpace: "nowrap" }}>{leaveDates(l)}</Box> },
          { key: "len", label: "Length", width: "0.6fr", render: (l) => leaveLength(l) },
          { key: "reason", label: "Reason", width: "1.3fr", hide: "hybrid", render: (l) => <Truncate title={l.reason} sx={{ fontSize: 14 }}>{l.reason}</Truncate> },
          { key: "status", label: "Status", width: "0.7fr", render: (l) => <StatusText tone={WORD[l.status].tone}>{WORD[l.status].word}</StatusText> },
          {
            key: "act",
            label: "",
            width: view === "waiting" ? "1.25fr" : view === "approved" ? "0.8fr" : "0.1fr",
            align: "right",
            render: (l) =>
              l.status === "PENDING" ? (
                <Box sx={{ display: "flex", gap: 1.5, justifyContent: "flex-end" }} onClick={(e) => e.stopPropagation()}>
                  <Pill dark height={32} disabled={busy} onClick={() => decide(l, true)}>
                    Approve
                  </Pill>
                  <Pill height={32} disabled={busy} onClick={() => openRow(l, true)}>
                    Reject
                  </Pill>
                </Box>
              ) : l.status === "APPROVED" ? (
                <Box onClick={(e) => e.stopPropagation()}>
                  <Pill height={32} onClick={() => openRow(l)}>
                    Revoke
                  </Pill>
                </Box>
              ) : null,
          },
        ]}
      />
    );

  const reqRows = reqs.data || [];
  const requests = (
    <Box component="section" aria-labelledby="req-h" sx={{ minWidth: 0 }}>
      <SectionHead title={`Requests${reqs.data ? ` · ${reqRows.length}` : ""}`} id="req-h">
        <Typography component={RouterLink} to="/admin/requests" sx={{ fontSize: 13, color: "muted", textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: { xs: 44, lg: "auto" }, px: { xs: 1, lg: 0 }, "&:hover": { color: "ink" } }}>
          All requests
        </Typography>
      </SectionHead>
      {reqs.error ? (
        <ErrorState error={reqs.error} onRetry={reqs.reload} />
      ) : !reqs.data ? (
        <TableSkeleton rows={2} />
      ) : !reqRows.length ? (
        <EmptyLine>Trainers asking to change a closed class day, and people who can&apos;t reach their email, show here.</EmptyLine>
      ) : (
        <Box component="ul" sx={{ m: 0, p: 0, display: "grid", gap: 2.5, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 700px) and (max-width: 999px)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } }}>
          {reqRows.map((r) => (
            <RequestCard key={r.id} r={r} onOpen={() => setReqOpen(r.id)} />
          ))}
        </Box>
      )}
    </Box>
  );

  return (
    <>
      <PageHeader title={mode === "phone" ? "Leaves" : "Leaves & requests"} pills={mode === "phone" ? undefined : batchPill} search={{ value: q, onChange: setQ, placeholder: "Learner or reason", label: "Search leave" }} />
      <Box sx={{ display: "grid", gap: 7, alignItems: "start", gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 1000px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(280px, 340px)" } }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 3, mb: 4 }}>
            {mode === "phone" && <Box sx={{ display: "flex" }}>{batchPill}</Box>}
            {tabs}
          </Box>
          {body}
          {list.data && rows.length > 0 && (
            <Typography variant="caption" component="p" sx={{ mt: 3 }}>
              Approving marks those days On leave and locks them. Revoke an approved leave to change them again.
            </Typography>
          )}
        </Box>
        {requests}
      </Box>
      <LeaveRequest
        leave={openLeave}
        onClose={() => setOpen(null)}
        onDone={() => {
          setOpen(null);
          list.reload();
        }}
        canDecide
        isAdmin
        startDeclining={declining}
      />
      <RequestSheet
        req={openReq}
        onClose={() => setReqOpen(null)}
        onDone={(res) => {
          const r = openReq;
          setReqOpen(null);
          if (res?.temp_password) setTemp([{ full_name: r.target_user_name || r.login_tried || "", email: r.target_user_email || "", temp_password: res.temp_password }]);
          reqs.reload();
        }}
      />
      {temp && <TempPassword people={temp} title="Temporary password" onClose={() => setTemp(null)} />}
    </>
  );
}
