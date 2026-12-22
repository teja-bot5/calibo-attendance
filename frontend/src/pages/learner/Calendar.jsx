// Learner · Calendar (V5LCal*). A month grid where each class day is filled with its status colour and
// mark (Present mint · Late butter · Absent stone · On leave lavender), the shared StatusLegend, and the
// selected day's card. No "Apply for leave" here: that lives on Overview and Leave.
// Data: /api/attendance/learner/{id}/calendar?month=YYYY-MM. The month lives in ?month=.
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { ChevronLeft, ChevronRight } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import PhaseMark from "../../ui/PhaseMark";
import StatusLegend from "../../ui/StatusLegend";
import { CircleButton, DropdownPill, SectionHead } from "../../ui/bits";
import { ErrorState } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { useAuth } from "../../lib/auth";
import { clockLabel, monthLabel, nice, parseIso, shiftMonth, thisMonth, todayIso } from "../../lib/dates";
import { shortName } from "../../ui/PageHeader";
import { statusFill, statusLabel } from "../../theme";

const MARK = { PRESENT: "present", LATE: "late", ABSENT: "absent", ON_LEAVE: "leave" };
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function dayLabel(d) {
  const date = nice(d.date, { weekday: "long", day: "numeric", month: "long" });
  if (!d.is_class_day) return `${date}, ${d.holiday_name || "no class"}`;
  if (d.status) return `${date}, ${statusLabel(d.status)}`;
  if (d.leave_pending) return `${date}, leave waiting`;
  return `${date}, ${d.is_future ? "class coming up" : "not marked"}`;
}

function Cell({ d, selected, today, onSelect, small }) {
  const day = Number(d.date.slice(8));
  const marked = d.is_class_day && d.status;
  const quiet = !d.is_class_day;
  return (
    <ButtonBase
      onClick={() => onSelect(d.date)}
      aria-label={dayLabel(d)}
      aria-pressed={selected}
      sx={(t) => ({
        position: "relative",
        display: "block",
        textAlign: "left",
        width: "100%",
        height: { xs: 44, sm: 64, lg: "clamp(64px, 9.6vh, 104px)" },
        "@media (pointer: coarse)": { "&::after": { content: '""', position: "absolute", inset: "-3px" } },
        borderRadius: { xs: "12px", lg: "14px" },
        bgcolor: marked ? statusFill(d.status) : "transparent",
        border: selected
          ? `1.5px solid ${t.colors.ink}`
          : quiet
            ? "1px solid transparent"
            : marked
              ? "1px solid transparent"
              : `1px solid ${t.colors.line}`,
        p: { xs: "5px 7px", lg: "10px 11px" },
        "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2 },
      })}
    >
      <Typography
        component="span"
        sx={{
          display: "block",
          fontSize: { xs: 14, lg: 15 },
          fontWeight: today ? 800 : 600,
          color: quiet ? "muted3" : "ink",
          lineHeight: 1.2,
          textDecoration: today ? "underline" : "none",
          textUnderlineOffset: 3,
        }}
      >
        {day}
      </Typography>
      {(d.is_extra_class || d.holiday_name) && (
        // Inside the cell at every size (44px phone cells too): an extra class day says so, a holiday says Holiday.
        <Typography
          component="span"
          title={d.holiday_name || undefined}
          sx={{
            position: "absolute",
            left: { xs: 2, lg: 11 },
            right: { xs: 2, lg: d.is_class_day ? 30 : 6 },
            bottom: { xs: 3, sm: 8, lg: 12 },
            fontSize: { xs: 9, sm: 10, lg: 11 },
            fontWeight: d.is_extra_class ? 600 : 400,
            color: d.is_extra_class ? "ink" : "muted3",
            textAlign: { xs: "center", sm: "left" },
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            ...(small && d.is_class_day && (d.status || d.leave_pending) ? { display: "none" } : {}),
          }}
        >
          {d.is_extra_class ? (small ? "Extra" : d.holiday_name || "Extra class") : "Holiday"}
        </Typography>
      )}
      {d.is_class_day && (d.status || d.leave_pending) && (
        <Box sx={{ position: "absolute", right: { xs: 5, lg: 10 }, bottom: { xs: 5, lg: 10 }, lineHeight: 0 }}>
          <PhaseMark kind={d.status ? MARK[d.status] : "waiting"} size={small ? 10 : 14} />
        </Box>
      )}
    </ButtonBase>
  );
}

function MonthGrid({ days, selected, onSelect, today, small }) {
  const lead = (parseIso(days[0].date).getDay() + 6) % 7;
  return (
    <Box role="grid" aria-label="Month" sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", columnGap: { xs: 1.5, lg: 2 }, rowGap: { xs: 1.5, lg: 2 } }}>
      {WEEK.map((w) => (
        <Typography key={w} role="columnheader" sx={{ textAlign: "center", fontSize: { xs: 13, lg: 12 }, color: { xs: "muted2", lg: "muted" }, pb: { xs: 0.5, lg: 1.5 } }}>
          {w}
        </Typography>
      ))}
      {Array.from({ length: lead }, (_, i) => (
        <Box key={`e${i}`} aria-hidden />
      ))}
      {days.map((d) => (
        <Box key={d.date} role="gridcell" sx={{ minWidth: 0 }}>
          <Cell d={d} selected={selected === d.date} today={today === d.date} onSelect={onSelect} small={small} />
        </Box>
      ))}
    </Box>
  );
}

function headlineFor(d) {
  if (!d.is_class_day) return d.holiday_name || "No class";
  if (d.status) return statusLabel(d.status) + (d.half_day_leave && d.status !== "ON_LEAVE" ? " · ½-day leave" : "");
  if (d.leave_pending) return "Leave waiting";
  return d.is_future ? "Coming up" : "Not marked";
}

/** The selected day: date, status, then class · batch · time · trainer (only what we store). */
function DayCard({ d, batch, compact }) {
  if (!d) return null;
  const date = nice(d.date, { weekday: "short", day: "numeric", month: "short" });
  // The day belongs to the learner's current batch (match by id, or by name when the day has no id).
  const current = Boolean(batch) && (d.batch_id != null ? d.batch_id === batch.id : !d.batch_name || d.batch_name === batch.name);
  const rows = d.is_class_day
    ? [
        current && ["Class", batch.course_name || batch.name],
        ["Batch", d.batch_name || batch?.name],
        current && ["Time", clockLabel(batch.class_start_time)],
        current && batch.trainers?.length && ["Trainer", batch.trainers.map(shortName).join(", ")],
        d.is_extra_class && ["Note", "Extra class day"],
      ].filter(Boolean)
    : [d.reason && d.reason !== d.holiday_name && ["Why", d.reason]].filter(Boolean);
  if (compact) {
    const bits = [current && clockLabel(batch.class_start_time), current && batch.trainers?.[0] && shortName(batch.trainers[0])].filter(Boolean);
    return (
      <Box aria-live="polite" sx={(t) => ({ bgcolor: "blue", borderRadius: `${t.radii.cardPhone}px`, p: "16px 18px" })}>
        <Typography sx={{ fontSize: 12, color: "muted2" }}>
          {date}
          {d.is_class_day && d.batch_name ? ` · ${current ? batch.course_name || batch.name : d.batch_name}` : ""}
        </Typography>
        <Typography variant="h4" component="p" sx={{ fontSize: 22, mt: 0.5 }}>
          {headlineFor(d)}
        </Typography>
        {d.is_class_day && bits.length > 0 && (
          <Typography sx={{ fontSize: 12, color: "muted2", mt: 0.5 }}>{bits.join(" · ")}</Typography>
        )}
      </Box>
    );
  }
  return (
    <Box
      aria-live="polite"
      sx={(t) => ({ bgcolor: "blue", borderRadius: `${t.radii.card}px`, p: "22px 24px", display: "flex", flexDirection: "column" })}
    >
      <Typography sx={{ fontSize: 13, color: "muted2" }}>{date}</Typography>
      <Typography variant="h4" component="p" sx={{ mt: 0.5 }}>
        {headlineFor(d)}
      </Typography>
      {rows.length > 0 && (
        <Box component="dl" sx={(t) => ({ m: 0, mt: 4, borderTop: `1px solid ${t.colors.blueLine}` })}>
          {rows.map(([k, v]) => (
            <Box key={k} sx={(t) => ({ display: "flex", justifyContent: "space-between", gap: 3, py: 2.5, borderBottom: `1px solid ${t.colors.blueLine}` })}>
              <Typography component="dt" sx={{ fontSize: 14, color: "muted2" }}>
                {k}
              </Typography>
              <Typography component="dd" sx={{ m: 0, fontSize: 14, fontWeight: 600, textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>
                {v}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

export default function LearnerCalendar() {
  const { user } = useAuth();
  const mode = useMode();
  const [params, setParams] = useSearchParams();
  const month = params.get("month") || thisMonth();
  const state = useApi(`/api/attendance/learner/${user.learner_id}/calendar`, { month });
  const dash = useApi("/api/dashboard/learner");
  const [picked, setPicked] = useState(null);
  const today = dash.data?.date || todayIso();

  const days = state.data?.month === month ? state.data.days : null;
  const selected = useMemo(() => {
    if (!days) return null;
    if (picked && days.some((d) => d.date === picked)) return picked;
    if (days.some((d) => d.date === today)) return today;
    return (days.find((d) => d.is_class_day) || days[0]).date;
  }, [days, picked, today]);
  const day = days?.find((d) => d.date === selected);

  const go = (m) => setParams({ month: m }, { replace: true });
  const months = useMemo(() => {
    const now = thisMonth();
    const out = [];
    for (let i = -11; i <= 2; i += 1) out.push(shiftMonth(now, i));
    if (!out.includes(month)) out.push(month);
    return out.sort().map((m) => ({ value: m, label: monthLabel(m) }));
  }, [month]);

  const nav = (
    <Box sx={{ display: "flex", gap: { xs: 2, lg: 3 } }}>
      <CircleButton icon={ChevronLeft} label="Previous month" onClick={() => go(shiftMonth(month, -1))} />
      <CircleButton icon={ChevronRight} label="Next month" onClick={() => go(shiftMonth(month, 1))} />
    </Box>
  );
  const phone = mode === "phone";
  const batch = dash.data?.batch;

  return (
    <>
      <PageHeader
        title="Calendar"
        pills={phone ? nav : (
          <>
            <DropdownPill label="Month" value={month} options={months} onChange={go} />
            {nav}
          </>
        )}
      />
      {state.error ? (
        <ErrorState error={state.error} onRetry={state.reload} />
      ) : (
        <Box
          sx={{
            display: "grid",
            gap: { xs: 5, lg: 7 },
            gridTemplateColumns: "minmax(0, 1fr)",
            alignItems: "start",
            // side by side: the day card is only as tall as what it says
            "@container (min-width: 820px)": { gridTemplateColumns: "minmax(0, 1.7fr) minmax(280px, 1fr)" },
          }}
        >
          <Box component="section" aria-labelledby="month-h" sx={{ minWidth: 0 }}>
            <SectionHead title={phone ? monthLabel(month) : monthLabel(month).split(" ")[0]} id="month-h" sx={{ mb: { xs: 1.5, lg: 4 }, minHeight: { sm: 44 } }}>
              {!phone && <StatusLegend holiday sx={{ maxWidth: 420 }} />}
            </SectionHead>
            <Box
              sx={(t) => ({
                border: { xs: 0, sm: `1px solid ${t.colors.line}` },
                borderRadius: { sm: `${t.radii.card}px`, lg: "28px" },
                p: { xs: 0, sm: 3, lg: "clamp(14px, 1.4vw, 22px) clamp(14px, 1.4vw, 18px)" },
              })}
            >
              {days ? (
                <MonthGrid days={days} selected={selected} onSelect={setPicked} today={today} small={phone} />
              ) : (
                <Box role="status" aria-label="Loading the month" sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: { xs: 1.5, lg: 2 }, pt: { xs: 6, lg: 8 } }}>
                  {Array.from({ length: 35 }, (_, i) => (
                    <Skeleton key={i} variant="rounded" sx={{ height: { xs: 44, sm: 64, lg: "clamp(64px, 9.6vh, 104px)" }, borderRadius: { xs: "12px", lg: "14px" } }} />
                  ))}
                </Box>
              )}
            </Box>
            {phone && <StatusLegend holiday sx={{ mt: 4 }} />}
          </Box>
          <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            {!phone && <SectionHead title="Selected day" sx={{ mb: { xs: 2.5, lg: 4 }, minHeight: { sm: 44 } }} />}
            <DayCard d={day} batch={batch} compact={phone} />
          </Box>
        </Box>
      )}
    </>
  );
}
