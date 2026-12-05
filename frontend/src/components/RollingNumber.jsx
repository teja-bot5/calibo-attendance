// A number whose changed digits roll vertically (180ms) when the value changes. Tabular numerals,
// so nothing shifts sideways. Down counts roll down, up counts roll up. Reduced motion: instant.
// Visual only: give the reader the value as text elsewhere (e.g. a visually hidden live region).
import { useEffect, useRef } from "react";
import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

const slide = {
  enter: (dir) => ({ y: dir > 0 ? "100%" : "-100%" }),
  center: { y: "0%" },
  exit: (dir) => ({ y: dir > 0 ? "-100%" : "100%" }),
};

export default function RollingNumber({ value }) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const prev = useRef(value);
  const dir = value >= prev.current ? 1 : -1;
  useEffect(() => {
    prev.current = value;
  }, [value]);

  const digits = String(value).split("");
  return (
    <Box component="span" aria-hidden sx={{ display: "inline-flex", fontVariantNumeric: "tabular-nums" }}>
      {digits.map((d, i) => (
        // Keyed by place (ones, tens…) so only the digits that changed roll.
        <Box key={digits.length - i} component="span" sx={{ position: "relative", display: "inline-block", overflow: "hidden" }}>
          <AnimatePresence initial={false} mode="popLayout" custom={dir}>
            <motion.span
              key={d}
              custom={dir}
              variants={slide}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: reduce ? 0 : 0.18, ease: theme.motion.easeArray }}
              style={{ display: "inline-block" }}
            >
              {d}
            </motion.span>
          </AnimatePresence>
        </Box>
      ))}
    </Box>
  );
}
