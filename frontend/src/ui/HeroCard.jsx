// HeroCard (DESIGN.md §4.2): the pale-blue card with a label, the big number, one line of explanation,
// and a chart: an area line with a dark tooltip pill ("Nov · 93%"), or bars with % on top.
// Every % arrives from the API (attendance_calc). Same ink for every value: no colour by threshold,
// no target line.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { animate, useReducedMotion } from "motion/react";
import { useTheme } from "@mui/material/styles";
import { Kebab } from "./bits";
import { pct } from "../lib/labels";
import { todayIso } from "../lib/dates";

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    setW(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** The hero number counts up once per day per key (DESIGN.md §9), straight away with reduced motion. */
export function useCountUp(value, key) {
  const reduce = useReducedMotion();
  const storeKey = `calibo.countup.${key}.${todayIso()}`;
  let seen = true;
  try {
    seen = !key || localStorage.getItem(storeKey) === "1";
  } catch {
    /* private mode */
  }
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
    const c = animate(0, value, { duration: 0.7, ease: [0.23, 1, 0.32, 1], onUpdate: (v) => setShown(Math.round(v * 10) / 10) });
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return shown;
}

/** points: [{label, tip, value}] (value 0–100 or null). */
function AreaChart({ points, height }) {
  const c = useTheme().colors;
  const [ref, w] = useWidth();
  const real = points.map((p, i) => ({ ...p, i })).filter((p) => p.value != null);
  const [sel, setSel] = useState(null);
  const active = sel ?? real[real.length - 1]?.i ?? null;
  if (!real.length) return <Box ref={ref} sx={{ height }} />;
  const vals = real.map((p) => p.value);
  const lo = Math.max(0, Math.min(...vals) - 20);
  const hi = 100;
  const n = points.length;
  const x = (i) => (n <= 1 ? w / 2 : (i / (n - 1)) * w);
  const y = (v) => 6 + (1 - (v - lo) / (hi - lo || 1)) * (height - 12);
  const line = real.map((p) => `${x(p.i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${x(real[0].i).toFixed(1)},${height} ${line} ${x(real[real.length - 1].i).toFixed(1)},${height}`;
  const a = points[active];
  const ax = active != null ? x(active) : 0;
  const ay = a?.value != null ? y(a.value) : 0;
  const tipW = 96;
  const tipLeft = Math.min(Math.max(ax - tipW / 2, 0), Math.max(w - tipW, 0));

  const pick = (clientX) => {
    const box = ref.current.getBoundingClientRect();
    const i = Math.round(((clientX - box.left) / Math.max(box.width, 1)) * (n - 1));
    const near = real.reduce((best, p) => (Math.abs(p.i - i) < Math.abs(best.i - i) ? p : best), real[0]);
    setSel(near.i);
  };

  return (
    <Box
      ref={ref}
      tabIndex={0}
      role="img"
      aria-label={`${points.length} points. ${a ? `${a.tip || a.label}: ${pct(a.value)}` : ""}`}
      onPointerMove={(e) => w && pick(e.clientX)}
      onPointerDown={(e) => w && pick(e.clientX)}
      onKeyDown={(e) => {
        const at = real.findIndex((p) => p.i === active);
        if (e.key === "ArrowLeft" && at > 0) setSel(real[at - 1].i);
        if (e.key === "ArrowRight" && at < real.length - 1) setSel(real[at + 1].i);
      }}
      sx={{ position: "relative", height, touchAction: "pan-y", outline: "none", "&:focus-visible": { outline: `2px solid ${c.ink}`, outlineOffset: 4, borderRadius: 2 } }}
    >
      {w > 0 && (
        <svg width={w} height={height} style={{ display: "block", overflow: "visible" }} aria-hidden>
          <defs>
            <linearGradient id="heroFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={c.chartFill} />
              <stop offset="1" stopColor={c.blue} stopOpacity="0" />
            </linearGradient>
          </defs>
          {real.length > 1 && <polygon points={area} fill="url(#heroFill)" />}
          {real.length > 1 && <polyline points={line} fill="none" stroke={c.chartLine} strokeWidth="2" strokeLinejoin="round" />}
          {a?.value != null && (
            <>
              <line x1={ax} y1={ay} x2={ax} y2={height} stroke={c.chartLine} strokeDasharray="3 3" />
              <circle cx={ax} cy={ay} r="5.5" fill={c.chartLine} stroke={c.paper} strokeWidth="2.5" />
            </>
          )}
        </svg>
      )}
      {a?.value != null && w > 0 && (
        <Box
          aria-hidden
          sx={{ position: "absolute", left: tipLeft, top: ay - 40, width: tipW, height: 28, borderRadius: 999, bgcolor: "ink", color: "paper", fontSize: 12, fontWeight: 600, display: "grid", placeItems: "center", whiteSpace: "nowrap", pointerEvents: "none" }}
        >
          {a.tip || a.label} · {pct(a.value)}
        </Box>
      )}
    </Box>
  );
}

/** bars: [{label, value, future, highlight}] → bars with % on top (hidden on phone). */
function BarChart({ points, height, showValues }) {
  const max = 100;
  return (
    <Box role="list" aria-label="Attendance by class day" sx={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: "minmax(0,1fr)", gap: { xs: 1.5, sm: 2, lg: 2.5 }, alignItems: "end", height }}>
      {points.map((p, i) => {
        const h = p.value == null ? 10 : Math.max(8, (p.value / max) * (height - (showValues ? 44 : 22)));
        return (
          <Box key={i} role="listitem" aria-label={`${p.tip || p.label}: ${p.future ? "still to come" : pct(p.value)}`} sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, minWidth: 0, justifyContent: "flex-end", height: "100%" }}>
            {showValues && (
              <Typography component="span" sx={{ fontSize: 11, fontWeight: 700, color: p.future ? "futureLabel" : "ink", whiteSpace: "nowrap" }}>
                {p.future || p.value == null ? "–" : `${Math.round(p.value)}%`}
              </Typography>
            )}
            <Box
              sx={(t) => ({
                width: "100%",
                height: h,
                borderRadius: "8px",
                bgcolor: p.future || p.value == null ? "transparent" : p.highlight ? "chartLine" : "chartFill",
                border: p.future || p.value == null ? `1.5px dashed ${t.colors.chartFill}` : 0,
              })}
            />
            <Typography component="span" sx={{ fontSize: 11, color: p.future ? "futureLabel" : "muted2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>
              {p.label}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
}

/**
 * value: % from the API (or null → "–"). sub: one line. chart: {type: "area"|"bars", points}.
 * ranges: [{value, label}] + range + onRange → the 1M/3M/6M/ALL tabs along the bottom.
 * to: the ⋮ opens the related screen. countKey: count the number up once a day.
 */
export default function HeroCard({ value, display, sub, chart, ranges, range, onRange, to, toLabel, countKey, height, label, sx }) {
  const shown = useCountUp(value, countKey);
  const chartH = chart?.type === "bars" ? { xs: 72, sm: 84, lg: 128 } : { xs: 62, lg: 96 };
  return (
    <Box
      component="section"
      aria-label={label}
      sx={[
        (t) => ({
          bgcolor: "blue",
          borderRadius: { xs: `${t.radii.cardPhone}px`, lg: `${t.radii.card}px` },
          p: { xs: "18px", lg: "22px 24px" },
          position: "relative",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          height: height || { xs: chart?.type === "bars" ? 170 : 186, lg: 236 },
          minWidth: 0,
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {to && <Kebab to={to} label={toLabel || "Open details"} sx={{ top: { xs: 10, lg: 14 }, right: 8 }} />}
      <Typography variant="h4" component="p" aria-live="polite">
        {display ?? pct(shown == null ? null : Math.round(shown))}
      </Typography>
      {sub && (
        <Typography sx={{ fontSize: { xs: 12, lg: 13 }, color: "muted2", mt: 0.5, pr: 8 }}>
          {sub}
        </Typography>
      )}
      {chart && (
        <Box sx={{ mt: "auto", pt: chart.type === "bars" ? 2 : 4 }}>
          <Box sx={{ height: chartH, display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
            <ChartFor chart={chart} />
          </Box>
        </Box>
      )}
      {ranges && (
        <Box role="tablist" aria-label="Range" sx={{ display: "flex", gap: { xs: 2, lg: 2 }, mt: { xs: 1, lg: 2 }, ml: -2 }}>
          {ranges.map((r) => {
            const on = r.value === range;
            return (
              <ButtonBase
                key={r.value}
                role="tab"
                aria-selected={on}
                onClick={() => onRange(r.value)}
                sx={(t) => ({
                  height: 28,
                  px: 2,
                  borderRadius: 999,
                  fontSize: { xs: 11, lg: 12 },
                  fontWeight: on ? 700 : 500,
                  color: on ? "ink" : "muted",
                  position: "relative",
                  minWidth: 36,
                  "@media (pointer: coarse)": { "&::after": { content: '""', position: "absolute", inset: "-8px -4px" } },
                  "&:focus-visible": { outline: `2px solid ${t.colors.ink}` },
                })}
              >
                {r.label}
              </ButtonBase>
            );
          })}
        </Box>
      )}
    </Box>
  );
}

function ChartFor({ chart }) {
  const [ref, w] = useWidth();
  // Measured height of the chart slot (responsive sx heights).
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    if (ref.current) setH(ref.current.parentElement.getBoundingClientRect().height);
  }, [w, ref]);
  return (
    <Box ref={ref} sx={{ height: "100%" }}>
      {h > 0 && (chart.type === "bars" ? <BarChart points={chart.points} height={h} showValues={w > 420} /> : <AreaChart points={chart.points} height={h} />)}
    </Box>
  );
}
