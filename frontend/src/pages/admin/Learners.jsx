// Admin · Learners (V5ALearners). Batch tabs with counts ("All" first), the learner table with checkboxes
// and the bulk bar (Transfer to batch / Reset password / Deactivate), Import CSV with its result card (added, rejected rows + reasons,
// download rejected rows), and the transfer card (history stays with the old batch). A row opens the
// learner's sheet (details, move batch, reset password, deactivate). "This month" is each learner's %
// from /api/reports/monthly (attendance_calc).
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Download, Plus, Upload } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import Sheet from "../../ui/Sheet";
import { SegTabs } from "../../ui/Controls";
import { DropdownPill, Initials, Pill, StatusText } from "../../ui/bits";
import { EmptyLine, EmptyState, ErrorState } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction, useToast } from "../../lib/toast";
import { addDays, nice, todayIso } from "../../lib/dates";
import { pct } from "../../lib/labels";
import ConfirmSheet from "./_parts/ConfirmSheet";
import TempPassword from "./_parts/TempPassword";
import { cleanMobile, fieldSetter, personErrors, plural } from "./_parts/bits";

const visuallyHidden = { position: "absolute", width: "1px", height: "1px", m: "-1px", p: 0, border: 0, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" };

function BatchField({ batches, value, onChange, label, none, exclude }) {
  return (
    <TextField select label={label} value={value} onChange={(e) => onChange(e.target.value)} slotProps={{ select: { displayEmpty: true } }} fullWidth>
      <MenuItem value="">{none}</MenuItem>
      {batches
        .filter((b) => b.status === "ACTIVE" && b.id !== exclude)
        .map((b) => (
          <MenuItem key={b.id} value={String(b.id)}>
            {b.name}
          </MenuItem>
        ))}
    </TextField>
  );
}

function AddLearnerSheet({ open, onClose, onCreated, batches }) {
  const [v, setV] = useState({ name: "", email: "", mobile: "", batch: "", start: todayIso() });
  const [errors, setErrors] = useState({});
  const { busy, run } = useAction();
  useEffect(() => {
    if (open) {
      setV({ name: "", email: "", mobile: "", batch: "", start: todayIso() });
      setErrors({});
    }
  }, [open]);
  const set = fieldSetter(v, setV, setErrors);
  const submit = async () => {
    const fe = personErrors(v, "learner", "name@college.edu");
    setErrors(fe);
    if (Object.keys(fe).length) return;
    const res = await run(
      () => api("/api/learners", { method: "POST", body: { full_name: v.name.trim(), email: v.email.trim(), mobile: cleanMobile(v.mobile) || null, batch_id: v.batch ? Number(v.batch) : null, start_date: v.start || undefined } }),
      "Learner added",
    );
    if (res.ok) onCreated(res.data);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add learner"
      sub="They set their own password at first sign-in."
      desk="side"
      actions={
        <>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={submit}>
            {busy ? "Adding…" : "Add learner"}
          </Button>
        </>
      }
    >
      <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <TextField label="Full name" value={v.name} onChange={set("name")} error={Boolean(errors.name)} helperText={errors.name} autoComplete="off" fullWidth />
        <TextField label="Email" type="email" value={v.email} onChange={set("email")} error={Boolean(errors.email)} helperText={errors.email} autoComplete="off" fullWidth />
        <TextField label="Mobile (optional)" type="tel" inputMode="tel" value={v.mobile} onChange={set("mobile")} error={Boolean(errors.mobile)} helperText={errors.mobile} fullWidth />
        <BatchField batches={batches} value={v.batch} onChange={(batch) => setV({ ...v, batch })} label="Batch (optional)" none="Not in a batch yet" />
        {v.batch && <TextField label="In the batch from" type="date" value={v.start} onChange={set("start")} fullWidth />}
        <button type="submit" hidden />
      </Box>
    </Sheet>
  );
}

/** Import panel: what the file needs, a sample, and one button that picks the file and imports it. */
function ImportSheet({ open, onClose, onDone, batches }) {
  const [error, setError] = useState(null);
  const { busy, run } = useAction();
  useEffect(() => {
    if (open) setError(null);
  }, [open]);
  const sample = () => {
    const code = batches.find((b) => b.status === "ACTIVE")?.code || "";
    const blob = new Blob([`name,email,mobile,batch\nPriya Sharma,priya@college.edu,9848000001,${code}\n`], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "learners_sample.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const csv = await f.text();
    const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return setError("The file needs a header row and at least one learner.");
    setError(null);
    const form = new FormData();
    form.append("file", new Blob([csv], { type: "text/csv" }), f.name);
    const res = await run(() => api("/api/learners/import", { method: "POST", form, quiet: true }));
    if (res.ok) onDone({ ...res.data, fileName: f.name, lines: csv.split(/\r?\n/), rows: lines.length - 1 });
    else setError(res.error?.message || "That file couldn't be imported. Check the columns.");
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Import learners"
      sub="Columns: name, email, mobile, batch"
      desk="side"
      actions={
        <Button component="label" disabled={busy} startIcon={<Upload size={18} />}>
          {busy ? "Importing…" : "Import"}
          <input type="file" accept=".csv,text/csv" hidden onChange={pick} />
        </Button>
      }
    >
      <Box component="button" type="button" onClick={sample} sx={(t) => ({ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 1.5, minHeight: 44, fontSize: 14, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3, "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2 } })}>
        <Download size={16} aria-hidden /> Download sample CSV
      </Box>
      {error && (
        <Typography role="alert" sx={{ color: "warnText", fontSize: 13, mt: 2 }}>
          {error}
        </Typography>
      )}
    </Sheet>
  );
}

/** Blue card: what the last import did (V5ALearners right column). */
function ImportCard({ result, onPasswords }) {
  if (!result) return null;
  const added = result.created.length;
  const bad = result.rejected.length;
  const total = added + bad || 1;
  const download = () => {
    const header = result.lines[0];
    const body = result.rejected.map((r) => result.lines[r.row - 1]).filter((l) => l != null);
    const blob = new Blob([[header, ...body].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `rejected_${result.fileName.replace(/\.csv$/i, "")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <Box sx={(t) => ({ bgcolor: "blue", borderRadius: `${t.radii.card}px`, p: 5.5 })}>
      <Typography variant="caption" component="p" sx={{ color: "muted2", overflowWrap: "anywhere" }}>
        Import · {result.fileName}
      </Typography>
      <Typography sx={{ fontSize: { xs: 24, lg: 28 }, fontWeight: 800, letterSpacing: "-0.02em" }}>{added} added</Typography>
      <Typography sx={{ fontSize: 13, color: "muted2" }}>
        {plural(result.rows, "row")}
        {bad ? ` · ${bad} rejected, fix and re-upload` : " · all in"}
      </Typography>
      <Box aria-hidden sx={{ display: "flex", gap: 1, mt: 4, height: 8 }}>
        {added > 0 && <Box sx={{ flex: added / total, bgcolor: "chartLine", borderRadius: 999 }} />}
        {bad > 0 && <Box sx={{ flex: Math.max(bad / total, 0.04), bgcolor: "warnBorder", borderRadius: 999 }} />}
      </Box>
      {bad > 0 && (
        <Box sx={{ mt: 4 }}>
          {result.rejected.map((r) => (
            <Box key={r.row} sx={(t) => ({ display: "flex", gap: 3, py: 2.5, borderTop: `1px solid ${t.colors.blueLine}` })}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontSize: 13, fontWeight: 700 }}>Row {r.row}</Typography>
                <Typography sx={{ fontSize: 12, color: "muted2", overflowWrap: "anywhere" }}>{r.email || result.lines[r.row - 1] || ""}</Typography>
              </Box>
              <Typography sx={{ fontSize: 13, fontWeight: 600, color: "warnText", textAlign: "right", maxWidth: "55%" }}>{r.reasons.join(". ")}</Typography>
            </Box>
          ))}
        </Box>
      )}
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 5 }}>
        {bad > 0 && <Button onClick={download}>Download rejected rows</Button>}
        {added > 0 && (
          <Button variant={bad ? "outlined" : "contained"} onClick={onPasswords} sx={bad ? { bgcolor: "transparent", borderColor: "ink" } : undefined}>
            Temporary passwords
          </Button>
        )}
      </Box>
    </Box>
  );
}

/** Butter card: the last transfer (history stays with the old batch). */
function TransferCard({ t }) {
  return (
    <Box sx={(th) => ({ bgcolor: "butter", borderRadius: `${th.radii.card}px`, p: 5.5 })}>
      <Typography variant="caption" component="p" sx={{ color: "muted2" }}>
        Transfer · {t.who}
      </Typography>
      <Typography sx={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em", mt: 0.5, overflowWrap: "anywhere" }}>
        {t.from || "No batch"} → {t.to}
      </Typography>
      <Typography sx={{ fontSize: 13, color: "muted2", mt: 0.5 }}>
        From {nice(t.date)}. Past days stay with the old batch.
      </Typography>
    </Box>
  );
}

/** First day a move can start: today, but never on or before the day someone joined (a learner added
 * today can only move from tomorrow, and the server refuses a same-day move). */
const firstMoveDay = (learners) =>
  (learners || []).reduce((d, l) => {
    const next = l.batch_id && l.joining_date ? addDays(l.joining_date, 1) : d;
    return next > d ? next : d;
  }, todayIso());

function TransferSheet({ learners, batches, onClose, onDone }) {
  const [to, setTo] = useState("");
  const [from, setFrom] = useState(() => firstMoveDay(learners));
  const { busy, run } = useAction();
  useEffect(() => {
    setTo("");
    setFrom(firstMoveDay(learners));
  }, [learners]);
  const exclude = learners?.length === 1 ? learners[0].batch_id : undefined;
  const submit = async () => {
    const res = await run(async () => {
      for (const l of learners) {
        if (l.batch_id === Number(to)) continue;
        if (l.batch_id) await api(`/api/learners/${l.learner_id}/transfer`, { method: "POST", body: { to_batch_id: Number(to), effective_date: from } });
        else await api(`/api/learners/${l.learner_id}/assign`, { method: "POST", body: { batch_id: Number(to), start_date: from } });
      }
    }, learners.length === 1 ? "Moved to the new batch" : `${plural(learners.length, "learner")} moved`);
    if (res.ok) {
      const froms = [...new Set(learners.map((l) => l.batch_name || ""))];
      onDone({ who: learners.length === 1 ? learners[0].full_name : plural(learners.length, "learner"), from: froms.length === 1 ? froms[0] : "Several batches", to: batches.find((b) => b.id === Number(to))?.name, date: from });
    }
  };
  return (
    <Sheet
      open={Boolean(learners?.length)}
      onClose={onClose}
      title={learners?.length === 1 ? `Move ${learners[0].full_name}` : `Move ${plural(learners?.length || 0, "learner")}`}
      sub="Past days stay with the old batch."
      width={460}
      actions={
        <>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || !to} onClick={submit}>
            {busy ? "Moving…" : "Move"}
          </Button>
        </>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <BatchField batches={batches} value={to} onChange={setTo} label="To batch" none="Choose a batch" exclude={exclude} />
        <TextField label="First day in the new batch" type="date" value={from} onChange={(e) => setFrom(e.target.value)} fullWidth />
      </Box>
    </Sheet>
  );
}

function LearnerSheet({ learner, onClose, onChanged, onPassword, onMove }) {
  const [v, setV] = useState({ name: learner?.full_name || "", email: learner?.email || "", mobile: learner?.mobile || "", joined: learner?.joining_date || "" });
  const [errors, setErrors] = useState({});
  const [deactivating, setDeactivating] = useState(false);
  const { busy, run } = useAction();
  const toast = useToast();
  useEffect(() => {
    if (learner) setV({ name: learner.full_name, email: learner.email, mobile: learner.mobile || "", joined: learner.joining_date || "" });
    setErrors({});
  }, [learner]);
  if (!learner) return null;
  const joinedChanged = Boolean(v.joined) && v.joined !== (learner.joining_date || "");
  const dirty = v.name.trim() !== learner.full_name || v.email.trim() !== learner.email || cleanMobile(v.mobile) !== (learner.mobile || "") || joinedChanged;
  const save = async () => {
    const fe = personErrors(v, "learner", "name@college.edu");
    if (!v.joined) fe.joined = "Pick the day they joined.";
    setErrors(fe);
    if (Object.keys(fe).length) return;
    // An emptied mobile goes as null, which removes the number. The joining date goes only when it changed.
    const body = { full_name: v.name.trim(), email: v.email.trim(), mobile: cleanMobile(v.mobile) || null, ...(joinedChanged ? { joining_date: v.joined } : {}) };
    const res = await run(() => api(`/api/learners/${learner.learner_id}`, { method: "PATCH", body }), joinedChanged ? null : "Details saved");
    if (!res.ok) return;
    if (joinedChanged) {
      // A server without joining_date support drops the field; say so instead of looking saved.
      if (res.data?.joining_date && res.data.joining_date !== v.joined) return setErrors({ joined: "The joining date wasn't saved. The other details were." });
      toast("Details saved");
    }
    onChanged();
  };
  const reset = async () => {
    const res = await run(() => api(`/api/users/${learner.user_id}/reset-password`, { method: "POST" }));
    if (res.ok) onPassword([res.data]);
  };
  const toggle = async () => {
    const path = learner.is_active ? "deactivate" : "activate";
    const res = await run(() => api(`/api/learners/${learner.learner_id}/${path}`, { method: "POST" }), learner.is_active ? "Learner deactivated" : "Learner reactivated");
    if (res.ok) {
      setDeactivating(false);
      onChanged();
    }
  };
  const set = fieldSetter(v, setV, setErrors);
  return (
    <>
      <Sheet
        open={!deactivating}
        onClose={onClose}
        title={learner.full_name}
        sub={`${learner.learner_code} · ${learner.batch_name || "not in a batch"}${learner.is_active ? "" : " · inactive"}`}
        desk="side"
        actions={
          <>
            <Button variant="outlined" onClick={onClose}>
              Close
            </Button>
            <Button disabled={busy || !dirty} onClick={save}>
              {busy ? "Saving…" : "Save details"}
            </Button>
          </>
        }
      >
        <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <TextField label="Full name" value={v.name} onChange={set("name")} error={Boolean(errors.name)} helperText={errors.name} fullWidth />
          <TextField label="Email" type="email" value={v.email} onChange={set("email")} error={Boolean(errors.email)} helperText={errors.email} fullWidth />
          <TextField label="Mobile" type="tel" inputMode="tel" value={v.mobile} onChange={set("mobile")} error={Boolean(errors.mobile)} helperText={errors.mobile || "Leave empty to remove the number."} fullWidth />
          <TextField label="Joined on" type="date" value={v.joined} onChange={set("joined")} error={Boolean(errors.joined)} helperText={errors.joined || "The first day that counts for them."} slotProps={{ htmlInput: { max: todayIso() } }} fullWidth />
        </Box>
        <Box sx={(t) => ({ mt: 6, pt: 5, borderTop: `1px solid ${t.colors.line}`, display: "flex", gap: 2, flexWrap: "wrap" })}>
          {learner.is_active ? (
            <>
              <Pill component={RouterLink} to={`/admin/leaves?learner=${learner.learner_id}`}>
                Leave history
              </Pill>
              <Pill onClick={() => onMove([learner])}>{learner.batch_id ? "Transfer to batch" : "Add to a batch"}</Pill>
              <Pill disabled={busy} onClick={reset}>
                Reset password
              </Pill>
              <Pill onClick={() => setDeactivating(true)} sx={{ color: "warnText" }}>
                Deactivate
              </Pill>
            </>
          ) : (
            <>
              <Pill component={RouterLink} to={`/admin/leaves?learner=${learner.learner_id}`}>
                Leave history
              </Pill>
              <Pill dark disabled={busy} onClick={toggle}>
                Reactivate learner
              </Pill>
            </>
          )}
        </Box>
      </Sheet>
      <ConfirmSheet
        open={deactivating}
        onClose={() => setDeactivating(false)}
        title={`Deactivate ${learner.full_name}`}
        body="They can't sign in. Past attendance stays."
        confirmLabel="Deactivate"
        busy={busy}
        onConfirm={toggle}
      />
    </>
  );
}

export default function AdminLearners() {
  const mode = useMode();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "ACTIVE";
  const batch = params.get("batch") || "";
  const college = params.get("college") || "";
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState(new Set());
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(null);
  const [moving, setMoving] = useState(null);
  const [moved, setMoved] = useState(null);
  const [passwords, setPasswords] = useState(null);
  const [bulkOff, setBulkOff] = useState(false);
  const { busy, run } = useAction();
  // ?learner=ID (from a batch's learner list) opens that learner's sheet.
  const deepLink = params.get("learner");
  useEffect(() => {
    if (!deepLink) return;
    api(`/api/learners/${deepLink}`, { quiet: true })
      .then(setOpen)
      .catch(() => toast("That learner could not be found"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLink]);
  const closeSheet = () => {
    setOpen(null);
    if (deepLink) setParam("learner", "");
  };

  // Every learner for the status and search; the batch tabs split them on the page, so each tab shows its count.
  const list = useApi("/api/learners", { active: status === "ALL" ? undefined : status === "ACTIVE", q: q.trim() || undefined, college: college || undefined });
  const batches = useApi("/api/batches");
  // The College pill only shows when batches span more than one college.
  const colleges = useMemo(() => [...new Set((batches.data || []).map((b) => b.college).filter(Boolean))].sort(), [batches.data]);
  const inCollege = useCallback((b) => !college || (b.college || "").toLowerCase() === college.toLowerCase(), [college]);
  const active = useMemo(() => (batches.data || []).filter((b) => b.status === "ACTIVE" && inCollege(b) && (!batch || String(b.id) === batch)), [batches.data, batch, inCollege]);
  const [month, setMonth] = useState({});
  useEffect(() => {
    let live = true;
    Promise.all(active.map((b) => api("/api/reports/monthly", { params: { batch_id: b.id } }).catch(() => null))).then((reps) => {
      if (!live) return;
      const m = {};
      reps.filter(Boolean).forEach((r) => r.learners.forEach((l) => (m[`${r.batch.id}:${l.learner_id}`] = l.summary.percentage)));
      setMonth(m);
    });
    return () => {
      live = false;
    };
  }, [active]);

  const everyone = useMemo(() => list.data || [], [list.data]);
  const rows = useMemo(() => (!batch ? everyone : batch === "none" ? everyone.filter((l) => !l.batch_id) : everyone.filter((l) => String(l.batch_id) === batch)), [everyone, batch]);
  const tabs = useMemo(() => {
    const n = {};
    everyone.forEach((l) => (n[l.batch_id || "none"] = (n[l.batch_id || "none"] || 0) + 1));
    const named = (batches.data || []).filter((b) => b.status !== "INACTIVE" && inCollege(b) && (n[b.id] || String(b.id) === batch));
    return [
      { value: "", label: `All · ${everyone.length}` },
      ...named.map((b) => ({ value: String(b.id), label: `${b.name} · ${n[b.id] || 0}` })),
      ...(n.none || batch === "none" ? [{ value: "none", label: `No batch · ${n.none || 0}` }] : []),
    ];
  }, [everyone, batches.data, batch, inCollege]);
  const chosen = rows.filter((r) => picked.has(r.learner_id));
  const selectable = status !== "INACTIVE";
  const setParam = (k, v, fallback) => {
    const next = new URLSearchParams(params);
    if (!v || v === fallback) next.delete(k);
    else next.set(k, v);
    setParams(next, { replace: true });
    setPicked(new Set());
  };
  const toggle = (id) =>
    setPicked((p) => {
      const n = new Set(p);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const allOn = rows.length > 0 && rows.every((r) => picked.has(r.learner_id));
  const refresh = () => {
    list.reload();
    batches.reload();
  };

  const bulkReset = async () => {
    const res = await run(async () => {
      const out = [];
      for (const l of chosen) out.push(await api(`/api/users/${l.user_id}/reset-password`, { method: "POST" }));
      return out;
    });
    if (res.ok) setPasswords(res.data);
  };
  const bulkDeactivate = async () => {
    const n = chosen.length;
    const res = await run(() => api("/api/learners/bulk-deactivate", { method: "POST", body: { learner_ids: chosen.map((l) => l.learner_id) } }), `${plural(n, "learner")} deactivated`);
    if (res.ok) {
      setBulkOff(false);
      setPicked(new Set());
      list.reload();
    }
  };


  const table = (
    <Box component="section" aria-labelledby="lr-h" sx={{ minWidth: 0 }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 2, flexWrap: "wrap", mb: 4 }}>
        {colleges.length > 1 && (
          <DropdownPill
            label="College"
            value={college}
            onChange={(v) => {
              const next = new URLSearchParams(params);
              if (v) next.set("college", v);
              else next.delete("college");
              next.delete("batch"); // a batch tab from another college would show nothing
              setParams(next, { replace: true });
              setPicked(new Set());
            }}
            options={[{ value: "", label: "All colleges" }, ...colleges.map((c) => ({ value: c, label: c }))]}
            sx={{ maxWidth: 260 }}
          />
        )}
        <DropdownPill
          label="Status"
          value={status}
          onChange={(v) => setParam("status", v, "ACTIVE")}
          options={[
            { value: "ACTIVE", label: "Active" },
            { value: "INACTIVE", label: "Inactive" },
            { value: "ALL", label: "All" },
          ]}
        />
        <Pill icon={Upload} onClick={() => setImporting(true)}>
          Import CSV
        </Pill>
        <Pill dark icon={Plus} onClick={() => setAdding(true)}>
          Add learner
        </Pill>
      </Box>
      <Box component="h2" id="lr-h" sx={visuallyHidden}>
        Learners by batch
      </Box>
      <SegTabs
        label="Batch"
        chips
        value={batch}
        onChange={(v) => setParam("batch", v)}
        options={tabs}
        sx={{ mb: 5, flexWrap: "nowrap", overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" }, "& > *": { flex: "none" } }}
      />

      {chosen.length > 0 && (
        <Box role="region" aria-label="Bulk actions" sx={(t) => ({ bgcolor: "stone", borderRadius: `${t.radii.banner}px`, px: 4, py: 2.5, mb: 3, display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" })}>
          <Typography sx={{ fontSize: 13, fontWeight: 700, flex: "1 1 auto" }}>{chosen.length} selected</Typography>
          <Pill height={32} disabled={busy} onClick={() => setMoving(chosen)} sx={{ fontSize: 12 }}>
            Transfer to batch
          </Pill>
          <Pill height={32} disabled={busy} onClick={bulkReset} sx={{ fontSize: 12 }}>
            Reset password
          </Pill>
          <Pill dark height={32} disabled={busy} onClick={() => setBulkOff(true)} sx={{ fontSize: 12 }}>
            Deactivate
          </Pill>
          <Pill height={32} onClick={() => setPicked(new Set())} sx={{ fontSize: 12, bgcolor: "transparent", border: 0 }}>
            Clear
          </Pill>
        </Box>
      )}

      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : (
        <DataTable
          label="Learners"
          loading={list.loading && !list.data}
          rows={rows}
          rowKey={(l) => l.learner_id}
          onRowClick={(l) => setOpen(l)}
          leadLabel={
            selectable && rows.length ? (
              <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1, ml: -2.5 }}>
                <Checkbox size="small" checked={allOn} indeterminate={!allOn && chosen.length > 0} onChange={() => setPicked(allOn ? new Set() : new Set(rows.map((r) => r.learner_id)))} inputProps={{ "aria-label": "Select all" }} />
                Learner
              </Box>
            ) : (
              "Learner"
            )
          }
          leadWidth="2fr"
          lead={(l) => ({
            node: (
              <>
                {selectable && (
                  <Box onClick={(e) => e.stopPropagation()} sx={{ ml: -2.5, mr: -1.5 }}>
                    <Checkbox size="small" checked={picked.has(l.learner_id)} onChange={() => toggle(l.learner_id)} inputProps={{ "aria-label": `Select ${l.full_name}` }} />
                  </Box>
                )}
                <Initials name={l.full_name} size={34} />
              </>
            ),
            title: l.full_name,
            muted: !l.is_active,
            sub: mode === "phone" ? `${l.batch_name || "Not in a batch"}` : l.email,
          })}
          trail="month"
          columns={[
            !batch && { key: "batch", label: "Batch", width: "1.1fr", render: (l) => l.batch_name || <StatusText tone="away" sx={{ fontWeight: 500 }}>Not in a batch</StatusText> },
            { key: "status", label: "Status", width: "0.7fr", hide: "hybrid", render: (l) => <StatusText tone={l.is_active ? "here" : "away"}>{l.is_active ? "Active" : "Inactive"}</StatusText> },
            { key: "month", label: "This month", width: "0.7fr", render: (l) => <Box component="span" sx={{ fontWeight: 700 }}>{pct(l.batch_id ? month[`${l.batch_id}:${l.learner_id}`] ?? null : null)}</Box> },
          ].filter(Boolean)}
          empty={
            q.trim() || batch ? (
              <EmptyState title="No learners match" action={{ label: "Show everyone", onClick: () => { setQ(""); setParam("batch", ""); } }}>
                Check the spelling or pick All.
              </EmptyState>
            ) : status === "INACTIVE" ? (
              <EmptyLine>Deactivated learners show here.</EmptyLine>
            ) : (
              <EmptyState title="No learners yet" action={{ label: "Add learner", onClick: () => setAdding(true) }}>
                Add them one by one or import a CSV.
              </EmptyState>
            )
          }
        />
      )}
    </Box>
  );

  const side = (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
      <ImportCard result={imported} onPasswords={() => setPasswords(imported.created.map((c) => ({ full_name: c.full_name, email: c.email, temp_password: c.temp_password })))} />
      {moved && <TransferCard t={moved} />}
    </Box>
  );

  return (
    <>
      <PageHeader title="Learners" search={{ value: q, onChange: setQ, placeholder: "Name, code or email", label: "Search learners" }} />
      {mode === "phone" ? (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
          {(imported || moved) && side}
          {table}
        </Box>
      ) : (
        <Box sx={{ display: "grid", gap: 7, alignItems: "start", gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 1000px)": { gridTemplateColumns: imported || moved ? "minmax(0, 1fr) minmax(340px, 0.55fr)" : "minmax(0, 1fr)" } }}>
          {table}
          {(imported || moved) && side}
        </Box>
      )}

      <AddLearnerSheet
        open={adding}
        onClose={() => setAdding(false)}
        batches={batches.data || []}
        onCreated={(d) => {
          setAdding(false);
          refresh();
          if (d?.temp_password) setPasswords([{ ...d.learner, temp_password: d.temp_password }]);
        }}
      />
      <ImportSheet
        open={importing}
        onClose={() => setImporting(false)}
        batches={batches.data || []}
        onDone={(r) => {
          setImporting(false);
          setImported(r);
          refresh();
          if (mode === "phone") toast(`${r.created.length} added${r.rejected.length ? `, ${r.rejected.length} rejected` : ""}`);
        }}
      />
      <LearnerSheet
        learner={open}
        onClose={closeSheet}
        onChanged={() => {
          closeSheet();
          refresh();
        }}
        onPassword={(p) => {
          closeSheet();
          setPasswords(p);
        }}
        onMove={(ls) => {
          closeSheet();
          setMoving(ls);
        }}
      />
      <TransferSheet
        learners={moving}
        batches={batches.data || []}
        onClose={() => setMoving(null)}
        onDone={(t) => {
          setMoving(null);
          setMoved(t);
          setPicked(new Set());
          refresh();
        }}
      />
      <ConfirmSheet
        open={bulkOff}
        onClose={() => setBulkOff(false)}
        title={`Deactivate ${plural(chosen.length, "learner")}`}
        body="They can't sign in. Past attendance stays."
        confirmLabel="Deactivate"
        busy={busy}
        onConfirm={bulkDeactivate}
      />
      <TempPassword people={passwords} title={passwords?.length === 1 ? "Password reset" : undefined} onClose={() => setPasswords(null)} />
    </>
  );
}
