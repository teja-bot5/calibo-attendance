// Reports · admin and trainer (V5AReports / V5TReportsDesk). "How is attendance going, and for whom?"
// Filters: search (learner name or code), Batch (All first), Month, and an optional Day.
//   Month view: every learner in scope with the month's Present / Late / Absent / On leave and %.
//   Day view:   every learner's mark on that day.
//   A learner row opens that learner's month, day by day (?learner=), with their leave in that month
//   and a link to their whole leave history (Leaves page, ?learner=).
// Summary card: overall %, best and lowest batch, total class days. CSV and Excel export what's on screen
// (one batch → monthly or daily report; All → batch-wise, or one daily file per batch; a learner → theirs).
// Trainers see only their batches (the API scopes every call). Every % comes from attendance_calc.
// Data: /api/batches, /api/reports/{batch-wise|monthly|daily|individual}.
import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useLocation, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { ArrowUpRight, Download, X } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import { DatePill, DropdownPill, Pill, SectionHead, StatusText, Truncate } from "../../ui/bits";
import { LEAVE_WORD, leaveDates, leaveLength } from "../shared/LeaveRequest";
import { EmptyState, ErrorState, HeroSkeleton, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { api, download } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { monthLabel, nice, shiftMonth, thisMonth, todayIso } from "../../lib/dates";
import { countsText, pct, shortBatchName } from "../../lib/labels";

// Phone: Batch and Month share the first row, Day gets the second.
const half = { minWidth: "calc(50% - 6px) !important" };
const STATUS_TONE = { PRESENT: "here", LATE: "late", ABSENT: "ink", ON_LEAVE: "away" };
const shortBatch = shortBatchName;
const shortMonth = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

/** One report per batch, fetched together. Stale results are never shown for new filters. */
function useEach(path, ids, query) {
  const key = `${path}|${ids.join(",")}|${JSON.stringify(query)}`;
  const [state, setState] = useState({ key: null });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!ids.length) return undefined;
    let live = true;
    Promise.all(ids.map((id) => api(path, { params: { batch_id: id, ...query } })))
      .then((data) => live && setState({ key, data }))
      .catch((error) => live && setState({ key, error }));
    return () => {
      live = false;
    };
    // `key` covers path, ids and query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce]);
  const fresh = state.key === key;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, reload: () => setNonce((n) => n + 1) };
}

/** Table on the left, summary on the right (≥900px of page); summary first on narrow pages. */
function ReportLayout({ head, table, side, after }) {
  return (
    <Box sx={{ display: "grid", gap: { xs: 5, lg: 7 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 900px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(300px, 0.42fr)", alignItems: "start" } }}>
      <Box sx={{ minWidth: 0, order: 2, "@container (min-width: 900px)": { order: 0 } }}>
        {head}
        {table}
        {after}
      </Box>
      <Box sx={{ minWidth: 0, order: 1, "@container (min-width: 900px)": { order: 0, position: "sticky", top: 0 } }}>{side}</Box>
    </Box>
  );
}

function Num({ children, strong }) {
  return (
    <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: strong ? 700 : 500, fontSize: 14 }}>
      {children}
    </Box>
  );
}

function Exports({ onExport, disabled }) {
  return (
    <Box sx={{ display: "flex", gap: 2 }}>
      <Pill icon={Download} disabled={disabled} onClick={() => onExport("csv")}>
        CSV
      </Pill>
      <Pill dark icon={Download} disabled={disabled} onClick={() => onExport("xlsx")}>
        Excel
      </Pill>
    </Box>
  );
}

/** Blue summary card: a label, one big figure, then label/value lines. */
function SummaryCard({ label, value, lines }) {
  return (
    <Box component="section" aria-label={label} sx={(t) => ({ bgcolor: "blue", borderRadius: { xs: `${t.radii.cardPhone}px`, lg: `${t.radii.card}px` }, p: { xs: "18px", lg: "22px 24px" } })}>
      <Typography sx={{ fontSize: 13, color: "muted2" }}>{label}</Typography>
      <Typography component="p" sx={{ fontSize: { xs: 30, lg: 36 }, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.15, mt: 0.5, fontVariantNumeric: "tabular-nums" }}>
        {value}
      </Typography>
      <Box component="dl" sx={{ m: 0, mt: 3 }}>
        {lines.map(([k, v]) => (
          <Box key={k} sx={(t) => ({ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 3, py: 2, borderTop: `1px solid ${t.colors.blueLine}` })}>
            <Typography component="dt" sx={{ fontSize: 13, color: "muted2", flex: "none" }}>
              {k}
            </Typography>
            <Typography component="dd" sx={{ m: 0, fontSize: 14, fontWeight: 700, textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>
              {v}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function Loading() {
  return <ReportLayout table={<TableSkeleton rows={6} />} side={<HeroSkeleton height={236} />} />;
}

/** Month view: learners with the month's counts and %. */
function MonthView({ ids, month, batch, batchWise, needle, onLearner, exportsEl }) {
  const mode = useMode();
  const reps = useEach("/api/reports/monthly", ids, { month });
  if (reps.error || batchWise.error) return <ErrorState error={reps.error || batchWise.error} onRetry={() => { reps.reload(); batchWise.reload(); }} />;
  if (!reps.data || !batchWise.data) return <Loading />;

  const all = !batch;
  const rows = reps.data
    .flatMap((r) => r.learners.map((l) => ({ ...l, batch: r.batch })))
    .filter((l) => !needle || `${l.full_name} ${l.learner_code}`.toLowerCase().includes(needle))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
  const ranked = batchWise.data.rows.filter((r) => r.summary.percentage != null).sort((a, b) => b.summary.percentage - a.summary.percentage);
  const days = new Set(reps.data.flatMap((r) => r.class_days)).size;
  const overall = all ? batchWise.data.totals.percentage : reps.data[0]?.totals.percentage;
  const line = (r) => `${shortBatch(r.batch.name)} · ${pct(r.summary.percentage)}`;
  // One batch picked: that batch's own counts, never the academy-wide best/lowest.
  const t = reps.data[0]?.totals;
  const lines = !all
    ? t
      ? [
          ["Present", t.present],
          ["Late", t.late],
          ["Absent", t.absent],
          ["On leave", t.on_leave],
        ]
      : []
    : ranked.length > 1
      ? [
          ["Best batch", line(ranked[0])],
          ["Lowest batch", line(ranked[ranked.length - 1])],
        ]
      : ranked.length
        ? [["Batch", line(ranked[0])]]
        : [];

  return (
    <ReportLayout
      head={<SectionHead title="Learners" count={rows.length}>{exportsEl}</SectionHead>}
      side={
        <SummaryCard
          label={`${all ? "Overall" : shortBatch(reps.data[0]?.batch.name)} · ${monthLabel(month)}`}
          value={pct(overall)}
          lines={[...lines, ["Class days", days]]}
        />
      }
      table={
        !rows.length ? (
          <EmptyState title={needle ? "No learner matches" : "No learners"}>{needle ? "Check the name or code." : `Nobody was in ${all ? "a batch" : "this batch"} in ${monthLabel(month)}.`}</EmptyState>
        ) : (
          <DataTable
            label={`Learners in ${monthLabel(month)}`}
            rows={rows}
            rowKey={(l) => `${l.batch.id}:${l.learner_id}`}
            onRowClick={(l) => onLearner(l.learner_id)}
            lead={(l) => ({ name: l.full_name, title: l.full_name, sub: all && mode !== "desk" ? `${l.learner_code} · ${shortBatch(l.batch.name)}` : l.learner_code, muted: !l.is_active })}
            leadLabel="Learner"
            leadWidth="1.7fr"
            trail="pct"
            phoneExtra={(l) => <Typography sx={{ fontSize: 12, color: "muted", pt: 0.5 }}>{countsText(l.summary)}</Typography>}
            columns={[
              all && { key: "batch", label: "Batch", width: "1.2fr", hide: "hybrid", render: (l) => <Box component="span" sx={{ fontSize: 13 }}>{shortBatch(l.batch.name)}</Box> },
              { key: "p", label: "Present", width: "0.6fr", render: (l) => <Num>{l.summary.present}</Num> },
              { key: "l", label: "Late", width: "0.5fr", render: (l) => <Num>{l.summary.late}</Num> },
              { key: "a", label: "Absent", width: "0.6fr", render: (l) => <Num>{l.summary.absent}</Num> },
              { key: "o", label: "On leave", width: "0.6fr", hide: "hybrid", render: (l) => <Num>{l.summary.on_leave}</Num> },
              { key: "pct", label: "%", width: "0.5fr", align: "right", render: (l) => <Num strong>{pct(l.summary.percentage)}</Num> },
            ].filter(Boolean)}
          />
        )
      }
    />
  );
}

/** Day view: each learner's mark on one day. */
function DayView({ ids, date, batch, needle, onLearner, exportsEl }) {
  const mode = useMode();
  const reps = useEach("/api/reports/daily", ids, { date });
  if (reps.error) return <ErrorState error={reps.error} onRetry={reps.reload} />;
  if (!reps.data) return <Loading />;
  const all = !batch;
  const classes = reps.data.filter((r) => r.is_class_day);
  const rows = classes
    .flatMap((r) => r.rows.map((x) => ({ ...x, batch: r.batch })))
    .filter((x) => !needle || `${x.full_name} ${x.learner_code}`.toLowerCase().includes(needle))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
  const c = classes.reduce((s, r) => {
    Object.keys(s).forEach((k) => (s[k] += r.counts[k] || 0));
    return s;
  }, { present: 0, late: 0, absent: 0, on_leave: 0, not_marked: 0 });
  const total = classes.reduce((n, r) => n + r.rows.length, 0);

  return (
    <ReportLayout
      head={<SectionHead title="Learners" count={rows.length}>{exportsEl}</SectionHead>}
      side={
        <SummaryCard
          label={`${all ? "All batches" : shortBatch(reps.data[0]?.batch.name)} · ${nice(date)}`}
          value={classes.length ? `${c.present + c.late} of ${total}` : "No class"}
          lines={
            classes.length
              ? [
                  ["Present", c.present],
                  ["Late", c.late],
                  ["Absent", c.absent],
                  ["On leave", c.on_leave],
                  ...(c.not_marked ? [["Not marked yet", c.not_marked]] : []),
                ]
              : [["Class days", 0]]
          }
        />
      }
      table={
        !classes.length ? (
          <EmptyState title="No class that day">Pick a class day, or clear the day.</EmptyState>
        ) : !rows.length ? (
          <EmptyState title={needle ? "No learner matches" : "Nobody enrolled"}>{needle ? "Check the name or code." : `Nobody was in class on ${nice(date)}.`}</EmptyState>
        ) : (
          <DataTable
            label={`Learners on ${nice(date)}`}
            rows={rows}
            rowKey={(x) => `${x.batch.id}:${x.learner_id}`}
            onRowClick={(x) => onLearner(x.learner_id)}
            lead={(x) => ({ name: x.full_name, title: x.full_name, sub: [x.learner_code, all && mode !== "desk" && shortBatch(x.batch.name), x.half_day_leave && "half-day leave"].filter(Boolean).join(" · ") })}
            leadLabel="Learner"
            leadWidth="1.7fr"
            trail="status"
            columns={[
              all && { key: "batch", label: "Batch", width: "1.2fr", hide: "hybrid", render: (x) => <Box component="span" sx={{ fontSize: 13 }}>{shortBatch(x.batch.name)}</Box> },
              { key: "status", label: "Status", width: "0.8fr", align: "right", render: (x) => <StatusText tone={STATUS_TONE[x.status] || "away"}>{x.status_label}</StatusText> },
            ].filter(Boolean)}
          />
        )
      }
    />
  );
}

/** One learner's month, day by day. */
/** The learner's leave in the report's month, newest first, and a link to every leave they applied for. */
function LeaveInMonth({ leaves = [], learnerId, month }) {
  const base = useLocation().pathname.startsWith("/trainer") ? "/trainer" : "/admin";
  return (
    <Box component="section" aria-labelledby="rep-leave-h" sx={{ mt: 7 }}>
      <SectionHead id="rep-leave-h" title={`Leave · ${monthLabel(month)}`} count={leaves.length}>
        <Pill component={RouterLink} to={`${base}/leaves?learner=${learnerId}`} endIcon={ArrowUpRight}>
          All leave history
        </Pill>
      </SectionHead>
      {!leaves.length ? (
        <Typography sx={{ fontSize: 14, color: "muted2" }}>No leave in {monthLabel(month)}.</Typography>
      ) : (
        <DataTable
          label={`Leave in ${monthLabel(month)}`}
          rows={leaves}
          rowKey={(l) => l.id}
          lead={(l) => ({ title: leaveDates(l), sub: leaveLength(l) })}
          leadLabel="Dates"
          leadWidth="1.1fr"
          trail="status"
          columns={[
            { key: "reason", label: "Reason", width: "1.6fr", hide: "hybrid", render: (l) => <Truncate title={l.reason} sx={{ fontSize: 14 }}>{l.reason}</Truncate> },
            { key: "status", label: "Status", width: "0.7fr", render: (l) => <StatusText tone={LEAVE_WORD[l.status]?.tone || "away"}>{LEAVE_WORD[l.status]?.word || l.status}</StatusText> },
          ]}
        />
      )}
    </Box>
  );
}

function LearnerView({ learnerId, month, exportsEl }) {
  const state = useApi("/api/reports/individual", { learner_id: learnerId, month });
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (!state.data) return <Loading />;
  const rep = state.data;
  const o = rep.overall;
  return (
    <ReportLayout
      head={<SectionHead title="Day by day" count={rep.history.length}>{exportsEl}</SectionHead>}
      after={<LeaveInMonth leaves={rep.leaves} learnerId={learnerId} month={month} />}
      side={
        <SummaryCard
          label={`${rep.learner.full_name} · ${monthLabel(month)}`}
          value={pct(o.percentage)}
          lines={[
            ["Code", rep.learner.learner_code],
            ...rep.batches.map((b) => ["Batch", shortBatch(b.batch.name)]),
            ["Present", o.present],
            ["Late", o.late],
            ["Absent", o.absent],
            ["On leave", o.on_leave],
          ]}
        />
      }
      table={
        !rep.history.length ? (
          <EmptyState title="No class days">Nothing marked for {rep.learner.full_name} in {monthLabel(month)}.</EmptyState>
        ) : (
          <DataTable
            label={`Class days for ${rep.learner.full_name}`}
            rows={rep.history}
            rowKey={(h) => `${h.date}-${h.batch_id}`}
            lead={(h) => ({ title: nice(h.date), sub: h.half_day_leave ? `${shortBatch(h.batch_name)} · half-day leave` : shortBatch(h.batch_name) })}
            leadLabel="Day"
            trail="status"
            columns={[{ key: "status", label: "Status", width: "0.8fr", align: "right", render: (h) => <StatusText tone={STATUS_TONE[h.status] || "away"}>{h.status_label}</StatusText> }]}
          />
        )
      }
    />
  );
}

export function ReportsDesk() {
  const phone = useMode() === "phone";
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const { busy, run } = useAction();
  const batchesState = useApi("/api/batches");
  const date = params.get("date") || "";
  const month = date ? date.slice(0, 7) : params.get("month") || thisMonth();
  const batchWise = useApi(date ? null : "/api/reports/batch-wise", { month });
  const learner = params.get("learner") || "";

  const batches = useMemo(() => (batchesState.data || []).filter((b) => b.status !== "INACTIVE"), [batchesState.data]);
  const batch = batches.some((b) => String(b.id) === params.get("batch")) ? params.get("batch") : "";
  const ids = useMemo(() => (batch ? [Number(batch)] : batches.map((b) => b.id)), [batch, batches]);
  const needle = q.trim().toLowerCase();

  const set = (patch) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
        return n;
      },
      { replace: !("learner" in patch) },
    );

  const months = useMemo(() => {
    const out = Array.from({ length: 12 }, (_, i) => shiftMonth(thisMonth(), -i));
    if (!out.includes(month)) out.push(month);
    return out.map((m) => ({ value: m, label: phone ? shortMonth(m) : monthLabel(m) }));
  }, [month, phone]);

  const exportFile = (format) => {
    if (learner) return run(() => download("/api/reports/individual", { learner_id: learner, month, format }, `learner_${month}`), "Report downloaded");
    if (date)
      return run(async () => {
        for (const id of ids) await download("/api/reports/daily", { batch_id: id, date, format }, `daily_${date}`);
      }, ids.length > 1 ? `${ids.length} day reports downloaded` : "Report downloaded");
    if (batch) return run(() => download("/api/reports/monthly", { batch_id: batch, month, format }, `monthly_${month}`), "Report downloaded");
    return run(() => download("/api/reports/batch-wise", { month, format }, `batch_wise_${month}`), "Report downloaded");
  };
  const exportsEl = <Exports onExport={exportFile} disabled={busy || !ids.length} />;

  const pills = learner ? (
    <DropdownPill key="m" label="Month" value={month} onChange={(v) => set({ month: v, date: "" })} stretch={phone} options={months} />
  ) : (
    <>
      <DropdownPill
        label="Batch"
        value={batch}
        onChange={(v) => set({ batch: v })}
        stretch={phone}
        sx={phone ? half : undefined}
        options={[{ value: "", label: "All batches" }, ...batches.map((b) => ({ value: String(b.id), label: phone ? shortBatch(b.name) : b.name }))]}
      />
      <DropdownPill label="Month" value={month} onChange={(v) => set({ month: v, date: "" })} stretch={phone} sx={phone ? half : undefined} options={months} />
      <DatePill label="Day" value={date} max={todayIso()} onChange={(v) => set({ date: v })} stretch={phone} sx={phone ? half : undefined} display={date ? nice(date) : "Any day"} />
      {date && <Pill icon={X} aria-label="Whole month" onClick={() => set({ date: "" })} sx={{ flex: "none !important" }}>{phone ? "" : "Whole month"}</Pill>}
    </>
  );

  let body;
  if (batchesState.error) body = <ErrorState error={batchesState.error} onRetry={batchesState.reload} />;
  else if (!batchesState.data) body = <Loading />;
  else if (!batches.length) body = <EmptyState title="No reports yet">Reports appear once a batch has class days.</EmptyState>;
  else if (learner) body = <LearnerView learnerId={learner} month={month} exportsEl={exportsEl} />;
  else if (date) body = <DayView ids={ids} date={date} batch={batch} needle={needle} onLearner={(id) => set({ learner: String(id) })} exportsEl={exportsEl} />;
  else body = <MonthView ids={ids} month={month} batch={batch} batchWise={batchWise} needle={needle} onLearner={(id) => set({ learner: String(id) })} exportsEl={exportsEl} />;

  return (
    <>
      <PageHeader
        title="Reports"
        pills={pills}
        back={learner ? true : undefined}
        search={learner ? undefined : { value: q, onChange: setQ, placeholder: "Learner name or code", label: "Search learners" }}
      />
      {body}
    </>
  );
}

export default function AdminReports() {
  return <ReportsDesk />;
}
