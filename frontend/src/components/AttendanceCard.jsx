// The learner's attendance card (DESIGN "Moments"): a paper card with this month's dates as holes.
//   present  = punched hole + pen tick      late    = half-punched hole
//   absent   = red pen circle               on leave = small blue stamp
//   no class = blank                        not marked yet / still to come = faint dotted ring
// The % (from the API's attendance_calc) sits on the card and counts up once a day.
// No target line, no "classes you can miss": the card shows what happened, nothing else.
import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { animate, useReducedMotion } from "motion/react";
import PenTick from "./PenTick";
import { nice, parseIso, todayIso } from "../lib/dates";
import { pct } from "../lib/labels";

const HOLE = 26;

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
            bgcolor: t.tokens.sunken,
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
      <svg width={size} height={size} viewBox="0 0 26 26" fill="none" aria-hidden style={{ flexShrink: 0 }}>
        <path d={PEN_CIRCLE} stroke={s.absent.ink} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "leave") {
    return (
      <Box sx={{ ...ring, display: "grid", placeItems: "center" }}>
        <Box
          sx={{
            width: size - 10,
            height: size - 10,
            borderRadius: "3px",
            border: `1.5px solid ${s.leave.ink}`,
            bgcolor: s.leave.tint,
            transform: "rotate(-9deg)",
            opacity: 0.9,
          }}
        />
      </Box>
    );
  }
  if (kind === "open") return <Box sx={{ ...ring, border: `1.5px dotted ${t.tokens.fieldBorder}` }} />;
  return <Box sx={ring} />;
}

const KIND = { PRESENT: "present", LATE: "late", ABSENT: "absent", ON_LEAVE: "leave" };
const WORD = { present: "present", late: "late", absent: "absent", leave: "on leave", open: "not marked yet", none: "no class" };

export const dayKind = (d) => (!d.is_class_day ? "none" : KIND[d.status] || "open");

/** days: the calendar API's days for one month. */
export default function AttendanceCard({ batchName, monthLabel, days = [], summary, countKey = "card" }) {
  const t = useTheme();
  const shown = useDailyCountUp(summary?.percentage ?? null, countKey);
  const first = days[0] ? (parseIso(days[0].date).getDay() + 6) % 7 : 0; // Monday-first grid

  return (
    <Box
      sx={{
        position: "relative",
        maxWidth: 440,
        borderRadius: `${t.radius.sheet}px`,
        bgcolor: "background.paper",
        backgroundImage: t.tokens.paperGrain,
        boxShadow: t.tokens.shadowCard,
        p: { xs: 5, sm: 6 },
        pb: { xs: 6, sm: 7 },
      }}
    >
      <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 3 }}>
        <Typography variant="body2" color="text.secondary" noWrap>
          {batchName}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>
          {monthLabel}
        </Typography>
      </Box>

      <Typography variant="figureLg" component="p" sx={{ mt: 4 }}>
        {pct(shown == null ? null : Math.round(shown * 10) / 10)}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        {summary?.countable_days
          ? `${summary.attended} of ${summary.countable_days} marked class days attended`
          : "Your attendance shows here after your first marked class day."}
      </Typography>

      <Box
        role="list"
        aria-label={`${monthLabel}, day by day`}
        sx={{ mt: 6, display: "grid", gridTemplateColumns: `repeat(7, ${HOLE}px)`, justifyContent: "space-between", rowGap: 2 }}
      >
        {Array.from({ length: first }, (_, i) => (
          <Box key={`pad${i}`} aria-hidden />
        ))}
        {days.map((d) => {
          const kind = dayKind(d);
          const today = d.date === todayIso();
          return (
            <Box
              key={d.date}
              role="listitem"
              aria-label={`${nice(d.date)}: ${d.half_day_leave ? `${WORD[kind]}, half-day leave` : WORD[kind]}`}
              sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}
            >
              <Hole kind={kind} />
              <Typography
                variant="caption"
                aria-hidden
                sx={{
                  fontSize: 12,
                  lineHeight: "14px",
                  fontVariantNumeric: "tabular-nums",
                  color: today ? "text.primary" : "text.secondary",
                  fontWeight: today ? 600 : 400,
                  textDecoration: today ? "underline" : "none",
                  textUnderlineOffset: 2,
                }}
              >
                {Number(d.date.slice(8))}
              </Typography>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

export function CardLegend() {
  const items = [
    ["present", "Present"],
    ["late", "Late"],
    ["absent", "Absent"],
    ["leave", "On leave"],
    ["open", "Not marked yet"],
  ];
  return (
    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexWrap: "wrap", columnGap: 4, rowGap: 2 }}>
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
