// Reports · shared by admin and trainer. "What are the verified attendance numbers?"
// Modes: Monthly, Daily, Individual learner, Batch-wise. Exports CSV and Excel using the JWT client.
import { useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Download } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import KpiStrip from "../../components/KpiStrip";
import StatusChip from "../../components/StatusChip";
import EmptyState from "../../components/EmptyState";
import { Async, LoadingRows } from "../../components/States";
import { GroupTitle } from "../../components/ListCard";
import DataTable, { CellStack } from "../../components/DataTable";
import { BatchLabel } from "../../components/Chips";
import { GlassCard, HeroWash } from "../../components/HeroWash";
import { BatchSelect, FilterBar, MonthStepper, Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { download } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { monthLabel, nice, thisMonth, todayIso } from "../../lib/dates";
import { countsText, pct } from "../../lib/labels";

// The summary at the top of a report. With one batch behind it (monthly, individual) it is the
// screen's hero: the batch wash with one glass card. Without one (batch-wise) it is a flat card.
function Summary({ batchId, head, value, sentence, counts }) {
  const body = (
    <Box
      sx={{
        p: { xs: 5, lg: 8 },
        display: "grid",
        gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) auto" },
        alignItems: "end",
        gap: { xs: 6, md: 10 },
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        {head}
        <Typography variant="hero" component="p" sx={{ mt: 3 }}>
          {value}
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mt: 2, maxWidth: "48ch", textWrap: "pretty" }}>
          {sentence}
        </Typography>
      </Box>
      <Box
        component="dl"
        sx={{
          m: 0,
          display: "grid",
          gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(4, minmax(0, auto))" },
          columnGap: { xs: 4, sm: 8 },
          rowGap: 4,
        }}
      >
        {counts.map((c) => (
          <Box key={c.label} sx={{ minWidth: 0 }}>
            <Typography component="dt" variant="body2" color="text.secondary">
              {c.label}
            </Typography>
            <Typography component="dd" variant="figure" sx={{ m: 0 }}>
              {c.value}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
  if (batchId == null) {
    return (
      <Box sx={(t) => ({ bgcolor: "background.paper", border: `1px solid ${t.palette.divider}`, borderRadius: `${t.radius.card}px` })}>
        {body}
      </Box>
    );
  }
  return (
    <HeroWash batchId={batchId}>
      <GlassCard>{body}</GlassCard>
    </HeroWash>
  );
}

const counted = (s) =>
  s.countable_days
    ? `Attended ${s.attended} of ${s.countable_days} counted class days. Approved leave and holidays aren't counted.`
    : "No class days counted in this period yet.";

const countCells = (s) => [
  { label: "Present", value: s.present },
  { label: "Late", value: s.late },
  { label: "Absent", value: s.absent },
  { label: "On leave", value: s.on_leave },
];

const num = (v) => <Box component="span" sx={{ fontVariantNumeric: "tabular-nums" }}>{v}</Box>;

function MonthlyReport({ batch, month }) {
  const state = useApi(batch ? "/api/reports/monthly" : null, { batch_id: batch, month });

  return (
    <Async state={state} loading={<ReportLoading />}>
      {(rep) => (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Summary
            batchId={rep.batch.id}
            head={
              <Typography variant="subtitle1">
                <BatchLabel batchId={rep.batch.id} name={`${rep.batch.name} · ${monthLabel(month)}`} />
              </Typography>
            }
            value={pct(rep.totals.percentage)}
            sentence={counted(rep.totals)}
            counts={countCells(rep.totals)}
          />
          <Box>
            <GroupTitle count={rep.learners.length} countUnit={rep.learners.length === 1 ? "learner" : "learners"}>
              Learners
            </GroupTitle>
            {rep.days_not_marked.length > 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                {rep.days_not_marked.length} class {rep.days_not_marked.length === 1 ? "day isn't" : "days aren't"} marked yet. Unmarked days don't count against anyone.
              </Typography>
            )}
            {!rep.learners.length ? (
              <EmptyState>Learners enrolled in {rep.batch.name} during {monthLabel(month)} will appear here.</EmptyState>
            ) : (
              <DataTable
                label={`Learners in ${rep.batch.name}`}
                rows={rep.learners}
                rowKey={(l) => l.learner_id}
                columns={[
                  { key: "name", label: "Learner", render: (l) => <CellStack primary={l.full_name} secondary={l.learner_code} /> },
                  { key: "days", label: "Class days", align: "right", render: (l) => num(l.summary.working_days) },
                  { key: "p", label: "Present", align: "right", render: (l) => num(l.summary.present) },
                  { key: "l", label: "Late", align: "right", render: (l) => num(l.summary.late) },
                  { key: "a", label: "Absent", align: "right", render: (l) => num(l.summary.absent) },
                  { key: "o", label: "On leave", align: "right", render: (l) => num(l.summary.on_leave) },
                  { key: "c", label: "Counted", align: "right", render: (l) => num(l.summary.countable_days) },
                  { key: "pct", label: "Attendance", align: "right", render: (l) => <Box component="span" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{pct(l.summary.percentage)}</Box> },
                ]}
                card={(l) => ({
                  primary: l.full_name,
                  secondary: countsText(l.summary),
                  end: <PctEnd value={l.summary.percentage} />,
                })}
              />
            )}
          </Box>
        </Box>
      )}
    </Async>
  );
}

function PctEnd({ value }) {
  return (
    <Typography variant="subtitle1" sx={{ fontVariantNumeric: "tabular-nums" }}>
      {pct(value)}
    </Typography>
  );
}

function StatusEnd({ row }) {
  return row.status ? (
    <StatusChip status={row.status} showLabel size="small" />
  ) : (
    <Typography variant="body2" color="text.secondary">
      {row.status_label}
    </Typography>
  );
}

function DailyReport({ batch, date }) {
  const state = useApi(batch ? "/api/reports/daily" : null, { batch_id: batch, date });
  return (
    <Async state={state} loading={<ReportLoading />}>
      {(rep) => (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {rep.is_class_day && (
            <KpiStrip
              items={[
                { label: "Present", value: rep.counts.present },
                { label: "Late", value: rep.counts.late },
                { label: "Absent", value: rep.counts.absent },
                { label: "On leave", value: rep.counts.on_leave },
              ]}
            />
          )}
          {!rep.is_class_day ? (
            <EmptyState>{rep.batch.name} has no class on {nice(date)}. Pick a class day to see who was in.</EmptyState>
          ) : !rep.rows.length ? (
            <EmptyState>Nobody was enrolled in {rep.batch.name} on {nice(date)}. Learners appear here once they join the batch.</EmptyState>
          ) : (
            <Box>
              <GroupTitle count={rep.rows.length} countUnit={rep.rows.length === 1 ? "learner" : "learners"}>
                {nice(date)}
              </GroupTitle>
              <DataTable
                label={`${rep.batch.name} on ${nice(date)}`}
                rows={rep.rows}
                rowKey={(r) => r.learner_id}
                columns={[
                  { key: "name", label: "Learner", render: (r) => <CellStack primary={r.full_name} secondary={r.learner_code} /> },
                  { key: "half", label: "Leave", render: (r) => (r.half_day_leave ? "Half-day leave" : "") },
                  { key: "status", label: "Status", align: "right", render: (r) => <StatusEnd row={r} /> },
                ]}
                card={(r) => ({
                  primary: r.full_name,
                  secondary: [r.learner_code, r.half_day_leave && "Half-day leave"].filter(Boolean).join(" · "),
                  end: <StatusEnd row={r} />,
                })}
              />
            </Box>
          )}
        </Box>
      )}
    </Async>
  );
}

function IndividualReport({ learnerId, month }) {
  const state = useApi(learnerId ? "/api/reports/individual" : null, { learner_id: learnerId, month: month || undefined });
  return (
    <Async state={state} loading={<ReportLoading />}>
      {(rep) => (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Summary
            batchId={rep.batches[0]?.batch.id}
            head={
              <Box>
                <Typography variant="subtitle1" sx={{ overflowWrap: "anywhere" }}>
                  {rep.learner.full_name}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                  {[rep.learner.learner_code, rep.batches.map((b) => b.batch.name).join(", "), month && monthLabel(month)].filter(Boolean).join(" · ")}
                </Typography>
              </Box>
            }
            value={pct(rep.overall.percentage)}
            sentence={counted(rep.overall)}
            counts={countCells(rep.overall)}
          />
          <Box>
            <GroupTitle count={rep.history.length} countUnit={rep.history.length === 1 ? "class day" : "class days"}>
              Day by day
            </GroupTitle>
            {!rep.history.length ? (
              <EmptyState>Class days for {rep.learner.full_name} will appear here once the register is marked.</EmptyState>
            ) : (
              <DataTable
                label={`Class days for ${rep.learner.full_name}`}
                rows={rep.history.slice(0, 60)}
                rowKey={(h) => `${h.date}-${h.batch_id}`}
                columns={[
                  { key: "date", label: "Date", nowrap: true, render: (h) => nice(h.date) },
                  { key: "batch", label: "Batch", render: (h) => <BatchLabel batchId={h.batch_id} name={h.batch_name} /> },
                  { key: "half", label: "Leave", render: (h) => (h.half_day_leave ? "Half-day leave" : "") },
                  { key: "status", label: "Status", align: "right", render: (h) => <StatusEnd row={h} /> },
                ]}
                card={(h) => ({
                  primary: nice(h.date),
                  secondary: [h.batch_name, h.half_day_leave && "Half-day leave"].filter(Boolean).join(" · "),
                  end: <StatusEnd row={h} />,
                })}
              />
            )}
          </Box>
        </Box>
      )}
    </Async>
  );
}

function BatchWiseReport({ month }) {
  const state = useApi("/api/reports/batch-wise", { month });

  return (
    <Async state={state} loading={<ReportLoading />}>
      {(rep) => (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Summary
            head={
              <Typography variant="subtitle1">All batches · {monthLabel(month)}</Typography>
            }
            value={pct(rep.totals.percentage)}
            sentence={counted(rep.totals)}
            counts={countCells(rep.totals)}
          />
          <Box>
            <GroupTitle count={rep.rows.length} countUnit={rep.rows.length === 1 ? "batch" : "batches"}>
              Batches
            </GroupTitle>
            {!rep.rows.length ? (
              <EmptyState>Active and completed batches will appear here with their numbers for {monthLabel(month)}.</EmptyState>
            ) : (
              <DataTable
                label="Attendance by batch"
                rows={rep.rows}
                rowKey={(r) => r.batch.id}
                columns={[
                  { key: "batch", label: "Batch", render: (r) => <CellStack primary={<BatchLabel batchId={r.batch.id} name={r.batch.name} />} secondary={r.batch.code} /> },
                  { key: "n", label: "Learners", align: "right", render: (r) => num(r.learners) },
                  { key: "p", label: "Present", align: "right", render: (r) => num(r.summary.present) },
                  { key: "l", label: "Late", align: "right", render: (r) => num(r.summary.late) },
                  { key: "a", label: "Absent", align: "right", render: (r) => num(r.summary.absent) },
                  { key: "o", label: "On leave", align: "right", render: (r) => num(r.summary.on_leave) },
                  { key: "pct", label: "Attendance", align: "right", render: (r) => <Box component="span" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{pct(r.summary.percentage)}</Box> },
                ]}
                card={(r) => ({
                  primary: (
                    <Typography variant="body1" sx={{ fontWeight: 500 }}>
                      <BatchLabel batchId={r.batch.id} name={r.batch.name} />
                    </Typography>
                  ),
                  secondary: `${r.learners} ${r.learners === 1 ? "learner" : "learners"} · ${countsText(r.summary)}`,
                  end: <PctEnd value={r.summary.percentage} />,
                })}
              />
            )}
          </Box>
        </Box>
      )}
    </Async>
  );
}

// Shaped like the report: the summary card, then rows.
function ReportLoading() {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 8 }} aria-busy="true" aria-label="Loading report">
      <Skeleton variant="rounded" height={220} sx={(t) => ({ borderRadius: `${t.radius.card}px` })} />
      <LoadingRows rows={6} />
    </Box>
  );
}

export default function Reports() {
  const [params, setParams] = useSearchParams();
  const mode = params.get("mode") || "monthly";
  const batchesState = useApi("/api/batches");
  const learnersState = useApi(mode === "individual" ? "/api/learners" : null);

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
  const { busy, run } = useAction();

  useEffect(() => {
    document.title = "Reports · Calibo Attendance";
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

  const canExport =
    (mode === "batch-wise") ||
    ((mode === "monthly" || mode === "daily") && Boolean(batch)) ||
    (mode === "individual" && Boolean(learner));

  return (
    <>
      <PageHeader
        title="Reports"
        subline="Straight from the register. Download any view as Excel or CSV."
        actions={
          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
            <Button variant="outlined" disabled={!canExport || busy} onClick={() => exportFile("csv")}>
              CSV
            </Button>
            <Button
              variant="contained"
              disabled={!canExport || busy}
              onClick={() => exportFile("xlsx")}
              startIcon={<Download size={18} strokeWidth={1.5} aria-hidden />}
            >
              Export Excel
            </Button>
          </Box>
        }
      />

      <Async state={batchesState} loading={<LoadingRows rows={4} />}>
        {() =>
          !batches.length ? (
            <EmptyState>Reports appear here once a batch exists and its register is marked.</EmptyState>
          ) : (
            <>
              <FilterBar>
                <Segmented
                  label="Report type"
                  value={mode}
                  onChange={(v) => set({ mode: v === "monthly" ? "" : v })}
                  options={[
                    { value: "monthly", label: "Monthly" },
                    { value: "daily", label: "Daily" },
                    { value: "individual", label: "Individual" },
                    { value: "batch-wise", label: "Batch-wise" },
                  ]}
                />
                {(mode === "monthly" || mode === "daily") && (
                  <BatchSelect
                    batches={batches}
                    value={batch}
                    onChange={(v) => set({ batch: v })}
                    sx={{ flex: { xs: "1 1 180px", sm: "0 1 260px" } }}
                  />
                )}
                {mode === "individual" && (
                  <TextField
                    select
                    label="Learner"
                    value={learner}
                    onChange={(e) => set({ learner: e.target.value })}
                    sx={{ minWidth: 240, flex: { xs: "1 1 100%", sm: "0 1 280px" } }}
                  >
                    {learners.map((l) => (
                      <MenuItem key={l.learner_id} value={String(l.learner_id)}>
                        {l.full_name} ({l.learner_code})
                      </MenuItem>
                    ))}
                  </TextField>
                )}
                {mode === "daily" ? (
                  <TextField
                    label="Date"
                    type="date"
                    value={date}
                    onChange={(e) => e.target.value && set({ date: e.target.value })}
                    slotProps={{ htmlInput: { max: todayIso() } }}
                    sx={{ flex: { xs: "1 1 140px", sm: "0 0 180px" } }}
                  />
                ) : (
                  <MonthStepper value={month} onChange={(m) => set({ month: m })} />
                )}
              </FilterBar>

              {mode === "monthly" && <MonthlyReport batch={batch} month={month} />}
              {mode === "daily" && <DailyReport batch={batch} date={date} />}
              {mode === "individual" &&
                (learnersState.loading && !learners.length ? (
                  <ReportLoading />
                ) : !learners.length ? (
                  <EmptyState>Learner reports appear here once learners are added to a batch.</EmptyState>
                ) : (
                  <IndividualReport learnerId={learner} month={month} />
                ))}
              {mode === "batch-wise" && <BatchWiseReport month={month} />}
            </>
          )
        }
      </Async>
    </>
  );
}
