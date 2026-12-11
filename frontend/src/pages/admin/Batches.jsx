// Admin · Batches. "Which batches are running, who teaches them, and what are their class days?"
// Create batch, edit details, assign/remove trainers, set weekday schedules with effective dates
// (including 409 confirm flow), and change status (destructive actions guarded by HoldToConfirm).
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Plus, Trash2 } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag from "../../components/Tag";
import HoldToConfirm from "../../components/HoldToConfirm";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import DataTable from "../../components/DataTable";
import AvatarStack from "../../components/AvatarStack";
import { BatchLabel } from "../../components/Chips";
import { FilterBar, Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { addDays, clockLabel, nice, todayIso, weekdaysLabel } from "../../lib/dates";

const WEEKDAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const STATUS_LABEL = { ACTIVE: "Active", COMPLETED: "Completed", INACTIVE: "Inactive" };
const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

function WeekdayPicker({ value, onChange }) {
  const toggle = (d) => {
    onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort((a, b) => a - b));
  };
  return (
    <Box role="group" aria-label="Class weekdays" sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
      {WEEKDAY.map((lbl, idx) => {
        const active = value.includes(idx);
        return (
          <ButtonBase
            key={lbl}
            onClick={() => toggle(idx)}
            aria-pressed={active}
            sx={(t) => ({
              minWidth: 52,
              height: 44,
              px: 3,
              borderRadius: `${t.radius.round}px`,
              ...t.typography.subtitle2,
              bgcolor: active ? t.tokens.ink : "background.paper",
              color: active ? t.tokens.onInk : "text.secondary",
              border: `1px solid ${active ? t.tokens.ink : t.tokens.fieldBorder}`,
              transition: `background-color ${t.motion.fast}ms ${t.motion.ease}, color ${t.motion.fast}ms ${t.motion.ease}`,
              "@media (hover: hover)": { "&:hover": { borderColor: active ? t.tokens.inkHover : t.tokens.text3, color: active ? t.tokens.onInk : t.tokens.text } },
            })}
          >
            {lbl}
          </ButtonBase>
        );
      })}
    </Box>
  );
}

function CreateBatchSheet({ open, onClose, onDone, trainers }) {
  const [name, setName] = useState("");
  const [course, setCourse] = useState("");
  const [start, setStart] = useState(todayIso());
  const [end, setEnd] = useState(addDays(todayIso(), 90));
  const [time, setTime] = useState("09:30");
  const [weekdays, setWeekdays] = useState([0, 1, 2, 3, 4, 5]);
  const [trainerId, setTrainerId] = useState("");
  const [errors, setErrors] = useState({});
  const { busy, run } = useAction();

  useEffect(() => {
    if (!open) return;
    setName("");
    setCourse("");
    setStart(todayIso());
    setEnd(addDays(todayIso(), 90));
    setTime("09:30");
    setWeekdays([0, 1, 2, 3, 4, 5]);
    setTrainerId("");
    setErrors({});
  }, [open]);

  const submit = async () => {
    const fe = {};
    if (name.trim().length < 3) fe.name = "Give the batch a name of at least 3 characters.";
    if (course.trim().length < 2) fe.course = "Enter the course this batch takes.";
    if (!start) fe.start = "Pick the first day of class.";
    if (!end || end < start) fe.end = "Pick an end date on or after the start date.";
    if (!weekdays.length) fe.weekdays = "Pick at least one class day.";
    setErrors(fe);
    if (Object.keys(fe).length) return;
    const res = await run(
      () =>
        api("/api/batches", {
          method: "POST",
          body: {
            name: name.trim(),
            course_name: course.trim(),
            start_date: start,
            end_date: end,
            class_start_time: time,
            weekdays,
            trainer_ids: trainerId ? [Number(trainerId)] : [],
          },
        }),
      "Batch created",
    );
    if (res.ok) onDone();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Create batch"
      subline="You can change class days later; each change has a start date."
      actions={
        <>
          <Button variant="contained" disabled={busy} onClick={submit}>
            {busy ? "Creating…" : "Create batch"}
          </Button>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <TextField label="Batch name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. AI Academy Batch-2" error={Boolean(errors.name)} helperText={errors.name} fullWidth />
        <TextField label="Course" value={course} onChange={(e) => setCourse(e.target.value)} placeholder="e.g. Applied AI & GenAI" error={Boolean(errors.course)} helperText={errors.course} fullWidth />
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
          <TextField label="Start date" type="date" value={start} onChange={(e) => setStart(e.target.value)} error={Boolean(errors.start)} helperText={errors.start} fullWidth />
          <TextField label="End date" type="date" value={end} onChange={(e) => setEnd(e.target.value)} error={Boolean(errors.end)} helperText={errors.end} fullWidth />
        </Box>
        <TextField label="Class start time (IST)" type="time" value={time} onChange={(e) => setTime(e.target.value)} fullWidth />
        <Box>
          <Typography variant="subtitle2" component="p" sx={{ mb: 2 }}>
            Class days
          </Typography>
          <WeekdayPicker value={weekdays} onChange={setWeekdays} />
          {errors.weekdays && (
            <Typography variant="body2" sx={{ color: "status.absent.ink", mt: 1 }}>
              {errors.weekdays}
            </Typography>
          )}
        </Box>
        <TextField select label="Primary trainer (optional)" value={trainerId} onChange={(e) => setTrainerId(e.target.value)} slotProps={{ select: { displayEmpty: true } }} fullWidth>
          <MenuItem value="">Assign later</MenuItem>
          {trainers.filter((t) => t.is_active).map((t) => (
            <MenuItem key={t.trainer_id} value={String(t.trainer_id)}>
              {t.full_name} ({t.trainer_code})
            </MenuItem>
          ))}
        </TextField>
      </Box>
    </Sheet>
  );
}

function BatchDetailSheet({ id, onClose, onChanged, trainers }) {
  const state = useApi(id ? `/api/batches/${id}` : null);
  const [tab, setTab] = useState("schedule");
  const [wd, setWd] = useState([0, 1, 2, 3, 4, 5]);
  const [eff, setEff] = useState(todayIso());
  const [schedConfirm, setSchedConfirm] = useState(null);
  const [addTrainer, setAddTrainer] = useState("");
  const [edit, setEdit] = useState(null);
  const [deactivateMode, setDeactivateMode] = useState(false);
  const { busy, run } = useAction();

  const b = state.data;
  useEffect(() => {
    if (!b) return;
    setTab("schedule");
    setWd(b.weekdays_today || [0, 1, 2, 3, 4, 5]);
    setEff(todayIso());
    setSchedConfirm(null);
    setDeactivateMode(false);
    setEdit({
      name: b.name,
      course_name: b.course_name,
      start_date: b.start_date,
      end_date: b.end_date,
      class_start_time: b.class_start_time,
    });
  }, [b?.id, b?.name]);

  const saveSchedule = async (confirm = false) => {
    if (!wd.length) return;
    const res = await run(
      () =>
        api(`/api/batches/${id}/schedules`, {
          method: "POST",
          quiet: true,
          body: { weekdays: wd, effective_from: eff, confirm },
        }),
      "Schedule saved",
    );
    if (res.ok) {
      setSchedConfirm(null);
      state.reload();
      onChanged();
    } else if (res.error.status === 409 && res.error.details?.requires_confirm) {
      setSchedConfirm(res.error.message);
    } else {
      setSchedConfirm(res.error.message);
    }
  };

  const removeSchedule = async (sid) => {
    const res = await run(() => api(`/api/batches/${id}/schedules/${sid}`, { method: "DELETE" }), "Schedule removed");
    if (res.ok) {
      state.reload();
      onChanged();
    }
  };

  const assignTrainer = async (trainerId, isPrimary) => {
    const res = await run(
      () => api(`/api/batches/${id}/trainers`, { method: "POST", body: { trainer_id: Number(trainerId), is_primary: isPrimary } }),
      isPrimary ? "Primary trainer updated" : "Trainer assigned",
    );
    if (res.ok) {
      setAddTrainer("");
      state.reload();
      onChanged();
    }
  };

  const unassignTrainer = async (tid) => {
    const res = await run(() => api(`/api/batches/${id}/trainers/${tid}`, { method: "DELETE" }), "Trainer removed");
    if (res.ok) {
      state.reload();
      onChanged();
    }
  };

  const saveDetails = async () => {
    const res = await run(() => api(`/api/batches/${id}`, { method: "PATCH", body: edit }), "Batch updated");
    if (res.ok) {
      state.reload();
      onChanged();
    }
  };

  const setStatus = async (status) => {
    setDeactivateMode(false);
    const res = await run(
      () => api(`/api/batches/${id}/status`, { method: "POST", body: { status } }),
      `Batch marked ${STATUS_LABEL[status].toLowerCase()}`,
    );
    if (res.ok) {
      state.reload();
      onChanged();
    }
  };

  const assignedIds = new Set((b?.trainers || []).map((t) => t.trainer_id));
  const availableTrainers = trainers.filter((t) => t.is_active && !assignedIds.has(t.trainer_id));

  return (
    <Sheet
      open={Boolean(id)}
      onClose={onClose}
      title={b?.name || "Batch"}
      subline={b ? `${b.code} · ${b.course_name}` : undefined}
      width={540}
    >
      <Async state={state} loading={<LoadingRows rows={5} />}>
        {() => (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
            {b.status !== "ACTIVE" && (
              <Typography variant="body2" color="text.secondary">
                {b.status === "COMPLETED" ? "This batch has finished. Its register is read-only." : "This batch is inactive. Trainers don't see it."}
              </Typography>
            )}
            <Segmented
              label="Batch sections"
              value={tab}
              onChange={setTab}
              options={[
                { value: "schedule", label: "Class days" },
                { value: "trainers", label: `Trainers · ${b.trainers.length}` },
                { value: "learners", label: `Learners · ${b.learners.length}` },
                { value: "details", label: "Details" },
              ]}
            />

            {tab === "schedule" && (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  <Typography variant="subtitle2" component="p">New class days, from a date</Typography>
                  <WeekdayPicker
                    value={wd}
                    onChange={(v) => {
                      setWd(v);
                      setSchedConfirm(null);
                    }}
                  />
                  <TextField label="From" type="date" value={eff} onChange={(e) => setEff(e.target.value)} fullWidth />
                  {schedConfirm && (
                    <Box role="alert" sx={(t) => ({ p: 4, borderRadius: `${t.radius.control}px`, bgcolor: t.tokens.status.late.tint, color: t.tokens.status.late.ink })}>
                      <Typography variant="body2">{schedConfirm}</Typography>
                      <Box sx={{ display: "flex", gap: 2, mt: 3 }}>
                        <Button variant="contained" size="small" disabled={busy} onClick={() => saveSchedule(true)} sx={{ minHeight: 44 }}>
                          Change class days
                        </Button>
                        <Button variant="outlined" size="small" onClick={() => setSchedConfirm(null)}>
                          Cancel
                        </Button>
                      </Box>
                    </Box>
                  )}
                  <Button variant="outlined" disabled={busy || !wd.length} onClick={() => saveSchedule(false)} sx={{ alignSelf: "flex-start" }}>
                    Save class days
                  </Button>
                </Box>

                <Box>
                  <Typography variant="subtitle2" component="p" sx={{ mb: 2 }}>
                    Class days over time
                  </Typography>
                  <ListCard>
                    {b.schedules.map((s) => (
                      <Row
                        key={s.id}
                        primary={weekdaysLabel(s.weekdays)}
                        secondary={`From ${nice(s.effective_from, { day: "numeric", month: "short", year: "numeric" })}`}
                        end={
                          b.schedules.length > 1 && (
                            <IconButton aria-label={`Remove the class days from ${nice(s.effective_from)}`} onClick={() => removeSchedule(s.id)} sx={{ width: 44, height: 44 }}>
                              <Trash2 size={18} strokeWidth={1.5} aria-hidden />
                            </IconButton>
                          )
                        }
                      />
                    ))}
                  </ListCard>
                </Box>
              </Box>
            )}

            {tab === "trainers" && (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
                {b.trainers.length ? (
                  <ListCard>
                    {b.trainers.map((t) => (
                      <Row
                        key={t.trainer_id}
                        primary={t.full_name}
                        secondary={t.trainer_code}
                        end={
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                            {t.is_primary ? (
                              <Tag tone="ink" label="Primary" />
                            ) : (
                              <Button size="small" variant="text" disabled={busy} onClick={() => assignTrainer(t.trainer_id, true)}>
                                Make primary
                              </Button>
                            )}
                            <IconButton aria-label={`Remove ${t.full_name}`} onClick={() => unassignTrainer(t.trainer_id)} sx={{ width: 44, height: 44 }}>
                              <Trash2 size={18} strokeWidth={1.5} aria-hidden />
                            </IconButton>
                          </Box>
                        }
                      />
                    ))}
                  </ListCard>
                ) : (
                  <EmptyState>Trainers on this batch will appear here. Add one below; any of them can take roll call.</EmptyState>
                )}

                {availableTrainers.length > 0 && (
                  <Box sx={{ display: "flex", gap: 2, alignItems: "flex-end", flexWrap: "wrap" }}>
                    <TextField
                      select
                      label="Add trainer"
                      value={addTrainer}
                      onChange={(e) => setAddTrainer(e.target.value)}
                      slotProps={{ select: { displayEmpty: true } }}
                      sx={{ flex: 1, minWidth: 200 }}
                    >
                      <MenuItem value="">Choose a trainer</MenuItem>
                      {availableTrainers.map((t) => (
                        <MenuItem key={t.trainer_id} value={String(t.trainer_id)}>
                          {t.full_name}
                        </MenuItem>
                      ))}
                    </TextField>
                    <Button variant="outlined" disabled={!addTrainer || busy} onClick={() => assignTrainer(addTrainer, b.trainers.length === 0)}>
                      Add to batch
                    </Button>
                  </Box>
                )}
              </Box>
            )}

            {tab === "learners" && (
              b.learners.length ? (
                <ListCard>
                  {b.learners.map((l) => (
                    <Row
                      key={l.learner_id}
                      primary={l.full_name}
                      secondary={`${l.learner_code} · ${l.email}`}
                      end={l.is_active ? null : <Tag label="Inactive" />}
                    />
                  ))}
                </ListCard>
              ) : (
                <EmptyState>Learners in this batch will appear here. Add them from Learners.</EmptyState>
              )
            )}

            {tab === "details" && edit && (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <TextField label="Batch name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} fullWidth />
                <TextField label="Course" value={edit.course_name} onChange={(e) => setEdit({ ...edit, course_name: e.target.value })} fullWidth />
                <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
                  <TextField label="Start date" type="date" value={edit.start_date} onChange={(e) => setEdit({ ...edit, start_date: e.target.value })} fullWidth />
                  <TextField label="End date" type="date" value={edit.end_date} onChange={(e) => setEdit({ ...edit, end_date: e.target.value })} fullWidth />
                </Box>
                <TextField label="Class start time (IST)" type="time" value={edit.class_start_time} onChange={(e) => setEdit({ ...edit, class_start_time: e.target.value })} fullWidth />
                <Button variant="contained" disabled={busy} onClick={saveDetails} sx={{ alignSelf: "flex-start" }}>
                  Save details
                </Button>

                <Box sx={(t) => ({ pt: 6, mt: 2, borderTop: `1px solid ${t.palette.divider}`, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 3 })}>
                  <Typography variant="h3" component="h3">
                    Status · {STATUS_LABEL[b.status]}
                  </Typography>
                  {b.status === "ACTIVE" && (
                    <Button variant="outlined" disabled={busy} onClick={() => setStatus("COMPLETED")}>
                      Mark as completed
                    </Button>
                  )}
                  {b.status !== "ACTIVE" && (
                    <Button variant="outlined" disabled={busy} onClick={() => setStatus("ACTIVE")}>
                      Reopen batch
                    </Button>
                  )}
                  {b.status !== "INACTIVE" && !deactivateMode && (
                    <Button onClick={() => setDeactivateMode(true)} sx={{ color: "status.absent.ink", ml: -4 }}>
                      Deactivate batch
                    </Button>
                  )}
                </Box>

                {deactivateMode && b.status !== "INACTIVE" && (
                  <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    <Typography variant="body2" color="text.secondary">
                      Trainers stop seeing it in Today and Roll call. Its attendance stays in reports.
                    </Typography>
                    <HoldToConfirm
                      label="Hold to deactivate batch"
                      tapLabel="Deactivate batch"
                      confirmTitle={`Deactivate ${b.name}?`}
                      confirmBody="Trainers won't see it in Today or Roll call anymore."
                      confirmLabel="Deactivate batch"
                      onConfirm={() => setStatus("INACTIVE")}
                    />
                  </Box>
                )}
              </Box>
            )}
          </Box>
        )}
      </Async>
    </Sheet>
  );
}

export default function AdminBatches() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "ACTIVE";
  const [q, setQ] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [openId, setOpenId] = useState(null);
  const list = useApi("/api/batches", { status: status === "ALL" ? undefined : status, q: q.trim() || undefined });
  const trainers = useApi("/api/trainers");

  useEffect(() => {
    document.title = "Batches · Calibo Attendance";
  }, []);

  const rows = list.data || [];
  const noun = { ACTIVE: "active batch", COMPLETED: "completed batch", INACTIVE: "inactive batch", ALL: "batch" }[status];
  const trainerNames = (b) => (b.trainers.length ? b.trainers.map((t) => t.full_name).join(", ") : "No trainer yet");
  const people = (b) => b.trainers.map((t) => ({ id: t.trainer_id, name: t.full_name }));

  return (
    <>
      <PageHeader
        title="Batches"
        subline={list.data ? `${rows.length} ${rows.length === 1 ? noun : noun.replace(/batch$/, "batches")}` : " "}
        actions={
          <Button variant="contained" startIcon={<Plus size={18} strokeWidth={1.5} aria-hidden />} onClick={() => setCreateOpen(true)}>
            Create batch
          </Button>
        }
      />
      <FilterBar>
        <Segmented
          label="Batch status"
          value={status}
          onChange={(v) => setParams(v === "ACTIVE" ? {} : { status: v }, { replace: true })}
          options={[
            { value: "ACTIVE", label: "Active" },
            { value: "COMPLETED", label: "Completed" },
            { value: "INACTIVE", label: "Inactive" },
            { value: "ALL", label: "All" },
          ]}
        />
        <TextField
          label="Search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Batch name or code"
          sx={{ flex: { xs: "1 1 100%", lg: "0 1 280px" } }}
        />
      </FilterBar>
      <Async state={list} loading={<LoadingRows rows={4} height={56} label="Loading batches" />}>
        {() =>
          rows.length ? (
            <DataTable
              label="Batches"
              rows={rows}
              rowKey={(b) => b.id}
              onRowClick={(b) => setOpenId(b.id)}
              columns={[
                {
                  key: "name",
                  label: "Batch",
                  render: (b) => (
                    <Box>
                      <Typography component="span" variant="body1" sx={{ display: "block", fontWeight: 500 }}>
                        <BatchLabel batchId={b.id} name={b.name} />
                      </Typography>
                      <Typography component="span" variant="body2" color="text.secondary" sx={{ display: "block", pl: 3.5 }}>
                        {b.code} · {b.course_name}
                      </Typography>
                    </Box>
                  ),
                },
                { key: "days", label: "Class days", nowrap: true, render: (b) => `${weekdaysLabel(b.weekdays_today)} · ${clockLabel(b.class_start_time)}` },
                {
                  key: "trainers",
                  label: "Trainers",
                  render: (b) => (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                      <AvatarStack people={people(b)} max={3} size={24} />
                      <Box component="span" sx={{ color: b.trainers.length ? "text.primary" : "text.secondary" }}>
                        {trainerNames(b)}
                      </Box>
                    </Box>
                  ),
                },
                { key: "learners", label: "Learners", align: "right", render: (b) => b.learner_count },
                ...(status === "ALL" ? [{ key: "status", label: "Status", render: (b) => STATUS_LABEL[b.status] }] : []),
              ]}
              card={(b) => ({
                primary: (
                  <Typography variant="body1" sx={{ fontWeight: 500 }}>
                    <BatchLabel batchId={b.id} name={b.name} />
                  </Typography>
                ),
                secondary: (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, pl: 3.5, textWrap: "pretty" }}>
                    {plural(b.learner_count, "learner")} · {weekdaysLabel(b.weekdays_today)} · {trainerNames(b)}
                  </Typography>
                ),
                end: b.status !== "ACTIVE" && status === "ALL" ? <Tag label={STATUS_LABEL[b.status]} /> : undefined,
              })}
            />
          ) : q.trim() ? (
            <EmptyState action={{ label: "Clear search", onClick: () => setQ("") }}>No batches match “{q.trim()}”.</EmptyState>
          ) : status === "ACTIVE" || status === "ALL" ? (
            <EmptyState action={{ label: "Create batch", onClick: () => setCreateOpen(true) }}>
              Batches will appear here with their class days, trainers and learners.
            </EmptyState>
          ) : (
            <EmptyState>{status === "COMPLETED" ? "Batches you mark as completed will appear here." : "Batches you deactivate will appear here."}</EmptyState>
          )
        }
      </Async>
      <CreateBatchSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        trainers={trainers.data || []}
        onDone={() => {
          setCreateOpen(false);
          list.reload();
        }}
      />
      <BatchDetailSheet
        id={openId}
        onClose={() => setOpenId(null)}
        trainers={trainers.data || []}
        onChanged={list.reload}
      />
    </>
  );
}
