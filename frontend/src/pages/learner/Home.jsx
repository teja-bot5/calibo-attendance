// Learner · Overview (V5LHome*). "How is my attendance, and was I marked?"
// The attendance hero (this month's % from the API, with a chart of earlier months or weeks), this
// week's pastel cards (here / late / leave), the class days table, and the "Need a day off?" card.
// Every % comes from /api/attendance/summary (attendance_calc). Same ink for every value.
import { useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import { AlignLeft, Check, Sparkles, Waypoints } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import HeroCard from "../../ui/HeroCard";
import { PastelCard, PastelRow } from "../../ui/Cards";
import DataTable from "../../ui/DataTable";
import { DropdownPill, SectionHead } from "../../ui/bits";
import { EmptyLine, EmptyState, ErrorState, ScreenSkeleton } from "../../ui/States";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { addDays, clockLabel, monthLabel, nice, parseIso, shiftMonth } from "../../lib/dates";
import { DayOffCard, DayStatus } from "./shared";

const RANGES = [
  { value: "1M", label: "1M" },
  { value: "3M", label: "3M" },
  { value: "6M", label: "6M" },
  { value: "ALL", label: "ALL" },
];
// A different icon per row, as in the design; it carries no meaning.
const ROW_ICONS = [Sparkles, AlignLeft, Waypoints, Check];

const monthStart = (ym) => `${ym}-01`;
const monthEnd = (ym) => addDays(monthStart(shiftMonth(ym, 1)), -1);
const later = (a, b) => (a > b ? a : b);
const earlier = (a, b) => (a < b ? a : b);
const short = (d) => nice(d, { weekday: "short", day: "numeric" });
const mondayOf = (d) => addDays(d, -((parseIso(d).getDay() + 6) % 7));
const monthShort = (ym) => parseIso(monthStart(ym)).toLocaleDateString("en-IN", { month: "short" });

/** The chart's periods for a range: weeks for 1M, months otherwise, never before the batch began. */
function periodsFor(range, today, batchStart) {
  if (range === "1M") {
    const out = [];
    for (let i = 4; i >= 0; i -= 1) {
      const from = addDays(mondayOf(today), -7 * i);
      const to = earlier(addDays(from, 6), today);
      if (to < batchStart) continue;
      out.push({ start: later(from, batchStart), end: to, label: nice(from, { day: "numeric", month: "short" }), tip: `Week of ${nice(from, { day: "numeric", month: "short" })}` });
    }
    return out;
  }
  const thisYm = today.slice(0, 7);
  const firstYm = batchStart.slice(0, 7);
  const back = { "3M": 2, "6M": 5 }[range];
  let ym = back == null ? firstYm : later(shiftMonth(thisYm, -back), firstYm);
  const out = [];
  while (ym <= thisYm) {
    out.push({ start: later(monthStart(ym), batchStart), end: earlier(monthEnd(ym), today), label: monthShort(ym), tip: monthShort(ym) });
    ym = shiftMonth(ym, 1);
  }
  return out;
}

function useChart(lid, batch, today, range) {
  const [state, setState] = useState({ key: null, points: null });
  const key = `${lid}:${range}:${today}`;
  useEffect(() => {
    if (!lid || !batch) return undefined;
    let live = true;
    const periods = periodsFor(range, today, batch.start_date);
    Promise.all(
      periods.map((p) =>
        api(`/api/attendance/summary/${lid}`, { params: { batch_id: batch.id, start: p.start, end: p.end } })
          .then((s) => ({ label: p.label, tip: p.tip, value: s.percentage }))
          .catch(() => ({ label: p.label, tip: p.tip, value: null })),
      ),
    ).then((points) => live && setState({ key, points }));
    return () => {
      live = false;
    };
  }, [lid, batch, today, range, key]);
  return state.key === key ? state.points : null;
}

export default function LearnerHome() {
  const dash = useApi("/api/dashboard/learner");
  const d = dash.data;
  const lid = d?.learner_id;
  const batch = d?.batch;
  const today = d?.date;
  const thisYm = today?.slice(0, 7);

  const month = useApi(lid && batch ? `/api/attendance/summary/${lid}` : null, batch ? { batch_id: batch.id, start: later(monthStart(thisYm), batch.start_date), end: today } : undefined);
  const leaves = useApi(batch ? "/api/leaves" : null);

  const monthsIn = batch ? (Number(thisYm.slice(0, 4)) - Number(batch.start_date.slice(0, 4))) * 12 + Number(thisYm.slice(5)) - Number(batch.start_date.slice(5, 7)) : 0;
  const [range, setRange] = useState(null);
  const shownRange = range || (monthsIn >= 1 ? "6M" : "1M");
  const points = useChart(lid, batch, today, shownRange);

  const [period, setPeriod] = useState("week");
  const [only, setOnly] = useState("all");

  const week = useMemo(() => {
    if (!d?.recent) return { here: [], late: [] };
    const mon = mondayOf(today);
    const days = d.recent.filter((r) => r.date >= mon && r.date <= today);
    return { here: days.filter((r) => r.status === "PRESENT"), late: days.filter((r) => r.status === "LATE") };
  }, [d, today]);

  const upcoming = useMemo(
    () =>
      (leaves.data || [])
        .filter((l) => (l.status === "APPROVED" || l.status === "PENDING") && l.to_date >= today)
        .sort((a, b) => a.from_date.localeCompare(b.from_date)),
    [leaves.data, today],
  );

  const rows = useMemo(() => {
    if (!d?.recent) return [];
    const mon = today ? mondayOf(today) : "";
    return d.recent
      .filter((r) => (period === "week" ? r.date >= mon : true))
      .filter((r) => {
        if (only === "all") return true;
        if (only === "NONE") return !r.status;
        return r.status === only;
      })
      .map((r, i) => ({ ...r, icon: ROW_ICONS[i % ROW_ICONS.length] }));
  }, [d, period, only, today]);

  if (dash.error) {
    return (
      <>
        <PageHeader title="Overview" />
        <ErrorState error={dash.error} onRetry={dash.reload} />
      </>
    );
  }
  if (!d) {
    return (
      <>
        <PageHeader title="Overview" />
        <ScreenSkeleton />
      </>
    );
  }
  if (!batch) {
    return (
      <>
        <PageHeader title="Overview" />
        <EmptyState title="Your classes start soon">
          You aren&apos;t in a batch yet. Your attendance shows here once the academy adds you to one.
        </EmptyState>
      </>
    );
  }

  const s = month.data;
  const monthName = monthLabel(thisYm).split(" ")[0];
  const heroSub = !s
    ? `${monthName} so far`
    : s.countable_days
      ? `${monthName} so far · ${s.attended} of ${s.countable_days} class days`
      : `${monthName} so far · no marked class days yet`;
  const className = batch.course_name || batch.name;
  const time = clockLabel(batch.class_start_time);
  const firstLeave = upcoming[0];

  const hero = (
    <Box component="section" aria-labelledby="att-h" sx={{ minWidth: 0 }}>
      <SectionHead title="Attendance" id="att-h" />
      <HeroCard
        label="Attendance this month"
        value={s ? s.percentage : null}
        sub={heroSub}
        countKey={`learner${lid}`}
        to="/learner/calendar"
        toLabel="Open the calendar"
        chart={{ type: "area", points: points || [] }}
        ranges={RANGES}
        range={shownRange}
        onRange={setRange}
      />
    </Box>
  );

  const cards = (
    <Box component="section" aria-labelledby="week-h" sx={{ minWidth: 0 }}>
      <SectionHead title="This week" id="week-h" />
      <PastelRow label="This week" height={{ xs: 150, sm: 170 }} sx={{ "@container (min-width: 840px)": { height: 236 } }}>
        <PastelCard
          fill="mint"
          value={week.here.length}
          word={week.here.length === 1 ? "day" : "days"}
          sub={week.here.length ? `Here · ${week.here.map((r) => short(r.date)).join(", ")}` : "No days marked here yet"}
          mark="present"
          note="this week"
          to="/learner/calendar"
          toLabel="Open the calendar"
        />
        <PastelCard
          fill="butter"
          value={week.late.length}
          word="late"
          sub={week.late.length ? week.late.map((r) => short(r.date)).join(", ") : "Not late this week"}
          mark="late"
          note="this week"
          to="/learner/calendar"
          toLabel="Open the calendar"
        />
        <PastelCard
          fill="lavender"
          value={upcoming.length}
          word={upcoming.length === 1 ? "leave" : "leaves"}
          sub={firstLeave ? `${short(firstLeave.from_date)} · ${firstLeave.status === "APPROVED" ? "approved" : "waiting"}` : "None coming up"}
          mark="leave"
          note="upcoming"
          to="/learner/leaves"
          toLabel="Open your leave"
        />
      </PastelRow>
    </Box>
  );

  const table = (
    <Box component="section" aria-labelledby="classes-h" sx={{ minWidth: 0 }}>
      <SectionHead title="Your classes" id="classes-h">
        <DropdownPill
          label="Period"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "week", label: "This week" },
            { value: "recent", label: "Last 10 classes" },
          ]}
        />
        <DropdownPill
          label="Status"
          value={only}
          onChange={setOnly}
          options={[
            { value: "all", label: "All status" },
            { value: "PRESENT", label: "Here" },
            { value: "LATE", label: "Late" },
            { value: "ABSENT", label: "Away" },
            { value: "ON_LEAVE", label: "On leave" },
            { value: "NONE", label: "Not marked" },
          ]}
        />
      </SectionHead>
      <DataTable
        label="Your class days"
        rows={rows}
        rowKey={(r) => r.date}
        lead={(r) => ({ icon: r.icon, title: className, sub: batch.code ? `${batch.name} · ${batch.code}` : batch.name })}
        leadLabel="Class"
        trail="status"
        columns={[
          { key: "date", label: "Date", width: "1.2fr", render: (r) => nice(r.date, { weekday: "short", day: "numeric", month: "short" }) },
          { key: "time", label: "Time", width: "1fr", hide: "hybrid", render: () => time },
          { key: "status", label: "Status", width: "1.1fr", render: (r) => <DayStatus day={r} /> },
        ]}
        empty={<EmptyLine>{period === "week" ? "No class days to show this week yet." : "No class days match."}</EmptyLine>}
      />
    </Box>
  );

  return (
    <>
      <PageHeader title="Overview" />
      <Box sx={{ display: "flex", flexDirection: "column", gap: { xs: 6, lg: 8.5 }, containerType: "inline-size" }}>
        <Box
          sx={{
            display: "grid",
            gap: { xs: 6, lg: 7 },
            gridTemplateColumns: "minmax(0, 1fr)",
            "@container (min-width: 840px)": { gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1fr)" },
          }}
        >
          {hero}
          {cards}
        </Box>
        <Box
          sx={{
            display: "grid",
            gap: { xs: 6, lg: 7 },
            gridTemplateColumns: "minmax(0, 1fr)",
            "@container (min-width: 980px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(340px, 0.42fr)" },
            alignItems: "start",
          }}
        >
          {table}
          <Box sx={{ pt: 0.5, maxWidth: 560, "@container (min-width: 980px)": { maxWidth: "none" } }}>
            <DayOffCard mode={d.leave_approvers} trainers={batch.trainers} />
          </Box>
        </Box>
      </Box>
    </>
  );
}
