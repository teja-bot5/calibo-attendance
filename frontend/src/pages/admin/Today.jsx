// Admin · Today (V5AToday, V5ATodayPhone, V5ATodayT). "What needs me today?"
// The academy attendance hero (class days this month, bars per day), Needs you (not marked / leave
// waiting / requests), today's batches table and, when a batch's roll call is late, the dark card with
// Nudge (POST /api/batches/{id}/nudge). Phone is the light companion: hero, Needs you, Not marked yet.
// Every % comes from the API (attendance_calc).
import { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import { Layers } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import HeroCard from "../../ui/HeroCard";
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

/** Roll-call state of a batch today, as the words the table shows. */
function rollCall(b) {
  if (!b.is_class_day) return { tone: "away", text: "No class today" };
  if (!b.counts?.expected) return { tone: "away", text: "No learners" };
  if (b.fully_marked) return { tone: "here", text: "Done" };
  if (!started(b)) return { tone: "away", text: "Later today" };
  const marked = b.counts.expected - b.counts.not_marked;
  return { tone: "late", text: marked ? `${marked} of ${b.counts.expected} marked` : "Not marked" };
}

/** Two lines at most; the whole list is one tap away. */
const Clamp = ({ children }) => (
  <Box component="span" title={typeof children === "string" ? children : undefined} sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
    {children}
  </Box>
);

export default function AdminToday() {
  const mode = useMode();
  const phone = mode === "phone";
  const dash = useApi("/api/dashboard/admin");
  const leaves = useApi("/api/leaves", { status: "PENDING" });
  const requests = useApi("/api/requests", { status: "PENDING" });
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const { busy, run } = useAction();
  const d = dash.data;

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
  // Late roll calls: class started and learners still not marked.
  const late = ny.not_marked_batches.filter(started);
  const waiting = leaves.data || [];
  const reqs = requests.data || [];
  const oldest = waiting.reduce((a, l) => (!a || l.from_date < a ? l.from_date : a), null);
  const fixes = reqs.filter((r) => r.type === "OLD_DAY_MARK").length;
  const resets = reqs.filter((r) => r.type === "PASSWORD_RESET").length;
  const monthName = monthLabel(d.date.slice(0, 7)).split(" ")[0];
  const days = d.month_days || [];

  const nudge = async (batches) => {
    const res = await run(async () => {
      const out = [];
      for (const b of batches) out.push(await api(`/api/batches/${b.batch_id}/nudge`, { method: "POST" }));
      return out;
    }, (out) => {
      const sent = out.reduce((n, r) => n + (r?.notified || 0), 0);
      return sent ? `Nudged ${andList(batches.flatMap((b) => b.trainers.map(firstName)))}` : "Already nudged today. They have it in their notifications.";
    });
    if (res.ok) dash.reload();
  };

  const hero = (
    <Box component="section" aria-labelledby="att-h" sx={{ minWidth: 0 }}>
      {!phone && <SectionHead title={`Academy attendance · ${monthName}`} id="att-h" />}
      <HeroCard
        label={`Academy attendance, ${monthName}`}
        value={d.month.percentage}
        sub={
          phone
            ? `Academy · ${monthName} · ${plural(days.length, "class day")}`
            : `${plural(days.length, "class day")} so far · ${plural(d.people.active_batches, "batch", "batches")} · ${plural(d.people.active_learners, "learner")}`
        }
        countKey="admin-month"
        to="/admin/reports"
        toLabel="Open reports"
        chart={
          days.length
            ? {
                type: "bars",
                points: days.slice(phone ? -12 : -10).map((x) => ({
                  label: phone ? String(Number(x.date.slice(8))) : nice(x.date, { weekday: "short", day: "numeric" }),
                  tip: nice(x.date),
                  value: x.percentage,
                  highlight: x.date === d.date,
                })),
              }
            : null
        }
      />
    </Box>
  );

  const needs = (
    <Box component="section" aria-labelledby="ny-h" sx={{ minWidth: 0 }}>
      <SectionHead title="Needs you" id="ny-h" />
      <PastelRow label="Needs you" height="auto" sx={{ "@container (min-width: 840px)": { height: 236 } }}>
        <PastelCard
          fill="butter"
          value={ny.not_marked_batches.length}
          word={phone ? "to mark" : "not marked"}
          sub={<Clamp>{ny.not_marked_batches.length ? ny.not_marked_batches.map((b) => b.name).join(", ") : "Every class today is marked"}</Clamp>}
          mark={ny.not_marked_batches.length ? "waiting" : "present"}
          note={ny.not_marked_batches.length ? (phone ? "today" : early ? "before 11:00" : "past 11:00") : "all done"}
          to={`/admin/attendance?date=${d.date}`}
          toLabel="Open attendance"
        />
        <PastelCard
          fill="lavender"
          value={ny.pending_leaves}
          word={phone ? (ny.pending_leaves === 1 ? "leave" : "leaves") : `${ny.pending_leaves === 1 ? "leave" : "leaves"} waiting`}
          sub={oldest ? `oldest from ${nice(oldest)}` : "Nothing to decide"}
          mark="leave"
          note={phone ? "waiting" : waiting.length ? plural(new Set(waiting.map((l) => l.batch_id)).size, "batch", "batches") : ""}
          to="/admin/leaves"
          toLabel="Open leaves"
        />
        <PastelCard
          fill="stone"
          value={ny.pending_requests}
          word={ny.pending_requests === 1 ? "request" : "requests"}
          sub={ny.pending_requests ? [fixes && plural(fixes, "correction"), resets && plural(resets, "password")].filter(Boolean).join(", ") : "No requests open"}
          mark="declined"
          note={phone ? "" : "from trainers"}
          to="/admin/requests"
          toLabel="Open requests"
        />
      </PastelRow>
    </Box>
  );

  const dark = late.length ? (
    <DarkActionCard
      headline={["Roll call isn't done for", late[0].code || late[0].name, late.length > 1 ? `and ${plural(late.length - 1, "more batch", "more batches")}` : ""]}
      body={`${andList(late.flatMap((b) => b.trainers))} ${late.flatMap((b) => b.trainers).length > 1 ? "haven't" : "hasn't"} marked yet. The app reminds trainers once a day at 11:00; you can nudge them now or mark it yourself.`}
      action={{ label: busy ? "Nudging…" : "Nudge trainers", onClick: () => nudge(late), disabled: busy }}
      minHeight={{ xs: 196, lg: 270 }}
    />
  ) : null;

  if (phone) {
    return (
      <>
        {header()}
        <Box sx={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {hero}
          {needs}
          <Box component="section" aria-labelledby="nm-h">
            <SectionHead title="Not marked yet" id="nm-h" />
            <DataTable
              label="Batches not marked yet"
              rows={ny.not_marked_batches}
              rowKey={(b) => b.batch_id}
              lead={(b) => ({ icon: Layers, title: b.name, sub: `${b.trainers.join(", ") || "No trainer"} · ${clockLabel(b.class_start_time)}` })}
              trail="act"
              dividers={false}
              columns={[
                {
                  key: "act",
                  render: (b) => (
                    <Pill height={34} disabled={busy} onClick={() => nudge([b])}>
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
      <SectionHead title="Today's batches" id="tb-h">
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
      <DataTable
        label="Today's batches"
        rows={rows}
        rowKey={(b) => b.batch_id}
        lead={(b) => ({ icon: Layers, title: <KeepWords text={b.name} />, sub: b.trainers.join(", ") || "No trainer assigned" })}
        leadLabel="Batch"
        leadWidth="1.7fr"
        columns={[
          { key: "class", label: "Class", width: "0.8fr", render: (b) => (b.is_class_day ? clockLabel(b.class_start_time) : "–") },
          {
            key: "roll",
            label: "Roll call",
            width: "1fr",
            render: (b) => {
              const r = rollCall(b);
              return <StatusText tone={r.tone}>{r.text}</StatusText>;
            },
          },
          { key: "marked", label: "Marked", width: "0.7fr", hide: "hybrid", render: (b) => (b.is_class_day && b.counts?.expected ? `${b.counts.expected - b.counts.not_marked} of ${b.counts.expected}` : "–") },
          {
            key: "present",
            label: "Present",
            width: "0.9fr",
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
      <Box sx={{ display: "flex", flexDirection: "column", gap: { xs: 6, lg: 8 } }}>
        <Box sx={{ display: "grid", gap: { xs: 6, lg: 7 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 900px)": { gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1fr)" } }}>
          {hero}
          {needs}
        </Box>
        <Box sx={{ display: "grid", gap: { xs: 6, lg: 7 }, alignItems: "start", gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 980px)": { gridTemplateColumns: dark ? "minmax(0, 1fr) minmax(340px, 0.5fr)" : "minmax(0, 1fr)" } }}>
          {table}
          {dark && <Box sx={{ maxWidth: 560, "@container (min-width: 980px)": { maxWidth: "none", mt: 13 } }}>{dark}</Box>}
        </Box>
      </Box>
    </>
  );
}
