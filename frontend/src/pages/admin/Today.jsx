// Admin · Today ("Admin Today mockup v4"). "What needs me today?"
// The academy attendance hero (line chart: class days this month, or months for 3M/6M/ALL), Needs you
// (not marked / leaves waiting / requests), today's batches table (a row opens that batch's day in
// Attendance) and, only while batches are unmarked, the dark card beside it with Nudge
// (POST /api/batches/{id}/nudge). Phone: hero, Needs you (2-column grid), Not marked yet.
// Every % comes from the API (attendance_calc).
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import { Layers } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import HeroCard from "../../ui/HeroCard";
import Typography from "@mui/material/Typography";
import { DarkActionCard, PastelCard, PastelRow } from "../../ui/Cards";
import DataTable from "../../ui/DataTable";
import { KeepWords, Pill, SectionHead, StatusText } from "../../ui/bits";
import { EmptyLine, ErrorState, ScreenSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { clockLabel, hourIst, monthLabel, nice } from "../../lib/dates";
import { InfoPill, PillChoice, andList, firstName, plural } from "./_parts/bits";
import { RANGES, useMonthlyPoints } from "../../lib/useRangeChart";

// The academy checks for unmarked batches at 11:00 IST (PRODUCT.md). Before then an unmarked batch is
// status (class may not have started), not something that needs the admin.
const CHECK_HOUR = 11;

const minutesNowIst = () => {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  return now.getHours() * 60 + now.getMinutes();
};
const started = (b) => {
  const [h, m] = (b.class_start_time || "00:00").split(":").map(Number);
  return minutesNowIst() >= h * 60 + m;
};

/** Two lines at most; the full list is one click away. */
const Clamp = ({ children }) => (
  <Box component="span" title={typeof children === "string" ? children : undefined} sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "break-word" }}>
    {children}
  </Box>
);

/** Roll-call state of a batch today, as the words the table shows. */
function rollCall(b) {
  if (!b.is_class_day) return { tone: "away", text: "No class today" };
  if (!b.counts?.expected) return { tone: "away", text: "No learners" };
  if (b.fully_marked) return { tone: "here", text: "Done" };
  if (!started(b)) return { tone: "away", text: "Later today" };
  const marked = b.counts.expected - b.counts.not_marked;
  return { tone: "late", text: marked ? `${marked} of ${b.counts.expected} marked` : "Not marked" };
}


export default function AdminToday() {
  const mode = useMode();
  const phone = mode === "phone";
  const navigate = useNavigate();
  const dash = useApi("/api/dashboard/admin");
  const leaves = useApi("/api/leaves", { status: "PENDING" });
  const requests = useApi("/api/requests", { status: "PENDING" });
  const batchList = useApi("/api/batches");
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [range, setRange] = useState("1M");
  const [nudged, setNudged] = useState(false);
  const { busy, run } = useAction();
  const d = dash.data;
  const firstYm = useMemo(() => (batchList.data || []).reduce((m, b) => (!m || b.start_date < m ? b.start_date : m), null)?.slice(0, 7), [batchList.data]);
  const monthly = useMonthlyPoints(range, d?.date?.slice(0, 7), firstYm, (ym) => `/admin/reports?month=${ym}`);

  const rows = useMemo(() => {
    if (!d) return [];
    const needle = q.trim().toLowerCase();
    return d.today
      .filter((b) => filter === "all" || (b.is_class_day && !b.fully_marked && b.counts?.expected))
      .filter((b) => !needle || `${b.name} ${b.code} ${b.trainers.join(" ")}`.toLowerCase().includes(needle))
      .sort((a, b) => (a.class_start_time || "").localeCompare(b.class_start_time || ""));
  }, [d, filter, q]);

  const header = (extra) => <PageHeader title="Today" pills={d && !phone ? <InfoPill>{nice(d.date)}</InfoPill> : null} {...extra} />;
  if (dash.error) return <>{header()}<ErrorState error={dash.error} onRetry={dash.reload} /></>;
  if (!d) return <>{header()}<ScreenSkeleton /></>;

  const ny = d.needs_you;
  const early = hourIst() < CHECK_HOUR;
  const unmarked = ny.not_marked_batches;
  const waiting = leaves.data || [];
  const reqs = requests.data || [];
  const oldest = waiting.reduce((a, l) => (!a || l.from_date < a ? l.from_date : a), null);
  const fixes = reqs.filter((r) => r.type === "OLD_DAY_MARK").length;
  const resets = reqs.filter((r) => r.type === "PASSWORD_RESET").length;
  const monthName = monthLabel(d.date.slice(0, 7)).split(" ")[0];
  const days = d.month_days || [];
  // Today across every active batch (counts only; the % stays the API's).
  const todayCounts = d.today.reduce(
    (acc, b) => (b.counts ? { present: acc.present + b.counts.present, late: acc.late + (b.counts.late || 0), absent: acc.absent + b.counts.absent, leave: acc.leave + (b.counts.on_leave || 0) } : acc),
    { present: 0, late: 0, absent: 0, leave: 0 },
  );

  const nudge = async (batches) => {
    const res = await run(async () => {
      const out = [];
      for (const b of batches) out.push(await api(`/api/batches/${b.batch_id}/nudge`, { method: "POST" }));
      return out;
    }, (out) => {
      const sent = out.reduce((n, r) => n + (r?.notified || 0), 0);
      if (sent) return `Nudged ${andList(batches.flatMap((b) => b.trainers.map(firstName)))}`;
      if (out.every((r) => r?.reason === "no_trainer")) return "No trainer assigned. Assign one in Batches.";
      return "Already nudged today. They have it in their notifications.";
    });
    if (res.ok) {
      setNudged(true);
      dash.reload();
    }
  };

  const dayPoints = days.map((x) => ({
    key: x.date,
    label: nice(x.date, { weekday: "short", day: "numeric" }),
    tip: nice(x.date),
    value: x.percentage,
    counts: x.present != null ? x : { attended: x.attended, countable_days: x.countable_days },
    href: `/admin/attendance?date=${x.date}`,
  }));
  const points = range === "1M" ? dayPoints : monthly || [];

  const hero = (
    <Box component="section" aria-labelledby="att-h" sx={{ minWidth: 0 }}>
      {!phone && <SectionHead title={`Academy attendance · ${monthName}`} id="att-h" />}
      <HeroCard
        label={`Academy attendance, ${monthName}`}
        value={d.month.percentage}
        sub={
          phone
            ? `${monthName} · ${plural(d.people.active_batches, "batch", "batches")} · ${plural(d.people.active_learners, "learner")}`
            : `${plural(days.length, "class day")} so far · ${plural(d.people.active_batches, "batch", "batches")} · ${plural(d.people.active_learners, "learner")} · ${plural(d.people.active_trainers, "trainer")}`
        }
        countKey="admin-month"
        to="/admin/reports"
        toLabel="Open reports"
        chart={{ type: "line", points }}
        ranges={RANGES}
        range={range}
        onRange={setRange}
      />
    </Box>
  );

  const reqSub = ny.pending_requests ? [fixes && plural(fixes, "correction"), resets && plural(resets, "password reset")].filter(Boolean).join(", ") : "No requests open";
  const needs = (
    <Box component="section" aria-labelledby="ny-h" sx={{ minWidth: 0 }}>
      <SectionHead title="Needs you" id="ny-h" />
      <PastelRow label="Needs you" height="auto" sx={{ "@container (min-width: 840px)": { height: 236 } }}>
        <PastelCard
          fill="butter"
          value={unmarked.length}
          word="to mark"
          sub={<Clamp>{unmarked.length ? unmarked.map((b) => b.name).join(", ") : "Every class today is marked"}</Clamp>}
          mark={unmarked.length ? "waiting" : "present"}
          note={unmarked.length ? (early ? "before 11:00" : "past 11:00") : "all done"}
          to={`/admin/attendance?date=${d.date}`}
          toLabel="Open attendance"
        />
        <PastelCard
          fill="lavender"
          value={ny.pending_leaves}
          word={ny.pending_leaves === 1 ? "leave" : "leaves"}
          sub={oldest ? `waiting · oldest from ${nice(oldest, { day: "numeric", month: "short" })}` : "Nothing to decide"}
          mark="leave"
          note={waiting.length ? plural(new Set(waiting.map((l) => l.batch_id)).size, "batch", "batches") : ""}
          to="/admin/leaves"
          toLabel="Open leaves"
        />
        <PastelCard
          fill="stone"
          value={ny.pending_requests}
          word={ny.pending_requests === 1 ? "request" : "requests"}
          sub={reqSub}
          mark="declined"
          note="from trainers"
          to="/admin/leaves?tab=corrections"
          toLabel="Open requests"
        />
      </PastelRow>
    </Box>
  );

  // The dark card: only while batches are unmarked. One word in a pill, one meta line, one action.
  const names = [...new Set(unmarked.flatMap((b) => b.trainers.map(firstName)))];
  const sent = nudged || !early;
  const dark = unmarked.length ? (
    <DarkActionCard
      headline={
        names.length
          ? [sent ? "Reminder sent to" : "Remind", names[0], names.length === 2 ? `and ${names[1]}` : names.length > 2 ? `, ${andList(names.slice(1))}` : ""]
          : ["", plural(unmarked.length, "batch", "batches"), "without a trainer"]
      }
      meta={`${sent ? "11:00" : `Auto reminder at ${CHECK_HOUR}:00`} · ${plural(unmarked.length, "batch", "batches")} not marked`}
      action={names.length ? { label: busy ? "Nudging…" : sent ? "Nudge again" : "Nudge now", onClick: () => nudge(unmarked), disabled: busy } : { label: "Open batches", to: "/admin/batches" }}
      minHeight={{ xs: 200, lg: "100%" }}
      compact
      sx={{ height: { lg: "100%" } }}
    />
  ) : null;

  const totalsLine = `Today: ${todayCounts.present} present · ${todayCounts.late} late · ${todayCounts.absent} absent · ${todayCounts.leave} on approved leave · ${plural(ny.pending_leaves, "leave")} waiting`;

  if (phone) {
    return (
      <>
        {header()}
        <Box sx={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {hero}
          {needs}
          <Box component="section" aria-labelledby="nm-h">
            <SectionHead title="Not marked yet" id="nm-h" />
            <Typography variant="caption" component="p" sx={{ mt: -1.5, mb: 2 }}>{totalsLine}</Typography>
            <DataTable
              label="Batches not marked yet"
              rows={unmarked}
              rowKey={(b) => b.batch_id}
              lead={(b) => ({ icon: Layers, title: b.name, sub: `${b.trainers.map(firstName).join(", ") || "No trainer assigned"} · ${clockLabel(b.class_start_time)}` })}
              trail="act"
              dividers={false}
              columns={[
                {
                  key: "act",
                  render: (b) => (
                    <Pill height={34} disabled={busy || !b.trainers.length} onClick={() => nudge([b])}>
                      Nudge
                    </Pill>
                  ),
                },
              ]}
              empty={<EmptyLine>Every class today is marked.</EmptyLine>}
            />
          </Box>
        </Box>
      </>
    );
  }

  const table = (
    <Box component="section" aria-labelledby="tb-h" sx={{ minWidth: 0 }}>
      <SectionHead title="Today's batches" id="tb-h" sx={{ mb: { lg: 1 } }}>
        <PillChoice
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All batches" },
            { value: "open", label: "Not marked" },
          ]}
        />
      </SectionHead>
      <Typography variant="caption" component="p" sx={{ mb: 3 }}>{totalsLine}</Typography>
      <DataTable
        label="Today's batches"
        rows={rows}
        rowKey={(b) => b.batch_id}
        onRowClick={(b) => navigate(`/admin/attendance?batch=${b.batch_id}&date=${d.date}`)}
        lead={(b) => ({ icon: Layers, title: <KeepWords text={b.name} />, sub: b.trainers.join(", ") || "No trainer assigned" })}
        leadLabel="Batch"
        leadWidth="1.7fr"
        columns={[
          { key: "class", label: "Class", width: "0.7fr", render: (b) => (b.is_class_day ? clockLabel(b.class_start_time) : "–") },
          {
            key: "roll",
            label: "Roll call",
            width: "0.9fr",
            render: (b) => {
              const r = rollCall(b);
              return <StatusText tone={r.tone}>{r.text}</StatusText>;
            },
          },
          { key: "marked", label: "Marked", width: "0.6fr", hide: "hybrid", render: (b) => (b.is_class_day && b.counts?.expected ? `${b.counts.expected - b.counts.not_marked} of ${b.counts.expected}` : "–") },
          {
            key: "present",
            label: "Present",
            width: "0.7fr",
            hide: "hybrid",
            render: (b) => (b.is_class_day && b.counts && b.counts.expected - b.counts.not_marked > 0 ? `${b.counts.present + b.counts.late}${b.counts.late ? ` · ${b.counts.late} late` : ""}` : "–"),
          },
        ]}
        empty={<EmptyLine>{filter === "open" ? "Every class today is marked." : "No active batches. Create one in Batches."}</EmptyLine>}
      />
    </Box>
  );

  return (
    <>
      {header({ search: { value: q, onChange: setQ, placeholder: "Search batches", label: "Search today's batches" } })}
      <Box sx={{ display: "flex", flexDirection: "column", gap: { xs: 6, lg: 7 } }}>
        <Box sx={{ display: "grid", gap: { xs: 6, lg: 7 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 900px)": { gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1fr)" } }}>
          {hero}
          {needs}
        </Box>
        <Box sx={{ display: "grid", gap: { xs: 6, lg: 7 }, alignItems: "stretch", gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 1000px)": { gridTemplateColumns: dark ? "minmax(0, 1fr) minmax(320px, 0.48fr)" : "minmax(0, 1fr)" } }}>
          {table}
          {dark && <Box sx={{ minWidth: 0, maxWidth: 560, "@container (min-width: 1000px)": { maxWidth: "none", pt: 3 } }}>{dark}</Box>}
        </Box>
      </Box>
    </>
  );
}
