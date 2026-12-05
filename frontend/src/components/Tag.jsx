// A neutral or status-tinted small label for list rows ("Waiting", "Approved", "Extra class").
// tone: neutral | present | late | absent | leave. Never a saturated fill.
import Chip from "@mui/material/Chip";

export default function Tag({ tone = "neutral", label, sx }) {
  if (tone === "neutral") {
    return <Chip size="small" label={label} sx={[{ height: 22, fontSize: 12 }, ...(Array.isArray(sx) ? sx : [sx])]} />;
  }
  return (
    <Chip
      size="small"
      variant="status"
      data-status={tone}
      label={label}
      sx={[{ height: 22, fontSize: 12, paddingInline: 2 }, ...(Array.isArray(sx) ? sx : [sx])]}
    />
  );
}

export const LEAVE_TONE = { PENDING: "late", APPROVED: "present", REJECTED: "absent", CANCELLED: "neutral", REVOKED: "neutral" };
export const REQUEST_TONE = { PENDING: "late", RESOLVED: "present", DISMISSED: "neutral" };
