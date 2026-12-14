// Status marks (DESIGN.md §3 "Status marks"). Copied from the handoff's ph() output.
//   present  filled ink circle          late     amber ring, left half filled
//   absent   short grey line            leave    lavender crescent
//   waiting  dotted grey ring           declined grey ×
import { useId } from "react";
import { useTheme } from "@mui/material/styles";

/** API status → mark kind. */
export const markFor = (status) =>
  ({ PRESENT: "present", LATE: "late", ABSENT: "absent", ON_LEAVE: "leave" })[status] || "waiting";

export default function PhaseMark({ kind, size = 20, title }) {
  const c = useTheme().colors;
  const id = useId().replace(/:/g, "");
  const h = size / 2;
  const r = size * 0.425;
  const a11y = title ? { role: "img", "aria-label": title } : { "aria-hidden": true };
  const svg = (children) => (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: "block", flex: "none" }} {...a11y}>
      {children}
    </svg>
  );
  switch (kind) {
    case "present":
      return svg(<circle cx={h} cy={h} r={r} fill={c.ink} />);
    case "late":
      return svg(
        <>
          <circle cx={h} cy={h} r={r} fill="none" stroke={c.lateMark} strokeWidth={size * 0.08} />
          <path d={`M${h} ${h - r} A${r} ${r} 0 0 0 ${h} ${h + r}Z`} fill={c.lateMark} />
        </>,
      );
    case "absent":
      return svg(<line x1={h - r * 0.75} y1={h} x2={h + r * 0.75} y2={h} stroke={c.awayText} strokeWidth={size * 0.09} strokeLinecap="round" />);
    case "leave":
      return svg(
        <>
          <mask id={`m${id}`}>
            <rect width={size} height={size} fill="#fff" />
            <circle cx={size * 0.7125} cy={size * 0.3725} r={size * 0.3485} fill="#000" />
          </mask>
          <circle cx={h} cy={h} r={r} fill={c.leaveMark} mask={`url(#m${id})`} />
        </>,
      );
    case "declined":
      return svg(
        <path d={`M${h - r * 0.6} ${h - r * 0.6}L${h + r * 0.6} ${h + r * 0.6}M${h + r * 0.6} ${h - r * 0.6}L${h - r * 0.6} ${h + r * 0.6}`} stroke={c.awayText} strokeWidth={size * 0.08} strokeLinecap="round" />,
      );
    default:
      return svg(<circle cx={h} cy={h} r={r} fill="none" stroke={c.awayText} strokeWidth={size * 0.07} strokeDasharray={`${size * 0.1} ${size * 0.12}`} />);
  }
}
