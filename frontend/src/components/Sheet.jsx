// The one overlay for tasks and details: a bottom sheet on phone, a side sheet on desktop.
// Title + close at the top, content scrolls, actions stay pinned at the bottom.
import { useId } from "react";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { X } from "lucide-react";

export default function Sheet({ open, onClose, title, subline, actions, children, width = 480 }) {
  const t = useTheme();
  const desktop = useMediaQuery(t.breakpoints.up("lg"), { noSsr: true });
  const id = useId();

  return (
    <Drawer
      anchor={desktop ? "right" : "bottom"}
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          "aria-labelledby": id,
          sx: desktop
            ? { width, maxWidth: "100vw", height: "100dvh" }
            : { maxHeight: "90dvh", width: "100%", maxWidth: 640, mx: "auto" },
        },
      }}
    >
      <Box sx={{ display: "flex", flexDirection: "column", minHeight: 0, height: desktop ? "100%" : "auto", maxHeight: desktop ? "100%" : "90dvh" }}>
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 2, px: 5, pt: desktop ? 6 : 4, pb: 3, borderBottom: `1px solid ${t.palette.divider}` }}>
          <Box sx={{ flex: 1, minWidth: 0, pt: 2 }}>
            <Typography id={id} variant="h3" component="h2" sx={{ fontWeight: 600, textWrap: "balance" }}>
              {title}
            </Typography>
            {subline && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {subline}
              </Typography>
            )}
          </Box>
          <IconButton onClick={onClose} aria-label="Close" sx={{ width: 44, height: 44, mr: -2 }}>
            <X size={20} strokeWidth={1.5} aria-hidden />
          </IconButton>
        </Box>
        <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", px: 5, py: 5 }}>{children}</Box>
        {actions && (
          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column-reverse", lg: "row-reverse" },
              gap: 2,
              px: 5,
              pt: 3,
              pb: "calc(16px + env(safe-area-inset-bottom))",
              borderTop: `1px solid ${t.palette.divider}`,
              "& > *": { flex: { lg: 1 } },
            }}
          >
            {actions}
          </Box>
        )}
      </Box>
    </Drawer>
  );
}
