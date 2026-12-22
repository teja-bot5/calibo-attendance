// Admin · Batches (V5ABatches). The batch table (trainers, schedule, status, this month's %) and the
// selected batch's detail panel: trainers (assign / remove / primary), class days with "effective from"
// and the previous schedule, Edit / Close. Desk: the panel sits right of the table; hybrid: under it;
// phone: a bottom sheet. Every % is from /api/reports/batch-wise (attendance_calc).
import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ChevronRight, Layers, Plus, X } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import Sheet from "../../ui/Sheet";
import { Banner } from "../../ui/Cards";
import { CircleButton, DropdownPill, Icon, Initials, Pill, SectionHead, StatusText, Tag, Truncate } from "../../ui/bits";
import { EmptyLine, EmptyState, ErrorState, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { addDays, clockLabel, nice, todayIso, weekdaysLabel } from "../../lib/dates";
import { pct } from "../../lib/labels";
import WeekdayDots from "./_parts/WeekdayDots";
import ConfirmSheet from "./_parts/ConfirmSheet";
import ClockPicker from "./_parts/ClockPicker";
import { MenuPill, plural } from "./_parts/bits";

const STATUS = {
  ACTIVE: { tone: "here", text: "Active" },
  COMPLETED: { tone: "away", text: "Closed · read-only" },
  INACTIVE: { tone: "away", text: "Inactive" },
};
const longDate = (s) => nice(s, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).replace(",", "");

// Which error each field clears when it changes.
const ERROR_OF = { name: "name", course_name: "course", start_date: "start", end_date: "end", weekdays: "weekdays" };
function batchErrors(v, create) {
  const fe = {};
  if (v.name.trim().length < 3) fe.name = "Give the batch a name of at least 3 characters.";
  if (v.course_name.trim().length < 2) fe.course = "Enter the course this batch takes.";
  if (!v.start_date) fe.start = "Pick the first day of class.";
  if (!v.end_date || v.end_date < v.start_date) fe.end = "Pick an end date on or after the start date.";
  if (create && !v.weekdays.length) fe.weekdays = "Pick at least one class day.";
  return fe;
}

function BatchForm({ value, onChange, errors = {}, setErrors, trainers, create }) {
  const change = (k, val) => {
    onChange({ ...value, [k]: val });
    if (setErrors && errors[ERROR_OF[k]]) setErrors((fe) => ({ ...fe, [ERROR_OF[k]]: undefined }));
  };
  const set = (k) => (e) => change(k, e.target.value);
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <TextField label="Batch name" value={value.name} onChange={set("name")} placeholder="e.g. AI Academy Batch-2" error={Boolean(errors.name)} helperText={errors.name} fullWidth />
      <TextField label="Course" value={value.course_name} onChange={set("course_name")} placeholder="e.g. Applied AI & GenAI" error={Boolean(errors.course)} helperText={errors.course} fullWidth />
      <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
        <TextField label="Start date" type="date" value={value.start_date} onChange={set("start_date")} error={Boolean(errors.start)} helperText={errors.start} fullWidth />
        <TextField label="End date" type="date" value={value.end_date} onChange={set("end_date")} error={Boolean(errors.end)} helperText={errors.end} fullWidth />
      </Box>
      <Box>
        <Typography variant="caption" component="p" sx={{ color: "muted3", fontSize: 13, fontWeight: 500, mb: 2, ml: 1.5 }}>
          Class start time (IST)
        </Typography>
        <ClockPicker label="Class start time" value={(value.class_start_time || "09:30").slice(0, 5)} onChange={(t) => change("class_start_time", t)} />
      </Box>
      {create && (
        <>
          <Box>
            <Typography variant="caption" component="p" sx={{ color: "muted3", fontSize: 13, fontWeight: 500, mb: 2, ml: 1.5 }}>
              Class days
            </Typography>
            <WeekdayDots value={value.weekdays} onChange={(weekdays) => change("weekdays", weekdays)} />
            {errors.weekdays && (
              <Typography sx={{ color: "warnText", fontSize: 12, mt: 1.5, ml: 1.5 }}>{errors.weekdays}</Typography>
            )}
          </Box>
          <TextField select label="Primary trainer (optional)" value={value.trainer_id} onChange={set("trainer_id")} slotProps={{ select: { displayEmpty: true } }} fullWidth>
            <MenuItem value="">Assign later</MenuItem>
            {trainers.filter((t) => t.is_active).map((t) => (
              <MenuItem key={t.trainer_id} value={String(t.trainer_id)}>
                {t.full_name} ({t.trainer_code})
              </MenuItem>
            ))}
          </TextField>
        </>
      )}
    </Box>
  );
}

function CreateBatchSheet({ open, onClose, onDone, trainers }) {
  const blank = () => ({ name: "", course_name: "", start_date: todayIso(), end_date: addDays(todayIso(), 90), class_start_time: "09:30", weekdays: [0, 1, 2, 3, 4, 5], trainer_id: "" });
  const [v, setV] = useState(blank);
  const [errors, setErrors] = useState({});
  const { busy, run } = useAction();
  useEffect(() => {
    if (open) {
      setV(blank());
      setErrors({});
    }
  }, [open]);

  const submit = async () => {
    const fe = batchErrors(v, true);
    setErrors(fe);
    if (Object.keys(fe).length) return;
    const res = await run(
      () =>
        api("/api/batches", {
          method: "POST",
          body: {
            name: v.name.trim(),
            course_name: v.course_name.trim(),
            start_date: v.start_date,
            end_date: v.end_date,
            class_start_time: v.class_start_time,
            weekdays: v.weekdays,
            trainer_ids: v.trainer_id ? [Number(v.trainer_id)] : [],
          },
        }),
      "Batch created",
    );
    if (res.ok) onDone(res.data);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New batch"
      sub="Class days can change later."
      desk="side"
      actions={
        <>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={submit}>
            {busy ? "Creating…" : "Create batch"}
          </Button>
        </>
      }
    >
      <BatchForm value={v} onChange={setV} errors={errors} setErrors={setErrors} trainers={trainers} create />
    </Sheet>
  );
}

function EditBatchSheet({ batch, onClose, onDone }) {
  const [v, setV] = useState(null);
  const [errors, setErrors] = useState({});
  const [deactivate, setDeactivate] = useState(false);
  const { busy, run } = useAction();
  useEffect(() => {
    if (batch) setV({ name: batch.name, course_name: batch.course_name, start_date: batch.start_date, end_date: batch.end_date, class_start_time: batch.class_start_time });
    setErrors({});
  }, [batch]);
  const save = async () => {
    const fe = batchErrors(v, false);
    setErrors(fe);
    if (Object.keys(fe).length) return;
    const body = { ...v, name: v.name.trim(), course_name: v.course_name.trim() };
    const res = await run(() => api(`/api/batches/${batch.id}`, { method: "PATCH", body }), "Batch updated");
    if (res.ok) onDone();
  };
  const setStatus = async (status, msg) => {
    const res = await run(() => api(`/api/batches/${batch.id}/status`, { method: "POST", body: { status } }), msg);
    if (res.ok) {
      setDeactivate(false);
      onDone();
    }
  };
  return (
    <>
      <Sheet
        open={Boolean(batch) && !deactivate}
        onClose={onClose}
        title={`Edit ${batch?.name || "batch"}`}
        sub={batch ? batch.code : undefined}
        desk="side"
        actions={
          <>
            <Button variant="outlined" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={save}>
              {busy ? "Saving…" : "Save details"}
            </Button>
          </>
        }
      >
        {v && <BatchForm value={v} onChange={setV} errors={errors} setErrors={setErrors} />}
        {batch && (
          <Box sx={(t) => ({ mt: 6, pt: 5, borderTop: `1px solid ${t.colors.line}`, display: "flex", gap: 2, flexWrap: "wrap", alignItems: "center" })}>
            <Typography sx={{ fontSize: 13, color: "muted2", flex: "1 1 200px" }}>
              {batch.status === "INACTIVE" ? "Inactive: trainers don't see it." : "Hides it from trainers. Reports keep it."}
            </Typography>
            {batch.status === "INACTIVE" ? (
              <Pill disabled={busy} onClick={() => setStatus("ACTIVE", "Batch reopened")}>
                Reopen batch
              </Pill>
            ) : (
              <Pill disabled={busy} onClick={() => setDeactivate(true)} sx={{ color: "warnText" }}>
                Deactivate batch
              </Pill>
            )}
          </Box>
        )}
      </Sheet>
      <ConfirmSheet
        open={deactivate}
        onClose={() => setDeactivate(false)}
        title={`Deactivate ${batch?.name}`}
        body="Trainers won't see it. Reports keep it."
        confirmLabel="Deactivate"
        busy={busy}
        onConfirm={() => setStatus("INACTIVE", "Batch deactivated")}
      />
    </>
  );
}

/** The selected batch: trainers, class days (effective from, previous), Edit / Close. */
function BatchPanel({ id, trainers, onChanged, onEdit, inSheet }) {
  const state = useApi(id ? `/api/batches/${id}` : null);
  const b = state.data;
  const { busy, run } = useAction();
  const [wd, setWd] = useState(null);
  const [eff, setEff] = useState(todayIso());
  const [conflict, setConflict] = useState(null);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    setWd(null);
    setConflict(null);
    setEff(todayIso());
  }, [id, b?.weekdays_today?.join()]);

  if (!id) return null;
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (!b) return <TableSkeleton rows={4} />;

  const changed = () => {
    state.reload();
    onChanged();
  };
  const schedules = [...b.schedules].sort((x, y) => y.effective_from.localeCompare(x.effective_from));
  const current = schedules.find((s) => s.effective_from <= todayIso()) || schedules[schedules.length - 1];
  const previous = current ? schedules.find((s) => s.effective_from < current.effective_from) : null;
  const upcoming = schedules.filter((s) => s.effective_from > todayIso());
  const editing = wd && wd.join() !== (b.weekdays_today || []).join();
  const readOnly = b.status !== "ACTIVE";
  const assigned = new Set(b.trainers.map((t) => t.trainer_id));
  const free = trainers.filter((t) => t.is_active && !assigned.has(t.trainer_id));

  const saveDays = async (confirm = false) => {
    const res = await run(() => api(`/api/batches/${id}/schedules`, { method: "POST", quiet: true, body: { weekdays: wd, effective_from: eff, confirm } }), "Class days saved");
    if (res.ok) {
      setConflict(null);
      changed();
    } else setConflict({ message: res.error.message, confirm: res.error.status === 409 && res.error.details?.requires_confirm });
  };
  const assign = async (trainerId, primary) => {
    const res = await run(() => api(`/api/batches/${id}/trainers`, { method: "POST", body: { trainer_id: Number(trainerId), is_primary: primary } }), primary ? "Primary trainer updated" : "Trainer assigned");
    if (res.ok) changed();
  };
  const unassign = async (t) => {
    const res = await run(() => api(`/api/batches/${id}/trainers/${t.trainer_id}`, { method: "DELETE" }), `${t.full_name} removed`);
    if (res.ok) changed();
  };
  const removeSchedule = async (s) => {
    const res = await run(() => api(`/api/batches/${id}/schedules/${s.id}`, { method: "DELETE" }), "Class-day change removed");
    if (res.ok) changed();
  };
  const setStatus = async (status, msg) => {
    const res = await run(() => api(`/api/batches/${id}/status`, { method: "POST", body: { status } }), msg);
    if (res.ok) {
      setClosing(false);
      changed();
    }
  };

  const h3 = { fontSize: 14, fontWeight: 700, mb: 2 };
  return (
    <Box sx={{ display: "flex", flexDirection: "column", minHeight: inSheet ? 0 : "100%" }}>
      {!inSheet && (
        <>
          <Typography variant="caption" component="p" sx={{ color: "muted2" }}>
            Selected
          </Typography>
          <Typography component="h2" sx={{ fontSize: { xs: 22, lg: 26 }, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.15, overflowWrap: "anywhere" }}>
            {b.name}
          </Typography>
          <Typography sx={{ fontSize: 13, color: "muted2", mt: 0.5 }}>
            {b.course_name} · {b.start_date <= todayIso() ? "started" : "starts"} {nice(b.start_date, { day: "numeric", month: "short", year: "numeric" })}
          </Typography>
        </>
      )}
      {readOnly && (
        <Banner tone="stone" title={b.status === "COMPLETED" ? "Closed · read-only" : "Inactive"} sub={b.status === "COMPLETED" ? `Ended ${longDate(b.end_date)}` : "Hidden from trainers"} sx={{ mt: 4, bgcolor: "paper" }} />
      )}

      <Box sx={{ mt: 5 }}>
        <Typography sx={h3}>Trainers</Typography>
        {b.trainers.length ? (
          b.trainers.map((t) => (
            <Box key={t.trainer_id} sx={(th) => ({ display: "flex", alignItems: "center", gap: 2.5, minHeight: 44, borderTop: `1px solid ${th.colors.blueLine}`, "&:last-of-type": { borderBottom: `1px solid ${th.colors.blueLine}` } })}>
              <Initials name={t.full_name} size={30} />
              <Truncate sx={{ flex: 1, fontSize: 14, fontWeight: 600 }}>{t.full_name}</Truncate>
              {t.is_primary ? (
                <Tag tone={inSheet ? "stone" : "paper"} sx={{ height: 24, fontSize: 11 }}>
                  Primary
                </Tag>
              ) : (
                b.trainers.length > 1 && !readOnly && (
                  <Pill height={28} disabled={busy} onClick={() => assign(t.trainer_id, true)} sx={{ fontSize: 12, bgcolor: "transparent", borderColor: "blueLine" }}>
                    Make primary
                  </Pill>
                )
              )}
              {!readOnly && <CircleButton icon={X} size={32} tone="transparent" label={`Remove ${t.full_name}`} disabled={busy} onClick={() => unassign(t)} />}
            </Box>
          ))
        ) : (
          <Typography sx={{ fontSize: 13, color: "muted2" }}>No trainer yet.</Typography>
        )}
        {!readOnly && (
          <Box sx={{ mt: 3 }}>
            <MenuPill icon={Plus} label="Assign trainer" disabled={busy} items={free.map((t) => ({ value: t.trainer_id, label: t.full_name }))} onPick={(tid) => assign(tid, b.trainers.length === 0)}>
              {free.length ? "Assign trainer" : "Every trainer is on it"}
            </MenuPill>
          </Box>
        )}
      </Box>

      <Box sx={{ mt: 5 }}>
        <Typography sx={h3}>Class days</Typography>
        <WeekdayDots value={wd || b.weekdays_today} onChange={readOnly ? undefined : (v) => { setWd(v); setConflict(null); }} disabled={busy} />
        {editing ? (
          <Box sx={{ mt: 3, display: "flex", gap: 2, alignItems: "flex-end", flexWrap: "wrap" }}>
            <TextField label="From" type="date" size="small" value={eff} onChange={(e) => setEff(e.target.value)} sx={{ width: 170 }} />
            <Pill dark height={44} disabled={busy || !wd.length} onClick={() => saveDays(false)}>
              Save class days
            </Pill>
            <Pill height={44} onClick={() => { setWd(null); setConflict(null); }}>
              Undo
            </Pill>
          </Box>
        ) : (
          <Box sx={{ mt: 2, fontSize: 12, color: "muted2", lineHeight: 1.6 }}>
            {current && (
              <Box>
                Effective from <b style={{ color: "inherit" }}>{longDate(current.effective_from)}</b>
              </Box>
            )}
            {previous && (
              <Box>
                Before: {weekdaysLabel(previous.weekdays)}, {nice(previous.effective_from, { day: "numeric", month: "short" })} – {nice(addDays(current.effective_from, -1), { day: "numeric", month: "short" })}
              </Box>
            )}
            {upcoming.map((s) => (
              <Box key={s.id} sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                From {longDate(s.effective_from)}: {weekdaysLabel(s.weekdays)}
                {!readOnly && <CircleButton icon={X} size={28} tone="transparent" label={`Remove the change from ${nice(s.effective_from)}`} onClick={() => removeSchedule(s)} />}
              </Box>
            ))}
            <Box>Class starts {clockLabel(b.class_start_time)}</Box>
          </Box>
        )}
        {conflict && (
          <Banner
            tone="warn"
            role="alert"
            title={conflict.confirm ? "This affects marked days" : "Couldn't save class days"}
            sub={conflict.message}
            sx={{ mt: 3 }}
            action={conflict.confirm ? <Pill dark height={32} disabled={busy} onClick={() => saveDays(true)}>Change anyway</Pill> : null}
          />
        )}
      </Box>

      <Box sx={{ mt: 5 }}>
        <Typography sx={h3}>Learners · {b.learners.length}</Typography>
        {b.learners.length ? (
          <Box
            component="ul"
            aria-label={`Learners in ${b.name}`}
            sx={(t) => ({ listStyle: "none", m: 0, p: 0, maxHeight: 264, overflowY: "auto", border: `1px solid ${t.colors.line}`, borderRadius: "16px" })}
          >
            {b.learners.map((l) => (
              <Box component="li" key={l.learner_id} sx={(t) => ({ "& + &": { borderTop: `1px solid ${t.colors.line2}` } })}>
                <ButtonBase
                  component={RouterLink}
                  to={`/admin/learners?status=ALL&learner=${l.learner_id}`}
                  sx={(t) => ({ width: "100%", justifyContent: "flex-start", gap: 3, px: 3, py: 2, minHeight: 52, textAlign: "left", "&:hover": { bgcolor: "stone" }, "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: -2 } })}
                >
                  <Initials name={l.full_name} size={30} />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Truncate sx={{ fontSize: 14, fontWeight: 600, color: l.is_active ? "ink" : "muted" }}>{l.full_name}</Truncate>
                    <Typography sx={{ fontSize: 12, color: "muted" }}>
                      {l.learner_code}
                      {l.is_active ? "" : " · inactive"}
                    </Typography>
                  </Box>
                  <Icon as={ChevronRight} size={16} color="currentColor" />
                </ButtonBase>
              </Box>
            ))}
          </Box>
        ) : (
          <Typography sx={{ fontSize: 13, color: "muted2" }}>No learners yet.</Typography>
        )}
      </Box>

      <Box sx={{ mt: "auto", pt: 6, display: "flex", gap: 2, "& > *": { flex: 1 } }}>
        <Button onClick={onEdit}>Edit batch</Button>
        {b.status === "ACTIVE" ? (
          <Button variant="outlined" onClick={() => setClosing(true)} sx={{ borderColor: "ink", bgcolor: "transparent" }}>
            Close batch
          </Button>
        ) : b.status === "COMPLETED" ? (
          <Button variant="outlined" disabled={busy} onClick={() => setStatus("ACTIVE", "Batch reopened")} sx={{ borderColor: "ink", bgcolor: "transparent" }}>
            Reopen batch
          </Button>
        ) : null}
      </Box>
      <ConfirmSheet
        open={closing}
        onClose={() => setClosing(false)}
        title={`Close ${b.name}`}
        body="Its register becomes read-only. Reports keep it."
        confirmLabel="Close batch"
        busy={busy}
        onConfirm={() => setStatus("COMPLETED", "Batch closed")}
      />
    </Box>
  );
}

export default function AdminBatches() {
  const mode = useMode();
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "ACTIVE";
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [picked, setPicked] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const list = useApi("/api/batches", { status: status === "ALL" ? undefined : status, q: q.trim() || undefined });
  const trainers = useApi("/api/trainers");
  const month = useApi("/api/reports/batch-wise", { include_inactive: true });
  const [rev, setRev] = useState(0);

  const rows = list.data || [];
  const byBatch = useMemo(() => Object.fromEntries((month.data?.rows || []).map((r) => [r.batch.id, r.summary])), [month.data]);
  const selected = picked && rows.some((b) => b.id === picked) ? picked : mode === "phone" ? null : rows[0]?.id;
  const reload = () => {
    list.reload();
    month.reload();
  };
  const noun = { ACTIVE: "active", COMPLETED: "closed", INACTIVE: "inactive", ALL: "" }[status];

  const table = (
    <Box component="section" aria-labelledby="bt-h" sx={{ minWidth: 0 }}>
      <SectionHead title={list.data ? `${plural(rows.length, `${noun} batch`.trim(), `${noun} batches`.trim())}` : "Batches"} id="bt-h">
        <DropdownPill
          label="Status"
          value={status}
          onChange={(v) => setParams(v === "ACTIVE" ? {} : { status: v }, { replace: true })}
          options={[
            { value: "ACTIVE", label: "Active" },
            { value: "COMPLETED", label: "Closed" },
            { value: "INACTIVE", label: "Inactive" },
            { value: "ALL", label: "All" },
          ]}
        />
        <Pill dark icon={Plus} onClick={() => setCreating(true)}>
          New batch
        </Pill>
      </SectionHead>
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : (
        <DataTable
          label="Batches"
          loading={list.loading && !list.data}
          rows={rows}
          onRowClick={(b) => {
            setPicked(b.id);
            if (mode === "phone") setSheetOpen(true);
          }}
          rowSx={(b) => (b.id === selected && mode !== "phone" ? { bgcolor: "well" } : {})}
          lead={(b) => ({
            icon: Layers,
            tone: b.status === "ACTIVE" ? "ink" : "stone",
            title: b.name,
            sub: b.status === "COMPLETED" ? `closed ${nice(b.end_date, { day: "numeric", month: "short" })}` : mode === "phone" ? `${plural(b.learner_count, "learner")} · ${weekdaysLabel(b.weekdays_today)}` : plural(b.learner_count, "learner"),
          })}
          leadLabel="Batch"
          leadWidth="2fr"
          trail="month"
          columns={[
            {
              key: "trainers",
              label: "Trainers",
              width: "0.6fr",
              render: (b) =>
                b.trainers.length ? (
                  <Box sx={{ display: "flex" }} title={b.trainers.map((t) => t.full_name).join(", ")}>
                    {b.trainers.slice(0, 3).map((t, i) => (
                      <Initials key={t.trainer_id} name={t.full_name} size={26} sx={{ fontSize: 10, ml: i ? -1 : 0, border: "2px solid #fff" }} />
                    ))}
                  </Box>
                ) : (
                  <StatusText tone="late" sx={{ fontSize: 13 }}>None yet</StatusText>
                ),
            },
            {
              key: "days",
              label: "Schedule",
              width: "1.4fr",
              // Days on one line, the start time under it (never runs into the Status column)
              render: (b) =>
                b.status === "COMPLETED" ? (
                  "–"
                ) : (
                  <Box sx={{ minWidth: 0 }}>
                    <Box sx={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{weekdaysLabel(b.weekdays_today).replace(/,/g, "")}</Box>
                    <Box sx={{ fontSize: 12, color: "muted2" }}>{clockLabel(b.class_start_time)}</Box>
                  </Box>
                ),
            },
            { key: "status", label: "Status", width: "1fr", hide: "hybrid", render: (b) => <StatusText tone={STATUS[b.status].tone}>{STATUS[b.status].text}</StatusText> },
            { key: "month", label: "Month", width: "0.5fr", render: (b) => pct(byBatch[b.id]?.percentage ?? null) },
          ]}
          empty={
            q.trim() ? (
              <EmptyState action={{ label: "Clear search", onClick: () => setQ("") }} title={`No batches match “${q.trim()}”`} />
            ) : status === "ACTIVE" || status === "ALL" ? (
              <EmptyState title="No batches yet" action={{ label: "New batch", onClick: () => setCreating(true) }}>
                Create one to start taking roll call.
              </EmptyState>
            ) : (
              <EmptyLine>{status === "COMPLETED" ? "Batches you close show here." : "Batches you deactivate show here."}</EmptyLine>
            )
          }
        />
      )}
    </Box>
  );

  const panel = (
    <BatchPanel key={`${selected}-${rev}`} id={selected} trainers={trainers.data || []} onChanged={reload} onEdit={() => setEditing(list.data.find((b) => b.id === selected))} inSheet={mode === "phone"} />
  );

  return (
    <>
      <PageHeader title="Batches" search={{ value: q, onChange: setQ, placeholder: "Batch name or code", label: "Search batches" }} />
      {mode === "phone" ? (
        table
      ) : (
        <Box sx={{ display: "grid", gap: 7, alignItems: "stretch", gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 1000px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(360px, 0.62fr)" } }}>
          {table}
          {selected && (
            <Box sx={(t) => ({ bgcolor: "blue", borderRadius: `${t.radii.card}px`, p: 5.5, minWidth: 0, minHeight: { lg: 620 }, display: "flex", flexDirection: "column" })}>{panel}</Box>
          )}
        </Box>
      )}
      {mode === "phone" && (
        <Sheet open={sheetOpen && Boolean(selected)} onClose={() => setSheetOpen(false)} title={rows.find((b) => b.id === selected)?.name || "Batch"} sub={rows.find((b) => b.id === selected)?.course_name}>
          {panel}
        </Sheet>
      )}
      <CreateBatchSheet
        open={creating}
        onClose={() => setCreating(false)}
        trainers={trainers.data || []}
        onDone={(created) => {
          setCreating(false);
          reload();
          if (created?.id) setPicked(created.id);
        }}
      />
      <EditBatchSheet
        batch={editing}
        onClose={() => setEditing(null)}
        onDone={() => {
          setEditing(null);
          reload();
          setRev((r) => r + 1);
        }}
      />
    </>
  );
}
