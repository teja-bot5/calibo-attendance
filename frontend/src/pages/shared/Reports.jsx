// Reports · shared by admin and trainer. "What are the verified attendance numbers?"
// Modes: Monthly, Daily, Individual learner, Batch-wise. Exports CSV and Excel using the JWT client.
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { Download } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import KpiStrip from "../../components/KpiStrip";
import StatusChip from "../../components/StatusChip";
import EmptyState from "../../components/EmptyState";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { BatchSelect, FilterBar, MonthStepper, Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { download } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { nice, thisMonth, todayIso } from "../../lib/dates";
import { pct } from "../../lib/labels";

function TableBox({ children }) {
  return (
    <Box
      sx={(t) => ({
        bgcolor: "background.paper",
        border: `1px solid ${t.palette.divider}`,
        borderRadius: `${t.radius.card}px`,
        overflowX: "auto",
      })}
    >
      {children}
    </Box>
  );
}

function MonthlyReport({ batch, month }) {
  const t = useTheme();
  const desktop = useMediaQuery(t.breakpoints.up("md"), { noSsr: true });
  const state = useApi(batch ? "/api/reports/monthly" : null, { batch_id: batch, month });

  return (
    <Async state={state} loading={<LoadingRows rows={6} />}>
      {(rep) => (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <KpiStrip
            items={[
              { label: "Batch attendance", value: pct(rep.totals.percentage), note: rep.totals.countable_days ? `${rep.totals.attended} of ${rep.totals.countable_days}` : undefined },
              { label: "Present", value: rep.totals.present },
              { label: "Late", value: rep.totals.late },
              { label: "Absent", value: rep.totals.absent },
            ]}
          />
          {rep.days_not_marked.length > 0 && (
            <Typography variant="body2" color="text.secondary">
              Includes {rep.days_not_marked.length} class {rep.days_not_marked.length === 1 ? "day" : "days"} not marked yet. Unmarked days don't count against attendance.
            </Typography>
          )}
          {!rep.learners.length ? (
            <EmptyState>No learners in this batch for {month}.</EmptyState>
          ) : desktop ? (
            <TableBox>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Learner</TableCell>
                    <TableCell align="right">Class days</TableCell>
                    <TableCell align="right">Present</TableCell>
                    <TableCell align="right">Late</TableCell>
                    <TableCell align="right">Absent</TableCell>
                    <TableCell align="right">On leave</TableCell>
                    <TableCell align="right">Counted</TableCell>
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
                      <TableCell align="right">{l.summary.working_days}</TableCell>
                      <TableCell align="right">{l.summary.present}</TableCell>
                      <TableCell align="right">{l.summary.late}</TableCell>
                      <TableCell align="right">{l.summary.absent}</TableCell>
                      <TableCell align="right">{l.summary.on_leave}</TableCell>
                      <TableCell align="right">{l.summary.countable_days}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 600 }}>
                        {pct(l.summary.percentage)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableBox>
          ) : (
            <ListCard>
              {rep.learners.map((l) => (
                <Row
                  key={l.learner_id}
                  primary={l.full_name}
                  secondary={`${l.summary.present} present · ${l.summary.late} late · ${l.summary.absent} absent · ${l.summary.on_leave} on leave`}
                  end={
                    <Typography variant="subtitle1" sx={{ fontVariantNumeric: "tabular-nums" }}>
                      {pct(l.summary.percentage)}
                    </Typography>
                  }
                />
              ))}
            </ListCard>
          )}
        </Box>
      )}
    </Async>
  );
}

function DailyReport({ batch, date }) {
  const state = useApi(batch ? "/api/reports/daily" : null, { batch_id: batch, date });
  return (
    <Async state={state} loading={<LoadingRows rows={6} />}>
      {(rep) => (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <KpiStrip
            items={[
              { label: "Present", value: rep.counts.present },
              { label: "Late", value: rep.counts.late },
              { label: "Absent", value: rep.counts.absent },
              { label: "On leave", value: rep.counts.on_leave },
            ]}
          />
          {!rep.is_class_day ? (
            <EmptyState>No class scheduled on {nice(date)} for {rep.batch.name}.</EmptyState>
          ) : !rep.rows.length ? (
            <EmptyState>No learners enrolled on {nice(date)}.</EmptyState>
          ) : (
            <ListCard sx={{ maxWidth: 840 }}>
              {rep.rows.map((r) => (
                <Row
                  key={r.learner_id}
                  primary={r.full_name}
                  secondary={[r.learner_code, r.half_day_leave && "Half-day leave"].filter(Boolean).join(" · ")}
                  end={
                    r.status ? (
                      <StatusChip status={r.status} showLabel size="small" />
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        {r.status_label}
                      </Typography>
                    )
                  }
                />
              ))}
            </ListCard>
          )}
        </Box>
      )}
    </Async>
  );
}

function IndividualReport({ learnerId, month }) {
  const state = useApi(learnerId ? "/api/reports/individual" : null, { learner_id: learnerId, month: month || undefined });
  return (
    <Async state={state} loading={<LoadingRows rows={6} />}>
      {(rep) => (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 840 }}>
          <Box>
            <Typography variant="h2">{rep.learner.full_name}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {rep.learner.learner_code} · {rep.learner.email}
            </Typography>
          </Box>
          <KpiStrip
            items={[
              { label: "Attendance", value: pct(rep.overall.percentage), note: rep.overall.countable_days ? `${rep.overall.attended} of ${rep.overall.countable_days}` : undefined },
              { label: "Present", value: rep.overall.present },
              { label: "Late", value: rep.overall.late },
              { label: "Absent", value: rep.overall.absent },
            ]}
          />
          {!rep.history.length ? (
            <EmptyState>No class days recorded in this period.</EmptyState>
          ) : (
            <ListCard>
              {rep.history.slice(0, 60).map((h) => (
                <Row
                  key={`${h.date}-${h.batch_id}`}
                  primary={nice(h.date)}
                  secondary={[h.batch_name, h.half_day_leave && "Half-day leave"].filter(Boolean).join(" · ")}
                  end={
                    h.status ? (
                      <StatusChip status={h.status} showLabel size="small" />
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        {h.status_label}
                      </Typography>
                    )
                  }
                />
              ))}
            </ListCard>
          )}
        </Box>
      )}
    </Async>
  );
}

function BatchWiseReport({ month }) {
  const t = useTheme();
  const desktop = useMediaQuery(t.breakpoints.up("md"), { noSsr: true });
  const state = useApi("/api/reports/batch-wise", { month });

  return (
    <Async state={state} loading={<LoadingRows rows={4} />}>
      {(rep) => (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <KpiStrip
            items={[
              { label: "Overall attendance", value: pct(rep.totals.percentage), note: rep.totals.countable_days ? `${rep.totals.attended} of ${rep.totals.countable_days}` : undefined },
              { label: "Present", value: rep.totals.present },
              { label: "Late", value: rep.totals.late },
              { label: "Absent", value: rep.totals.absent },
            ]}
          />
          {!rep.rows.length ? (
            <EmptyState>No active or completed batches for this month.</EmptyState>
          ) : desktop ? (
            <TableBox>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Batch</TableCell>
                    <TableCell align="right">Learners</TableCell>
                    <TableCell align="right">Present</TableCell>
                    <TableCell align="right">Late</TableCell>
                    <TableCell align="right">Absent</TableCell>
                    <TableCell align="right">On leave</TableCell>
                    <TableCell align="right">Attendance</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rep.rows.map((r) => (
                    <TableRow key={r.batch.id}>
                      <TableCell>
                        <Typography variant="body1" sx={{ fontWeight: 500 }}>
                          {r.batch.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {r.batch.code}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{r.learners}</TableCell>
                      <TableCell align="right">{r.summary.present}</TableCell>
                      <TableCell align="right">{r.summary.late}</TableCell>
                      <TableCell align="right">{r.summary.absent}</TableCell>
                      <TableCell align="right">{r.summary.on_leave}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 600 }}>
                        {pct(r.summary.percentage)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableBox>
          ) : (
            <ListCard>
              {rep.rows.map((r) => (
                <Row
                  key={r.batch.id}
                  primary={r.batch.name}
                  secondary={`${r.learners} learners · ${r.summary.present} present · ${r.summary.absent} absent`}
                  end={
                    <Typography variant="subtitle1" sx={{ fontVariantNumeric: "tabular-nums" }}>
                      {pct(r.summary.percentage)}
                    </Typography>
                  }
                />
              ))}
            </ListCard>
          )}
        </Box>
      )}
    </Async>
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
        subline="Numbers straight from the live register, ready to download as Excel or CSV."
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
            <EmptyState>Reports appear once there is at least one batch.</EmptyState>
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
                    sx={{ flex: { xs: "1 1 100%", sm: "0 1 260px" } }}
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
                    sx={{ minWidth: 180 }}
                  />
                ) : (
                  <MonthStepper value={month} onChange={(m) => set({ month: m })} />
                )}
              </FilterBar>

              {mode === "monthly" && <MonthlyReport batch={batch} month={month} />}
              {mode === "daily" && <DailyReport batch={batch} date={date} />}
              {mode === "individual" && <IndividualReport learnerId={learner} month={month} />}
              {mode === "batch-wise" && <BatchWiseReport month={month} />}
            </>
          )
        }
      </Async>
    </>
  );
}
