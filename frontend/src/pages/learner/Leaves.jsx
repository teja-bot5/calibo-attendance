// Learner · Leave (V5LLeave*). "What happened to my leave requests?" plus one action: apply.
// Summary cards for this term (approved / waiting / rejected), the leave days taken (from the
// attendance summary), the full-width requests table (open one to read it or cancel while waiting) and
// "Apply for leave" in the header. ?apply=1 opens the apply sheet; /learner/leaves/{id} opens that request.
// Dates show as short ranges ("2–3 Dec"). Undo on the "sent" toast cancels the request and takes it
// off this page for the rest of the session (the server keeps it as Cancelled).
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { Check, Clock3, Plus, RotateCcw, X } from "lucide-react";
import PageHeader, { shortName } from "../../ui/PageHeader";
import { PastelCard, PastelRow } from "../../ui/Cards";
import DataTable from "../../ui/DataTable";
import Sheet from "../../ui/Sheet";
import { DropdownPill, Icon, SectionHead, StatusText } from "../../ui/bits";
import { CardsSkeleton, EmptyState, EmptyLine, ErrorState, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction, useToast } from "../../lib/toast";
import { dayIst, addDays, monthLabel, nice, parseIso, shiftMonth } from "../../lib/dates";
import ApplyLeave from "./ApplyLeave";
import Tooltip from "@mui/material/Tooltip";
import { approversPhrase, dayRange } from "./shared";
import { LEAVE_NOTE } from "../../theme";

const WORD = {
  PENDING: { word: "Waiting", tone: "late", icon: Clock3 },
  APPROVED: { word: "Approved", tone: "here", icon: Check },
  REJECTED: { word: "Rejected", tone: "away", icon: X },
  CANCELLED: { word: "Cancelled", tone: "away", icon: X },
  REVOKED: { word: "Revoked", tone: "warn", icon: RotateCcw },
};
const short = (d) => nice(d, { weekday: "short", day: "numeric", month: "short" });
const days = (l) => Math.round((parseIso(l.to_date) - parseIso(l.from_date)) / 86400000) + 1;
const length = (l) => {
  if (l.leave_type === "HALF_DAY") return "½ day";
  const n = l.class_day_count ?? days(l);
  return `${n} ${l.class_day_count != null ? "class day" : "day"}${n === 1 ? "" : "s"}`;
};
const when = (l) => (l.from_date === l.to_date ? short(l.from_date) : `${short(l.from_date)} – ${short(l.to_date)}`);
/** The request with the latest start date. */
const latest = (ls) => ls.reduce((a, b) => (b.from_date > a.from_date ? b : a));
const halfWord = (l) => (l.half === "FIRST_HALF" ? "first half" : l.half === "SECOND_HALF" ? "second half" : "½ day");

/** Leave days taken: class days on approved leave so far, from the attendance summary, by month. */
function DaysTaken({ lid, batch, today, total }) {
  const [bars, setBars] = useState(null);
  useEffect(() => {
    if (!lid || !batch) return undefined;
    let live = true;
    const thisYm = today.slice(0, 7);
    const months = [-2, -1, 0].map((n) => shiftMonth(thisYm, n)).filter((ym) => ym >= batch.start_date.slice(0, 7));
    Promise.all(
      months.map((ym) => {
        const start = `${ym}-01` < batch.start_date ? batch.start_date : `${ym}-01`;
        const last = addDays(`${shiftMonth(ym, 1)}-01`, -1);
        return api(`/api/attendance/summary/${lid}`, { params: { batch_id: batch.id, start, end: last < today ? last : today } })
          .then((s) => ({ ym, n: s.on_leave }))
          .catch(() => ({ ym, n: 0 }));
      }),
    ).then((b) => live && setBars(b));
    return () => {
      live = false;
    };
  }, [lid, batch, today]);
  const max = Math.max(1, ...(bars || []).map((b) => b.n));
  const since = monthLabel(batch.start_date.slice(0, 7)).split(" ")[0].slice(0, 3);
  return (
    <Box sx={(t) => ({ bgcolor: "blue", borderRadius: { xs: `${t.radii.cardPhone}px`, lg: `${t.radii.card}px` }, p: { xs: "18px", lg: "22px 24px" }, height: "100%", display: "flex", flexDirection: "column", minHeight: { xs: 150, lg: 0 } })}>
      <Typography sx={{ fontSize: 13, color: "muted2" }}>Leave days taken</Typography>
      <Typography variant="h4" component="p" sx={{ mt: 0.5 }}>
        {total} {total === 1 ? "day" : "days"}
      </Typography>
      <Typography sx={{ fontSize: 13, color: "muted2", mt: 0.5 }}>
        class days on approved leave since {since}
      </Typography>
      {bars && bars.length > 0 && (
        <Box role="list" aria-label="Leave days by month" sx={{ mt: "auto", pt: 3, display: "grid", gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))`, gap: 2, alignItems: "end" }}>
          {bars.map((b, i) => (
            <Box key={b.ym} role="listitem" aria-label={`${monthLabel(b.ym)}: ${b.n} ${b.n === 1 ? "day" : "days"}`} sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1.5, justifyContent: "flex-end" }}>
              <Box sx={{ width: "100%", height: b.n ? `${Math.max(10, (b.n / max) * 32)}px` : "4px", borderRadius: b.n ? "8px" : "2px", bgcolor: i === bars.length - 1 ? "chartLine" : "chartFill" }} />
              <Typography component="span" sx={{ fontSize: 11, color: "muted2" }}>
                {parseIso(`${b.ym}-01`).toLocaleDateString("en-IN", { month: "short" })}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </Box>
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
  const w = WORD[leave.status];
  const rows = [
    ["Dates", leave.from_date === leave.to_date ? nice(leave.from_date, { weekday: "long", day: "numeric", month: "long" }) : `${short(leave.from_date)} – ${short(leave.to_date)}`],
    ["Length", leave.leave_type === "HALF_DAY" ? `Half day · ${halfWord(leave)}` : length(leave)],
    ["Status", <StatusText key="s" tone={w.tone}>{w.word}</StatusText>],
    leave.decided_by_name && [leave.status === "REVOKED" ? "Revoked by" : "Decided by", leave.decided_by_name],
    ["Applied", short(dayIst(leave.submitted_at))],
    leave.document_url && ["Document", <Box key="d" component="a" href={leave.document_url} target="_blank" rel="noreferrer" sx={{ color: "ink", fontWeight: 600 }}>Open link</Box>],
  ].filter(Boolean);
  return (
    <Sheet
      open
      onClose={onClose}
      title={`${when(leave)} · ${length(leave)}`}
      sub={leave.batch_name}
      actions={
        leave.status === "PENDING" ? (
          <Button variant="outlined" onClick={cancel} disabled={busy}>
            Cancel this request
          </Button>
        ) : null
      }
    >
      <Box component="dl" sx={(t) => ({ m: 0, borderTop: `1px solid ${t.colors.line2}` })}>
        {rows.map(([k, v]) => (
          <Box key={k} sx={(t) => ({ display: "flex", justifyContent: "space-between", gap: 3, py: 3, borderBottom: `1px solid ${t.colors.line2}` })}>
            <Typography component="dt" sx={{ fontSize: 14, color: "muted2" }}>
              {k}
            </Typography>
            <Typography component="dd" sx={{ m: 0, fontSize: 14, fontWeight: 600, textAlign: "right" }}>
              {v}
            </Typography>
          </Box>
        ))}
      </Box>
      <Typography sx={{ fontSize: 13, color: "muted2", mt: 5 }}>Your reason</Typography>
      <Typography sx={{ mt: 1, overflowWrap: "anywhere" }}>{leave.reason}</Typography>
      {note && (
        <>
          <Typography sx={{ fontSize: 13, color: "muted2", mt: 4 }}>Their note</Typography>
          <Typography sx={{ mt: 1, overflowWrap: "anywhere" }}>“{note}”</Typography>
        </>
      )}
    </Sheet>
  );
}

export default function LearnerLeaves() {
  const mode = useMode();
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const openId = Number(useParams()["*"]) || null;
  const applying = params.get("apply") === "1";
  const list = useApi("/api/leaves");
  const dash = useApi("/api/dashboard/learner");
  const [scope, setScope] = useState("term");
  const [only, setOnly] = useState("all");
  // Requests undone from the toast: cancelled on the server, hidden here (component state, so it
  // never leaks into the next person's session after a sign-out).
  const [undone, setUndone] = useState(() => new Set());

  const d = dash.data;
  const batch = d?.batch;
  const today = d?.date;
  const setApplying = (v) => setParams(v ? { apply: "1" } : {}, { replace: !v });
  const open = openId ? (list.data || []).find((l) => l.id === openId) : null;

  const all = (list.data || []).filter((l) => !undone.has(l.id));
  const term = batch ? all.filter((l) => l.to_date >= batch.start_date) : all;
  const by = (st) => term.filter((l) => l.status === st);
  const approved = by("APPROVED");
  const waiting = by("PENDING");
  const declined = by("REJECTED");

  const rows = useMemo(
    () =>
      (scope === "term" && batch ? all.filter((l) => l.to_date >= batch.start_date) : all)
        // cancelled requests (incl. ones undone from the toast) only show when asked for
        .filter((l) => (only === "all" ? l.status !== "CANCELLED" : l.status === only))
        .sort((a, b) => b.from_date.localeCompare(a.from_date)),
    [all, scope, only, batch],
  );

  const { who } = approversPhrase(d?.leave_approvers, batch?.trainers);
  const sentTo = (l) => (l.decided_by_name ? shortName(l.decided_by_name) : who.replace("the academy admin", "Admin").replace(/^./, (c) => c.toUpperCase()));

  const sent = (lv) => {
    setApplying(false);
    list.reload();
    dash.reload();
    toast("Leave request sent", {
      action: {
        label: "Undo",
        onClick: async () => {
          try {
            await api(`/api/leaves/${lv.id}/cancel`, { method: "POST" });
          } catch {
            return; // api() already showed why (e.g. it was decided meanwhile); the request stays
          }
          setUndone((s) => new Set(s).add(lv.id));
          toast("Request cancelled");
          list.reload();
          dash.reload();
        },
      },
    });
  };

  const applyBtn = (
    <Button onClick={() => setApplying(true)} startIcon={<Icon as={Plus} size={18} />} size="large" fullWidth sx={{ mt: 4 }}>
      Apply for leave
    </Button>
  );

  const err = list.error || dash.error;
  const loading = !list.data || !d;

  return (
    <>
      <PageHeader
        title="Leave"
        action={
          mode !== "phone" && batch ? (
            <Button onClick={() => setApplying(true)} startIcon={<Icon as={Plus} size={18} />} sx={{ height: 44, px: 5 }}>
              Apply for leave
            </Button>
          ) : undefined
        }
      />
      {err ? (
        <ErrorState error={err} onRetry={() => { list.reload(); dash.reload(); }} />
      ) : loading ? (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <CardsSkeleton count={3} />
          <TableSkeleton rows={3} />
        </Box>
      ) : !batch && !all.length ? (
        <EmptyState title="No batch yet">You can apply for leave once the academy adds you to a batch.</EmptyState>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: { xs: 6, lg: 8.5 }, containerType: "inline-size" }}>
          <Box component="section" aria-labelledby="term-h">
            <SectionHead title="This term" id="term-h" />
            <Box sx={{ display: "grid", gap: { xs: 3, lg: 3.5 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 900px)": { gridTemplateColumns: "minmax(0, 3fr) minmax(0, 1.65fr)", height: 200 } }}>
              <PastelRow label="Leave this term" height={{ xs: 150, sm: 170 }} sx={{ "@container (min-width: 900px)": { height: "100%" } }}>
                <PastelCard
                  fill="lavender"
                  value={approved.length}
                  word="approved"
                  sub={approved.length ? `${when(latest(approved))}${approved.length > 1 ? ` +${approved.length - 1} more` : ""}` : "None yet"}
                  mark="leave"
                  note="this term"
                />
                <PastelCard
                  fill="butter"
                  value={waiting.length}
                  word="waiting"
                  sub={waiting.length ? dayRange(latest(waiting).from_date, latest(waiting).to_date, latest(waiting).leave_type === "HALF_DAY") : "Nothing waiting"}
                  mark="waiting"
                  note="pending"
                />
                <PastelCard
                  fill="stone"
                  value={declined.length}
                  word="rejected"
                  sub={declined.length ? when(latest(declined)) : "None"}
                  mark="declined"
                  note="this term"
                />
              </PastelRow>
              {batch && <DaysTaken lid={d.learner_id} batch={batch} today={today} total={d.summary?.on_leave ?? 0} />}
            </Box>
            <Typography sx={{ fontSize: 12, color: "muted", mt: 3 }}>{LEAVE_NOTE}</Typography>
          </Box>

          <Box>
            <Box component="section" aria-labelledby="req-h" sx={{ minWidth: 0 }}>
              <SectionHead title="Your requests" id="req-h">
                <DropdownPill label="Period" value={scope} onChange={setScope} options={[{ value: "term", label: "This term" }, { value: "all", label: "All time" }]} />
                <DropdownPill
                  label="Status"
                  value={only}
                  onChange={setOnly}
                  options={[
                    { value: "all", label: "All but cancelled" },
                    { value: "PENDING", label: "Waiting" },
                    { value: "APPROVED", label: "Approved" },
                    { value: "REJECTED", label: "Rejected" },
                    { value: "CANCELLED", label: "Cancelled" },
                    { value: "REVOKED", label: "Revoked" },
                  ]}
                />
              </SectionHead>
              {!all.length ? (
                <EmptyState
                  title="No leave requests yet"
                  action={mode === "phone" ? undefined : { label: "Apply for leave", onClick: () => setApplying(true) }}
                  sx={{ py: { xs: 4, lg: 6 } }}
                >
                  When you apply, your request and its decision show here.
                </EmptyState>
              ) : (
                <DataTable
                  label="Your leave requests"
                  rows={rows}
                  onRowClick={(l) => navigate(`/learner/leaves/${l.id}`)}
                  lead={(l) => ({
                    icon: WORD[l.status].icon,
                    title: mode === "phone" ? `${when(l)} · ${length(l)}` : when(l),
                    sub: mode === "phone" ? l.reason : undefined,
                  })}
                  leadLabel="Dates"
                  leadWidth="1.5fr"
                  trail="status"
                  columns={[
                    { key: "len", label: "How long", width: "0.8fr", render: (l) => (l.leave_type === "HALF_DAY" ? <span title={halfWord(l)}>½ day</span> : length(l)) },
                    {
                      key: "reason",
                      label: "Reason",
                      width: "2.2fr",
                      render: (l) => (
                        <Tooltip title={l.reason} placement="top-start" enterDelay={300}>
                          <Box component="span" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "break-word" }}>
                            {l.reason}
                          </Box>
                        </Tooltip>
                      ),
                    },
                    { key: "to", label: "Sent to", width: "1fr", hide: "hybrid", render: sentTo },
                    { key: "status", label: "Status", width: "1.1fr", render: (l) => <StatusText tone={WORD[l.status].tone}>{WORD[l.status].word}</StatusText> },
                  ]}
                  empty={<EmptyLine>No requests match.</EmptyLine>}
                />
              )}
              {mode === "phone" && batch && applyBtn}
            </Box>
          </Box>
        </Box>
      )}
      {batch && (
        <ApplyLeave
          open={applying}
          onClose={() => setApplying(false)}
          today={today}
          approvers={d.leave_approvers}
          trainers={batch.trainers}
          onSent={sent}
        />
      )}
      <LeaveSheet
        leave={open}
        onClose={() => navigate("/learner/leaves", { replace: true })}
        onDone={() => {
          navigate("/learner/leaves", { replace: true });
          list.reload();
        }}
      />
    </>
  );
}
