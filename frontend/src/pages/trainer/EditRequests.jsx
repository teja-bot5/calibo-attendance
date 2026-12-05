// Trainer · Edit requests. "Did the admin fix the closed days I asked about?"
// A day past the edit window can only be changed by the admin; the trainer asks here.
// Arriving with ?batch=&date= (from History or Roll call) opens the form for that day.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag, { REQUEST_TONE } from "../../components/Tag";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { BatchSelect } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { nice, todayIso, whenIst } from "../../lib/dates";
import { REQUEST_STATUS } from "../../lib/labels";

function AskSheet({ open, onClose, onDone, batches, initial }) {
  const [batch, setBatch] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState({});
  const { busy, run } = useAction();

  useEffect(() => {
    if (!open) return;
    setBatch(initial.batch || (batches[0] ? String(batches[0].id) : ""));
    setDate(initial.date || "");
    setNote("");
    setErrors({});
  }, [open, initial.batch, initial.date, batches]);

  const submit = async () => {
    const e = {};
    if (!batch) e.batch = "Pick the batch.";
    if (!date) e.date = "Pick the class day.";
    else if (date > todayIso()) e.date = "That day hasn't happened yet.";
    if (note.trim().length < 3) e.note = "Say what needs changing, e.g. “Sai was late, not absent”.";
    setErrors(e);
    if (Object.keys(e).length) return;
    const res = await run(
      () => api("/api/requests/old-day-mark", { method: "POST", body: { batch_id: Number(batch), date, note: note.trim() } }),
      "Sent to the admin",
    );
    if (res.ok) onDone();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Ask for a correction"
      subline="For a class day you can no longer change yourself."
      actions={
        <Button variant="contained" onClick={submit} disabled={busy}>
          {busy ? "Sending…" : "Send to the admin"}
        </Button>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {batches.length > 1 && (
          <BatchSelect batches={batches} value={batch} onChange={setBatch} sx={{ width: "100%" }} />
        )}
        <TextField
          label="Class day"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          slotProps={{ htmlInput: { max: todayIso() } }}
          error={Boolean(errors.date)}
          helperText={errors.date}
          fullWidth
        />
        <TextField
          label="What needs changing"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          multiline
          minRows={3}
          fullWidth
          error={Boolean(errors.note)}
          helperText={errors.note || "Name the learners and the right mark."}
          slotProps={{ htmlInput: { maxLength: 500 } }}
        />
      </Box>
    </Sheet>
  );
}

export default function EditRequests() {
  const [params, setParams] = useSearchParams();
  const initial = { batch: params.get("batch") || "", date: params.get("date") || "" };
  const [open, setOpen] = useState(Boolean(initial.date));
  const batches = useApi("/api/attendance/my-batches");
  const list = useApi("/api/requests");

  useEffect(() => {
    document.title = "Edit requests · Calibo Attendance";
  }, []);

  const close = () => {
    setOpen(false);
    if (initial.date) setParams({}, { replace: true });
  };

  return (
    <>
      <PageHeader
        title="Edit requests"
        subline="Days past your edit window are changed by the admin. Ask here and you'll be notified when it's done."
        actions={
          list.data?.length ? (
            <Button variant="outlined" onClick={() => setOpen(true)}>
              Ask for a correction
            </Button>
          ) : null
        }
      />
      <Box sx={{ maxWidth: 840 }}>
        <Async state={list} loading={<LoadingRows rows={3} height={72} />}>
          {(rows) =>
            rows.length ? (
              <ListCard>
                {rows.map((r) => (
                  <Row
                    key={r.id}
                    primary={`${r.batch_name} · ${nice(r.target_date)}`}
                    secondary={
                      <>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, textWrap: "pretty" }}>
                          “{r.note}” · asked {whenIst(r.created_at)}
                        </Typography>
                        {r.resolution_note && (
                          <Typography variant="body2" sx={{ mt: 0.5 }}>
                            {r.resolved_by_name}: “{r.resolution_note}”
                          </Typography>
                        )}
                      </>
                    }
                    end={<Tag tone={REQUEST_TONE[r.status]} label={REQUEST_STATUS[r.status]} />}
                  />
                ))}
              </ListCard>
            ) : (
              <EmptyState action={{ label: "Ask for a correction", onClick: () => setOpen(true) }}>
                Requests you send to change a closed class day will appear here.
              </EmptyState>
            )
          }
        </Async>
      </Box>
      <AskSheet
        open={open}
        onClose={close}
        batches={batches.data || []}
        initial={initial}
        onDone={() => {
          close();
          list.reload();
        }}
      />
    </>
  );
}
