// Admin · Leaves & requests (V5ALeaves). Three tabs (?tab=leave|corrections|passwords):
//   Leave requests (n)       learners' leave; Status pill (?view=), batch pill, approve in one tap,
//                            reject / revoke through the shared leave sheet.
//   Correction requests (n)  trainers asking to change a closed class day.
//   Password requests (n)    people who can't reach their email; resolving shows a temporary password once.
// Each tab has one line saying what it holds. (n) counts what is waiting.
// Who may decide leave is the server's LEAVE_APPROVERS setting; the API answers 403 when the admin can't.
import { useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import { SegTabs } from "../../ui/Controls";
import { DropdownPill, Initials, Pill, StatusText, Tag, Truncate } from "../../ui/bits";
import { EmptyState, ErrorState, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { whenIst } from "../../lib/dates";
import LeaveRequest, { LEAVE_WORD, leaveDates, leaveLength, useDecide } from "../shared/LeaveRequest";
import RequestSheet, { REQ_KIND, REQ_STATUS, reqSub, reqTitle } from "./_parts/RequestSheet";
import TempPassword from "./_parts/TempPassword";

const VIEWS = { waiting: "PENDING", approved: "APPROVED", rejected: "REJECTED", revoked: "REVOKED", cancelled: "CANCELLED" };
const WORD = { ...LEAVE_WORD, REJECTED: { ...LEAVE_WORD.REJECTED, word: "Rejected" } };
const TABS = {
  leave: { label: "Leave requests", short: "Leave", line: "Approve to mark those days On leave." },
  corrections: { label: "Correction requests", short: "Corrections", line: "Trainers asking to change a closed class day.", type: "OLD_DAY_MARK" },
  passwords: { label: "Password requests", short: "Passwords", line: "People who can't reach their email to reset.", type: "PASSWORD_RESET" },
};

function LeaveCard({ l, busy, onApprove, onReject, onOpen }) {
  return (
    <Box component="li" sx={(t) => ({ listStyle: "none", border: `1px solid ${t.colors.line}`, borderRadius: `${t.radii.card}px`, p: 4, minWidth: 0 })}>
      <Box component="button" type="button" onClick={onOpen} aria-label={`Open ${l.learner_name}'s leave`} sx={(t) => ({ all: "unset", display: "block", width: "100%", cursor: "pointer", borderRadius: 2, "&:focus-visible": { outline: `2px solid ${t.colors.ink}` } })}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 3 }}>
          <Initials name={l.learner_name} size={40} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 600, fontSize: 15, overflowWrap: "anywhere" }}>{l.learner_name}</Typography>
            <Typography variant="caption" component="p">
              {leaveDates(l)}
            </Typography>
          </Box>
          <Tag tone="butter">{leaveLength(l)}</Tag>
        </Box>
        <Typography sx={{ fontSize: 13, color: "muted2", mt: 2.5, overflowWrap: "anywhere" }}>{l.reason}</Typography>
        <Typography variant="caption" component="p" sx={{ mt: 0.5, overflowWrap: "anywhere" }}>
          {l.batch_name}
        </Typography>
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
        <Box sx={{ mt: 2.5, display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 44 }}>
          <StatusText tone={WORD[l.status].tone}>{WORD[l.status].word}</StatusText>
          {l.status === "APPROVED" && (
            <Pill height={36} onClick={onOpen}>
              Revoke
            </Pill>
          )}
        </Box>
      )}
    </Box>
  );
}

function LeaveList({ rows, view, q, busy, decide, openRow }) {
  const mode = useMode();
  if (!rows.length)
    return (
      <EmptyState title={view === "waiting" ? "Nothing waiting" : "Nothing here"}>
        {q ? `No leave matches “${q}”.` : view === "waiting" ? "New leave requests show here." : `${WORD[VIEWS[view]].word} leave shows here.`}
      </EmptyState>
    );
  if (mode === "phone")
    return (
      <Box component="ul" sx={{ m: 0, p: 0, display: "grid", gap: 2.5 }}>
        {rows.map((l) => (
          <LeaveCard key={l.id} l={l} busy={busy} onApprove={() => decide(l, true)} onReject={() => openRow(l, true)} onOpen={() => openRow(l)} />
        ))}
      </Box>
    );
  return (
    <DataTable
      label="Leave requests"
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
}

function RequestList({ rows, tab, waitingOnly, q, onOpen }) {
  const phone = useMode() === "phone";
  if (!rows.length)
    return (
      <EmptyState title={waitingOnly ? "Nothing waiting" : "No requests yet"}>
        {q ? `No request matches “${q}”.` : tab === "passwords" ? "Password requests show here." : "Correction requests show here."}
      </EmptyState>
    );
  const kind = REQ_KIND[TABS[tab].type];
  return (
    <DataTable
      label={TABS[tab].label}
      rows={rows}
      rowKey={(r) => r.id}
      onRowClick={(r) => onOpen(r.id)}
      lead={(r) => ({ title: reqTitle(r), sub: phone ? whenIst(r.created_at) : reqSub(r) || whenIst(r.created_at) })}
      phoneExtra={(r) =>
        reqSub(r) ? (
          <Typography sx={{ fontSize: 13, color: "muted2", pt: 1, overflowWrap: "anywhere" }}>{reqSub(r)}</Typography>
        ) : null
      }
      leadLabel={tab === "passwords" ? "Person" : "Class day"}
      leadWidth="2fr"
      trail="act"
      columns={[
        { key: "when", label: "Asked", width: "0.8fr", hide: "hybrid", render: (r) => <Box component="span" sx={{ fontSize: 13, color: "muted", whiteSpace: "nowrap" }}>{whenIst(r.created_at)}</Box> },
        { key: "status", label: "Status", width: "0.6fr", render: (r) => <StatusText tone={REQ_STATUS[r.status].tone}>{REQ_STATUS[r.status].word}</StatusText> },
        {
          key: "act",
          label: "",
          width: "0.6fr",
          align: "right",
          render: (r) =>
            r.status === "PENDING" ? (
              <Box onClick={(e) => e.stopPropagation()}>
                <Pill dark height={32} onClick={() => onOpen(r.id)} aria-label={`${kind.act}: ${reqTitle(r)}`}>
                  {kind.act}
                </Pill>
              </Box>
            ) : (
              <StatusText tone={REQ_STATUS[r.status].tone}>{REQ_STATUS[r.status].word}</StatusText>
            ),
        },
      ]}
    />
  );
}

export default function AdminLeaves() {
  const mode = useMode();
  const phone = mode === "phone";
  const [params, setParams] = useSearchParams();
  const tab = TABS[params.get("tab")] ? params.get("tab") : "leave";
  const view = VIEWS[params.get("view")] ? params.get("view") : "waiting";
  const reqView = params.get("view") === "all" ? "all" : "waiting";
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
  const reqs = useApi("/api/requests");
  const { busy, decide } = useDecide(() => list.reload());

  const set = (patch) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
        return n;
      },
      { replace: true },
    );

  const all = useMemo(() => list.data || [], [list.data]);
  const allReqs = useMemo(() => reqs.data || [], [reqs.data]);
  const needle = q.trim().toLowerCase();
  const count = {
    leave: list.data ? all.filter((l) => l.status === "PENDING").length : null,
    corrections: reqs.data ? allReqs.filter((r) => r.type === "OLD_DAY_MARK" && r.status === "PENDING").length : null,
    passwords: reqs.data ? allReqs.filter((r) => r.type === "PASSWORD_RESET" && r.status === "PENDING").length : null,
  };
  const leaveRows = useMemo(
    () =>
      all
        .filter((l) => l.status === VIEWS[view])
        .filter((l) => !needle || l.learner_name?.toLowerCase().includes(needle) || l.reason.toLowerCase().includes(needle))
        .sort((a, b) => (view === "waiting" ? a.from_date.localeCompare(b.from_date) : b.from_date.localeCompare(a.from_date))),
    [all, view, needle],
  );
  const reqRows = useMemo(
    () =>
      tab === "leave"
        ? []
        : allReqs
            .filter((r) => r.type === TABS[tab].type && (reqView === "all" || r.status === "PENDING"))
            .filter((r) => !needle || `${reqTitle(r)} ${reqSub(r)}`.toLowerCase().includes(needle)),
    [allReqs, tab, reqView, needle],
  );
  const openLeave = all.find((l) => l.id === open) || null;
  const openReq = allReqs.find((r) => r.id === reqOpen) || null;
  const openRow = (l, reject = false) => {
    setDeclining(reject);
    setOpen(l.id);
  };

  const pills =
    tab === "leave" ? (
      <>
        <DropdownPill
          label="Status"
          value={view}
          onChange={(v) => set({ view: v === "waiting" ? "" : v })}
          stretch={phone}
          options={[
            { value: "waiting", label: "Waiting" },
            { value: "approved", label: "Approved" },
            { value: "rejected", label: "Rejected" },
            { value: "revoked", label: "Revoked" },
            { value: "cancelled", label: "Cancelled" },
          ]}
        />
        <DropdownPill
          label="Batch"
          value={batch}
          onChange={(v) => set({ batch: v })}
          stretch={phone}
          options={[{ value: "", label: "All batches" }, ...(batches.data || []).map((b) => ({ value: String(b.id), label: b.name }))]}
        />
      </>
    ) : (
      <DropdownPill
        label="Show"
        value={reqView}
        onChange={(v) => set({ view: v === "waiting" ? "" : v })}
        stretch={phone}
        options={[
          { value: "waiting", label: "Waiting" },
          { value: "all", label: "All" },
        ]}
      />
    );

  let body;
  if (tab === "leave") {
    if (list.error) body = <ErrorState error={list.error} onRetry={list.reload} />;
    else if (!list.data) body = <TableSkeleton rows={4} />;
    else body = <LeaveList rows={leaveRows} view={view} q={q} busy={busy} decide={decide} openRow={openRow} />;
  } else if (reqs.error) body = <ErrorState error={reqs.error} onRetry={reqs.reload} />;
  else if (!reqs.data) body = <TableSkeleton rows={3} />;
  else body = <RequestList rows={reqRows} tab={tab} waitingOnly={reqView === "waiting"} q={q} onOpen={setReqOpen} />;

  return (
    <>
      <PageHeader
        title={phone ? "Leaves" : "Leaves & requests"}
        pills={pills}
        search={{ value: q, onChange: setQ, placeholder: tab === "leave" ? "Learner or reason" : "Name, batch or note", label: "Search" }}
      />
      <SegTabs
        label="Show"
        chips
        value={tab}
        onChange={(v) => set({ tab: v === "leave" ? "" : v, view: "", batch: "" })}
        options={Object.entries(TABS).map(([value, t]) => ({ value, label: `${phone ? t.short : t.label}${count[value] == null ? "" : ` (${count[value]})`}` }))}
        sx={{ gap: { xs: 1.5, sm: 2 } }}
      />
      <Typography variant="caption" component="p" sx={{ mt: 2.5, mb: 4, color: "muted2" }}>
        {TABS[tab].line}
      </Typography>
      {body}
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
