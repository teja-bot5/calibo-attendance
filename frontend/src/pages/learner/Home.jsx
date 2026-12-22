// Learner · Overview (V5LHome*). "How is my attendance, and what's my next session?"
// The attendance hero (this month's % from the API, with a chart of earlier months or weeks), this
// week's pastel cards (present / late / leave), the "Next session" card with the "Coming up" list
// (posted by the trainer or admin, /api/sessions), and the "Request leave" card.
// Every % comes from /api/attendance/summary (attendance_calc). Same ink for every value.
import { useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { Building2, Sparkles } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import HeroCard from "../../ui/HeroCard";
import { Panel, PastelCard, PastelRow } from "../../ui/Cards";
import { SectionHead, Tag } from "../../ui/bits";
import { EmptyLine, EmptyState, ErrorState, ScreenSkeleton, TableSkeleton } from "../../ui/States";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { addDays, clockLabel, monthLabel, nice, parseIso, shiftMonth } from "../../lib/dates";
import StatusLegend from "../../ui/StatusLegend";
import { DayOffCard } from "./shared";
import { pct } from "../../lib/labels";

const RANGES = [
  { value: "1M", label: "1M" },
  { value: "3M", label: "3M" },
  { value: "6M", label: "6M" },
  { value: "ALL", label: "ALL" },
];
// Session kinds. MasterClass and Office day get their own look so they can't be missed.
const KIND = {
  CLASS: { label: "Class", tone: "stone" },
  REVISION: { label: "Revision", tone: "stone" },
  MASTERCLASS: { label: "MasterClass", tone: "ink", icon: Sparkles },
  OFFICE_DAY: { label: "Office day", tone: "skyBtn", icon: Building2, note: "Full day at the office" },
};
const kindOf = (type) => KIND[type] || KIND.CLASS;
const span = (s) => `${clockLabel(s.start_time)} – ${clockLabel(s.end_time)}`;
// Now in IST as "HH:MM", to drop today's sessions that have already ended.
const nowHm = () => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date());
const dayWord = (d, today) => (d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : nice(d, { weekday: "long", day: "numeric", month: "short" }));

function KindTag({ type, sx }) {
  const k = kindOf(type);
  return (
    <Tag tone={k.tone} icon={k.icon} sx={sx}>
      {k.label}
    </Tag>
  );
}

/** The next posted session, big: kind, when, title, topics, announcement. */
function NextSession({ s, today }) {
  const k = kindOf(s.type);
  return (
    <Panel component="article" aria-labelledby="next-title" sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
        <KindTag type={s.type} />
        {k.note && <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{k.note}</Typography>}
      </Box>
      <Box>
        <Typography sx={{ fontSize: { xs: 14, lg: 15 }, fontWeight: 600, color: "muted2" }}>
          {dayWord(s.date, today)} · {span(s)}
        </Typography>
        <Typography id="next-title" component="h3" sx={{ fontSize: { xs: 22, lg: 26 }, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.2, mt: 1, overflowWrap: "anywhere" }}>
          {s.title}
        </Typography>
      </Box>
      {s.topics.length > 0 && (
        <Box component="ul" aria-label="Topics" sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, listStyle: "none", m: 0, p: 0 }}>
          {s.topics.map((t) => (
            <Box component="li" key={t} sx={{ px: 3, py: 1.25, borderRadius: 999, bgcolor: "stone", fontSize: 13, fontWeight: 500, overflowWrap: "anywhere" }}>
              {t}
            </Box>
          ))}
        </Box>
      )}
      {s.details && (
        <Typography sx={(t) => ({ fontSize: 14, color: "muted2", whiteSpace: "pre-line", textWrap: "pretty", borderTop: `1px solid ${t.colors.line2}`, pt: 3 })}>{s.details}</Typography>
      )}
      <Typography sx={{ fontSize: 12, color: "muted" }}>
        {s.batch_id ? s.batch_name : "All batches"}
        {s.created_by_name ? ` · posted by ${s.created_by_name}` : ""}
      </Typography>
    </Panel>
  );
}

/** The sessions after the next one: date square, title, time, kind. */
function ComingUp({ rows }) {
  return (
    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column" }}>
      {rows.map((s) => (
        <Box
          component="li"
          key={s.id}
          sx={(t) => ({ display: "grid", gridTemplateColumns: "48px minmax(0,1fr) auto", alignItems: "center", gap: 3.5, py: 3, borderTop: `1px solid ${t.colors.line2}`, "&:first-of-type": { borderTop: 0, pt: 0 } })}
        >
          <Box aria-hidden sx={{ width: 48, height: 52, borderRadius: "12px", bgcolor: "stone", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <Typography sx={{ fontSize: 11, fontWeight: 600, color: "muted", lineHeight: 1.2 }}>{nice(s.date, { weekday: "short" })}</Typography>
            <Typography sx={{ fontSize: 18, fontWeight: 700, lineHeight: 1.2 }}>{Number(s.date.slice(8))}</Typography>
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" }}>{s.title}</Typography>
            <Typography sx={{ fontSize: 13, color: "muted2" }}>
              <Box component="span" sx={{ position: "absolute", width: "1px", height: "1px", m: "-1px", overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>{nice(s.date)}, </Box>
              {span(s)}
            </Typography>
          </Box>
          <KindTag type={s.type} />
        </Box>
      ))}
    </Box>
  );
}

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
          .then((s) => ({ key: p.start, label: p.label, tip: p.tip, value: s.countable_days ? s.percentage : null, counts: s, href: `/learner/calendar?month=${p.start.slice(0, 7)}` }))
          .catch(() => ({ key: p.start, label: p.label, tip: p.tip, value: null })),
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

  const sessions = useApi(batch ? "/api/sessions" : null, today ? { start: today, end: addDays(today, 34) } : undefined);

  const week = useMemo(() => {
    if (!d?.recent) return { present: [], late: [] };
    const mon = mondayOf(today);
    const days = d.recent.filter((r) => r.date >= mon && r.date <= today);
    return { present: days.filter((r) => r.status === "PRESENT"), late: days.filter((r) => r.status === "LATE") };
  }, [d, today]);

  const upcoming = useMemo(
    () =>
      (leaves.data || [])
        .filter((l) => (l.status === "APPROVED" || l.status === "PENDING") && l.to_date >= today)
        .sort((a, b) => a.from_date.localeCompare(b.from_date)),
    [leaves.data, today],
  );

  const ahead = useMemo(() => {
    const now = nowHm();
    return (sessions.data || []).filter((s) => s.date > today || (s.date === today && s.end_time > now));
  }, [sessions.data, today]);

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
        <EmptyState title="No batch yet">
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
  const firstLeave = upcoming[0];
  const term = d.summary;

  const hero = (
    <Box component="section" aria-labelledby="att-h" sx={{ minWidth: 0 }}>
      <SectionHead title={`Attendance · ${monthName}`} id="att-h" />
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
      {/* BRD 5.2: who I am and the whole term in one compact caption (the hero above is this month). */}
      <Box sx={{ mt: 2.5, display: "flex", flexWrap: "wrap", columnGap: 3, rowGap: 0.5, fontSize: 13, lineHeight: 1.6, color: "muted" }}>
        <Box component="span" sx={{ color: "ink", fontWeight: 600 }}>{[d.learner_code, batch.course_name].filter(Boolean).join(" · ")}</Box>
        {term && (
          <Box component="span">
            This term {pct(term.percentage)} · {term.working_days} class days · {term.present} present · {term.late} late · {term.absent} absent · {term.on_leave} on leave · {d.pending_leaves} waiting
          </Box>
        )}
      </Box>
    </Box>
  );

  const cards = (
    <Box component="section" aria-labelledby="week-h" sx={{ minWidth: 0 }}>
      <SectionHead title="This week" id="week-h" />
      <PastelRow label="This week" height={{ xs: 150, sm: 170 }} sx={{ "@container (min-width: 840px)": { height: 236 } }}>
        <PastelCard
          fill="mint"
          value={week.present.length}
          word={week.present.length === 1 ? "day" : "days"}
          sub={week.present.length ? `Present · ${week.present.map((r) => short(r.date)).join(", ")}` : "No days marked present yet"}
          mark="present"
          note="this week"
          to="/learner/calendar"
          toLabel="Open the calendar"
        />
        <PastelCard
          fill="butter"
          value={week.late.length}
          word="late"
          sub={week.late.length ? `Late · ${week.late.map((r) => short(r.date)).join(", ")}` : "Not late this week"}
          mark="late"
          note="this week"
          to="/learner/calendar"
          toLabel="Open the calendar"
        />
        <PastelCard
          fill="lavender"
          value={upcoming.length}
          word={upcoming.length === 1 ? "leave" : "leaves"}
          sub={firstLeave ? `On leave · ${short(firstLeave.from_date)} · ${firstLeave.status === "APPROVED" ? "approved" : "waiting"}` : "No leave coming up"}
          mark="leave"
          note="upcoming"
          to="/learner/leaves"
          toLabel="Open your leave"
        />
      </PastelRow>
      <StatusLegend sx={{ mt: 3 }} />
    </Box>
  );

  const next = ahead[0];
  const rest = ahead.slice(1, 5);
  const plan = (
    <Box sx={{ display: "grid", gap: { xs: 6, lg: 7 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 760px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }, alignItems: "start", minWidth: 0 }}>
      <Box component="section" aria-labelledby="next-h" sx={{ minWidth: 0 }}>
        <SectionHead title="Next session" id="next-h" />
        {sessions.error ? (
          <EmptyLine>Sessions can&apos;t be loaded right now. Your attendance above is up to date.</EmptyLine>
        ) : !sessions.data ? (
          <TableSkeleton rows={2} />
        ) : next ? (
          <NextSession s={next} today={today} />
        ) : (
          <Panel>
            <Typography sx={{ fontSize: 16, fontWeight: 700 }}>No session scheduled</Typography>
            <Typography variant="body2" sx={{ mt: 1, color: "muted2" }}>
              Your trainer posts each class here with its topics. Classes start at {clockLabel(batch.class_start_time)}.
            </Typography>
          </Panel>
        )}
      </Box>
      <Box component="section" aria-labelledby="soon-h" sx={{ minWidth: 0 }}>
        <SectionHead title="Coming up" id="soon-h" />
        {sessions.data && (rest.length ? <ComingUp rows={rest} /> : <EmptyLine>No upcoming sessions</EmptyLine>)}
        {!sessions.data && !sessions.error && <TableSkeleton rows={3} />}
      </Box>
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
          {plan}
          <Box sx={{ pt: { xs: 0, lg: 13 }, maxWidth: 560, "@container (min-width: 980px)": { maxWidth: "none" } }}>
            <DayOffCard mode={d.leave_approvers} />
          </Box>
        </Box>
      </Box>
    </>
  );
}
