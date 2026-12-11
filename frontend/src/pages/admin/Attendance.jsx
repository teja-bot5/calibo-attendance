// Admin · Attendance. "What is the register for this batch, and what changed?"
// Four views: By day (mark/correct with reason), By learner (month totals), By month (mark grid,
// no letter codes), and Audit log.
import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Link from "@mui/material/Link";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Lock } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import StatusChip from "../../components/StatusChip";
import PenTick from "../../components/PenTick";
import { CardLegend, Hole } from "../../components/AttendanceCard";
import DataTable, { CellStack } from "../../components/DataTable";
import { BatchLabel } from "../../components/Chips";
import { Async, LoadingRows } from "../../components/States";
import { ListCard } from "../../components/ListCard";
import { BatchSelect, FilterBar, MonthStepper, Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { monthLabel, nice, thisMonth, todayIso, whenIst } from "../../lib/dates";
import { countsText, pct } from "../../lib/labels";

const STATUS_OPTS = [
  { key: "PRESENT", tone: "present", label: "Present" },
  { key: "LATE", tone: "late", label: "Late" },
  { key: "ABSENT", tone: "absent", label: "Absent" },
];

const MARK_WORD = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent", ON_LEAVE: "On leave" };

// One learner's mark: three labelled segments on a sunken pill track. The chosen one takes its
// status tint (present also shows the pen tick). Words, never letter codes.
function MarkPicker({ learnerName, value, onChange }) {
  return (
    <Box
      role="radiogroup"
      aria-label={`Mark for ${learnerName}`}
      sx={(t) => ({ display: "inline-flex", p: "3px", gap: "2px", borderRadius: `${t.radius.round}px`, bgcolor: t.tokens.sunken, maxWidth: "100%" })}
    >
      {STATUS_OPTS.map((opt) => {
        const active = value === opt.key;
        return (
          <ButtonBase
            key={opt.key}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.key)}
            sx={(t) => {
              const s = t.palette.status[opt.tone];
              return {
                flex: 1,
                minHeight: { xs: 44, lg: 34 },
                px: { xs: 3, lg: 3.5 },
                gap: 1,
                borderRadius: `${t.radius.round}px`,
                ...t.typography.subtitle2,
                whiteSpace: "nowrap",
                bgcolor: active ? s.tint : "transparent",
                color: active ? s.ink : t.tokens.text2,
                boxShadow: active ? `inset 0 0 0 1px ${s.ink}` : "none",
                transition: `background-color ${t.motion.fast}ms ${t.motion.ease}, color ${t.motion.fast}ms ${t.motion.ease}`,
                "@media (hover: hover)": { "&:hover": { color: active ? s.ink : t.tokens.text } },
                "&.Mui-focusVisible": { outlineOffset: 1 },
              };
            }}
          >
            {opt.key === "PRESENT" && active && <PenTick size={14} color="currentColor" />}
            {opt.label}
          </ButtonBase>
        );
      })}
    </Box>
  );
}

function SummaryLine({ label, value }) {
  return (
    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 3 }}>
      <Typography variant="body1" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body1" sx={{ fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
        {value}
      </Typography>
    </Box>
  );
}

function DayRegister({ batch, date, batchObj }) {
  const state = useApi(batch ? "/api/attendance/roster" : null, { batch_id: batch, date });
  const [draft, setDraft] = useState({});
  const [reason, setReason] = useState("");
  const [reasonErr, setReasonErr] = useState(null);
  const { busy, run } = useAction();

  useEffect(() => {
    if (!state.data?.rows) return;
    const next = {};
    for (const r of state.data.rows) {
      if (!r.approved_leave_id && r.status && r.status !== "ON_LEAVE") next[r.learner_id] = r.status;
    }
    setDraft(next);
    setReason("");
    setReasonErr(null);
  }, [state.data]);

  const rows = state.data?.rows || [];
  const editable = rows.filter((r) => !r.approved_leave_id);
  const unmarked = editable.filter((r) => !draft[r.learner_id]);
  const changedExisting = editable.some((r) => r.status && draft[r.learner_id] && draft[r.learner_id] !== r.status);
  const closedBatch = batchObj && batchObj.status !== "ACTIVE";
  const needsReason = changedExisting || closedBatch;
  const count = (k) => editable.filter((r) => draft[r.learner_id] === k).length;

  const markRestPresent = () => {
    setDraft((prev) => {
      const next = { ...prev };
      for (const r of editable) {
        if (!next[r.learner_id]) next[r.learner_id] = "PRESENT";
      }
      return next;
    });
  };

  const save = async () => {
    const entries = editable
      .filter((r) => draft[r.learner_id])
      .map((r) => ({ learner_id: r.learner_id, status: draft[r.learner_id] }));
    if (!entries.length) return setReasonErr("Mark at least one learner before saving.");
    if (needsReason && reason.trim().length < 2) {
      return setReasonErr("Say why you're changing it. The reason goes into the audit log.");
    }
    setReasonErr(null);
    const res = await run(
      () =>
        api("/api/attendance/mark", {
          method: "POST",
          body: { batch_id: Number(batch), date, entries, reason: reason.trim() || null },
        }),
      "Register saved",
    );
    if (res.ok) state.reload();
  };

  return (
    <Async state={state} loading={<LoadingRows rows={8} height={56} label="Loading the register" />}>
      {(roster) => {
        if (roster.is_future || !roster.is_working_day) {
          return (
            <EmptyState>
              {roster.is_future
                ? "This day hasn't happened yet. Its register opens on the day."
                : "This isn't a class day for this batch, so there's no register. Pick another day."}
            </EmptyState>
          );
        }
        if (!roster.rows.length) {
          return (
            <EmptyState action={{ label: "Add learners", component: RouterLink, to: `/admin/learners?batch=${batch}` }}>
              No active learners were in this batch on {nice(date)}. Learners you add to it will appear here.
            </EmptyState>
          );
        }
        return (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 320px" },
              columnGap: 8,
              rowGap: 5,
              alignItems: "start",
            }}
          >
            <ListCard aria-label={`Register for ${nice(date)}`}>
              {roster.rows.map((r) => (
                <Box
                  component="li"
                  key={r.learner_id}
                  sx={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    columnGap: 4,
                    rowGap: 2,
                    px: 4,
                    py: { xs: 3, lg: 2 },
                    minHeight: { xs: 56, lg: 48 },
                  }}
                >
                  <Box sx={{ flex: "1 1 160px", minWidth: 0 }}>
                    <Typography variant="body1" sx={{ fontWeight: 500, overflowWrap: "anywhere" }}>
                      {r.full_name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {[r.learner_code, r.half_day_leave && "Half-day leave", r.pending_leave_id && !r.approved_leave_id && "Leave waiting"]
                        .filter(Boolean)
                        .join(" · ")}
                    </Typography>
                  </Box>
                  {r.approved_leave_id ? (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2, color: "text.secondary" }}>
                      <Lock size={16} strokeWidth={1.5} aria-hidden />
                      <StatusChip status="ON_LEAVE" size="small" />
                      <Link component={RouterLink} to="/admin/leaves?view=decided" variant="body2" color="text.secondary" sx={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>
                        Revoke leave to change
                      </Link>
                    </Box>
                  ) : (
                    <Box sx={{ flex: { xs: "1 1 100%", sm: "0 0 auto" } }}>
                      <MarkPicker
                        learnerName={r.full_name}
                        value={draft[r.learner_id] || ""}
                        onChange={(v) => setDraft((prev) => ({ ...prev, [r.learner_id]: v }))}
                      />
                    </Box>
                  )}
                </Box>
              ))}
            </ListCard>

            <Box
              sx={(t) => ({
                bgcolor: "background.paper",
                border: `1px solid ${t.palette.divider}`,
                borderRadius: `${t.radius.card}px`,
                p: 5,
                display: "flex",
                flexDirection: "column",
                gap: 4,
                [t.breakpoints.up("lg")]: { position: "sticky", top: 24 },
              })}
            >
              <Box>
                <Typography variant="h3" component="h2">
                  {nice(date)}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  {roster.already_submitted ? "Submitted" : "Not submitted yet"} · late after {roster.late_after}
                </Typography>
              </Box>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                <SummaryLine label="Present" value={count("PRESENT")} />
                <SummaryLine label="Late" value={count("LATE")} />
                <SummaryLine label="Absent" value={count("ABSENT")} />
                {rows.length > editable.length && <SummaryLine label="On approved leave" value={rows.length - editable.length} />}
                {unmarked.length > 0 && <SummaryLine label="Not marked" value={unmarked.length} />}
              </Box>
              {unmarked.length > 0 && (
                <Button variant="outlined" onClick={markRestPresent}>
                  Mark the other {unmarked.length} present
                </Button>
              )}
              <TextField
                label={needsReason ? "Why the change" : "Note (optional)"}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setReasonErr(null);
                }}
                multiline
                minRows={2}
                fullWidth
                error={Boolean(reasonErr)}
                helperText={reasonErr || (needsReason ? "Needed when you change a saved mark or a closed batch. It goes into the audit log." : undefined)}
                slotProps={{ htmlInput: { maxLength: 500 } }}
              />
              <Button variant="contained" onClick={save} disabled={busy} fullWidth>
                {busy ? "Saving…" : "Save register"}
              </Button>
            </Box>
          </Box>
        );
      }}
    </Async>
  );
}

function ByLearner({ batch, month }) {
  const state = useApi(batch ? "/api/reports/monthly" : null, { batch_id: batch, month });
  return (
    <Async state={state} loading={<LoadingRows rows={8} height={56} label="Loading the month" />}>
      {(rep) =>
        !rep.learners.length ? (
          <EmptyState>Learners in this batch will appear here with their month's totals.</EmptyState>
        ) : (
          <DataTable
            label={`Attendance by learner, ${monthLabel(month)}`}
            rows={rep.learners}
            rowKey={(l) => l.learner_id}
            columns={[
              { key: "name", label: "Learner", render: (l) => <CellStack primary={l.full_name} secondary={l.learner_code} /> },
              { key: "present", label: "Present", align: "right", render: (l) => l.summary.present },
              { key: "late", label: "Late", align: "right", render: (l) => l.summary.late },
              { key: "absent", label: "Absent", align: "right", render: (l) => l.summary.absent },
              { key: "leave", label: "On leave", align: "right", render: (l) => l.summary.on_leave },
              { key: "pct", label: "Attendance", align: "right", render: (l) => <Box component="span" sx={{ fontWeight: 600 }}>{pct(l.summary.percentage)}</Box> },
            ]}
            card={(l) => ({
              primary: l.full_name,
              secondary: countsText({ ...l.summary, on_leave: l.summary.on_leave }),
              end: (
                <Typography variant="subtitle1" component="span" sx={{ fontVariantNumeric: "tabular-nums" }}>
                  {pct(l.summary.percentage)}
                </Typography>
              ),
            })}
          />
        )
      }
    </Async>
  );
}

const CELL_KIND = {
  Present: "present",
  Late: "late",
  Absent: "absent",
  "On leave": "leave",
  "Not marked yet": "open",
  "Leave pending": "open",
};

function ByMonthGrid({ batch, month, onPickDate }) {
  const state = useApi(batch ? "/api/reports/monthly" : null, { batch_id: batch, month });
  return (
    <Async state={state} loading={<LoadingRows rows={6} />}>
      {(rep) => {
        if (!rep.class_days.length) return <EmptyState>Class days up to today will appear here as a grid, one column per day. This month has none yet.</EmptyState>;
        if (!rep.learners.length) return <EmptyState>Learners in this batch will appear here, one row each.</EmptyState>;
        return (
          <>
          <Box
            sx={(t) => ({
              bgcolor: "background.paper",
              border: `1px solid ${t.palette.divider}`,
              borderRadius: `${t.radius.card}px`,
              overflowX: "auto",
            })}
          >
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ position: "sticky", left: 0, bgcolor: "background.paper", zIndex: 1, minWidth: 150 }}>
                    Learner
                  </TableCell>
                  {rep.class_days.map((d) => (
                    <TableCell key={d} align="center" sx={{ px: 1.5, minWidth: 34 }}>
                      <ButtonBase
                        onClick={() => onPickDate(d)}
                        aria-label={`Open register for ${nice(d)}`}
                        sx={(t) => ({ minWidth: 28, minHeight: 28, borderRadius: `${t.radius.round}px`, fontVariantNumeric: "tabular-nums", ...t.typography.caption, "&:hover": { bgcolor: "action.hover" } })}
                      >
                        {Number(d.slice(8))}
                      </ButtonBase>
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rep.learners.map((l) => (
                  <TableRow key={l.learner_id}>
                    <TableCell sx={{ position: "sticky", left: 0, bgcolor: "background.paper", zIndex: 1, fontWeight: 500, whiteSpace: "nowrap" }}>
                      {l.full_name}
                    </TableCell>
                    {rep.class_days.map((d) => {
                      const label = l.days[d];
                      const kind = CELL_KIND[label];
                      return (
                        <TableCell key={d} align="center" sx={{ px: 1 }}>
                          <ButtonBase
                            onClick={() => onPickDate(d)}
                            aria-label={`${l.full_name}, ${nice(d)}: ${label}`}
                            sx={{ width: 32, height: 32, borderRadius: "50%", display: "inline-grid", placeItems: "center" }}
                          >
                            {kind ? <Hole kind={kind} size={18} /> : <Typography variant="caption" color="text.secondary">–</Typography>}
                          </ButtonBase>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
          <Box sx={{ mt: 4 }}>
            <CardLegend />
          </Box>
          </>
        );
      }}
    </Async>
  );
}

function AuditTab({ batch }) {
  const state = useApi("/api/attendance/audit", { batch_id: batch || undefined });
  const change = (a) =>
    a.old_status ? `${MARK_WORD[a.old_status] || a.old_status} → ${MARK_WORD[a.new_status] || "Cleared"}` : `Marked ${(MARK_WORD[a.new_status] || "").toLowerCase()}`;
  return (
    <Async state={state} loading={<LoadingRows rows={6} height={64} label="Loading the audit log" />}>
      {(rows) =>
        !rows.length ? (
          <EmptyState>Every change to a saved mark will appear here: who changed it, when, and why.</EmptyState>
        ) : (
          <DataTable
            label="Audit log"
            rows={rows}
            rowKey={(a) => a.id}
            columns={[
              { key: "when", label: "When", nowrap: true, render: (a) => whenIst(a.changed_at) },
              { key: "who", label: "Learner and day", render: (a) => <CellStack primary={a.learner_name} secondary={nice(a.date)} /> },
              { key: "batch", label: "Batch", render: (a) => <BatchLabel batchId={a.batch_id} name={a.batch_name} /> },
              { key: "change", label: "Change", nowrap: true, render: change },
              { key: "reason", label: "Reason", render: (a) => (a.reason ? `“${a.reason}”` : <Box component="span" sx={{ color: "text.secondary" }}>–</Box>) },
              { key: "by", label: "By", render: (a) => a.changed_by_name || "System" },
            ]}
            card={(a) => ({
              primary: `${a.learner_name} · ${nice(a.date)}`,
              secondary: (
                <>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {change(a)} · {a.changed_by_name || "System"} · {whenIst(a.changed_at)}
                  </Typography>
                  {a.reason && (
                    <Typography variant="body2" color="text.secondary" sx={{ textWrap: "pretty" }}>
                      “{a.reason}”
                    </Typography>
                  )}
                </>
              ),
            })}
          />
        )
      }
    </Async>
  );
}

export default function AdminAttendance() {
  const [params, setParams] = useSearchParams();
  const batchesState = useApi("/api/batches");
  const batches = useMemo(() => batchesState.data || [], [batchesState.data]);
  const tab = params.get("tab") || "day";
  const batch = params.get("batch") || (batches[0] ? String(batches[0].id) : "");
  const date = params.get("date") || todayIso();
  const month = params.get("month") || thisMonth();

  useEffect(() => {
    document.title = "Attendance · Calibo Attendance";
  }, []);

  const set = (patch) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
        return n;
      },
      { replace: true },
    );

  const batchObj = batches.find((b) => String(b.id) === batch);

  return (
    <>
      <PageHeader title="Attendance" />
      <Async state={batchesState} loading={<LoadingRows rows={4} />}>
        {() =>
          !batches.length ? (
            <EmptyState action={{ label: "Create a batch", component: RouterLink, to: "/admin/batches" }}>
              Each batch's register will appear here, day by day. Start by creating a batch.
            </EmptyState>
          ) : (
            <>
              <FilterBar>
                <Segmented
                  label="Attendance view"
                  value={tab}
                  onChange={(v) => set({ tab: v === "day" ? "" : v })}
                  options={[
                    { value: "day", label: "By day" },
                    { value: "learner", label: "By learner" },
                    { value: "month", label: "By month" },
                    { value: "audit", label: "Audit log" },
                  ]}
                />
                <BatchSelect
                  batches={batches}
                  value={tab === "audit" ? params.get("batch") || "" : batch}
                  onChange={(v) => set({ batch: v })}
                  allLabel={tab === "audit" ? "All batches" : undefined}
                  sx={{ flex: { xs: "1 1 100%", sm: "0 1 280px" } }}
                />
                {tab === "day" && (
                  <TextField
                    label="Class day"
                    type="date"
                    value={date}
                    onChange={(e) => e.target.value && set({ date: e.target.value })}
                    slotProps={{ htmlInput: { max: todayIso() } }}
                    sx={{ flex: { xs: "1 1 100%", sm: "0 1 200px" } }}
                  />
                )}
                {(tab === "learner" || tab === "month") && (
                  <MonthStepper value={month} onChange={(m) => set({ month: m })} />
                )}
              </FilterBar>

              {tab === "day" && <DayRegister batch={batch} date={date} batchObj={batchObj} />}
              {tab === "learner" && <ByLearner batch={batch} month={month} />}
              {tab === "month" && (
                <ByMonthGrid batch={batch} month={month} onPickDate={(d) => set({ tab: "", date: d })} />
              )}
              {tab === "audit" && <AuditTab batch={params.get("batch") || ""} />}
            </>
          )
        }
      </Async>
    </>
  );
}
