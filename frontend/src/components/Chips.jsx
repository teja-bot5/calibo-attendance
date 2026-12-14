// Small marks shared across screens (DESIGN.md v2 "Chips").
//   MetaChip   — small ink chip for metadata ("8 learners", "9:30 am"). Optional batch dot.
//   CountBadge — the number beside a section title or on a "needs you" row. tone="accent" = waiting on you.
//   BatchDot   — a batch's identity colour, always beside its name (colour never carries meaning alone).
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import { batchTone } from "../theme.legacy";

export function BatchDot({ batchId, size = 8, sx }) {
  return (
    <Box
      component="span"
      aria-hidden
      sx={[
        { width: size, height: size, borderRadius: "50%", flexShrink: 0, display: "inline-block", bgcolor: batchTone(batchId).ink },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
}

export function MetaChip({ label, batchId, sx, ...props }) {
  return (
    <Chip
      variant="meta"
      label={label}
      title={typeof label === "string" ? label : undefined}
      icon={
        batchId != null ? (
          // On ink, the batch colour sits on a white ring so it reads at 8px.
          <BatchDot batchId={batchId} sx={(t) => ({ boxShadow: `0 0 0 1.5px ${t.tokens.onInk}` })} />
        ) : undefined
      }
      sx={sx}
      {...props}
    />
  );
}

const visuallyHidden = {
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
};

/** unit: words read after the number by screen readers ("4 waiting"), not shown. */
export function CountBadge({ value, tone = "neutral", unit, sx }) {
  if (value == null) return null;
  return (
    <Box
      component="span"
      sx={[
        (t) => ({
          display: "inline-grid",
          placeItems: "center",
          minWidth: 22,
          height: 22,
          px: 1.5,
          borderRadius: `${t.radius.round}px`,
          fontSize: 12,
          lineHeight: 1,
          fontWeight: 600,
          fontVariantNumeric: "tabular-nums",
          flexShrink: 0,
          bgcolor: tone === "accent" ? t.tokens.accent : t.tokens.sunken,
          color: t.tokens.text,
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {value}
      {unit && <Box component="span" sx={visuallyHidden}>{` ${unit}`}</Box>}
    </Box>
  );
}

/** A batch named in running text or a table cell: its dot, then its name. Wraps cleanly when long. */
export function BatchLabel({ batchId, name, sx }) {
  if (!name) return null;
  return (
    <Box component="span" sx={[{ display: "inline-flex", alignItems: "baseline", gap: 1.5, minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <BatchDot batchId={batchId} sx={{ alignSelf: "center" }} />
      <Box component="span" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
        {name}
      </Box>
    </Box>
  );
}
