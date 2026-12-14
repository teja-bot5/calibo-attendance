// Admin · Today. "What needs me today?"
// The headline says it in words. Then: what needs you (count badges), today's batches as completion
// rings in their batch colours, four figures, and the month chart with labelled axes. All flat.
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import KpiStrip from "../../components/KpiStrip";
import PenTick from "../../components/PenTick";
import EmptyState from "../../components/EmptyState";
import { BatchDot, CountBadge } from "../../components/Chips";
import { Async, LoadingBlock, LoadingRows } from "../../components/States";
import { GroupTitle, ListCard, Row } from "../../components/ListCard";
import { useApi } from "../../lib/useApi";
import { hourIst, monthLabel, nice, thisMonth, todayLongIst } from "../../lib/dates";
import { pct } from "../../lib/labels";
import { alpha } from "@mui/material/styles";
import { batchTone } from "../../theme.legacy";

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// "DIET Path-1 Batch-1" wraps at spaces only, never at its hyphens.
const MAX_DOTS = 4;
const unbroken = (name) => name.replace(/-/g, "‑");

// The academy checks for unmarked batches at 11:00 IST (PRODUCT.md "Rules"). Before then an unmarked
// batch is just status (class may not have started), not something that needs the admin.
const CHECK_HOUR = 11;

/** "3 leaves need you." · "2 batches aren't marked yet." · "2 unmarked batches and 3 leaves need you." */
function headline(ny, early) {
  const unmarked = ny.not_marked_batches.length;
  const b = early ? 0 : unmarked;
  const l = ny.pending_leaves;
  const r = ny.pending_requests;
  const kinds = [b, l, r].filter(Boolean).length;
  if (kinds === 0) {
    if (early && unmarked) return `${plural(unmarked, "batch has", "batches have")} roll call to take today.`;
    return "All clear today.";
  }
  if (kinds === 1) {
    if (b) return `${plural(b, "batch isn't", "batches aren't")} marked yet.`;
    if (l) return `${plural(l, "leave needs", "leaves need")} you.`;
    return `${plural(r, "request needs", "requests need")} you.`;
  }
  const parts = [
    b && plural(b, "unmarked batch", "unmarked batches"),
    l && plural(l, "leave", "leaves"),
    r && plural(r, "request", "requests"),
  ].filter(Boolean);
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]} need you.`;
}

// ---------- Batch circles ----------

const RING = 64;
const STROKE = 5;

function BatchCircle({ b, date }) {
  const tone = batchTone(b.batch_id);
  const c = b.counts;
  const expected = c?.expected ?? 0;
  const marked = c ? (c.marked ?? expected - c.not_marked) : 0;
  const share = b.is_class_day && expected ? marked / expected : 0;
  const r = (RING - STROKE) / 2;
  const len = 2 * Math.PI * r;
  const status = !b.is_class_day
    ? "No class today"
    : expected === 0
      ? "No learners"
      : b.fully_marked
        ? "Submitted"
        : marked === 0
          ? "Not marked yet"
          : "In progress";

  return (
    <ButtonBase
      component={RouterLink}
      to={`/admin/attendance?batch=${b.batch_id}&date=${date}`}
      aria-label={`${b.name}: ${status}`}
      sx={(t) => ({
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 2,
        p: 2,
        borderRadius: `${t.radius.card}px`,
        textAlign: "center",
        "&:hover": { bgcolor: "action.hover" },
      })}
    >
      <Box sx={{ position: "relative", width: RING, height: RING }} aria-hidden>
        <svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} style={{ display: "block" }}>
          <Box
            component="circle"
            cx={RING / 2}
            cy={RING / 2}
            r={r}
            fill="none"
            strokeWidth={b.is_class_day ? STROKE : 1.5}
            strokeDasharray={b.is_class_day ? undefined : "3 4"}
            sx={(t) => ({ stroke: b.is_class_day ? alpha(tone.ink, 0.14) : t.tokens.fieldBorder })}
          />
          {share > 0 && (
            <circle
              cx={RING / 2}
              cy={RING / 2}
              r={r}
              fill="none"
              stroke={tone.ink}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={`${len * share} ${len}`}
              transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
            />
          )}
        </svg>
        <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
          {b.fully_marked ? (
            <PenTick size={22} />
          ) : b.is_class_day && expected ? (
            <Typography sx={{ fontSize: 13, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
              {marked}/{expected}
            </Typography>
          ) : (
            <Typography sx={{ fontSize: 13, color: "text.secondary" }}>–</Typography>
          )}
        </Box>
      </Box>
      <Box sx={{ minWidth: 0, width: "100%" }}>
        <Typography
          variant="body2"
          sx={{
            fontWeight: 500,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            textWrap: "balance",
          }}
        >
          {unbroken(b.name)}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
          {status}
        </Typography>
      </Box>
    </ButtonBase>
  );
}

// ---------- Month chart ----------

const CHART_H = 160;
const TICKS = [100, 50, 0];

function MonthChart({ days = [], today }) {
  const marked = days.filter((d) => d.percentage != null);
  const [selected, setSelected] = useState(null);
  const active = selected && days.some((d) => d.date === selected)
    ? days.find((d) => d.date === selected)
    : marked[marked.length - 1] || days[days.length - 1] || null;

  if (!days.length) {
    return (
      <Box sx={(t) => ({ bgcolor: "background.paper", borderRadius: `${t.radius.card}px`, p: 5 })}>
        <Typography variant="body1" color="text.secondary">
          No class days recorded this month yet.
        </Typography>
      </Box>
    );
  }

  const lowest = marked.length > 2 ? [...marked].sort((a, b) => a.percentage - b.percentage).slice(0, 2) : [];
  // On a phone, label every other day so the dates stay readable; always label today.
  const dense = days.length > 12;

  return (
    <Box sx={(t) => ({ bgcolor: "background.paper", borderRadius: `${t.radius.card}px`, p: { xs: 4, lg: 6 } })}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 2, mb: { xs: 3, lg: 5 } }}>
        <Typography variant="body2" color="text.secondary">
          Academy attendance on each class day
        </Typography>
        {active && (
          <Typography
            component={RouterLink}
            to={`/admin/attendance?date=${active.date}`}
            variant="body2"
            aria-live="polite"
            sx={{ fontWeight: 500, fontVariantNumeric: "tabular-nums", display: "inline-flex", alignItems: "center", minHeight: { xs: 44, lg: 24 }, textDecoration: "underline", textDecorationColor: "transparent", "&:hover": { textDecorationColor: "currentColor" } }}
          >
            {nice(active.date)}: {active.percentage == null ? "not marked yet" : `${pct(active.percentage)}, ${active.attended} of ${active.countable_days} attended`}
          </Typography>
        )}
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", columnGap: 2 }}>
        {/* y axis */}
        <Box aria-hidden sx={{ position: "relative", height: CHART_H, width: 36 }}>
          {TICKS.map((v) => (
            <Typography
              key={v}
              variant="caption"
              color="text.secondary"
              sx={{ position: "absolute", right: 0, top: `${(1 - v / 100) * CHART_H - 8}px`, fontVariantNumeric: "tabular-nums" }}
            >
              {v}%
            </Typography>
          ))}
        </Box>

        {/* plot */}
        <Box sx={{ position: "relative", height: CHART_H }}>
          {TICKS.map((v) => (
            <Box
              key={v}
              aria-hidden
              sx={(t) => ({
                position: "absolute",
                insetInline: 0,
                top: `${(1 - v / 100) * CHART_H}px`,
                borderTop: `1px ${v === 0 ? "solid" : "dashed"} ${v === 0 ? t.tokens.fieldBorder : t.tokens.hairline}`,
              })}
            />
          ))}
          <Box
            role="list"
            aria-label="Daily academy attendance this month"
            sx={{
              position: "absolute",
              inset: 0,
              display: "grid",
              gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
              alignItems: "end",
              columnGap: { xs: 0, sm: 1.5 },
            }}
          >
            {days.map((d) => {
              const isSelected = active?.date === d.date;
              const h = d.percentage == null ? 0 : Math.max(2, (d.percentage / 100) * CHART_H);
              return (
                <Box key={d.date} role="listitem" sx={{ height: "100%", display: "flex", justifyContent: "center" }}>
                  <ButtonBase
                    onClick={() => setSelected(d.date)}
                    aria-label={`${nice(d.date)}: ${d.percentage == null ? "not marked yet" : pct(d.percentage)}`}
                    aria-pressed={isSelected}
                    sx={(t) => ({
                      // The hit area is the whole column; the bar inside is thin.
                      width: "100%",
                      height: "100%",
                      display: "flex",
                      alignItems: "flex-end",
                      justifyContent: "center",
                      borderRadius: `${t.radius.control - 4}px`,
                      "&.Mui-focusVisible": { outlineOffset: 1 },
                      "@media (hover: hover)": { "&:hover > span": { bgcolor: isSelected ? t.tokens.ink : t.tokens.chartBarHover } },
                    })}
                  >
                    <Box
                      component="span"
                      sx={(t) => ({
                        width: { xs: 6, sm: 10 },
                        height: d.percentage == null ? 6 : `${h}px`,
                        borderRadius: "999px 999px 0 0",
                        bgcolor: d.percentage == null ? "transparent" : isSelected ? t.tokens.ink : t.tokens.chartBar,
                        border: d.percentage == null ? `1px dashed ${t.tokens.fieldBorder}` : "none",
                        transition: `background-color ${t.motion.fast}ms ${t.motion.ease}`,
                      })}
                    />
                  </ButtonBase>
                </Box>
              );
            })}
          </Box>
        </Box>

        {/* x axis */}
        <Box />
        <Box
          aria-hidden
          sx={{ display: "grid", gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`, columnGap: { xs: 0, sm: 1.5 }, mt: 1.5 }}
        >
          {days.map((d, i) => {
            const isToday = d.date === today;
            const show = isToday || !dense || i % 2 === 0;
            return (
              <Typography
                key={d.date}
                variant="caption"
                sx={{
                  textAlign: "center",
                  fontVariantNumeric: "tabular-nums",
                  color: isToday ? "text.primary" : "text.secondary",
                  fontWeight: isToday ? 600 : 400,
                  visibility: show ? "visible" : "hidden",
                  "@media (min-width: 600px)": { visibility: "visible" },
                }}
              >
                {Number(d.date.slice(8))}
              </Typography>
            );
          })}
        </Box>
      </Box>

      <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 2, mt: 3, pl: 11 }}>
        <Typography variant="caption" color="text.secondary">
          Class days in {monthLabel(thisMonth()).split(" ")[0]}
        </Typography>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mt: 4 }}>
        {lowest.length > 0
          ? `Lowest days: ${lowest.map((d) => `${nice(d.date)} (${pct(d.percentage)})`).join(", ")}`
          : marked.length > 0
            ? "Tap a bar to see that day"
            : "Bars fill in as trainers sign roll call"}
      </Typography>
    </Box>
  );
}

// ---------- Screen ----------

export default function AdminToday() {
  const state = useApi("/api/dashboard/admin");
  useEffect(() => {
    document.title = "Today · Calibo Attendance";
  }, []);

  return (
    <>
    {state.error && <PageHeader title="Today" subline={todayLongIst()} />}
    <Async
      state={state}
      loading={
        <>
          <PageHeader title="Today" subline={todayLongIst()} />
          <Box sx={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <LoadingBlock height={96} label="Loading today's summary" />
            <LoadingRows rows={4} />
          </Box>
        </>
      }
    >
      {(d) => {
        const ny = d.needs_you;
        const early = hourIst() < CHECK_HOUR;
        const unmarked = ny.not_marked_batches;
        const waiting = (early ? 0 : unmarked.length) + ny.pending_leaves + ny.pending_requests;
        const hasRows = unmarked.length > 0 || ny.pending_leaves > 0 || ny.pending_requests > 0;
        return (
          <>
            <PageHeader title={headline(ny, early)} subline={todayLongIst()} />
            <Box sx={{ display: "flex", flexDirection: "column", gap: { xs: 8, lg: 10 } }}>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) minmax(0, 1fr)" },
                  columnGap: 8,
                  rowGap: 8,
                  alignItems: "start",
                }}
              >
                <Box>
                  <GroupTitle sx={{ mt: 0 }} count={waiting || undefined} countTone="accent" countUnit="waiting">
                    Needs you
                  </GroupTitle>
                  {hasRows ? (
                    <ListCard>
                      {unmarked.length > 0 && (
                        <Row
                          to={`/admin/attendance?date=${d.date}`}
                          primary={
                            <Box sx={{ display: "flex", alignItems: "center", gap: 2.5, minWidth: 0 }}>
                              <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1, flexShrink: 0 }} aria-hidden>
                                {unmarked.slice(0, MAX_DOTS).map((b) => (
                                  <BatchDot key={b.batch_id} batchId={b.batch_id} />
                                ))}
                                {unmarked.length > MAX_DOTS && (
                                  <Typography variant="caption" color="text.secondary">+{unmarked.length - MAX_DOTS}</Typography>
                                )}
                              </Box>
                              <Typography variant="body1" sx={{ fontWeight: 500 }} noWrap>
                                {early ? "Roll call to take today" : "Roll call not taken yet"}
                              </Typography>
                            </Box>
                          }
                          // Who to chase. The batches themselves are named in the circles below.
                          secondary={`Trainers: ${[...new Set(unmarked.flatMap((b) => b.trainers))].join(", ") || "none assigned"}`}
                          end={
                            <CountBadge
                              value={unmarked.length}
                              tone={early ? "neutral" : "accent"}
                              unit={unmarked.length === 1 ? "batch" : "batches"}
                            />
                          }
                        />
                      )}
                      {ny.pending_leaves > 0 && (
                        <Row
                          to="/admin/leaves"
                          primary="Leave requests"
                          secondary="Approve or reject them before the days pass"
                          end={<CountBadge value={ny.pending_leaves} tone="accent" unit="waiting" />}
                        />
                      )}
                      {ny.pending_requests > 0 && (
                        <Row
                          to="/admin/requests"
                          primary="Open requests"
                          secondary="Trainer corrections and password resets"
                          end={<CountBadge value={ny.pending_requests} tone="accent" unit="open" />}
                        />
                      )}
                    </ListCard>
                  ) : (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 3 }}>
                      <PenTick size={22} />
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        Nothing waiting for you today.
                      </Typography>
                    </Box>
                  )}
                </Box>

                <Box>
                  <GroupTitle
                    sx={{ mt: 0 }}
                    count={d.today.length || undefined}
                    end={
                      <Button component={RouterLink} to="/admin/attendance" variant="text" size="small" sx={{ color: "text.secondary", mr: -3 }}>
                        Open register
                      </Button>
                    }
                  >
                    Today by batch
                  </GroupTitle>
                  {d.today.length === 0 ? (
                    <EmptyState action={{ label: "Create a batch", component: RouterLink, to: "/admin/batches" }}>
                      No active batches right now.
                    </EmptyState>
                  ) : (
                    <Box
                      component="ul"
                      sx={{
                        listStyle: "none",
                        m: 0,
                        p: 0,
                        mx: -2,
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))",
                        gap: 1,
                      }}
                    >
                      {d.today.map((b) => (
                        <Box component="li" key={b.batch_id} sx={{ display: "grid" }}>
                          <BatchCircle b={b} date={d.date} />
                        </Box>
                      ))}
                    </Box>
                  )}
                </Box>
              </Box>

              <KpiStrip
                items={[
                  { label: "This month", value: pct(d.month.percentage), note: d.month.countable_days ? `${d.month.attended} of ${d.month.countable_days} attended` : undefined },
                  { label: "Active learners", value: d.people.active_learners },
                  { label: "Active batches", value: d.people.active_batches },
                  { label: "Active trainers", value: d.people.active_trainers },
                ]}
              />

              <Box>
                <GroupTitle sx={{ mt: 0 }}>{monthLabel(thisMonth())} so far</GroupTitle>
                <MonthChart days={d.month_days || []} today={d.date} />
              </Box>
            </Box>
          </>
        );
      }}
    </Async>
    </>
  );
}
