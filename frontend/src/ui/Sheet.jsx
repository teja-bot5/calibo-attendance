// BottomSheet / Modal (DESIGN.md §4.10): white, radius 28–30, a grabber, a 0.25–0.35 ink scrim.
//   phone  < 600   a bottom sheet (slides up 240ms) — or `full` for a whole-screen task (Apply for leave)
//   hybrid         a centred modal
//   desk           `desk="side"`: a side sheet inside the frame (Apply leave), otherwise a centred modal
// Title + close on top (`hideClose` when an action already dismisses it), content scrolls, actions stay at the bottom.
import { useId } from "react";
import Box from "@mui/material/Box";
import Dialog from "@mui/material/Dialog";
import Drawer from "@mui/material/Drawer";
import Typography from "@mui/material/Typography";
import { X } from "lucide-react";
import { CircleButton } from "./bits";
import { useMode } from "./useMode";

export default function Sheet({ open, onClose, title, sub, lead, children, actions, desk = "modal", full, width = 520, stackActions, hideClose }) {
  const mode = useMode();
  const id = useId();
  const phone = mode === "phone";
  const side = mode === "desk" && desk === "side";

  const header = (
    <Box sx={{ display: "flex", alignItems: phone && full ? "center" : "flex-start", gap: 2.5, mb: 4 }}>
      {phone && full && <CircleButton icon={X} label="Close" onClick={onClose} />}
      {lead}
      <Box sx={{ flex: 1, minWidth: 0, textAlign: phone && full ? "center" : "left", pr: phone && full ? 10 : 0 }}>
        <Typography id={id} component="h2" sx={{ fontWeight: 700, letterSpacing: "-0.02em", fontSize: phone && full ? 19 : side ? 26 : 19, lineHeight: 1.25, textWrap: "balance" }}>
          {title}
        </Typography>
        {sub && (
          <Typography variant="caption" component="p" sx={{ mt: 0.5 }}>
            {sub}
          </Typography>
        )}
      </Box>
      {!(phone && full) && !hideClose && <CircleButton icon={X} label="Close" onClick={onClose} size={side ? 40 : 36} />}
    </Box>
  );

  const body = (
    <Box sx={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
      <Box sx={{ px: { xs: 5, sm: 6, lg: side ? 8 : 6.5 }, pt: phone ? (full ? "max(20px, env(safe-area-inset-top))" : 0) : side ? 8 : 6.5 }}>{header}</Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", px: { xs: 5, sm: 6, lg: side ? 8 : 6.5 }, pb: actions ? 2 : 6 }}>{children}</Box>
      {actions && (
        <Box
          sx={{
            display: "flex",
            flexDirection: stackActions ? "column" : "row",
            gap: 2,
            px: { xs: 5, sm: 6, lg: side ? 8 : 6.5 },
            pt: 3,
            pb: phone ? "calc(20px + env(safe-area-inset-bottom))" : side ? 8 : 6.5,
            "& > *": { flex: 1 },
          }}
        >
          {actions}
        </Box>
      )}
    </Box>
  );

  if (phone) {
    return (
      <Drawer
        anchor="bottom"
        open={open}
        onClose={onClose}
        transitionDuration={{ enter: 240, exit: 200 }}
        slotProps={{
          paper: {
            "aria-labelledby": id,
            role: "dialog",
            sx: full
              ? { height: "100dvh", borderRadius: 0 }
              : (t) => ({ maxHeight: "92dvh", borderRadius: `${t.radii.sheet}px ${t.radii.sheet}px 0 0`, boxShadow: "0 -10px 40px rgba(0,0,0,.15)" }),
          },
        }}
      >
        {!full && <Box aria-hidden sx={{ width: 40, height: 4, borderRadius: 2, bgcolor: "field", mx: "auto", mt: 3, mb: 4, flex: "none" }} />}
        {body}
      </Drawer>
    );
  }

  if (side) {
    return (
      <Drawer
        anchor="right"
        open={open}
        onClose={onClose}
        transitionDuration={{ enter: 240, exit: 200 }}
        slotProps={{
          paper: {
            "aria-labelledby": id,
            role: "dialog",
            sx: (t) => ({
              width: `min(${Math.max(width, 440)}px, calc(100vw - 2 * ${t.frame.inset + t.frame.pad}px))`,
              top: t.frame.inset + t.frame.pad,
              bottom: t.frame.inset + t.frame.pad,
              right: t.frame.inset + t.frame.pad,
              height: "auto",
              borderRadius: `${t.radii.panel}px`,
            }),
          },
        }}
      >
        {body}
      </Drawer>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      aria-labelledby={id}
      fullWidth
      maxWidth={false}
      slotProps={{ paper: { sx: { width, maxWidth: "calc(100vw - 48px)", maxHeight: "calc(100dvh - 48px)", m: 3, display: "flex", flexDirection: "column" } } }}
    >
      {body}
    </Dialog>
  );
}
