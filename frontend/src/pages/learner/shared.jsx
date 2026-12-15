// Shared bits of the learner screens: a day's status in the same four words every role sees
// (Present / Late / Absent / On leave, from theme.js `statusLabel`), leave dates as a short range
// (`dayRange`), the "Need a day off?" card (Overview and Leave only), and who a leave request goes to.
import Typography from "@mui/material/Typography";
import { DarkActionCard } from "../../ui/Cards";
import { StatusText } from "../../ui/bits";
import { shortName } from "../../ui/PageHeader";
import { STATUS_LABEL, statusLabel, statusTone } from "../../theme";
import { nice } from "../../lib/dates";

/** API status → { word, tone }, built from theme.js so nothing says "Here" or "Away". */
export const LEARNER_WORD = Object.fromEntries(Object.keys(STATUS_LABEL).map((s) => [s, { word: statusLabel(s), tone: statusTone(s) }]));

/**
 * Leave dates as a short range: one day "Thu 3 Dec", same month "2–3 Dec",
 * across months "30 Nov – 2 Dec". `half` adds " · ½ day" ("Fri 18 Dec · ½ day").
 */
export function dayRange(from, to = from, half = false) {
  if (!to || to === from) return `${nice(from)}${half ? " · ½ day" : ""}`;
  const dm = (s) => nice(s, { day: "numeric", month: "short" });
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))}–${dm(to)}`;
  return `${dm(from)} – ${dm(to)}`;
}

/** One class day's status as coloured text ("Present", "Late", "Absent", "On leave", "Not marked"). */
export function DayStatus({ day }) {
  if (STATUS_LABEL[day.status]) {
    return (
      <StatusText tone={statusTone(day.status)}>
        {statusLabel(day.status)}
        {day.half_day_leave && day.status !== "ON_LEAVE" ? " · ½-day leave" : ""}
      </StatusText>
    );
  }
  if (day.leave_pending) return <StatusText tone="warn">Leave waiting</StatusText>;
  return (
    <Typography component="span" sx={{ color: "muted", fontSize: 14, fontWeight: 500, whiteSpace: "nowrap" }}>
      {day.is_future ? "Coming up" : "Not marked"}
    </Typography>
  );
}

/**
 * Who sees a leave request, from the server's LEAVE_APPROVERS (trainer | admin | both).
 * Returns the people as a phrase ("Priya R. and the academy admin") and whether it's one person.
 */
export function approversPhrase(mode, trainers = []) {
  const names = trainers.map(shortName);
  const tr = names.length === 0 ? "your trainer" : names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  if (mode === "admin") return { who: "the academy admin", one: true };
  if (mode === "trainer") return { who: tr, one: names.length <= 1 };
  return { who: `${tr} and the academy admin`, one: false };
}

/** "Need a day off? Apply in a few taps." with the apply action. Shown on Overview and Leave only. */
export function DayOffCard({ mode, trainers, sx, minHeight, compact }) {
  const { who, one } = approversPhrase(mode, trainers);
  const sentence = `${who.charAt(0).toUpperCase()}${who.slice(1)} ${one ? "sees" : "see"} your request right away.`;
  return (
    <DarkActionCard
      headline={["Need a", "day", "off?\nApply in a few taps."]}
      body={sentence}
      action={{ label: "Apply for leave", to: "/learner/leaves?apply=1" }}
      minHeight={minHeight}
      compact={compact}
      sx={sx}
    />
  );
}
