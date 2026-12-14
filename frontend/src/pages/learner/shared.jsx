// Shared bits of the learner screens: the learner's words for a day's status (DESIGN.md §2: learners
// see "Away", never "Absent"), the "Need a day off?" card, and who a leave request goes to.
import Typography from "@mui/material/Typography";
import { DarkActionCard } from "../../ui/Cards";
import { StatusText } from "../../ui/bits";
import { shortName } from "../../ui/PageHeader";

/** API status → the learner's word and its tone. */
export const LEARNER_WORD = {
  PRESENT: { word: "Here", tone: "here" },
  LATE: { word: "Late", tone: "late" },
  ABSENT: { word: "Away", tone: "away" },
  ON_LEAVE: { word: "On leave", tone: "ink" },
};

/** One class day's status as coloured text ("Here", "Late", "Away", "On leave", "Not marked"). */
export function DayStatus({ day }) {
  const w = LEARNER_WORD[day.status];
  if (w) {
    return (
      <StatusText tone={w.tone}>
        {w.word}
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

/** "Need a day off? Apply in a few taps." with the apply action. */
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
