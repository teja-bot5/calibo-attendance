// A plain alphabetical list of the batch with each learner's current mark, for checking before signing.
// The shared Sheet: a bottom sheet on phone, a side panel on desktop.
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Sheet from "../../components/Sheet";
import StatusChip from "../../components/StatusChip";

export default function FullListSheet({ open, onClose, learners, marks }) {
  const sorted = [...learners].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Sheet open={open} onClose={onClose} title="Full list" subline={`${learners.length} learners, A to Z`}>
      <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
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
    </Sheet>
  );
}
