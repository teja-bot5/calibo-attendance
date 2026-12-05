// Status marks. Late / absent / on leave: tinted chip (tint, dark status text, 6px dot).
// Present is never a pill: it is the pen tick (DESIGN.md "Signature" — no wall of green Present pills).
// Show a chip only when the status differs from what the screen is already filtered to.
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import PenTick from "./PenTick";

export const STATUS_LABEL = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  leave: "On leave",
};

// API values (PRESENT, ON_LEAVE…) map onto the four keys.
const FROM_API = { PRESENT: "present", LATE: "late", ABSENT: "absent", ON_LEAVE: "leave" };

/**
 * status: present | late | absent | leave (or the API's PRESENT, ON_LEAVE…)
 * showLabel: present only — write "Present" beside the tick (e.g. a learner's mark for today).
 * draw: present only — draw the tick in, for a mark the user just made.
 */
export default function StatusChip({ status, label, size = "medium", showLabel = false, draw = false, ...props }) {
  const key = FROM_API[status] || status;
  if (!STATUS_LABEL[key]) return null;
  const text = label || STATUS_LABEL[key];

  if (key === "present") {
    return (
      <Box
        component="span"
        {...props}
        sx={{ display: "inline-flex", alignItems: "center", gap: 1.5, color: "status.present.ink", minHeight: 24 }}
      >
        <PenTick size={size === "small" ? 14 : 18} draw={draw} color="currentColor" title={showLabel ? undefined : text} />
        {showLabel && (
          <Typography component="span" variant="body2" sx={{ fontWeight: 500, color: "inherit" }}>
            {text}
          </Typography>
        )}
      </Box>
    );
  }

  return (
    <Chip
      variant="status"
      data-status={key}
      icon={<Box component="span" sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: "currentColor", flexShrink: 0 }} />}
      label={text}
      size={size}
      sx={size === "small" ? { height: 20, fontSize: 12, paddingInline: 2 } : undefined}
      {...props}
    />
  );
}
