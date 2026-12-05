// The signature: a hand-drawn pen tick that means "present" everywhere.
// Static by default (nothing animates on page load). Pass `draw` when a mark is made by the user:
// the stroke draws in once (~250ms). prefers-reduced-motion → appears already drawn.
import { useTheme } from "@mui/material/styles";
import { motion, useReducedMotion } from "motion/react";

// Short entry stroke, a slightly rounded heel, then a long stroke that runs a little past where a ruler would stop.
const TICK = "M3.6 12.9C5.3 14.1 6.9 15.8 8.3 18.4C8.6 19 9.2 19 9.5 18.4C12 13.2 15.6 8.3 21.2 4.1";

export default function PenTick({ size = 18, color, draw = false, title, strokeWidth = 2, ...props }) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const animate = draw && !reduce;
  // Keep the rendered stroke at `strokeWidth` px whatever the size.
  const sw = (strokeWidth * 24) / size;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      style={{ flexShrink: 0, display: "block" }}
      {...props}
    >
      <motion.path
        d={TICK}
        stroke={color || theme.palette.status.present.ink}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={animate ? { pathLength: 0 } : false}
        animate={{ pathLength: 1 }}
        transition={{ duration: theme.motion.slow / 1000, ease: theme.motion.easeArray }}
      />
    </svg>
  );
}
