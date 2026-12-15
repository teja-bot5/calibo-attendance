// Controls: Segmented P/L/A (DESIGN.md §4.6), SegTabs (Full day / First half / Second half and the
// screen's view tabs) and the SubmitBar (§4.8).
import Box from "@mui/material/Box";
import Portal from "@mui/material/Portal";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { touchArea } from "../theme";

const PLA = [
  { value: "PRESENT", short: "P", word: "Present", on: { bgcolor: "ink", color: "paper" } },
  { value: "LATE", short: "L", word: "Late", on: { bgcolor: "butter", color: "ink" } },
  { value: "ABSENT", short: "A", word: "Absent", on: { bgcolor: "stone", color: "ink" } },
];

/**
 * An outlined pill with 3 slots. Selected: P = ink with white text, L = butter, A = stone.
 * `words` shows Present/Late/Absent instead of P/L/A (desktop rows). Slots are 44px tall on touch screens.
 */
export function Segmented({ value, onChange, disabled, name, words, absentWord = "Absent" }) {
  return (
    <Box
      role="radiogroup"
      aria-label={name ? `Mark for ${name}` : "Mark"}
      sx={(t) => ({
        display: "inline-flex",
        gap: "3px",
        p: "3px",
        borderRadius: 999,
        border: `1px solid ${t.colors.field}`,
        flex: "none",
        opacity: disabled ? 0.55 : 1,
      })}
    >
      {PLA.map((o) => {
        const on = value === o.value;
        const word = o.value === "ABSENT" ? absentWord : o.word;
        return (
          <ButtonBase
            key={o.value}
            role="radio"
            aria-checked={on}
            aria-label={word}
            disabled={disabled}
            onClick={() => !on && onChange(o.value)}
            sx={(t) => ({
              minWidth: words ? 52 : 26,
              px: words ? 2 : 0,
              height: 24,
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 700,
              color: "awayText",
              position: "relative",
              ...(on ? o.on : {}),
              "@media (pointer: coarse)": { minWidth: words ? 56 : 38, height: 32, "&::after": { content: '""', position: "absolute", inset: "-6px -3px" } },
              "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 1 },
              "@media (prefers-reduced-motion: no-preference)": { transition: "background-color 140ms, color 140ms" },
            })}
          >
            {words ? word : o.short}
          </ButtonBase>
        );
      })}
    </Box>
  );
}

/**
 * Segment tabs on a stone ground, the selected one white ("Full day · First half · Second half").
 * options: [{value, label}]. `fill` stretches to the row.
 * `chips`: the phone filter look instead, separate pills, the selected one ink.
 */
export function SegTabs({ value, onChange, options, label, fill, size = "md", chips, sx }) {
  const h = size === "sm" ? 40 : 48;
  if (chips)
    return (
      <Box role="radiogroup" aria-label={label} sx={[{ display: "flex", flexWrap: "wrap", gap: 2 }, ...(Array.isArray(sx) ? sx : [sx])]}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <ButtonBase
              key={o.value}
              role="radio"
              aria-checked={on}
              onClick={() => !on && onChange(o.value)}
              sx={(t) => ({
                ...touchArea,
                height: 36,
                px: 3.5,
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 500,
                whiteSpace: "nowrap",
                color: on ? "paper" : "ink",
                bgcolor: on ? "ink" : "paper",
                border: 1,
                borderColor: on ? "ink" : "field",
                "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2 },
              })}
            >
              {o.label}
            </ButtonBase>
          );
        })}
      </Box>
    );
  return (
    <Box
      role="radiogroup"
      aria-label={label}
      sx={[
        { display: fill ? "flex" : "inline-flex", p: "4px", gap: "2px", borderRadius: 999, bgcolor: "stone", maxWidth: "100%", overflowX: "auto", scrollbarWidth: "none" },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <ButtonBase
            key={o.value}
            role="radio"
            aria-checked={on}
            onClick={() => !on && onChange(o.value)}
            sx={(t) => ({
              flex: fill ? 1 : "none",
              height: h - 8,
              px: size === "sm" ? 3.5 : 4.5,
              borderRadius: 999,
              fontSize: 14,
              fontWeight: on ? 600 : 500,
              color: on ? "ink" : "muted",
              bgcolor: on ? "paper" : "transparent",
              boxShadow: on ? "0 1px 2px rgba(18,18,18,.06)" : "none",
              whiteSpace: "nowrap",
              "@media (pointer: coarse)": { minHeight: 44 },
              "&:focus-visible": { outline: `2px solid ${t.colors.ink}` },
            })}
          >
            {o.label}
          </ButtonBase>
        );
      })}
    </Box>
  );
}

/**
 * SubmitBar (phone): a white card, radius 24, soft shadow, 1px border, pinned above the bottom with a
 * white fade over the list under it. Left: counts + a small line. Right: a dark pill (greyed when idle).
 * Hybrid/desk use their own summary card instead.
 */
export function SubmitBar({ title, sub, actionLabel, onAction, disabled, busy }) {
  // Portalled to <body>: the page content is a CSS query container, which would otherwise become the
  // containing block of anything position: fixed inside it.
  return (
    <Portal>
      <Box aria-hidden sx={{ position: "fixed", left: 0, right: 0, bottom: 0, height: "calc(120px + env(safe-area-inset-bottom))", background: "linear-gradient(rgba(255,255,255,0), #fff 45%)", zIndex: 3, pointerEvents: "none" }} />
      <Box
        sx={(t) => ({
          position: "fixed",
          left: "calc(12px + env(safe-area-inset-left))",
          right: "calc(12px + env(safe-area-inset-right))",
          bottom: "calc(16px + env(safe-area-inset-bottom))",
          minHeight: 76,
          borderRadius: "24px",
          bgcolor: "paper",
          border: `1px solid ${t.colors.line}`,
          boxShadow: "0 12px 30px rgba(18,18,18,.10)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 3,
          pl: 4.5,
          pr: 2.5,
          py: 2.5,
          zIndex: 4,
          [t.breakpoints.up("sm")]: { left: `calc(var(--side-w, ${t.frame.side}px) + 32px)`, right: 32, maxWidth: 664, mx: "auto", bottom: "calc(32px + env(safe-area-inset-bottom))" },
        })}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 700 }}>{title}</Typography>
          {sub && <Typography variant="caption" component="p" sx={{ fontSize: 11, mt: 0.5 }}>{sub}</Typography>}
        </Box>
        <Button onClick={onAction} disabled={disabled || busy} sx={{ height: 50, px: 5.5, flex: "none" }}>
          {busy ? "Saving…" : actionLabel}
        </Button>
      </Box>
    </Portal>
  );
}
