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
import { Plus, Trash2 } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag from "../../components/Tag";
import { Async, LoadingRows } from "../../components/States";
import { GroupTitle } from "../../components/ListCard";
import DataTable from "../../components/DataTable";
import { BatchLabel } from "../../components/Chips";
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
    if (!date) fe.date = "Pick the date.";
    if (name.trim().length < 2) fe.name = "Give the day a short name, like Republic Day.";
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
      title="Add a day"
      subline="A day off isn't counted in attendance. An extra class day is, even on a weekend."
      actions={
        confirmMsg ? (
          <>
            <Button variant="contained" disabled={busy} onClick={() => submit(true)}>
              {busy ? "Saving…" : "Confirm anyway"}
            </Button>
            <Button variant="outlined" disabled={busy} onClick={() => setConfirmMsg(null)}>
              Go back
            </Button>
          </>
        ) : (
          <>
            <Button variant="contained" disabled={busy} onClick={() => submit(false)}>
              {busy ? "Saving…" : "Add day"}
            </Button>
            <Button variant="outlined" onClick={onClose}>
              Cancel
            </Button>
          </>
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
            { value: "OFF", label: "Day off" },
            { value: "EXTRA_CLASS", label: "Extra class day" },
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
          label="Name"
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
              This day already has marks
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

  const rows = list.data || [];
  const today = todayIso();
  const upcoming = rows.filter((h) => h.date >= today).sort((x, y) => x.date.localeCompare(y.date));
  const past = rows.filter((h) => h.date < today).sort((x, y) => y.date.localeCompare(x.date));
  const kindLabel = (h) => (h.kind === "EXTRA_CLASS" ? "Extra class day" : "Day off");
  const when = (h) => nice(h.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const scope = (h) => (h.batch_name ? <BatchLabel batchId={h.batch_id} name={h.batch_name} /> : "All batches");
  const removeButton = (h) => (
    <IconButton aria-label={`Remove ${h.name}, ${when(h)}`} onClick={() => remove(h)} sx={{ color: "text.secondary" }}>
      <Trash2 size={18} strokeWidth={1.5} aria-hidden />
    </IconButton>
  );

  const table = (items) => (
    <DataTable
      label="Holidays and extra class days"
      rows={items}
      rowKey={(h) => h.id}
      columns={[
        { key: "date", label: "Date", nowrap: true, render: when },
        { key: "name", label: "Name", render: (h) => <Box component="span" sx={{ fontWeight: 500 }}>{h.name}</Box> },
        { key: "scope", label: "Applies to", render: scope },
        { key: "kind", label: "Type", nowrap: true, render: (h) => (h.kind === "EXTRA_CLASS" ? <Tag tone="ink" label="Extra class day" /> : "Day off") },
        { key: "remove", label: "", align: "right", width: 56, render: removeButton },
      ]}
      card={(h) => ({
        primary: h.name,
        secondary: (
          <Typography variant="body2" color="text.secondary" component="div" sx={{ mt: 0.5, display: "flex", flexWrap: "wrap", columnGap: 2 }}>
            <span>{when(h)} ·</span>
            <span>{scope(h)}</span>
          </Typography>
        ),
        end: (
          <>
            {h.kind === "EXTRA_CLASS" && <Tag tone="ink" label="Extra class" />}
            {removeButton(h)}
          </>
        ),
      })}
    />
  );

  const offCount = rows.filter((h) => h.kind !== "EXTRA_CLASS").length;
  const extraCount = rows.length - offCount;

  return (
    <>
      <PageHeader
        title="Holidays & class days"
        subline={list.data ? `${offCount} ${offCount === 1 ? "day" : "days"} off · ${extraCount} extra class ${extraCount === 1 ? "day" : "days"}` : " "}
        actions={
          <Button variant="contained" startIcon={<Plus size={18} strokeWidth={1.5} aria-hidden />} onClick={() => setOpen(true)}>
            Add day
          </Button>
        }
      />
      <FilterBar>
        <BatchSelect
          batches={batchesState.data || []}
          value={batch}
          onChange={(v) => setParams(v ? { batch: v } : {}, { replace: true })}
          allLabel="All batches"
          sx={{ flex: { xs: "1 1 100%", sm: "0 1 280px" } }}
        />
      </FilterBar>
      <Async state={list} loading={<LoadingRows rows={5} label="Loading days" />}>
        {() =>
          !rows.length ? (
            <EmptyState action={{ label: "Add day", onClick: () => setOpen(true) }}>
              Days off and extra class days will appear here. Weekly class days are set on each batch.
            </EmptyState>
          ) : (
            <>
              <GroupTitle count={upcoming.length} countUnit="coming up" sx={{ mt: 0 }}>Coming up</GroupTitle>
              {upcoming.length ? (
                table(upcoming)
              ) : (
                <Typography variant="body1" color="text.secondary">
                  No days off or extra class days ahead.
                </Typography>
              )}
              {past.length > 0 && (
                <>
                  <GroupTitle count={past.length} countUnit="past">Past</GroupTitle>
                  {table(past)}
                </>
              )}
            </>
          )
        }
      </Async>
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
