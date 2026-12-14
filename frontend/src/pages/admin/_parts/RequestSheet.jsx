// One admin request (a trainer asking to change a closed class day, or a password reset), shared by
// Leaves & requests and the Requests page. Resolve / Dismiss with an optional note. Resolving a
// password reset returns a temporary password once: onDone(res) hands it back to the page.
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Sheet from "../../../ui/Sheet";
import { Pill, StatusText, Tag } from "../../../ui/bits";
import { api } from "../../../lib/api";
import { useAction } from "../../../lib/toast";
import { nice, whenIst } from "../../../lib/dates";

export const REQ_KIND = {
  PASSWORD_RESET: { word: "Password reset", tone: "butter", act: "Reset" },
  OLD_DAY_MARK: { word: "Correction", tone: "blue", act: "Resolve" },
};
export const REQ_STATUS = { PENDING: { word: "Waiting", tone: "late" }, RESOLVED: { word: "Done", tone: "here" }, DISMISSED: { word: "Dismissed", tone: "away" } };

/** Title and one line under it, for a card or a table row. */
export const reqTitle = (r) =>
  r.type === "PASSWORD_RESET" ? r.target_user_name || r.login_tried || "An account we couldn't match" : `${r.batch_name || "Batch"}${r.target_date ? ` · ${nice(r.target_date)}` : ""}`;
export const reqSub = (r) =>
  r.type === "PASSWORD_RESET" ? r.note || r.target_user_email || "No email on file" : [r.requested_by_name, r.note && `“${r.note}”`].filter(Boolean).join(" · ");

function Line({ label, children }) {
  return (
    <Box>
      <Typography variant="caption" component="p">
        {label}
      </Typography>
      <Typography sx={{ fontSize: 15, fontWeight: 600, mt: 0.5, overflowWrap: "anywhere" }}>{children}</Typography>
    </Box>
  );
}

export default function RequestSheet({ req, onClose, onDone }) {
  const [note, setNote] = useState("");
  const { busy, run } = useAction();
  useEffect(() => setNote(""), [req?.id]);
  if (!req) return null;
  const isReset = req.type === "PASSWORD_RESET";
  const pending = req.status === "PENDING";
  const act = async (action) => {
    const res = await run(
      () => api(`/api/requests/${req.id}/${action}`, { method: "POST", body: { note: note.trim() || null } }),
      action === "resolve" ? (isReset ? "Temporary password issued" : "Request marked done") : "Request dismissed",
    );
    if (res.ok) onDone(res.data);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      desk="side"
      width={440}
      title={isReset ? "Password reset" : "Change a closed class day"}
      sub={`Asked ${whenIst(req.created_at)}`}
      actions={
        pending ? (
          <>
            <Button disabled={busy} onClick={() => act("resolve")}>
              {isReset ? "Issue temporary password" : "Mark done"}
            </Button>
            <Button variant="outlined" disabled={busy} onClick={() => act("dismiss")}>
              Dismiss
            </Button>
          </>
        ) : null
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <Box sx={{ display: "flex", gap: 2, alignItems: "center" }}>
          <Tag tone={REQ_KIND[req.type]?.tone || "stone"}>{REQ_KIND[req.type]?.word || "Request"}</Tag>
          {!pending && <StatusText tone={REQ_STATUS[req.status].tone}>{REQ_STATUS[req.status].word}</StatusText>}
        </Box>
        <Line label={isReset ? "Account" : "Batch and class day"}>{reqTitle(req)}</Line>
        {req.target_user_email && <Line label="Email">{req.target_user_email}</Line>}
        {req.requested_by_name && !isReset && <Line label="Asked by">{req.requested_by_name}</Line>}
        {req.note && <Line label={isReset ? "What they said" : "What needs changing"}>“{req.note}”</Line>}
        {!isReset && req.batch_id && req.target_date && (
          <Pill component={RouterLink} to={`/admin/attendance?batch=${req.batch_id}&date=${req.target_date}`} sx={{ alignSelf: "flex-start" }}>
            Open the register for {nice(req.target_date)}
          </Pill>
        )}
        {!isReset && pending && (
          <Typography variant="body2">Make the change in the register first (it asks for a reason), then mark this done. The trainer is told.</Typography>
        )}
        {pending ? (
          <TextField
            label={isReset ? "Note (optional)" : "Note to the trainer (optional)"}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            multiline
            minRows={2}
            fullWidth
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
        ) : (
          req.resolution_note && <Line label={req.resolved_by_name ? `Note from ${req.resolved_by_name}` : "Note"}>“{req.resolution_note}”</Line>
        )}
      </Box>
    </Sheet>
  );
}
