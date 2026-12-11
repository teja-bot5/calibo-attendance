// The learner's attendance card (DESIGN.md v2 "Heroes"): one glass card over the batch's wash, with a
// month's dates as punch holes.
//   present  = punched hole + pen tick      late    = half-punched hole
//   absent   = red pen circle               on leave = small blue stamp
//   no class = blank                        not marked yet / still to come = faint dotted ring
// This month's card carries the % (from the API's attendance_calc, never computed here) in the serif,
// counting up once a day. Earlier months sit behind it as a stack: swipe right (or the arrow) to go back.
// No target line, no "classes you can miss": the card shows what happened, nothing else.
import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import PenTick from "./PenTick";
import { GlassCard } from "./HeroWash";
import { ErrorState } from "./States";
import { useApi } from "../lib/useApi";
import { monthLabel, nice, parseIso, shiftMonth, thisMonth, todayIso } from "../lib/dates";
import { pct } from "../lib/labels";

const HOLE = 26;
const SWIPE = 64; // px of drag that turns the month

/** Count from 0 to `value` once per day per key; afterwards (and with reduced motion) show it straight away. */
function useDailyCountUp(value, key) {
  const reduce = useReducedMotion();
  const storeKey = `calibo.countup.${key}.${todayIso()}`;
  const seen = (() => {
    try {
      return localStorage.getItem(storeKey) === "1";
    } catch {
      return true;
    }
  })();
  const [shown, setShown] = useState(value == null || seen || reduce ? value : 0);
  useEffect(() => {
    if (value == null || seen || reduce) {
      setShown(value);
      return undefined;
    }
    try {
      localStorage.setItem(storeKey, "1");
    } catch {
      /* private mode */
    }
    const c = animate(0, value, { duration: 0.6, ease: [0.23, 1, 0.32, 1], onUpdate: setShown });
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return shown;
}

// A pen circle drawn by hand: starts a little past where it ends.
const PEN_CIRCLE = "M14.6 3.4C20.6 3.9 24 8.3 23.4 13.6C22.8 19.3 18.1 23 12.6 22.6C7.1 22.2 3 18 3.3 12.5C3.6 7.4 7.6 3.5 12.9 3.6C15.6 3.7 17.3 4.6 18.6 5.6";

export function Hole({ kind, size = HOLE }) {
  const t = useTheme();
  const s = t.tokens.status;
  const ring = { width: size, height: size, borderRadius: "50%", flexShrink: 0 };
  if (kind === "present" || kind === "late") {
    return (
      <Box sx={{ ...ring, position: "relative", display: "grid", placeItems: "center" }}>
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            bgcolor: t.tokens.holeFill,
            boxShadow: t.tokens.holeInset,
            // Half-punched: only the left half is cut out; the right half keeps a pencil edge.
            clipPath: kind === "late" ? "inset(0 50% 0 0)" : undefined,
          }}
        />
        {kind === "late" && <Box sx={{ position: "absolute", inset: 0, borderRadius: "50%", border: `1.5px solid ${s.late.ink}` }} />}
        {kind === "present" && <PenTick size={size - 8} strokeWidth={2} style={{ position: "relative" }} />}
      </Box>
    );
  }
  if (kind === "absent") {
    return (
      <svg width={size} height={size} viewBox="0 0 26 26" fill="none" aria-hidden style={{ flexShrink: 0, display: "block" }}>
        <path d={PEN_CIRCLE} stroke={s.absent.ink} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "leave") {
    return (
      <Box sx={{ ...ring, display: "grid", placeItems: "center" }}>
        {/* A rubber stamp: filled tint, ink edge, one inked stroke across, set a little askew. */}
        <Box
          sx={{
            width: Math.max(12, size - 8),
            height: Math.max(12, size - 8),
            borderRadius: "4px",
            border: `1.5px solid ${s.leave.ink}`,
            bgcolor: s.leave.tint,
            transform: "rotate(-9deg)",
            display: "grid",
            placeItems: "center",
          }}
        >
          <Box sx={{ width: "55%", height: 1.5, borderRadius: 1, bgcolor: s.leave.ink }} />
        </Box>
      </Box>
    );
  }
  if (kind === "open") return <Box sx={{ ...ring, border: `1.5px dotted ${t.tokens.fieldBorder}` }} />;
  // A class day still to come: a faint centre dot, so it never reads as "not marked".
  if (kind === "upcoming") {
    return (
      <Box sx={{ ...ring, display: "grid", placeItems: "center" }}>
        <Box sx={{ width: 4, height: 4, borderRadius: "50%", bgcolor: t.tokens.fieldBorder }} />
      </Box>
    );
  }
  return <Box sx={ring} />;
}

const KIND = { PRESENT: "present", LATE: "late", ABSENT: "absent", ON_LEAVE: "leave" };
const WORD = {
  present: "present",
  late: "late",
  absent: "absent",
  leave: "on leave",
  open: "not marked yet",
  upcoming: "class day, still to come",
  none: "no class",
};

export const dayKind = (d) => (!d.is_class_day ? "none" : KIND[d.status] || "open");

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** The punch grid for one month. Monday first; today's hole has the yellow ring. */
function PunchGrid({ days, label }) {
  const first = days[0] ? (parseIso(days[0].date).getDay() + 6) % 7 : 0;
  const today = todayIso();
  return (
    <Box
      role="list"
      aria-label={`${label}, day by day`}
      sx={{ display: "grid", gridTemplateColumns: `repeat(7, ${HOLE}px)`, justifyContent: "space-between", rowGap: 2 }}
    >
      {WEEKDAYS.map((w, i) => (
        <Typography key={i} variant="caption" color="text.secondary" aria-hidden sx={{ textAlign: "center", lineHeight: "16px" }}>
          {w}
        </Typography>
      ))}
      {Array.from({ length: first }, (_, i) => (
        <Box key={`pad${i}`} aria-hidden />
      ))}
      {days.map((d) => {
        const base = dayKind(d);
        const kind = base === "open" && d.is_future ? "upcoming" : base;
        const isToday = d.date === today;
        return (
          <Box
            key={d.date}
            role="listitem"
            aria-label={`${nice(d.date)}${isToday ? ", today" : ""}: ${d.half_day_leave ? `${WORD[kind]}, half-day leave` : WORD[kind]}`}
            sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}
          >
            <Box
              sx={(t) => ({
                borderRadius: "50%",
                outline: isToday ? `2px solid ${t.tokens.accent}` : "none",
                outlineOffset: 2,
              })}
            >
              <Hole kind={kind} />
            </Box>
            <Typography
              variant="caption"
              aria-hidden
              sx={{
                fontSize: 12,
                lineHeight: "14px",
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
  );
}

function MonthArrows({ onOlder, onNewer }) {
  const btn = { width: 44, height: 44, color: "text.primary", "&.Mui-disabled": { color: "text.disabled" } };
  return (
    <Box sx={{ display: "flex", alignItems: "center", mr: -2.5 }}>
      <IconButton aria-label="Previous month" onClick={onOlder} disabled={!onOlder} sx={btn}>
        <ChevronLeft size={18} strokeWidth={1.5} aria-hidden />
      </IconButton>
      <IconButton aria-label="Next month" onClick={onNewer} disabled={!onNewer} sx={btn}>
        <ChevronRight size={18} strokeWidth={1.5} aria-hidden />
      </IconButton>
    </Box>
  );
}

/**
 * This month's card on top of a stack of earlier months (back to the batch's first month).
 * learnerId: whose calendar. firstMonth: "YYYY-MM", the oldest month to offer. summary: the API's
 * attendance summary (shown on this month's card only); since: "1 Sep", where that summary starts.
 */
export function MonthStack({ learnerId, firstMonth, since, summary, countKey = "card" }) {
  const t = useTheme();
  const reduce = useReducedMotion();
  const now = thisMonth();
  const [month, setMonth] = useState(now);
  const [dir, setDir] = useState(0);
  const cal = useApi(`/api/attendance/learner/${learnerId}/calendar`, { month });
  const shown = useDailyCountUp(summary?.percentage ?? null, countKey);

  const older = firstMonth && month > firstMonth ? shiftMonth(month, -1) : null;
  const newer = month < now ? shiftMonth(month, 1) : null;
  const go = (m, d) => {
    if (!m) return;
    setDir(d);
    setMonth(m);
  };
  const behind = firstMonth ? Math.min(2, Math.max(0, monthsBetween(firstMonth, month))) : 0;
  const isNow = month === now;
  const days = cal.data?.month === month ? cal.data.days : null;
  const label = monthLabel(month);

  return (
    <Box sx={{ position: "relative", isolation: "isolate", pb: behind ? `${behind * 10}px` : 0 }}>
      {/* Earlier months peeking out under the card. Plain layers (only the top card is glass), clipped
          to the strip below the card so they never show through it. */}
      {Array.from({ length: behind }, (_, i) => (
        <Box
          key={i}
          aria-hidden
          sx={{
            position: "absolute",
            insetInline: `${(i + 1) * 12}px`,
            height: 40,
            bottom: `${(behind - 1 - i) * 10}px`,
            clipPath: `inset(${40 - (i + 1) * 10}px 0 0 0)`,
            borderRadius: `${t.radius.card}px`,
            bgcolor: `rgba(255,255,255,${0.8 - i * 0.25})`,
            border: `1px solid ${t.tokens.hairline}`,
            zIndex: -1 - i,
          }}
        />
      ))}

      <GlassCard
        component={motion.div}
        drag={reduce ? false : "x"}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.35}
        dragSnapToOrigin
        onDragEnd={(_, info) => {
          const dx = info.offset.x + info.velocity.x * 0.1;
          if (dx > SWIPE) go(older, -1);
          else if (dx < -SWIPE) go(newer, 1);
        }}
        style={{ touchAction: "pan-y" }}
        sx={{ p: { xs: 5, sm: 6 }, pb: { xs: 6, sm: 7 }, cursor: reduce ? "auto" : "grab", "&:active": { cursor: reduce ? "auto" : "grabbing" } }}
      >
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 3, minHeight: 44 }}>
          <Typography variant="body1" component="h2" sx={{ fontWeight: 500 }} aria-live="polite">
            {label}
          </Typography>
          <MonthArrows onOlder={older ? () => go(older, -1) : null} onNewer={newer ? () => go(newer, 1) : null} />
        </Box>

        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={month}
            custom={dir}
            initial={reduce ? false : { opacity: 0, x: dir * -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, x: dir * 16 }}
            transition={{ duration: 0.2, ease: t.motion.easeArray }}
          >
            {isNow ? (
              <>
                <Typography variant="hero" component="p" sx={{ mt: 2 }}>
                  {pct(shown == null ? null : Math.round(shown * 10) / 10)}
                </Typography>
                {/* The % covers the whole course, not this month: the sentence says so. */}
                <Typography variant="body2" sx={{ mt: 1 }}>
                  {summary?.countable_days
                    ? `${summary.attended} of ${summary.countable_days} marked class days attended${since ? ` since ${since}` : ""}`
                    : "Your attendance shows here after your first marked class day."}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  Approved leave and holidays aren't counted
                </Typography>
              </>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                Every class day that month, with its mark
              </Typography>
            )}

            <Box sx={{ mt: 5, minHeight: 5 * 48 }}>
              {cal.error && cal.data?.month !== month ? (
                <ErrorState error={cal.error} onRetry={cal.reload} />
              ) : days ? (
                <PunchGrid days={days} label={label} />
              ) : (
                <Box role="status" aria-label={`Loading ${label}`} />
              )}
            </Box>
            <Box sx={(th) => ({ mt: 5, pt: 4, borderTop: `1px solid ${th.tokens.hairline}` })}>
              <CardLegend />
            </Box>
          </motion.div>
        </AnimatePresence>
      </GlassCard>
    </Box>
  );
}

const monthsBetween = (a, b) => {
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
};

export function CardLegend() {
  const items = [
    ["present", "Present"],
    ["late", "Late"],
    ["absent", "Absent"],
    ["leave", "On leave"],
    ["open", "Not marked yet"],
    ["upcoming", "Still to come"],
  ];
  return (
    <Box component="ul" aria-label="Key" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexWrap: "wrap", columnGap: 4, rowGap: 2 }}>
      {items.map(([k, label]) => (
        <Box component="li" key={k} sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Hole kind={k} size={18} />
          <Typography variant="body2" color="text.secondary">
            {label}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
