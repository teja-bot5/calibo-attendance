// A small label for list rows ("Waiting", "Approved", "Extra class").
// tone: neutral | ink (metadata) | waiting (yellow: it waits on someone) | present | late | absent | leave.
// Status tones are tints, never saturated fills. Attendance tones are for attendance only.
import Chip from "@mui/material/Chip";

export default function Tag({ tone = "neutral", label, sx }) {
  if (tone === "ink") {
    return <Chip size="small" variant="meta" label={label} sx={[{ height: 22 }, ...(Array.isArray(sx) ? sx : [sx])]} />;
  }
  if (tone === "waiting") {
    return (
      <Chip
        size="small"
        label={label}
        sx={[(t) => ({ height: 22, fontSize: t.typography.caption.fontSize, bgcolor: t.tokens.accent, color: t.tokens.text }), ...(Array.isArray(sx) ? sx : [sx])]}
      />
    );
  }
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

// Approved leave is the "on leave" blue; everything settled and not approved is neutral.
export const LEAVE_TONE = { PENDING: "waiting", APPROVED: "leave", REJECTED: "neutral", CANCELLED: "neutral", REVOKED: "neutral" };
export const REQUEST_TONE = { PENDING: "waiting", RESOLVED: "neutral", DISMISSED: "neutral" };
