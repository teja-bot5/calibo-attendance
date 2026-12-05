// Dates travel as "YYYY-MM-DD" strings. Build them from local parts — never toISOString(),
// which shifts to UTC and gives yesterday's date before 5:30 AM in India.
export const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const parseIso = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const todayIso = () => iso(new Date());

export const addDays = (s, n) => {
  const d = parseIso(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};

export const nice = (s, opts = { weekday: "short", day: "numeric", month: "short" }) =>
  parseIso(s).toLocaleDateString("en-IN", opts);

export const span = (from, to) => (from === to ? nice(from) : `${nice(from)} – ${nice(to)}`);

export const relativeDay = (s) => {
  const t = todayIso();
  if (s === t) return "Today";
  if (s === addDays(t, -1)) return "Yesterday";
  if (s === addDays(t, 1)) return "Tomorrow";
  return nice(s);
};

export const timeAgo = (isoDateTime) => {
  const diff = (Date.now() - new Date(isoDateTime).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};

// Today's date in IST, written out: "Saturday, 5 December".
export const todayLongIst = () =>
  new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date());

// "9:41 am" in IST.
export const timeIst = (d) =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(d);

// Server timestamps: Postgres sends an offset; SQLite drops it (stored as UTC). Read both as UTC.
export const serverTime = (s) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`).getTime();

// "5 Dec, 9:41 am" in IST, for "when" columns.
export const whenIst = (s) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(serverTime(s));

// "2026-12" → "December 2026"; month helpers for month pickers.
export const monthLabel = (ym) => parseIso(`${ym}-01`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
export const thisMonth = () => todayIso().slice(0, 7);
export const shiftMonth = (ym, n) => {
  const d = parseIso(`${ym}-01`);
  d.setMonth(d.getMonth() + n);
  return iso(d).slice(0, 7);
};
