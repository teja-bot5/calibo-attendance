// A confirm in a Sheet (phone: bottom sheet, wider: modal) with an optional required reason.
// reason: { label, placeholder, min } → the confirm stays disabled until the reason is long enough.
import { useEffect, useState } from "react";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Sheet from "../../../ui/Sheet";

export default function ConfirmSheet({ open, onClose, title, body, confirmLabel, onConfirm, busy, reason, children }) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (open) setText("");
  }, [open]);
  const min = reason?.min ?? 3;
  const ok = !reason || text.trim().length >= min;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      width={460}
      actions={
        <>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || !ok} onClick={() => onConfirm(text.trim())}>
            {busy ? "Saving…" : confirmLabel}
          </Button>
        </>
      }
    >
      {body && (
        <Typography variant="body2" sx={{ color: "muted2", textWrap: "pretty" }}>
          {body}
        </Typography>
      )}
      {children}
      {reason && (
        <TextField
          label={reason.label || "Reason (required)"}
          placeholder={reason.placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          multiline
          minRows={2}
          fullWidth
          sx={{ mt: 4 }}
          helperText={!ok && text ? `At least ${min} characters.` : " "}
        />
      )}
    </Sheet>
  );
}
