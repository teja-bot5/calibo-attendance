// Range data for the staff hero charts (admin Today, trainer Today).
//   1M        → the class days of this month (passed in, from the dashboard)
//   3M/6M/ALL → one point per month: /api/reports/batch-wise?month= totals (attendance_calc.combine
//               over the batches the caller can see; a trainer only gets their own).
// No % is computed here: every value comes from the API.
import { useEffect, useState } from "react";
import { api } from "./api";
import { parseIso, shiftMonth } from "./dates";

export const RANGES = [
  { value: "1M", label: "1M" },
  { value: "3M", label: "3M" },
  { value: "6M", label: "6M" },
  { value: "ALL", label: "ALL" },
];

const monthShort = (ym) => parseIso(`${ym}-01`).toLocaleDateString("en-IN", { month: "short" });
const monthLong = (ym) => parseIso(`${ym}-01`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

/** The months a range covers, oldest first, never before firstYm (ALL is capped at 12 months). */
export function monthsFor(range, thisYm, firstYm) {
  const back = { "3M": 2, "6M": 5, ALL: 11 }[range] ?? 0;
  let ym = shiftMonth(thisYm, -back);
  if (firstYm && ym < firstYm) ym = firstYm;
  const out = [];
  while (ym <= thisYm) {
    out.push(ym);
    ym = shiftMonth(ym, 1);
  }
  return out;
}

/** Monthly points for 3M/6M/ALL (null while loading, and for 1M). hrefFor(ym) → where a point opens. */
export function useMonthlyPoints(range, thisYm, firstYm, hrefFor) {
  const key = `${range}:${thisYm}:${firstYm}`;
  const [state, setState] = useState({ key: null, points: null });
  useEffect(() => {
    if (range === "1M" || !thisYm) return undefined;
    let live = true;
    const months = monthsFor(range, thisYm, firstYm);
    Promise.all(
      months.map((ym) =>
        api("/api/reports/batch-wise", { params: { month: ym } })
          .then((r) => ({ key: ym, label: monthShort(ym), tip: monthLong(ym), value: r.totals?.countable_days ? r.totals.percentage : null, counts: r.totals, href: hrefFor?.(ym) }))
          .catch(() => ({ key: ym, label: monthShort(ym), tip: monthLong(ym), value: null })),
      ),
    ).then((points) => live && setState({ key, points }));
    return () => {
      live = false;
    };
    // hrefFor is a fresh function each render; the key covers what changes the data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return range === "1M" ? null : state.key === key ? state.points : null;
}
