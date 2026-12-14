// Signed-out screens (sign in, forgot / reset password). No card around the form: the page is the form.
// hero: sign in only (DESIGN.md "Heroes"): a calm wash in the batch colours carries the one serif line.
//   Desktop: the wash is an inset panel on the left, the form on the right. Phone: the wash on top.
// Without hero: one narrow column on the page ground, the wordmark above the title.
import { useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { batchTone } from "../theme.legacy";

export function Wordmark() {
  return (
    <Typography component="p" variant="h3" sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>
      Calibo
      <Box component="span" sx={{ fontWeight: 400, color: "text.secondary", ml: 1.5 }}>
        Attendance
      </Box>
    </Typography>
  );
}

// Soft light from three batch colours, placed off-centre. Decorative only.
const LIGHTS = [
  { batch: 1, top: "-18%", left: "-20%", w: "80%", h: "70%", o: 0.7 },
  { batch: 2, top: "30%", left: "40%", w: "75%", h: "70%", o: 0.55 },
  { batch: 4, top: "62%", left: "-10%", w: "60%", h: "55%", o: 0.45 },
];

function Wash() {
  return (
    <Box aria-hidden sx={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {LIGHTS.map((l) => (
        <Box
          key={l.batch}
          sx={{
            position: "absolute",
            top: l.top,
            left: l.left,
            width: l.w,
            height: l.h,
            borderRadius: "50%",
            bgcolor: batchTone(l.batch).wash,
            opacity: l.o,
            filter: "blur(80px)",
          }}
        />
      ))}
    </Box>
  );
}

function HeroPanel({ line }) {
  return (
    <Box
      sx={(t) => ({
        position: "relative",
        overflow: "hidden",
        isolation: "isolate",
        borderRadius: `${t.radius.sheet}px`,
        bgcolor: t.tokens.surface,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 10,
        p: { xs: 6, lg: 10 },
        minHeight: { xs: 208, lg: 0 },
      })}
    >
      <Wash />
      <Box sx={{ position: "relative" }}>
        <Wordmark />
      </Box>
      <Typography
        component="p"
        variant="hero"
        sx={{
          position: "relative",
          fontSize: { xs: "2.75rem", lg: "5.5rem" },
          lineHeight: { xs: "44px", lg: "88px" },
        }}
      >
        {/* One phrase per line ("Every class," / "accounted for."): never a lone word on the last line. */}
        {line.split(/(?<=,)\s+/).map((part) => (
          <Box key={part} component="span" sx={{ display: "block", whiteSpace: "nowrap" }}>
            {part}
          </Box>
        ))}
      </Typography>
    </Box>
  );
}

export default function AuthLayout({ title, subline, children, docTitle, hero }) {
  useEffect(() => {
    document.title = `${docTitle || title} · Calibo Attendance`;
  }, [title, docTitle]);

  if (hero) {
    return (
      <Box
        component="main"
        sx={{
          minHeight: "100dvh",
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) minmax(0, 1fr)" },
          gap: { xs: 0, lg: 4 },
          p: { xs: 3, lg: 4 },
        }}
      >
        <HeroPanel line={hero} />
        <Box sx={{ display: "flex", alignItems: { lg: "center" }, justifyContent: "center", px: { xs: 1, lg: 8 }, pt: { xs: 8, lg: 0 }, pb: { xs: 8, lg: 0 } }}>
          <Box sx={{ width: "100%", maxWidth: 400 }}>
            {/* The serif belongs to the hero line; the form's title is the plain sans heading. */}
            <Typography variant="h2" component="h1" sx={{ textWrap: "balance" }}>
              {title}
            </Typography>
            {subline && (
              <Typography variant="body1" color="text.secondary" sx={{ mt: 2, textWrap: "pretty" }}>
                {subline}
              </Typography>
            )}
            <Box sx={{ mt: 8 }}>{children}</Box>
          </Box>
        </Box>
      </Box>
    );
  }

  return (
    <Box
      component="main"
      sx={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        px: 4,
        pt: { xs: 10, md: "max(64px, 14vh)" },
        pb: 10,
      }}
    >
      <Box sx={{ width: "100%", maxWidth: 400, mx: "auto" }}>
        <Wordmark />
        <Typography variant="h1" sx={{ mt: 10, textWrap: "balance" }}>
          {title}
        </Typography>
        {subline && (
          <Typography variant="body1" color="text.secondary" sx={{ mt: 2, textWrap: "pretty" }}>
            {subline}
          </Typography>
        )}
        <Box sx={{ mt: 8 }}>{children}</Box>
      </Box>
    </Box>
  );
}
