// Trainer · Overview (V5TTodayDesk, V5TToday*). "Which batch now, and what needs me?"
// The attendance hero (all my batches this month, combined on the server; the one line chart: class
// days this month when the API sends them, months for 3M/6M/ALL), my batches today with each batch's
// % this month, today's totals, the leave requests waiting (Approve / Reject), and the dark card for
// the next roll call. Every % is from the API (attendance_calc).
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import PageHeader from "../../ui/PageHeader";
import HeroCard from "../../ui/HeroCard";
import { DarkActionCard, PastelCard, PastelRow } from "../../ui/Cards";
import DataTable from "../../ui/DataTable";
import { DropdownPill, KeepWords, Pill, SectionHead, StatusText } from "../../ui/bits";
import { EmptyLine, ErrorState, ScreenSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { clockLabel, monthLabel, nice } from "../../lib/dates";
import Typography from "@mui/material/Typography";
import { RANGES, useMonthlyPoints } from "../../lib/useRangeChart";
import LeaveRequest, { leaveDates, leaveLength, useDecide } from "../shared/LeaveRequest";
import { pct, shortBatchName } from "../../lib/labels";

const startedBy = (b) => {
  const [h, m] = (b.class_start_time || "00:00").split(":").map(Number);
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
};

function batchCard(b) {
  const n = b.counts?.expected;
  if (!b.is_class_day) {
    return { fill: "lavender", sub: "no class today", mark: "waiting", note: "off" };
  }
  if (b.fully_marked) {
    return { fill: "mint", sub: `${n} learners · done`, mark: "present", note: `${b.counts.present + b.counts.late} present` };
  }
  return { fill: "butter", sub: `${n} learners · ${clockLabel(b.class_start_time).replace(" ", "\u00a0")}`, mark: "waiting", note: "due", to: `/trainer/roll-call/${b.batch_id}` };
}

export default function TrainerToday() {
  const mode = useMode();
  const navigate = useNavigate();
  const dash = useApi("/api/dashboard/trainer");
  const leaves = useApi("/api/leaves", { status: "PENDING" });
  const [batch, setBatch] = useState("");
  const [open, setOpen] = useState(null);
  const [declining, setDeclining] = useState(false);
  const [range, setRange] = useState(null);
  const { busy, decide } = useDecide(() => {
    leaves.reload();
    dash.reload();
  });
  const d = dash.data;
  // 1M needs the class days of this month (month_days); without them the chart starts at 3M.
  const hasDays = Boolean(d?.month_days?.length);
  const shownRange = range || (hasDays ? "1M" : "3M");
  const monthly = useMonthlyPoints(shownRange, d?.date?.slice(0, 7), null, (ym) => `/trainer/reports?month=${ym}`);

  const rows = useMemo(
    () => (leaves.data || []).filter((l) => !batch || String(l.batch_id) === batch).sort((a, b) => a.from_date.localeCompare(b.from_date)),
    [leaves.data, batch],
  );

  if (dash.error) return <><PageHeader title="Overview" /><ErrorState error={dash.error} onRetry={dash.reload} /></>;
  if (!d) return <><PageHeader title="Overview" /><ScreenSkeleton /></>;

  const due = d.today.filter((b) => b.is_class_day && !b.fully_marked).sort((a, b) => a.class_start_time.localeCompare(b.class_start_time));
  const next = due[0];
  const monthName = monthLabel(d.date.slice(0, 7)).split(" ")[0];
  const m = d.month_all;
  const canDecide = d.can_decide_leave;
  const pctOf = Object.fromEntries(d.month.map((x) => [x.batch_id, x.summary]));
  const learners = d.today.reduce((n, b) => n + (b.counts?.expected || 0), 0);
  const todayCounts = d.today.reduce(
    (acc, b) => (b.counts ? { present: acc.present + b.counts.present, late: acc.late + (b.counts.late || 0), absent: acc.absent + b.counts.absent, leave: acc.leave + (b.counts.on_leave || 0) } : acc),
    { present: 0, late: 0, absent: 0, leave: 0 },
  );
  const points =
    shownRange === "1M"
      ? (d.month_days || []).map((x) => ({ key: x.date, label: nice(x.date, { weekday: "short", day: "numeric" }), tip: nice(x.date), value: x.percentage, counts: x.present != null ? x : { attended: x.attended, countable_days: x.countable_days }, href: `/trainer/history?month=${x.date.slice(0, 7)}` }))
      : monthly || [];

  const hero = (
    <Box component="section" aria-labelledby="att-h" sx={{ minWidth: 0 }}>
      <SectionHead title="Attendance" id="att-h" />
      <HeroCard
        label="Attendance of my batches this month"
        value={m?.percentage ?? null}
        sub={`${monthName} so far · ${d.month.length} ${d.month.length === 1 ? "batch" : "batches"}${learners ? ` · ${learners} learners` : ""}${m?.countable_days ? ` · ${m.attended} of ${m.countable_days} marks` : ""}`}
        countKey="trainer-month"
        to="/trainer/reports"
        toLabel="Open reports"
        chart={{ type: "line", points }}
        ranges={hasDays ? RANGES : RANGES.filter((r) => r.value !== "1M")}
        range={shownRange}
        onRange={setRange}
      />
    </Box>
  );

  const cards = (
    <Box component="section" aria-labelledby="today-h" sx={{ minWidth: 0 }}>
      <SectionHead title={mode === "phone" ? "Your batches" : "Your batches today"} id="today-h" />
      {d.today.length ? (
        <PastelRow label="Your batches today" height="auto" sx={{ "@container (min-width: 840px)": { height: 236 } }}>
          {d.today.map((b) => {
            const c = batchCard(b);
            return (
              <PastelCard key={b.batch_id} fill={c.fill} value={<KeepWords text={b.name} />} word="" sub={`${c.sub} · ${pct(pctOf[b.batch_id]?.percentage)} in ${monthName}`} mark={c.mark} note={c.note} to={c.to || `/trainer/history?batch=${b.batch_id}`} toLabel={c.to ? `Take roll call for ${b.name}` : `History of ${b.name}`} />
            );
          })}
        </PastelRow>
      ) : (
        <EmptyLine>No active batches yet.</EmptyLine>
      )}
      {d.today.length > 0 && (
        <Typography variant="caption" component="p" sx={{ mt: 2.5 }}>
          Today: {todayCounts.present} present · {todayCounts.late} late · {todayCounts.absent} absent · {todayCounts.leave} on leave · {d.pending_leaves} {d.pending_leaves === 1 ? "leave" : "leaves"} waiting
        </Typography>
      )}
    </Box>
  );

  const dark = next ? (
    <DarkActionCard
      headline={["Roll call for", shortBatchName(next.name) || next.code, startedBy(next) ? "is due now" : `\nstarts at ${clockLabel(next.class_start_time)}`]}
      body={`${next.counts.expected} learners · everyone starts Present`}
      action={{ label: "Take roll call", to: `/trainer/roll-call/${next.batch_id}` }}
      minHeight={{ xs: 196, lg: 290 }}
    />
  ) : null;

  const table = (
    <Box component="section" aria-labelledby="lv-h" sx={{ minWidth: 0 }}>
      <SectionHead title="Leave requests" count={mode === "phone" && rows.length ? rows.length : undefined} id="lv-h">
        {mode !== "phone" && d.month.length > 1 && (
          <DropdownPill label="Batch" value={batch} onChange={setBatch} options={[{ value: "", label: "All batches" }, ...d.month.map((b) => ({ value: String(b.batch_id), label: b.name }))]} />
        )}
        {mode !== "phone" && <Pill onClick={() => navigate("/trainer/leaves")}>See all</Pill>}
      </SectionHead>
      <DataTable
        label="Leave requests waiting"
        rows={rows.slice(0, 6)}
        onRowClick={(l) => {
          setDeclining(false);
          setOpen(l);
        }}
        lead={(l) => ({ name: l.learner_name, title: l.learner_name, sub: mode === "phone" ? `${leaveDates(l)} · ${leaveLength(l)}` : l.batch_name })}
        leadLabel="Learner"
        leadWidth="1.6fr"
        trail="act"
        columns={[
          { key: "date", label: "Date", width: "1fr", render: (l) => leaveDates(l) },
          { key: "len", label: "Length", width: "0.6fr", hide: "hybrid", render: (l) => leaveLength(l) },
          { key: "reason", label: "Reason", width: "1.3fr", hide: "hybrid", render: (l) => <Box component="span" title={l.reason} sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.reason}</Box> },
          {
            key: "act",
            label: "",
            width: canDecide ? "1.25fr" : "0.7fr",
            align: "right",
            render: (l) =>
              canDecide && mode !== "phone" ? (
                <Box sx={{ display: "flex", gap: 1.5 }} onClick={(e) => e.stopPropagation()}>
                  <Pill dark height={32} disabled={busy} onClick={() => decide(l, true)}>
                    Approve
                  </Pill>
                  <Pill
                    height={32}
                    disabled={busy}
                    onClick={() => {
                      setDeclining(true);
                      setOpen(l);
                    }}
                  >
                    Reject
                  </Pill>
                </Box>
              ) : (
                <StatusText tone="late">Waiting</StatusText>
              ),
          },
        ]}
        empty={<EmptyLine>No leave waiting.</EmptyLine>}
      />
    </Box>
  );

  return (
    <>
      <PageHeader title="Overview" />
      <Box sx={{ display: "flex", flexDirection: "column", gap: { xs: 6, lg: 8.5 }, containerType: "inline-size" }}>
        {mode === "phone" && dark}
        <Box sx={{ display: "grid", gap: { xs: 6, lg: 7 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 840px)": { gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1fr)" } }}>
          {mode !== "phone" && hero}
          {cards}
        </Box>
        <Box sx={{ display: "grid", gap: { xs: 6, lg: 7 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 980px)": { gridTemplateColumns: dark ? "minmax(0, 1fr) minmax(340px, 0.42fr)" : "minmax(0, 1fr)" }, alignItems: "start" }}>
          {table}
          {mode !== "phone" && dark && <Box sx={{ maxWidth: 560, "@container (min-width: 980px)": { maxWidth: "none" } }}>{dark}</Box>}
        </Box>
        {mode === "phone" && hero}
      </Box>
      <LeaveRequest
        leave={open}
        onClose={() => setOpen(null)}
        onDone={() => {
          setOpen(null);
          leaves.reload();
          dash.reload();
        }}
        canDecide={canDecide}
        startDeclining={declining}
      />
    </>
  );
}
