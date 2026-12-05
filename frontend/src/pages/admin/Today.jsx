// Admin · Today. "What needs me today?"
// Needs-you block first, 4-figure KpiStrip, Month chart (the one moment), and Today by batch.
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import KpiStrip from "../../components/KpiStrip";
import PenTick from "../../components/PenTick";
import EmptyState from "../../components/EmptyState";
import { Async, LoadingBlock, LoadingRows } from "../../components/States";
import { GroupTitle, ListCard, Row } from "../../components/ListCard";
import { useApi } from "../../lib/useApi";
import { monthLabel, nice, thisMonth, todayLongIst } from "../../lib/dates";
import { countsText, pct } from "../../lib/labels";

function MonthChart({ days = [], today }) {
  const marked = days.filter((d) => d.percentage != null);
  const [selected, setSelected] = useState(null);
  const active = selected && days.some((d) => d.date === selected)
    ? days.find((d) => d.date === selected)
    : marked[marked.length - 1] || days[days.length - 1] || null;

  if (!days.length) {
    return (
      <Box
        sx={(t) => ({
          bgcolor: "background.paper",
          border: `1px solid ${t.palette.divider}`,
          borderRadius: `${t.radius.card}px`,
          p: 5,
        })}
      >
        <Typography variant="body1" color="text.secondary">
          No class days recorded this month yet.
        </Typography>
      </Box>
    );
  }

  const lowest = [...marked].sort((a, b) => a.percentage - b.percentage).slice(0, 2).filter((d) => d.percentage < 85);

  return (
    <Box
      sx={(t) => ({
        bgcolor: "background.paper",
        border: `1px solid ${t.palette.divider}`,
        borderRadius: `${t.radius.card}px`,
        p: { xs: 4, lg: 5 },
      })}
    >
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 2, mb: 4 }}>
        <Typography variant="h3" component="h2">
          {monthLabel(thisMonth())}
        </Typography>
        {active && (
          <Typography variant="body2" color="text.secondary" aria-live="polite" sx={{ fontVariantNumeric: "tabular-nums" }}>
            {nice(active.date)}: {active.percentage == null ? "not marked yet" : `${pct(active.percentage)} (${active.attended} of ${active.countable_days})`}
          </Typography>
        )}
      </Box>

      <Box
        role="list"
        aria-label="Daily academy attendance this month"
        sx={{
          display: "grid",
          gridTemplateColumns: `repeat(${days.length}, minmax(10px, 1fr))`,
          alignItems: "end",
          gap: { xs: 1, sm: 1.5 },
          height: 132,
          pt: 2,
          overflowX: "auto",
        }}
      >
        {days.map((d) => {
          const isToday = d.date === today;
          const isSelected = active?.date === d.date;
          const val = d.percentage ?? 0;
          const barH = d.percentage == null ? 8 : Math.max(10, Math.round((val / 100) * 100));
          return (
            <Box
              key={d.date}
              role="listitem"
              sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, height: "100%", justifyContent: "flex-end" }}
            >
              <ButtonBase
                onClick={() => setSelected(d.date)}
                aria-label={`${nice(d.date)}: ${d.percentage == null ? "not marked yet" : pct(d.percentage)}`}
                aria-pressed={isSelected}
                sx={(t) => ({
                  width: "100%",
                  maxWidth: 28,
                  minHeight: 44,
                  display: "flex",
                  alignItems: "flex-end",
                  justifyContent: "center",
                  borderRadius: `${t.radius.control}px`,
                  pb: 0.5,
                })}
              >
                <Box
                  sx={(t) => ({
                    width: "100%",
                    height: `${barH}px`,
                    borderRadius: "4px 4px 2px 2px",
                    bgcolor: isToday
                      ? t.tokens.accent
                      : d.percentage == null
                        ? "sunken"
                        : isSelected
                          ? t.tokens.text
                          : t.tokens.text2,
                    border: d.percentage == null ? `1px dashed ${t.tokens.fieldBorder}` : "none",
                    opacity: isToday || isSelected || d.percentage == null ? 1 : 0.72,
                    transition: `opacity ${t.motion.fast}ms ${t.motion.ease}, background-color ${t.motion.fast}ms ${t.motion.ease}`,
                  })}
                />
              </ButtonBase>
              <Typography
                variant="caption"
                aria-hidden
                sx={{
                  fontVariantNumeric: "tabular-nums",
                  color: isToday ? "text.primary" : "text.secondary",
                  fontWeight: isToday ? 600 : 400,
                }}
              >
                {Number(d.date.slice(8))}
              </Typography>
            </Box>
          );
        })}
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
        {lowest.length > 0
          ? `Lowest ${lowest.length === 1 ? "day" : "days"}: ${lowest.map((d) => `${nice(d.date)} (${pct(d.percentage)})`).join(", ")}`
          : marked.length > 0
            ? "All marked class days at 85% or higher."
            : "Bars fill in as trainers submit roll call."}
      </Typography>
    </Box>
  );
}

function BatchBar({ counts }) {
  if (!counts || counts.expected === 0) return null;
  const segs = [
    ["present", counts.present],
    ["late", counts.late],
    ["leave", counts.on_leave],
    ["absent", counts.absent],
  ].filter(([, n]) => n > 0);
  if (!segs.length) return null;
  return (
    <Box
      aria-hidden
      sx={{
        display: "flex",
        width: 88,
        height: 6,
        borderRadius: 999,
        bgcolor: "sunken",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      {segs.map(([k, n]) => (
        <Box key={k} sx={{ width: `${(n / counts.expected) * 100}%`, bgcolor: `status.${k}.ink` }} />
      ))}
    </Box>
  );
}

export default function AdminToday() {
  const state = useApi("/api/dashboard/admin");
  useEffect(() => {
    document.title = "Today · Calibo Attendance";
  }, []);

  return (
    <>
      <PageHeader title="Today" subline={todayLongIst()} />
      <Async
        state={state}
        loading={
          <Box sx={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <LoadingBlock height={96} label="Loading today's summary" />
            <LoadingRows rows={4} />
          </Box>
        }
      >
        {(d) => {
          const ny = d.needs_you;
          const hasNeeds = ny.not_marked_batches.length > 0 || ny.pending_leaves > 0 || ny.pending_requests > 0;
          return (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <Box>
                <GroupTitle sx={{ mt: 0 }}>Needs you today</GroupTitle>
                {hasNeeds ? (
                  <ListCard>
                    {ny.not_marked_batches.map((b) => (
                      <Row
                        key={b.batch_id}
                        to={`/admin/attendance?batch=${b.batch_id}&date=${d.date}`}
                        primary={`${b.name} not marked yet`}
                        secondary={`${b.counts.not_marked} of ${b.counts.expected} learners · ${b.trainers.join(", ") || "No trainer assigned"}`}
                      />
                    ))}
                    {ny.pending_leaves > 0 && (
                      <Row
                        to="/admin/leaves"
                        primary={`${ny.pending_leaves} leave ${ny.pending_leaves === 1 ? "request" : "requests"} waiting`}
                        secondary="Decide requests so class days stay up to date"
                      />
                    )}
                    {ny.pending_requests > 0 && (
                      <Row
                        to="/admin/requests"
                        primary={`${ny.pending_requests} open ${ny.pending_requests === 1 ? "request" : "requests"}`}
                        secondary="Trainer corrections and password resets"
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

              <KpiStrip
                items={[
                  { label: "This month", value: pct(d.month.percentage), note: d.month.countable_days ? `${d.month.attended} of ${d.month.countable_days} marks` : undefined },
                  { label: "Active learners", value: d.people.active_learners },
                  { label: "Active batches", value: d.people.active_batches },
                  { label: "Active trainers", value: d.people.active_trainers },
                ]}
              />

              <Box>
                <GroupTitle>Month so far</GroupTitle>
                <MonthChart days={d.month_days || []} today={d.date} />
              </Box>

              <Box>
                <GroupTitle
                  end={
                    <Typography component={RouterLink} to="/admin/attendance" variant="body2" color="text.secondary">
                      Open register
                    </Typography>
                  }
                >
                  Today by batch
                </GroupTitle>
                {d.today.length === 0 ? (
                  <EmptyState action={{ label: "Create a batch", component: RouterLink, to: "/admin/batches" }}>
                    No active batches right now.
                  </EmptyState>
                ) : (
                  <ListCard>
                    {d.today.map((b) => (
                      <Row
                        key={b.batch_id}
                        to={`/admin/attendance?batch=${b.batch_id}&date=${d.date}`}
                        primary={b.name}
                        secondary={
                          !b.is_class_day
                            ? `No class today · ${b.trainers.join(", ") || "No trainer"}`
                            : b.counts.marked === 0
                              ? `${b.counts.expected} learners · not marked yet`
                              : `${countsText(b.counts)} · ${b.trainers.join(", ") || "No trainer"}`
                        }
                        end={
                          b.is_class_day ? (
                            <Box sx={{ display: "flex", alignItems: "center", gap: 2.5 }}>
                              <BatchBar counts={b.counts} />
                              {b.fully_marked && <PenTick size={18} title="Submitted" />}
                            </Box>
                          ) : null
                        }
                      />
                    ))}
                  </ListCard>
                )}
              </Box>
            </Box>
          );
        }}
      </Async>
    </>
  );
}
