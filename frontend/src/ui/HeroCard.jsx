// HeroCard (DESIGN.md §4.2): the pale-blue card with a label, the big number, one line of explanation,
// and the one hero chart: a smooth line with a soft fill, an end dot and a dark value bubble. Never bars.
// Every % arrives from the API (attendance_calc). Same ink for every value: no colour by threshold,
// no target line.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { animate, useReducedMotion } from "motion/react";
import { useTheme } from "@mui/material/styles";
import { Kebab } from "./bits";
import { pctText as pct } from "../theme";
import { todayIso } from "../lib/dates";
import { useNavigate } from "react-router-dom";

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

/** Monotone cubic path through the points (no overshoot above 100% or below the lowest value). */
function smoothPath(pts) {
  if (pts.length < 2) return "";
  const n = pts.length;
  const dx = [], dy = [], m = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    dy.push(pts[i + 1][1] - pts[i][1]);
    m.push(dx[i] ? dy[i] / dx[i] : 0);
  }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i += 1) t.push(m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]));
  t.push(m[n - 2]);
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const h = dx[i] / 3;
    d += ` C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + h * t[i]).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(pts[i + 1][1] - h * t[i + 1]).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return d;
}

/** "30 present · 2 late · 4 absent · 1 on leave" from an attendance_calc summary (only the parts that exist). */
export const countsLine = (c) => {
  if (!c) return "";
  const parts = [
    c.present != null && `${c.present} present`,
    c.late ? `${c.late} late` : null,
    c.absent != null && `${c.absent} absent`,
    c.on_leave ? `${c.on_leave} on leave` : null,
  ].filter(Boolean);
  if (parts.length) return parts.join(" · ");
  return c.countable_days != null ? `${c.attended} of ${c.countable_days} present or late` : "";
};

/**
 * The one hero chart (every role): a smooth line with a soft fill, an end dot, and a dark value bubble.
 * points: [{key, label, tip, value (0–100 | null), counts?, href?}].
 * Hover / tap / arrow keys pick a point (bubble shows date, %, and the P/L/A/leave counts);
 * click, a second tap or Enter opens point.href. The bubble is measured and stays inside the card.
 */
function LineChart({ points, height, topRoom = 34 }) {
  const c = useTheme().colors;
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [ref, w] = useWidth();
  const tipRef = useRef(null);
  const [tip, setTip] = useState({ w: 0, h: 0 });
  const real = points.map((p, i) => ({ ...p, i })).filter((p) => p.value != null);
  const sig = points.map((p) => `${p.key || p.label}:${p.value}`).join("|");
  const [sel, setSel] = useState(null);
  useEffect(() => setSel(null), [sig]);
  const active = sel ?? real[real.length - 1]?.i ?? null;
  const a = active != null ? points[active] : null;
  const detail = sel != null;
  const bubbleText = a ? `${a.tip || a.label} · ${pct(a.value)}` : "";
  const bubbleSub = detail && a ? countsLine(a.counts) : "";
  useLayoutEffect(() => {
    const el = tipRef.current;
    if (el) setTip({ w: el.offsetWidth, h: el.offsetHeight });
  }, [bubbleText, bubbleSub, w]);
  if (!real.length) {
    return (
      <Box ref={ref} sx={{ height, display: "flex", alignItems: "flex-end" }}>
        <Typography sx={{ fontSize: 12, color: "muted2" }}>No marked class days in this range yet</Typography>
      </Box>
    );
  }
  const vals = real.map((p) => p.value);
  const lo = Math.max(0, Math.min(...vals) - 20);
  const hi = 100;
  const n = points.length;
  const padX = 6;
  const x = (i) => (n <= 1 ? w / 2 : padX + (i / (n - 1)) * (w - 2 * padX));
  const y = (v) => 6 + (1 - (v - lo) / (hi - lo || 1)) * (height - 12);
  const xy = real.map((p) => [x(p.i), y(p.value)]);
  const line = smoothPath(xy);
  const area = line ? `${line} L${xy[xy.length - 1][0].toFixed(1)},${height} L${xy[0][0].toFixed(1)},${height} Z` : "";
  const last = real[real.length - 1];
  const ax = active != null ? x(active) : 0;
  const ay = a?.value != null ? y(a.value) : 0;
  // Bubble: centred on the point, clamped inside the chart; above the point unless that leaves the card.
  const tipLeft = Math.min(Math.max(ax - tip.w / 2, 0), Math.max(w - tip.w, 0));
  const above = ay - tip.h - 12 >= -topRoom;
  const tipTop = above ? ay - tip.h - 12 : Math.min(ay + 14, height - tip.h);

  const indexAt = (clientX) => {
    const box = ref.current.getBoundingClientRect();
    const i = Math.round(((clientX - box.left - padX) / Math.max(box.width - 2 * padX, 1)) * (n - 1));
    return real.reduce((best, p) => (Math.abs(p.i - i) < Math.abs(best.i - i) ? p : best), real[0]).i;
  };
  const open = (i) => {
    const p = points[i];
    if (p?.href) navigate(p.href);
  };
  const desc = a ? `${a.tip || a.label}: ${pct(a.value)}${a.counts ? `, ${countsLine(a.counts)}` : ""}` : "";
  const anyHref = points.some((p) => p.href);

  return (
    <Box
      ref={ref}
      tabIndex={0}
      role="group"
      aria-roledescription="line chart"
      aria-label={`Attendance, ${real.length} ${real.length === 1 ? "point" : "points"}. Use the arrow keys to move${anyHref ? ", Enter to open" : ""}.`}
      onPointerMove={(e) => e.pointerType === "mouse" && w && setSel(indexAt(e.clientX))}
      onPointerLeave={(e) => e.pointerType === "mouse" && setSel(null)}
      onPointerUp={(e) => {
        if (!w) return;
        const i = indexAt(e.clientX);
        // Mouse: click opens. Touch/pen: first tap shows the value, a second tap on it opens.
        if (e.pointerType === "mouse" || sel === i) open(i);
        else setSel(i);
      }}
      onBlur={() => setSel(null)}
      onKeyDown={(e) => {
        const at = real.findIndex((p) => p.i === active);
        if (e.key === "ArrowLeft" && at > 0) { e.preventDefault(); setSel(real[at - 1].i); }
        if (e.key === "ArrowRight" && at < real.length - 1) { e.preventDefault(); setSel(real[at + 1].i); }
        if (e.key === "Home") { e.preventDefault(); setSel(real[0].i); }
        if (e.key === "End") { e.preventDefault(); setSel(last.i); }
        if (e.key === "Enter" && active != null) open(active);
      }}
      sx={{ position: "relative", height, touchAction: "pan-y", outline: "none", cursor: anyHref ? "pointer" : "default", "&:focus-visible": { outline: `2px solid ${c.ink}`, outlineOffset: 4, borderRadius: 2 } }}
    >
      <Box component="span" aria-live="polite" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>
        {detail ? desc : ""}
      </Box>
      {w > 0 && (
        <Box
          component="svg"
          key={sig}
          width={w}
          height={height}
          aria-hidden
          sx={{
            display: "block",
            overflow: "visible",
            "@keyframes heroIn": { from: { opacity: 0, transform: "translateY(4px)" }, to: { opacity: 1, transform: "none" } },
            animation: reduce ? "none" : "heroIn 240ms cubic-bezier(0.23,1,0.32,1)",
          }}
        >
          <defs>
            <linearGradient id="heroFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={c.chartFill} />
              <stop offset="1" stopColor={c.blue} stopOpacity="0" />
            </linearGradient>
          </defs>
          {area && <path d={area} fill="url(#heroFill)" />}
          {line && <path d={line} fill="none" stroke={c.chartLine} strokeWidth="2.25" strokeLinecap="round" />}
          {a?.value != null && <line x1={ax} y1={ay} x2={ax} y2={height} stroke={c.chartLine} strokeDasharray="3 3" />}
          {detail && real.map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.value)} r="2.5" fill={c.chartLine} />)}
          <circle cx={x(last.i)} cy={y(last.value)} r="5.5" fill={c.chartLine} stroke={c.paper} strokeWidth="2.5" />
          {a?.value != null && active !== last.i && <circle cx={ax} cy={ay} r="5.5" fill={c.paper} stroke={c.chartLine} strokeWidth="2.5" />}
        </Box>
      )}
      {a?.value != null && w > 0 && (
        <Box
          ref={tipRef}
          aria-hidden
          sx={{
            position: "absolute",
            left: tipLeft,
            top: tipTop,
            visibility: tip.w ? "visible" : "hidden",
            width: "max-content",
            maxWidth: w,
            px: 3,
            py: bubbleSub ? 1.25 : 0,
            minHeight: 28,
            borderRadius: bubbleSub ? "12px" : 999,
            bgcolor: "ink",
            color: "paper",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            pointerEvents: "none",
            zIndex: 1,
          }}
        >
          <Box component="span" sx={{ fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" }}>{bubbleText}</Box>
          {bubbleSub && <Box component="span" sx={{ fontSize: 11, color: "onDark", whiteSpace: "normal", lineHeight: 1.35 }}>{bubbleSub}</Box>}
        </Box>
      )}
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
  const chartH = { xs: 62, lg: 96 };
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
          height: height || { xs: 186, lg: 236 },
          minWidth: 0,
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {to && <Kebab to={to} label={toLabel || "Open details"} sx={{ top: { xs: 10, lg: 14 }, right: 8 }} />}
      <Typography variant="h4" component="p" aria-live="polite">
        {display ?? pct(shown)}
      </Typography>
      {sub && (
        <Typography sx={{ fontSize: { xs: 12, lg: 13 }, color: "muted2", mt: 0.5, pr: 8 }}>
          {sub}
        </Typography>
      )}
      {chart && (
        <Box sx={{ mt: "auto", pt: 4 }}>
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
      {h > 0 && <LineChart points={chart.points} height={h} />}
    </Box>
  );
}
