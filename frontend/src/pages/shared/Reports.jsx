// Reports · shared by admin and trainer (V5TReportsDesk). "What are the verified attendance numbers?"
// Tabs: Daily · Monthly · Learner · Batch-wise (?mode=). Each view: a table and a blue summary card
// (beside the table on wide screens, above it on phones). CSV and Excel export what's on screen.
// Every % comes from the API (attendance_calc); one ink colour for every %.
// Data: /api/batches, /api/learners, /api/reports/{daily|monthly|individual|batch-wise}.
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { Download, LayoutGrid } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import HeroCard from "../../ui/HeroCard";
import DataTable from "../../ui/DataTable";
import { SegTabs } from "../../ui/Controls";
import { DatePill, DropdownPill, Pill, SectionHead, StatusText, Truncate } from "../../ui/bits";
import { EmptyState, ErrorState, HeroSkeleton, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { download } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { monthLabel, nice, shiftMonth, thisMonth, todayIso } from "../../lib/dates";
import { pct } from "../../lib/labels";

const MODES = [
  { value: "daily", label: "Daily" },
  { value: "monthly", label: "Monthly" },
  { value: "individual", label: "Learner" },
  { value: "batch-wise", label: "Batch-wise" },
];
const STATUS_TONE = { PRESENT: "here", LATE: "late", ABSENT: "ink", ON_LEAVE: "away" };
const FILL = { Present: "mint", Late: "butter", Absent: "stone", "On leave": "lavender", "Leave pending": "lavender" };
const shortBatch = (name = "") => name.replace(/^DIET\s+/i, "");
const phoneCounts = (s) => [`${s.present} present`, s.late && `${s.late} late`, `${s.absent} absent`, s.on_leave && `${s.on_leave} on leave`].filter(Boolean).join(" · ");
const counted = (s) => (s.countable_days ? `${s.attended} of ${s.countable_days} counted class days` : "No class days counted yet");

/** Table on the left, summary on the right (≥900px of page); summary first on narrow pages. */
function ReportLayout({ head, table, hero }) {
  return (
    <Box sx={{ display: "grid", gap: { xs: 5, lg: 7 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 900px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(300px, 0.45fr)", alignItems: "start" } }}>
      <Box sx={{ minWidth: 0, order: 2, "@container (min-width: 900px)": { order: 0 } }}>
        {head}
        {table}
      </Box>
      <Box sx={{ minWidth: 0, order: 1, "@container (min-width: 900px)": { order: 0, position: "sticky", top: 0 } }}>{hero}</Box>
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

/** Last N class days as small filled squares (status colours, as on the learner calendar). */
function DayDots({ days, n = 8 }) {
  const cells = Object.entries(days)
    .filter(([, v]) => v !== "Not in batch")
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-n);
  return (
    <Box sx={{ display: "flex", gap: "4px" }} role="img" aria-label={`Last ${cells.length} class days: ${cells.map(([, v]) => v).join(", ")}`}>
      {cells.map(([d, v]) => (
        <Box key={d} title={`${nice(d)} · ${v}`} sx={(t) => ({ width: 16, height: 16, borderRadius: "4px", bgcolor: FILL[v] || "paper", border: FILL[v] ? 0 : `1px solid ${t.colors.field}` })} />
      ))}
    </Box>
  );
}

function CountTiles({ c }) {
  const tiles = [
    ["Present", c.present, "mint"],
    ["Late", c.late, "butter"],
    ["Absent", c.absent, "stone"],
    ["On leave", c.on_leave, "lavender"],
  ];
  return (
    <Box role="list" aria-label="Counts" sx={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 1.5 }}>
      {tiles.map(([label, v, fill]) => (
        <Box key={label} role="listitem" sx={{ bgcolor: fill, borderRadius: "14px", p: "10px 12px" }}>
          <Typography sx={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2 }}>{v}</Typography>
          <Typography variant="caption" sx={{ color: "ink2" }}>
            {label}
          </Typography>
        </Box>
      ))}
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

function Loading() {
  return <ReportLayout table={<TableSkeleton rows={6} />} hero={<HeroSkeleton height={236} />} />;
}

function MonthlyReport({ batch, month, exportsEl }) {
  const mode = useMode();
  const state = useApi(batch ? "/api/reports/monthly" : null, { batch_id: batch, month });
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (!state.data) return <Loading />;
  const rep = state.data;
  const name = shortBatch(rep.batch.name);
  return (
    <ReportLayout
      head={<SectionHead title={`By learner · ${name}`}>{exportsEl}</SectionHead>}
      hero={
        <HeroCard
          label={`${rep.batch.name} in ${monthLabel(month)}`}
          value={rep.totals.percentage}
          countKey={`rep-m-${batch}-${month}`}
          sub={`${rep.learners.length} learners · ${counted(rep.totals)}${rep.days_not_marked.length ? ` · ${rep.days_not_marked.length} not marked yet` : ""}`}
          height="auto"
          sx={{ minHeight: { xs: 0, lg: 200 } }}
        />
      }
      table={
        !rep.learners.length ? (
          <EmptyState title="No learners">Learners enrolled in {rep.batch.name} during {monthLabel(month)} show here.</EmptyState>
        ) : (
          <DataTable
            label={`Learners in ${rep.batch.name}`}
            rows={rep.learners}
            rowKey={(l) => l.learner_id}
            lead={(l) => ({ name: l.full_name, title: l.full_name, sub: mode === "phone" ? phoneCounts(l.summary) : l.learner_code, muted: !l.is_active })}
            leadLabel="Learner"
            leadWidth="1.7fr"
            trail="pct"
            columns={[
              { key: "p", label: "Present", width: "0.6fr", hide: "hybrid", render: (l) => <Num>{l.summary.present}</Num> },
              { key: "l", label: "Late", width: "0.5fr", hide: "hybrid", render: (l) => <Num>{l.summary.late}</Num> },
              { key: "a", label: "Absent", width: "0.6fr", hide: "hybrid", render: (l) => <Num>{l.summary.absent}</Num> },
              { key: "o", label: "Leave", width: "0.5fr", hide: "hybrid", render: (l) => <Num>{l.summary.on_leave}</Num> },
              { key: "pct", label: "%", width: "0.6fr", render: (l) => <Num strong>{pct(l.summary.percentage)}</Num> },
              { key: "dots", label: "Last 8 class days", width: "1.4fr", render: (l) => <DayDots days={l.days} /> },
            ]}
          />
        )
      }
    />
  );
}

function DailyReport({ batch, date, exportsEl }) {
  const state = useApi(batch ? "/api/reports/daily" : null, { batch_id: batch, date });
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (!state.data) return <Loading />;
  const rep = state.data;
  if (!rep.is_class_day) return <EmptyState title="No class that day">{rep.batch.name} has no class on {nice(date)}. Pick a class day to see who was in.</EmptyState>;
  const c = rep.counts;
  return (
    <ReportLayout
      head={<SectionHead title={`${shortBatch(rep.batch.name)} · ${nice(date)}`}>{exportsEl}</SectionHead>}
      hero={
        <Box sx={(t) => ({ bgcolor: "blue", borderRadius: `${t.radii.card}px`, p: { xs: "18px", lg: "22px 24px" } })}>
          <Typography variant="h4" component="p">
            {c.present + c.late} of {rep.rows.length} in
          </Typography>
          <Typography sx={{ fontSize: 13, color: "muted2", mt: 0.5, mb: 3 }}>
            {rep.batch.name} · {nice(date)}
            {c.not_marked ? ` · ${c.not_marked} not marked yet` : ""}
          </Typography>
          <CountTiles c={c} />
        </Box>
      }
      table={
        !rep.rows.length ? (
          <EmptyState title="Nobody enrolled">Nobody was in {rep.batch.name} on {nice(date)}.</EmptyState>
        ) : (
          <DataTable
            label={`${rep.batch.name} on ${nice(date)}`}
            rows={rep.rows}
            rowKey={(r) => r.learner_id}
            lead={(r) => ({ name: r.full_name, title: r.full_name, sub: r.half_day_leave ? `${r.learner_code} · half-day leave` : r.learner_code })}
            leadLabel="Learner"
            trail="status"
            columns={[
              ...(rep.rows.some((r) => r.half_day_leave) ? [{ key: "half", label: "Leave", width: "0.8fr", hide: "hybrid", render: (r) => (r.half_day_leave ? "Half day" : "—") }] : []),
              { key: "status", label: "Status", width: "0.8fr", align: "right", render: (r) => <StatusText tone={STATUS_TONE[r.status] || "away"}>{r.status_label}</StatusText> },
            ]}
          />
        )
      }
    />
  );
}

function IndividualReport({ learnerId, month, exportsEl }) {
  const state = useApi(learnerId ? "/api/reports/individual" : null, { learner_id: learnerId, month: month || undefined });
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (!state.data) return <Loading />;
  const rep = state.data;
  const rows = rep.history.slice(0, 60);
  return (
    <ReportLayout
      head={<SectionHead title={`Day by day · ${rep.learner.full_name}`}>{exportsEl}</SectionHead>}
      hero={
        <HeroCard
          label={`${rep.learner.full_name} in ${monthLabel(month)}`}
          value={rep.overall.percentage}
          countKey={`rep-i-${learnerId}-${month}`}
          sub={[rep.learner.learner_code, counted(rep.overall)].join(" · ")}
          height="auto"
          sx={{ minHeight: { xs: 0, lg: 200 } }}
        />
      }
      table={
        !rows.length ? (
          <EmptyState title="No class days yet">Class days for {rep.learner.full_name} show here once the roll call is taken.</EmptyState>
        ) : (
          <DataTable
            label={`Class days for ${rep.learner.full_name}`}
            rows={rows}
            rowKey={(h) => `${h.date}-${h.batch_id}`}
            lead={(h) => ({ title: nice(h.date), sub: h.half_day_leave ? `${shortBatch(h.batch_name)} · half-day leave` : shortBatch(h.batch_name) })}
            leadLabel="Day"
            trail="status"
            columns={[
              { key: "batch", label: "Batch", width: "1.2fr", hide: "hybrid", render: (h) => <Truncate sx={{ fontSize: 14 }}>{h.batch_name}</Truncate> },
              { key: "status", label: "Status", width: "0.8fr", align: "right", render: (h) => <StatusText tone={STATUS_TONE[h.status] || "away"}>{h.status_label}</StatusText> },
            ]}
          />
        )
      }
    />
  );
}

function BatchWiseReport({ month, exportsEl, isAdmin }) {
  const mode = useMode();
  const state = useApi("/api/reports/batch-wise", { month });
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (!state.data) return <Loading />;
  const rep = state.data;
  const learners = rep.rows.reduce((n, r) => n + r.learners, 0);
  return (
    <ReportLayout
      head={<SectionHead title={`${isAdmin ? "All batches" : "Your batches"} · ${monthLabel(month).split(" ")[0]}`}>{exportsEl}</SectionHead>}
      hero={
        <HeroCard
          label={`Average across batches in ${monthLabel(month)}`}
          value={rep.totals.percentage}
          countKey={`rep-b-${month}`}
          sub={`Across ${isAdmin ? "all" : "your"} batches · ${learners} learners · ${counted(rep.totals)}`}
          chart={rep.rows.length > 1 ? { type: "bars", points: rep.rows.map((r) => ({ label: r.batch.code, tip: r.batch.name, value: r.summary.percentage })) } : undefined}
          height={rep.rows.length > 1 ? undefined : "auto"}
        />
      }
      table={
        !rep.rows.length ? (
          <EmptyState title="No batches">Active and completed batches show here with their numbers for {monthLabel(month)}.</EmptyState>
        ) : (
          <DataTable
            label="Attendance by batch"
            rows={rep.rows}
            rowKey={(r) => r.batch.id}
            lead={(r) => ({ icon: LayoutGrid, title: r.batch.name, sub: mode === "phone" ? `${r.learners} learners` : r.batch.code })}
            leadLabel="Batch"
            leadWidth="1.8fr"
            trail="pct"
            columns={[
              { key: "n", label: "Learners", width: "0.6fr", hide: "hybrid", render: (r) => <Num>{r.learners}</Num> },
              { key: "pct", label: "Avg %", width: "0.6fr", render: (r) => <Num strong>{pct(r.summary.percentage)}</Num> },
              { key: "p", label: "Present", width: "0.6fr", render: (r) => <Num>{r.summary.present}</Num> },
              { key: "l", label: "Late", width: "0.5fr", hide: "hybrid", render: (r) => <Num>{r.summary.late}</Num> },
              { key: "a", label: "Absent", width: "0.6fr", render: (r) => <Num>{r.summary.absent}</Num> },
              { key: "o", label: "Leave", width: "0.5fr", hide: "hybrid", render: (r) => <Num>{r.summary.on_leave}</Num> },
            ]}
          />
        )
      }
    />
  );
}

export default function Reports({ role }) {
  const isAdmin = role === "admin";
  const screen = useMode();
  const [params, setParams] = useSearchParams();
  const mode = MODES.some((m) => m.value === params.get("mode")) ? params.get("mode") : "monthly";
  const batchesState = useApi("/api/batches");
  const learnersState = useApi(mode === "individual" ? "/api/learners" : null);
  const { busy, run } = useAction();

  const batches = useMemo(() => batchesState.data || [], [batchesState.data]);
  const defaultBatch = useMemo(() => {
    const active = batches.find((b) => b.status === "ACTIVE") || batches[0];
    return active ? String(active.id) : "";
  }, [batches]);
  const batch = params.get("batch") || defaultBatch;
  const learners = useMemo(() => learnersState.data || [], [learnersState.data]);
  const learner = params.get("learner") || (learners[0] ? String(learners[0].learner_id) : "");
  const month = params.get("month") || thisMonth();
  const date = params.get("date") || todayIso();

  const set = (patch) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
        return n;
      },
      { replace: true },
    );

  const months = useMemo(() => {
    const out = Array.from({ length: 12 }, (_, i) => shiftMonth(thisMonth(), -i));
    if (!out.includes(month)) out.push(month);
    return out.map((m) => ({ value: m, label: monthLabel(m) }));
  }, [month]);

  const exportFile = (format) => {
    const map = {
      monthly: ["/api/reports/monthly", { batch_id: batch, month, format }, `monthly_${month}`],
      daily: ["/api/reports/daily", { batch_id: batch, date, format }, `daily_${date}`],
      individual: ["/api/reports/individual", { learner_id: learner, month, format }, `learner_${month}`],
      "batch-wise": ["/api/reports/batch-wise", { month, format }, `batch_wise_${month}`],
    };
    const [path, query, fallback] = map[mode];
    return run(() => download(path, query, fallback), "Report downloaded");
  };
  const canExport = mode === "batch-wise" || ((mode === "monthly" || mode === "daily") && Boolean(batch)) || (mode === "individual" && Boolean(learner));
  const exportsEl = <Exports onExport={exportFile} disabled={!canExport || busy} />;

  const phone = screen === "phone";
  const pills = [];
  if (mode === "monthly" || mode === "daily")
    pills.push(<DropdownPill key="b" label="Batch" value={batch} onChange={(v) => set({ batch: v })} stretch={phone} options={batches.map((b) => ({ value: String(b.id), label: b.name }))} />);
  if (mode === "individual")
    pills.push(<DropdownPill key="l" label="Learner" value={learner} onChange={(v) => set({ learner: v })} stretch={phone} options={learners.map((l) => ({ value: String(l.learner_id), label: `${l.full_name} · ${l.learner_code}` }))} />);
  if (mode === "daily") pills.push(<DatePill key="d" label="Date" value={date} onChange={(v) => v && set({ date: v })} max={todayIso()} stretch={phone} display={nice(date)} />);
  else pills.push(<DropdownPill key="m" label="Month" value={month} onChange={(v) => set({ month: v })} stretch={phone} options={months} />);

  let body;
  if (batchesState.error) body = <ErrorState error={batchesState.error} onRetry={batchesState.reload} />;
  else if (!batchesState.data) body = <Loading />;
  else if (!batches.length) body = <EmptyState title="No reports yet">Reports appear once a batch exists and its roll call is taken.</EmptyState>;
  else if (mode === "monthly") body = <MonthlyReport batch={batch} month={month} exportsEl={exportsEl} />;
  else if (mode === "daily") body = <DailyReport batch={batch} date={date} exportsEl={exportsEl} />;
  else if (mode === "batch-wise") body = <BatchWiseReport month={month} exportsEl={exportsEl} isAdmin={isAdmin} />;
  else if (learnersState.error) body = <ErrorState error={learnersState.error} onRetry={learnersState.reload} />;
  else if (!learnersState.data) body = <Loading />;
  else if (!learners.length) body = <EmptyState title="No learners yet">Learner reports appear once learners join a batch.</EmptyState>;
  else body = <IndividualReport learnerId={learner} month={month} exportsEl={exportsEl} />;

  return (
    <>
      <PageHeader title="Reports" pills={<>{pills}</>} />
      <SegTabs
        label="Report"
        value={mode}
        onChange={(v) => set({ mode: v === "monthly" ? "" : v })}
        options={MODES}
        chips={phone}
        sx={{ mb: { xs: 4, lg: 6 } }}
      />
      {body}
    </>
  );
}
