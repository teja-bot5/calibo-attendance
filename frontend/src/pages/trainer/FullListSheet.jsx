// A plain alphabetical list of the batch with each learner's current mark, for checking before signing.
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { X } from "lucide-react";
import StatusChip from "../../components/StatusChip";

export default function FullListSheet({ open, onClose, learners, marks }) {
  const sorted = [...learners].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      slotProps={{ paper: { sx: { maxWidth: 640, mx: "auto", maxHeight: "85dvh" }, "aria-labelledby": "full-list-title" } }}
    >
      <Box
        sx={(t) => ({
          display: "flex",
          alignItems: "center",
          gap: 2,
          px: 5,
          pt: 4,
          pb: 3,
          borderBottom: `1px solid ${t.palette.divider}`,
        })}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography id="full-list-title" variant="h3" component="h2" sx={{ fontWeight: 600 }}>
            Full list
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {learners.length} learners, A to Z
          </Typography>
        </Box>
        <IconButton onClick={onClose} aria-label="Close full list" sx={{ width: 44, height: 44, mr: -2 }}>
          <X size={20} strokeWidth={1.5} aria-hidden />
        </IconButton>
      </Box>
      <Box component="ol" sx={{ listStyle: "none", m: 0, px: 5, py: 1, overflowY: "auto", pb: "calc(12px + env(safe-area-inset-bottom))" }}>
        {sorted.map((l, i) => (
          <Box
            component="li"
            key={l.id}
            sx={(t) => ({
              display: "flex",
              alignItems: "center",
              gap: 3,
              minHeight: 48,
              borderTop: i ? `1px solid ${t.palette.divider}` : "none",
            })}
          >
            <Typography variant="body1" sx={{ flex: 1, minWidth: 0 }} noWrap>
              {l.name}
            </Typography>
            <StatusChip status={marks[l.id]} size="small" />
          </Box>
        ))}
      </Box>
    </Drawer>
  );
}
