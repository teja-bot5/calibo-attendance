// Admin · Sessions (and Trainer · Sessions, which renders the same screen with role="trainer").
// "What's on this week, and what should learners bring?" A week at a time, grouped by day.
// Post to one batch, several (one row each) or every batch of a college (admin only). Tap a row to
// edit or delete it. Trainers only change their own batches' rows; all-batch posts are read-only.
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Building2, ChevronLeft, ChevronRight, Lock, Plus, Sparkles } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import Sheet from "../../ui/Sheet";
import { SegTabs } from "../../ui/Controls";
import { CircleButton, DropdownPill, Icon, Pill, Tag } from "../../ui/bits";
import { EmptyState, ErrorState, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { addDays, clockLabel, nice, parseIso, todayIso } from "../../lib/dates";
import ConfirmSheet from "./_parts/ConfirmSheet";
import { plural } from "./_parts/bits";

export const SESSION_TYPES = {
  CLASS: { label: "Class", tone: "stone", start: "09:30", end: "12:30" },
  REVISION: { label: "Revision", tone: "stone", start: "09:30", end: "12:30" },
  MASTERCLASS: { label: "MasterClass", tone: "ink", icon: Sparkles, start: "14:00", end: "16:30" },
  OFFICE_DAY: { label: "Office day", tone: "skyBtn", icon: Building2, start: "09:30", end: "17:30" },
};

export function TypeTag({ type, sx }) {
  const t = SESSION_TYPES[type] || SESSION_TYPES.CLASS;
  return (
    <Tag tone={t.tone} icon={t.icon} sx={sx}>
      {t.label}
    </Tag>
  );
}

export const timeSpan = (s) => `${clockLabel(s.start_time)} – ${clockLabel(s.end_time)}`;
const mondayOf = (d) => addDays(d, -((parseIso(d).getDay() + 6) % 7));
const weekLabel = (mon) => {
  const thisMon = mondayOf(todayIso());
  if (mon === thisMon) return "This week";
  if (mon === addDays(thisMon, 7)) return "Next week";
  if (mon === addDays(thisMon, -7)) return "Last week";
  return `${nice(mon, { day: "numeric", month: "short" })} – ${nice(addDays(mon, 6), { day: "numeric", month: "short" })}`;
};
const forLabel = (s) => (s.batch_id ? s.batch_name : "All batches");

/** One posted session as a row: time · type · title + topics · who it's for. */
function SessionRow({ s, onOpen, showCollege }) {
  const locked = !s.can_edit;
  return (
    <ButtonBase
      onClick={() => onOpen(s)}
      aria-label={`${SESSION_TYPES[s.type]?.label}: ${s.title}, ${timeSpan(s)}, ${forLabel(s)}${locked ? ", posted by the admin" : ""}`}
      sx={(t) => ({
        width: "100%",
        textAlign: "left",
        display: "grid",
        alignItems: "center",
        // The wide row needs room for its title: switch on the content width, not the window
        // (at 820px with the rail the content is about 680px).
        gap: 1.5,
        gridTemplateColumns: "minmax(0,1fr) auto",
        gridTemplateAreas: `"type for" "title title" "time time"`,
        px: 4,
        py: 3.5,
        "@container (min-width: 880px)": { gap: 4, px: 5, gridTemplateColumns: "150px 128px minmax(0,1fr) minmax(0,220px) 20px", gridTemplateAreas: `"time type title for go"` },
        minHeight: 64,
        borderRadius: `${t.radii.tile + 4}px`,
        border: `1px solid ${t.colors.line}`,
        bgcolor: "paper",
        "&:hover": { borderColor: t.colors.field, bgcolor: "well" },
        "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2 },
      })}
    >
      <Typography sx={{ gridArea: "time", fontSize: 13, fontWeight: 600, color: "muted2", whiteSpace: "nowrap", "@container (min-width: 880px)": { color: "ink" } }}>{timeSpan(s)}</Typography>
      <Box sx={{ gridArea: "type", minWidth: 0 }}>
        <TypeTag type={s.type} />
      </Box>
      <Box sx={{ gridArea: "title", minWidth: 0 }}>
        <Typography sx={{ fontSize: 15, fontWeight: 600, overflowWrap: "anywhere" }}>{s.title}</Typography>
        {s.topics.length > 0 && (
          <Typography sx={{ fontSize: 13, color: "muted2", mt: 0.25, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
            {s.topics.join(" · ")}
          </Typography>
        )}
      </Box>
      <Box sx={{ gridArea: "for", minWidth: 0, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 1.25, color: "muted2", "@container (min-width: 880px)": { justifyContent: "flex-start" } }}>
        {locked && <Icon as={Lock} size={13} />}
        <Typography noWrap sx={{ fontSize: 13, fontWeight: 500, color: "inherit" }}>
          {forLabel(s)}
          {showCollege && !s.batch_id ? ` · ${s.college}` : ""}
        </Typography>
      </Box>
      <Box sx={{ gridArea: "go", display: "none", color: "awayText", "@container (min-width: 880px)": { display: "flex" } }}>
        <Icon as={ChevronRight} size={18} />
      </Box>
    </ButtonBase>
  );
}

const blank = (date) => ({ type: "CLASS", date, start_time: "09:30", end_time: "12:30", title: "", topics: "", details: "" });

/** Post or edit a session. `editing` = an existing row (its target can't change). */
function SessionSheet({ open, onClose, editing, batches, colleges, role, defaultDate, onSaved, onDelete }) {
  const mode = useMode();
  const { busy, run } = useAction();
  const [form, setForm] = useState(blank(defaultDate));
  const [target, setTarget] = useState("batches");
  const [picked, setPicked] = useState([]);
  const [college, setCollege] = useState(colleges[0] || "");
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setForm({ ...editing, topics: editing.topics.join("\n"), details: editing.details || "" });
    } else {
      setForm(blank(defaultDate));
      setTarget("batches");
      setPicked(batches.length === 1 ? [batches[0].id] : []);
      setCollege(colleges[0] || "");
    }
  }, [open, editing, defaultDate, batches, colleges]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const pickType = (type) =>
    setForm((f) => (editing ? { ...f, type } : { ...f, type, start_time: SESSION_TYPES[type].start, end_time: SESSION_TYPES[type].end }));
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const save = async () => {
    if (form.title.trim().length < 2) return setError("Give it a short title, like “SQL joins”.");
    if (!form.date) return setError("Pick the date.");
    if (!form.start_time || !form.end_time || form.start_time >= form.end_time) return setError("The end time must be after the start time.");
    if (!editing && target === "batches" && !picked.length) return setError("Pick at least one batch.");
    setError(null);
    const body = {
      type: form.type,
      date: form.date,
      start_time: form.start_time,
      end_time: form.end_time,
      title: form.title.trim(),
      topics: form.topics.split("\n").map((t) => t.trim()).filter(Boolean),
      details: form.details.trim() || null,
    };
    const res = editing
      ? await run(() => api(`/api/sessions/${editing.id}`, { method: "PATCH", body, quiet: true }), "Session saved")
      : await run(
          () =>
            api("/api/sessions", {
              method: "POST",
              quiet: true,
              body: target === "all" ? { ...body, all_batches: true, college } : { ...body, batch_ids: picked },
            }),
          (rows) => (rows.length > 1 ? `Posted to ${plural(rows.length, "batch", "batches")}` : "Session posted"),
        );
    if (res.ok) onSaved();
    else setError(res.error.message);
  };

  const label = (text) => (
    <Typography component="p" sx={{ fontSize: 13, fontWeight: 600, color: "muted3", mb: 2 }}>
      {text}
    </Typography>
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      desk="side"
      full={mode === "phone"}
      width={520}
      title={editing ? "Edit session" : "Post a session"}
      sub={editing ? `${forLabel(editing)}${editing.created_by_name ? ` · posted by ${editing.created_by_name}` : ""}` : null}
      actions={
        <>
          {editing ? (
            <Button variant="outlined" onClick={onDelete} disabled={busy}>
              Delete
            </Button>
          ) : (
            <Button variant="outlined" onClick={onClose}>
              Cancel
            </Button>
          )}
          <Button onClick={save} disabled={busy}>
            {busy ? "Saving…" : editing ? "Save" : "Post"}
          </Button>
        </>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {!editing && (
          <Box>
            {label("Post to")}
            {role === "admin" && (
              <SegTabs
                fill
                label="Post to"
                value={target}
                onChange={setTarget}
                options={[
                  { value: "batches", label: "Pick batches" },
                  { value: "all", label: "All batches" },
                ]}
                sx={{ mb: 3 }}
              />
            )}
            {target === "batches" ? (
              <Box role="group" aria-label="Batches" sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
                {batches.map((b) => {
                  const on = picked.includes(b.id);
                  return (
                    <Pill key={b.id} dark={on} aria-pressed={on} onClick={() => toggle(b.id)} height={40}>
                      {b.name}
                    </Pill>
                  );
                })}
                {!batches.length && <Typography sx={{ fontSize: 13, color: "muted2" }}>No active batches.</Typography>}
              </Box>
            ) : colleges.length > 1 ? (
              <DropdownPill label="College" value={college} onChange={setCollege} options={colleges.map((c) => ({ value: c, label: c }))} stretch height={40} />
            ) : (
              <Typography sx={{ fontSize: 13, color: "muted2" }}>Every batch of {college || "the college"}, including batches added later.</Typography>
            )}
          </Box>
        )}

        <Box>
          {label("Kind")}
          <Box role="radiogroup" aria-label="Kind" sx={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 1.5, "@media (min-width:600px)": { gridTemplateColumns: "repeat(4, minmax(0,1fr))" } }}>
            {Object.entries(SESSION_TYPES).map(([k, t]) => {
              const on = form.type === k;
              return (
                <Pill key={k} role="radio" aria-checked={on} dark={on} icon={t.icon} onClick={() => pickType(k)} height={40} sx={{ justifyContent: "center", px: 2 }}>
                  {t.label}
                </Pill>
              );
            })}
          </Box>
        </Box>

        <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
          <TextField label="Date" type="date" value={form.date} onChange={set("date")} sx={{ gridColumn: "1 / -1" }} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField label="Starts" type="time" value={form.start_time} onChange={set("start_time")} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField label="Ends" type="time" value={form.end_time} onChange={set("end_time")} slotProps={{ inputLabel: { shrink: true } }} />
        </Box>

        <TextField label="Title" value={form.title} onChange={set("title")} placeholder="e.g. SQL joins" slotProps={{ htmlInput: { maxLength: 160 } }} />
        <TextField label="Topics" value={form.topics} onChange={set("topics")} placeholder={"One per line\nInner join\nLeft join"} multiline minRows={3} />
        <TextField label="Details or announcement" value={form.details} onChange={set("details")} placeholder="Room, what to bring, homework" multiline minRows={2} slotProps={{ htmlInput: { maxLength: 4000 } }} />

        {error && (
          <Typography role="alert" sx={{ color: "warnText", fontSize: 13 }}>
            {error}
          </Typography>
        )}
      </Box>
    </Sheet>
  );
}

/** Read-only view for a trainer looking at an all-batch post. */
function ViewSheet({ s, onClose }) {
  return (
    <Sheet
      open={Boolean(s)}
      onClose={onClose}
      title={s?.title || ""}
      sub={s ? `${nice(s.date)} · ${timeSpan(s)} · ${forLabel(s)}` : null}
      width={480}
      actions={
        <Button variant="outlined" onClick={onClose}>
          Close
        </Button>
      }
    >
      {s && (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <TypeTag type={s.type} sx={{ alignSelf: "flex-start" }} />
          {s.topics.length > 0 && (
            <Box component="ul" sx={{ m: 0, pl: 5, fontSize: 14 }}>
              {s.topics.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </Box>
          )}
          {s.details && <Typography sx={{ fontSize: 14, color: "muted2", whiteSpace: "pre-line" }}>{s.details}</Typography>}
          <Typography sx={{ fontSize: 12, color: "muted" }}>Posted for every batch{s.created_by_name ? ` by ${s.created_by_name}` : ""}. Only the admin can change it.</Typography>
        </Box>
      )}
    </Sheet>
  );
}

export function SessionsScreen({ role = "admin" }) {
  const mode = useMode();
  const phone = mode === "phone";
  const [params, setParams] = useSearchParams();
  const week = params.get("week") || mondayOf(todayIso());
  const batchFilter = params.get("batch") || "";
  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const batchesState = useApi("/api/batches", { status: "ACTIVE" });
  const batches = useMemo(() => batchesState.data || [], [batchesState.data]);
  const colleges = useMemo(() => [...new Set(batches.map((b) => b.college).filter(Boolean))], [batches]);
  const list = useApi("/api/sessions", { start: week, end: addDays(week, 6), batch_id: batchFilter || undefined });

  const [sheet, setSheet] = useState(null); // null | "new" | session
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const { busy, run } = useAction();

  const days = useMemo(() => {
    const by = {};
    (list.data || []).forEach((s) => (by[s.date] = [...(by[s.date] || []), s]));
    return Object.keys(by)
      .sort()
      .map((d) => ({ date: d, rows: by[d] }));
  }, [list.data]);

  const open = (s) => (s.can_edit ? setSheet(s) : setViewing(s));
  const saved = () => {
    setSheet(null);
    list.reload();
  };
  const remove = async () => {
    const res = await run(() => api(`/api/sessions/${deleting.id}`, { method: "DELETE" }), "Session deleted");
    if (res.ok) {
      setDeleting(null);
      setSheet(null);
      list.reload();
    }
  };

  const today = todayIso();
  const defaultDate = week <= today && today <= addDays(week, 6) ? today : week;
  const weeks = Array.from({ length: 14 }, (_, i) => addDays(mondayOf(today), 7 * (i - 4))).map((m) => ({ value: m, label: weekLabel(m) }));
  if (!weeks.some((w) => w.value === week)) weeks.push({ value: week, label: weekLabel(week) });
  const thisMon = mondayOf(today);

  const weekNav = (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
      <CircleButton icon={ChevronLeft} label="Previous week" size={36} onClick={() => setParam("week", addDays(week, -7) === thisMon ? "" : addDays(week, -7))} />
      <DropdownPill label="Week" value={week} onChange={(w) => setParam("week", w === thisMon ? "" : w)} options={weeks} sx={{ minWidth: 0, flex: { xs: 1, sm: "none" } }} />
      <CircleButton icon={ChevronRight} label="Next week" size={36} onClick={() => setParam("week", addDays(week, 7) === thisMon ? "" : addDays(week, 7))} />
    </Box>
  );
  const batchPill = (
    <DropdownPill
      stretch={phone}
      label="Batch"
      value={batchFilter}
      onChange={(v) => setParam("batch", v)}
      options={[{ value: "", label: role === "trainer" ? "My batches" : "All batches" }, ...batches.map((b) => ({ value: String(b.id), label: b.name }))]}
    />
  );
  const postButton = (
    <Pill dark icon={Plus} onClick={() => setSheet("new")} height={40} aria-label="Post a session">
      {phone ? "Post" : "Post session"}
    </Pill>
  );

  return (
    <>
      <PageHeader title="Sessions" pills={phone ? null : <>{weekNav}{batchPill}</>} action={postButton} />
      {phone && (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mb: 5 }}>
          {weekNav}
          <Box sx={{ display: "flex" }}>{batchPill}</Box>
        </Box>
      )}

      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <TableSkeleton rows={4} />
      ) : !days.length ? (
        <EmptyState title={`Nothing posted for ${/ week$/.test(weekLabel(week)) ? weekLabel(week).toLowerCase() : weekLabel(week)}`} action={{ label: "Post a session", onClick: () => setSheet("new") }}>
          Learners see the next session on their Overview as soon as you post it.
        </EmptyState>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: { xs: 5, md: 6 }, maxWidth: 1200 }}>
          {days.map(({ date, rows }) => (
            <Box component="section" key={date} aria-label={nice(date, { weekday: "long", day: "numeric", month: "long" })}>
              <Typography component="h2" sx={{ fontSize: { xs: 15, md: 16 }, fontWeight: 700, mb: 2, display: "flex", gap: 2, alignItems: "baseline" }}>
                {nice(date, { weekday: "long", day: "numeric", month: "short" })}
                {date === today && (
                  <Box component="span" sx={{ fontSize: 12, fontWeight: 600, color: "here" }}>
                    Today
                  </Box>
                )}
              </Typography>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {rows.map((s) => (
                  <SessionRow key={s.id} s={s} onOpen={open} showCollege={colleges.length > 1} />
                ))}
              </Box>
            </Box>
          ))}
        </Box>
      )}

      <SessionSheet
        open={Boolean(sheet)}
        onClose={() => setSheet(null)}
        editing={sheet && sheet !== "new" ? sheet : null}
        batches={batches}
        colleges={colleges}
        role={role}
        defaultDate={defaultDate}
        onSaved={saved}
        onDelete={() => setDeleting(sheet)}
      />
      <ViewSheet s={viewing} onClose={() => setViewing(null)} />
      <ConfirmSheet
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete “${deleting?.title}”`}
        body={deleting && `${nice(deleting.date)} · ${timeSpan(deleting)} · ${forLabel(deleting)}. Learners stop seeing it.`}
        confirmLabel="Delete"
        busy={busy}
        onConfirm={remove}
      />
    </>
  );
}

export default function AdminSessions() {
  return <SessionsScreen role="admin" />;
}
