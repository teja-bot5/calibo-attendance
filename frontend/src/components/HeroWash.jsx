// The one hero per screen (DESIGN.md v2 "Hero"): a soft blurred wash in the batch's colour, and one
// glass card over it. Everything else on the screen stays flat. Never use this on lists or tables.
//   <HeroWash batchId={3}> …content… </HeroWash>        the wash, bleeding past its box
//   <GlassCard> … </GlassCard>                         the single glass card that sits on it
import Box from "@mui/material/Box";
import { batchTone } from "../theme.legacy";

// Three soft blobs, placed off-centre so the wash reads as light, not as a shape.
const BLOBS = [
  { top: "-6%", left: "-14%", w: "70%", h: "62%", o: 0.75 },
  { top: "34%", left: "46%", w: "68%", h: "58%", o: 0.6 },
  { top: "60%", left: "-6%", w: "46%", h: "40%", o: 0.4 },
];

export function HeroWash({ batchId, children, sx }) {
  const tone = batchTone(batchId);
  return (
    // No stacking context here on purpose: the blobs (z -1) then sit behind ALL page content, so the
    // wash can bleed up behind the headline without fading it.
    <Box sx={[{ position: "relative" }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Box aria-hidden sx={{ position: "absolute", inset: "-24px -16px", zIndex: -1, pointerEvents: "none" }}>
        {BLOBS.map((b, i) => (
          <Box
            key={i}
            sx={{
              position: "absolute",
              top: b.top,
              left: b.left,
              width: b.w,
              height: b.h,
              borderRadius: "50%",
              bgcolor: i === 1 ? tone.ink : tone.wash,
              opacity: i === 1 ? b.o * 0.35 : b.o,
              filter: "blur(72px)",
            }}
          />
        ))}
      </Box>
      {children}
    </Box>
  );
}

export function GlassCard({ children, sx, ...props }) {
  return (
    <Box
      {...props}
      sx={[
        (t) => ({
          position: "relative",
          borderRadius: `${t.radius.card + 4}px`,
          bgcolor: t.tokens.glass.fill,
          backdropFilter: t.tokens.glass.blur,
          WebkitBackdropFilter: t.tokens.glass.blur,
          border: `1px solid ${t.tokens.glass.edge}`,
          boxShadow: t.tokens.glass.shadow,
          // No backdrop-filter support: fall back to a near-opaque card, never an unreadable one.
          "@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))": {
            bgcolor: "rgba(255,255,255,.94)",
          },
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}
