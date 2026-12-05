// Admin · Holidays & class days. "Which days are off or extra class days?"
// Supports academy-wide or per-batch entries, the 409 confirmation flow when marks exist,
// and deleting an entry.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Trash2 } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag from "../../components/Tag";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { BatchSelect, FilterBar, Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { nice, todayIso } from "../../lib/dates";

function AddHolidaySheet({ open, onClose, onDone, batches }) {
  const [date, setDate] = useState(todayIso());
  const [name, setName] = useState("");
  const [kind, setKind] = useState("OFF");
  const [batchId, setBatchId] = useState("");
  const [errors, setErrors] = useState({});
  const [confirmMsg, setConfirmMsg] = useState(null);
  const { busy, run } = useAction();

  useEffect(() => {
    if (!open) return;
    setDate(todayIso());
    setName("");
    setKind("OFF");
    setBatchId("");
    setErrors({});
    setConfirmMsg(null);
  }, [open]);

  const submit = async (confirm = false) => {
    const fe = {};
    if (!date) fe.date = "Pick a date.";
    if (name.trim().length < 2) fe.name = "Give a short title (at least 2 characters).";
    setErrors(fe);
    if (Object.keys(fe).length) return;
    const res = await run(
      () =>
        api("/api/holidays", {
          method: "POST",
          quiet: true,
          body: { date, name: name.trim(), kind, batch_id: batchId ? Number(batchId) : null, confirm },
        }),
      kind === "EXTRA_CLASS" ? "Extra class day added" : "Holiday added",
    );
    if (res.ok) {
      onDone();
    } else if (res.error.status === 409 && res.error.details?.requires_confirm) {
      setConfirmMsg(res.error.message);
    } else {
      setErrors({ form: res.error.message });
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add holiday or extra class"
      subline="Off days are excluded from attendance; extra class days add a working day."
      actions={
        confirmMsg ? (
          <>
            <Button variant="contained" disabled={busy} onClick={() => submit(true)}>
              {busy ? "Saving…" : "Confirm anyway"}
            </Button>
            <Button variant="outlined" disabled={busy} onClick={() => setConfirmMsg(null)} sx={{ minHeight: 48 }}>
              Go back
            </Button>
          </>
        ) : (
          <Button variant="contained" disabled={busy} onClick={() => submit(false)}>
            {busy ? "Saving…" : "Save day"}
          </Button>
        )
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <Segmented
          label="Day type"
          value={kind}
          onChange={(v) => {
            setKind(v);
            setConfirmMsg(null);
          }}
          options={[
            { value: "OFF", label: "Holiday (off)" },
            { value: "EXTRA_CLASS", label: "Extra class" },
          ]}
        />
        <TextField
          label="Date"
          type="date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setConfirmMsg(null);
          }}
          error={Boolean(errors.date)}
          helperText={errors.date}
          fullWidth
        />
        <TextField
          label="Title"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={kind === "OFF" ? "e.g. Republic Day" : "e.g. Sunday workshop"}
          error={Boolean(errors.name)}
          helperText={errors.name}
          fullWidth
          slotProps={{ htmlInput: { maxLength: 120 } }}
        />
        <BatchSelect
          batches={batches}
          value={batchId}
          onChange={(v) => {
            setBatchId(v);
            setConfirmMsg(null);
          }}
          label="Applies to"
          allLabel="All batches (academy-wide)"
          sx={{ width: "100%" }}
        />
        {confirmMsg && (
          <Box
            role="alert"
            sx={(t) => ({
              p: 4,
              borderRadius: `${t.radius.control}px`,
              bgcolor: t.tokens.status.late.tint,
              color: t.tokens.status.late.ink,
            })}
          >
            <Typography variant="body1" sx={{ fontWeight: 500 }}>
              Existing marks on this day
            </Typography>
            <Typography variant="body2" sx={{ mt: 1 }}>
              {confirmMsg}
            </Typography>
          </Box>
        )}
        {errors.form && (
          <Typography role="alert" variant="body2" sx={{ color: "status.absent.ink" }}>
            {errors.form}
          </Typography>
        )}
      </Box>
    </Sheet>
  );
}

export default function AdminHolidays() {
  const [params, setParams] = useSearchParams();
  const batch = params.get("batch") || "";
  const [open, setOpen] = useState(false);
  const batchesState = useApi("/api/batches");
  const list = useApi("/api/holidays", { batch_id: batch || undefined });
  const { run } = useAction();

  useEffect(() => {
    document.title = "Holidays & class days · Calibo Attendance";
  }, []);

  const remove = async (h) => {
    const res = await run(() => api(`/api/holidays/${h.id}`, { method: "DELETE" }), "Removed");
    if (res.ok) list.reload();
  };

  return (
    <>
      <PageHeader
        title="Holidays & class days"
        subline="Academy-wide or per-batch off days and extra class days. Weekly schedules live on each batch."
        actions={
          <Button variant="contained" onClick={() => setOpen(true)} sx={{ display: { xs: "none", md: "inline-flex" } }}>
            Add day
          </Button>
        }
      />
      <Button variant="contained" fullWidth onClick={() => setOpen(true)} sx={{ display: { md: "none" }, mb: 6 }}>
        Add day
      </Button>
      <FilterBar>
        <BatchSelect
          batches={batchesState.data || []}
          value={batch}
          onChange={(v) => setParams(v ? { batch: v } : {}, { replace: true })}
          allLabel="All batches"
          sx={{ flex: { xs: "1 1 100%", sm: "0 1 280px" } }}
        />
      </FilterBar>
      <Box sx={{ maxWidth: 840 }}>
        <Async state={list} loading={<LoadingRows rows={5} />}>
          {(rows) =>
            !rows.length ? (
              <EmptyState action={{ label: "Add day", onClick: () => setOpen(true) }}>
                Holidays and extra class days will appear here once added.
              </EmptyState>
            ) : (
              <ListCard>
                {rows.map((h) => (
                  <Row
                    key={h.id}
                    primary={h.name}
                    secondary={`${nice(h.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · ${h.batch_name || "All batches"}`}
                    end={
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <Tag
                          tone={h.kind === "EXTRA_CLASS" ? "leave" : "neutral"}
                          label={h.kind === "EXTRA_CLASS" ? "Extra class" : "Holiday"}
                        />
                        <IconButton
                          aria-label={`Remove ${h.name}`}
                          onClick={() => remove(h)}
                          sx={{ width: 44, height: 44, color: "text.secondary" }}
                        >
                          <Trash2 size={18} strokeWidth={1.5} aria-hidden />
                        </IconButton>
                      </Box>
                    }
                  />
                ))}
              </ListCard>
            )
          }
        </Async>
      </Box>
      <AddHolidaySheet
        open={open}
        onClose={() => setOpen(false)}
        batches={batchesState.data || []}
        onDone={() => {
          setOpen(false);
          list.reload();
        }}
      />
    </>
  );
}
