// Hold-to-confirm primary button. Holding (pointer, Enter or Space) for `duration` ms fills it
// left → right with a clip-path inset reveal. The fill is linear because it is a timer: halfway
// through the hold it is half full. Letting go early does nothing; the fill retracts (ease-out)
// and for a moment the label itself says "Keep holding to sign" (in place: the button never moves).
// A confirm sheet is the other way in: prefers-reduced-motion (a normal tap), a click with no hold
// (screen readers, switch access), or two quick taps in a row (a pointer that can't hold).
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Drawer from "@mui/material/Drawer";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useReducedMotion } from "motion/react";

const EMPTY = "inset(0 100% 0 0)";
const FULL = "inset(0 0% 0 0)";
const KEYS = [" ", "Enter"];
const visuallyHidden = {
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
};
const QUICK_TAP = 250; // ms: a release this fast was a tap, not an attempt to hold
const TAP_AGAIN = 4000; // ms: a quick tap this soon after an early release opens the confirm sheet
const HINT_FOR = 2500; // ms the "keep holding" label stays

export default function HoldToConfirm({
  label,
  tapLabel,
  onConfirm,
  duration = 700,
  confirmTitle,
  confirmBody,
  confirmLabel,
  disabled = false,
  ref,
}) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const fillRef = useRef(null);
  const anim = useRef(null);
  const holding = useRef(false);
  const pressedAt = useRef(0);
  const lastEarly = useRef(0);
  const buttonRef = useRef(null);
  const [sheet, setSheet] = useState(false);
  const [hint, setHint] = useState(false);

  useEffect(() => () => anim.current?.cancel(), []);
  useEffect(() => {
    if (!hint) return undefined;
    const id = setTimeout(() => setHint(false), HINT_FOR);
    return () => clearTimeout(id);
  }, [hint]);
  useImperativeHandle(ref, () => ({ focus: () => buttonRef.current?.focus() }), []);

  const start = () => {
    if (disabled || reduce || holding.current || !fillRef.current) return;
    holding.current = true;
    pressedAt.current = performance.now();
    setHint(false);
    anim.current?.cancel();
    const a = fillRef.current.animate([{ clipPath: EMPTY }, { clipPath: FULL }], {
      duration,
      easing: "linear",
      fill: "forwards",
    });
    anim.current = a;
    a.finished
      .then(() => {
        if (anim.current !== a || !holding.current) return;
        holding.current = false;
        onConfirm();
        a.cancel();
      })
      .catch(() => {}); // cancelled by an early release
  };

  // Early release: nothing is signed; the fill goes back quickly from wherever it got to.
  const release = () => {
    if (!holding.current) return;
    holding.current = false;
    const now = performance.now();
    // A quick tap soon after any early release is "tap again to confirm" from the hint.
    if (now - pressedAt.current < QUICK_TAP && now - lastEarly.current < TAP_AGAIN) {
      lastEarly.current = 0;
      setSheet(true);
    } else {
      lastEarly.current = now;
    }
    setHint(true);
    const el = fillRef.current;
    const a = anim.current;
    if (!el || !a) return;
    const reached = getComputedStyle(el).clipPath;
    a.cancel();
    anim.current = el.animate([{ clipPath: reached }, { clipPath: EMPTY }], {
      duration: theme.motion.base,
      easing: theme.motion.ease,
    });
  };

  const onClick = (e) => {
    // Pointer clicks (detail > 0) are holds handled above. A detail-0 click with no hold is
    // assistive tech or reduced motion: confirm in a sheet.
    if (disabled) return;
    if (reduce || (e.detail === 0 && !holding.current)) setSheet(true);
  };

  const shown = hint ? "Keep holding to sign" : label;

  const confirmFromSheet = () => {
    setSheet(false);
    onConfirm();
  };

  return (
    <>
      <Button
        ref={buttonRef}
        variant="contained"
        fullWidth
        disabled={disabled}
        onClick={onClick}
        onPointerDown={(e) => e.button === 0 && start()}
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (!KEYS.includes(e.key) || reduce) return;
          e.preventDefault();
          if (!e.repeat) start();
        }}
        onKeyUp={(e) => {
          if (!KEYS.includes(e.key) || reduce) return;
          e.preventDefault();
          release();
        }}
        onBlur={release}
        sx={{
          position: "relative",
          overflow: "hidden",
          userSelect: "none",
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
          touchAction: "manipulation",
        }}
      >
        {reduce ? tapLabel || label : shown}
        {/* The fill: the same label in ink on the yellow accent, revealed left → right over the ink pill. */}
        <Box
          ref={fillRef}
          aria-hidden
          sx={(t) => ({
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            bgcolor: t.tokens.accent,
            color: t.tokens.text,
            borderRadius: "inherit",
            clipPath: EMPTY,
            pointerEvents: "none",
          })}
        >
          {shown}
        </Box>
      </Button>
      <Box component="span" role="status" sx={visuallyHidden}>
        {hint && !sheet ? "Not signed. Keep holding to sign, or tap again to confirm." : ""}
      </Box>

      <Drawer anchor="bottom" open={sheet} onClose={() => setSheet(false)} slotProps={{ paper: { sx: { maxWidth: 560, mx: "auto" } } }}>
        <Box sx={{ p: 5, pb: "calc(20px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: 2 }}>
          <Typography variant="h3" component="h2" sx={{ fontWeight: 600 }}>
            {confirmTitle}
          </Typography>
          {confirmBody && (
            <Typography variant="body1" color="text.secondary">
              {confirmBody}
            </Typography>
          )}
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 4 }}>
            <Button variant="contained" onClick={confirmFromSheet}>
              {confirmLabel}
            </Button>
            <Button onClick={() => setSheet(false)}>Go back</Button>
          </Box>
        </Box>
      </Drawer>
    </>
  );
}
