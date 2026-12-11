// Page headline (display serif, DESIGN.md v2 "Type") and one live subline: a single line of current
// state, not a description (a string, or a node when it carries a status mark). `meta`: a row of small chips under the headline (batch, date, counts).
// titleInTopBar: a screen with a back-arrow top bar already shows its title there on phone, so the
// h1 is kept for screen readers but hidden visually below 1024px; the subline stays.
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

const visuallyHidden = {
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
};

export default function PageHeader({ title, subline, meta, actions, titleInTopBar = false }) {
  return (
    <Box
      component="header"
      sx={{
        display: "flex",
        alignItems: { xs: "flex-start", md: "flex-end" },
        flexDirection: { xs: "column", md: "row" },
        gap: 4,
        mb: { xs: 6, lg: 8 },
      }}
    >
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography
          variant="h1"
          sx={(t) => ({
            textWrap: "balance",
            ...(titleInTopBar && { [t.breakpoints.down("lg")]: visuallyHidden }),
          })}
        >
          {title}
        </Typography>
        {meta && (
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2, mt: 3 }}>{meta}</Box>
        )}
        {subline && typeof subline !== "string" && (
          <Box sx={{ mt: meta ? 2 : 1.5 }}>{subline}</Box>
        )}
        {subline && typeof subline === "string" && (
          <Typography
            variant="body1"
            color="text.secondary"
            sx={(t) => ({ mt: meta ? 2 : 1.5, ...(titleInTopBar && { [t.breakpoints.down("lg")]: { mt: 0 } }) })}
          >
            {subline}
          </Typography>
        )}
      </Box>
      {actions && <Box sx={{ display: "flex", gap: 2, flexShrink: 0 }}>{actions}</Box>}
    </Box>
  );
}
