// Page title (28/600) and one live subline — a single line of current state, not a description.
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

export default function PageHeader({ title, subline, actions, titleInTopBar = false }) {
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
        {subline && (
          <Typography
            variant="body1"
            color="text.secondary"
            sx={(t) => ({ mt: 1, ...(titleInTopBar && { [t.breakpoints.down("lg")]: { mt: 0 } }) })}
          >
            {subline}
          </Typography>
        )}
      </Box>
      {actions && <Box sx={{ display: "flex", gap: 2, flexShrink: 0 }}>{actions}</Box>}
    </Box>
  );
}
