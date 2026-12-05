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
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { Lock } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import StatusChip from "../../components/StatusChip";
import PenTick from "../../components/PenTick";
import { Hole } from "../../components/AttendanceCard";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { BatchSelect, FilterBar, MonthStepper, Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { nice, thisMonth, todayIso, whenIst } from "../../lib/dates";
import { pct } from "../../lib/labels";

const STATUS_OPTS = [
  { key: "PRESENT", tone: "present", short: "P", label: "Present" },
  { key: "LATE", tone: "late", short: "L", label: "Late" },
  { key: "ABSENT", tone: "absent", short: "A", label: "Absent" },
];

const MARK_WORD = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent", ON_LEAVE: "On leave" };

function StatusPicker({ learnerName, value, onChange }) {
  return (
    <Box role="group" aria-label={`Mark for ${learnerName}`} sx={{ display: "inline-flex", gap: 1.5 }}>
      {STATUS_OPTS.map((opt) => {
        const active = value === opt.key;
        return (
          <ButtonBase
            key={opt.key}
            onClick={() => onChange(opt.key)}
            aria-label={`${opt.label} for ${learnerName}`}
            aria-pressed={active}
            sx={(t) => {
              const s = t.palette.status[opt.tone];
              return {
                width: 40,
                height: 40,
                borderRadius: "50%",
                fontSize: 13,
                fontWeight: active ? 600 : 500,
                bgcolor: active ? s.tint : "background.paper",
                color: active ? s.ink : "text.secondary",
                border: active ? `1.5px solid ${s.ink}` : `1px solid ${t.tokens.fieldBorder}`,
                transition: `background-color ${t.motion.fast}ms ${t.motion.ease}, color ${t.motion.fast}ms ${t.motion.ease}`,
              };
            }}
          >
            {opt.short}
          </ButtonBase>
        );
      })}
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
    if (!entries.length) return setReasonErr("Pick at least one mark before saving.");
    if (needsReason && reason.trim().length < 2) {
      return setReasonErr("Add a short reason for this change. It goes into the audit log.");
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
    <Async state={state} loading={<LoadingRows rows={6} />}>
      {(roster) => {
        if (roster.is_future || !roster.is_working_day) {
          return (
            <EmptyState>
              {roster.is_future
                ? "This day hasn't happened yet. Attendance opens on the class day."
                : "Not a class day for this batch, so there is no register to mark."}
            </EmptyState>
          );
        }
        if (!roster.rows.length) {
          return <EmptyState>No active learners were enrolled in this batch on {nice(date)}.</EmptyState>;
        }
        return (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 5, maxWidth: 840 }}>
            <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 3 }}>
              <Typography variant="body2" color="text.secondary">
                {roster.already_submitted ? "Submitted register" : "Not submitted yet"} · Late after {roster.late_after}
              </Typography>
              {unmarked.length > 0 && (
                <Button variant="outlined" size="small" onClick={markRestPresent}>
                  Mark {unmarked.length} remaining present
                </Button>
              )}
            </Box>

            <ListCard>
              {roster.rows.map((r) => (
                <Row
                  key={r.learner_id}
                  primary={r.full_name}
                  secondary={
                    [
                      r.learner_code,
                      r.half_day_leave && "Half-day leave",
                      r.pending_leave_id && !r.approved_leave_id && "Leave waiting",
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  }
                  end={
                    r.approved_leave_id ? (
                      <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                        <Lock size={15} strokeWidth={1.5} aria-hidden />
                        <StatusChip status="ON_LEAVE" size="small" />
                        <Link component={RouterLink} to="/admin/leaves?view=decided" variant="body2" color="text.secondary">
                          Revoke
                        </Link>
                      </Box>
                    ) : (
                      <StatusPicker
                        learnerName={r.full_name}
                        value={draft[r.learner_id] || ""}
                        onChange={(v) => setDraft((prev) => ({ ...prev, [r.learner_id]: v }))}
                      />
                    )
                  }
                />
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
              })}
            >
              <TextField
                label={needsReason ? "Reason for this change" : "Note (optional for first-time marks)"}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setReasonErr(null);
                }}
                placeholder="e.g. Corrected from late to present after checking sign-in"
                fullWidth
                error={Boolean(reasonErr)}
                helperText={reasonErr || (needsReason ? "Required when changing an existing mark or closed batch." : undefined)}
                slotProps={{ htmlInput: { maxLength: 500 } }}
              />
              <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                <Button variant="contained" onClick={save} disabled={busy} sx={{ width: { xs: "100%", sm: "auto" }, px: 7 }}>
                  {busy ? "Saving…" : "Save register"}
                </Button>
              </Box>
            </Box>
          </Box>
        );
      }}
    </Async>
  );
}

function ByLearner({ batch, month }) {
  const t = useTheme();
  const desktop = useMediaQuery(t.breakpoints.up("md"), { noSsr: true });
  const state = useApi(batch ? "/api/reports/monthly" : null, { batch_id: batch, month });
  return (
    <Async state={state} loading={<LoadingRows rows={6} />}>
      {(rep) =>
        !rep.learners.length ? (
          <EmptyState>No learners in this batch for this month.</EmptyState>
        ) : desktop ? (
          <Box
            sx={(th) => ({
              bgcolor: "background.paper",
              border: `1px solid ${th.palette.divider}`,
              borderRadius: `${th.radius.card}px`,
              overflowX: "auto",
            })}
          >
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Learner</TableCell>
                  <TableCell align="right">Present</TableCell>
                  <TableCell align="right">Late</TableCell>
                  <TableCell align="right">Absent</TableCell>
                  <TableCell align="right">On leave</TableCell>
                  <TableCell align="right">Attendance</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rep.learners.map((l) => (
                  <TableRow key={l.learner_id}>
                    <TableCell>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {l.full_name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {l.learner_code}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{l.summary.present}</TableCell>
                    <TableCell align="right">{l.summary.late}</TableCell>
                    <TableCell align="right">{l.summary.absent}</TableCell>
                    <TableCell align="right">{l.summary.on_leave}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                      {pct(l.summary.percentage)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        ) : (
          <ListCard>
            {rep.learners.map((l) => (
              <Row
                key={l.learner_id}
                primary={l.full_name}
                secondary={`${l.summary.present} present · ${l.summary.late} late · ${l.summary.absent} absent`}
                end={
                  <Typography variant="subtitle1" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {pct(l.summary.percentage)}
                  </Typography>
                }
              />
            ))}
          </ListCard>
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
        if (!rep.class_days.length) return <EmptyState>No class days up to today in this month.</EmptyState>;
        if (!rep.learners.length) return <EmptyState>No learners in this batch for this month.</EmptyState>;
        return (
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
                        sx={{ px: 1, py: 0.5, borderRadius: 1, fontVariantNumeric: "tabular-nums", fontSize: 12 }}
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
        );
      }}
    </Async>
  );
}

function AuditTab({ batch }) {
  const state = useApi("/api/attendance/audit", { batch_id: batch || undefined });
  return (
    <Box sx={{ maxWidth: 840 }}>
      <Async state={state} loading={<LoadingRows rows={5} height={72} />}>
        {(rows) =>
          !rows.length ? (
            <EmptyState>No attendance changes recorded yet. Edits after initial roll call appear here.</EmptyState>
          ) : (
            <ListCard>
              {rows.map((a) => (
                <Row
                  key={a.id}
                  primary={`${a.learner_name} · ${nice(a.date)}`}
                  secondary={
                    <>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {a.old_status ? `${MARK_WORD[a.old_status] || a.old_status} -> ${MARK_WORD[a.new_status] || "Cleared"}` : `Marked ${MARK_WORD[a.new_status]}`} · {a.batch_name}
                      </Typography>
                      {a.reason && (
                        <Typography variant="body2" color="text.secondary" sx={{ textWrap: "pretty" }}>
                          “{a.reason}”
                        </Typography>
                      )}
                    </>
                  }
                  end={
                    <Typography variant="caption" color="text.secondary" sx={{ textAlign: "right" }}>
                      {a.changed_by_name || "System"}
                      <Box component="span" sx={{ display: "block" }}>
                        {whenIst(a.changed_at)}
                      </Box>
                    </Typography>
                  }
                />
              ))}
            </ListCard>
          )
        }
      </Async>
    </Box>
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
      <PageHeader title="Attendance" subline="Mark or correct any class day, review by month, and inspect the audit trail." />
      <Async state={batchesState} loading={<LoadingRows rows={4} />}>
        {() =>
          !batches.length ? (
            <EmptyState action={{ label: "Create a batch", component: RouterLink, to: "/admin/batches" }}>
              Create a batch before taking attendance.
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
                  sx={{ flex: { xs: "1 1 100%", sm: "0 1 260px" } }}
                />
                {tab === "day" && (
                  <TextField
                    label="Class day"
                    type="date"
                    value={date}
                    onChange={(e) => e.target.value && set({ date: e.target.value })}
                    slotProps={{ htmlInput: { max: todayIso() } }}
                    sx={{ minWidth: 180 }}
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
