// Admin · Learners (V5ALearners). The learner table with checkboxes and the bulk bar (Transfer to batch /
// Reset password / Deactivate), Import CSV with its result card (added, rejected rows + reasons,
// download rejected rows), and the transfer card (history stays with the old batch). A row opens the
// learner's sheet (details, move batch, reset password, deactivate). "This month" is each learner's %
// from /api/reports/monthly (attendance_calc).
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Plus, Upload } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import Sheet from "../../ui/Sheet";
import { DropdownPill, Initials, Pill, SectionHead, StatusText } from "../../ui/bits";
import { EmptyLine, EmptyState, ErrorState } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction, useToast } from "../../lib/toast";
import { nice, todayIso } from "../../lib/dates";
import { pct } from "../../lib/labels";
import ConfirmSheet from "./_parts/ConfirmSheet";
import TempPassword from "./_parts/TempPassword";
import { plural } from "./_parts/bits";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const submit = async () => {
    const fe = {};
    if (v.name.trim().length < 2) fe.name = "Enter the learner's full name.";
    if (!EMAIL.test(v.email.trim())) fe.email = "Enter an email address like name@college.edu.";
    setErrors(fe);
    if (Object.keys(fe).length) return;
    const res = await run(
      () => api("/api/learners", { method: "POST", body: { full_name: v.name.trim(), email: v.email.trim(), mobile: v.mobile.trim() || null, batch_id: v.batch ? Number(v.batch) : null, start_date: v.start || undefined } }),
      "Learner added",
    );
    if (res.ok) onCreated(res.data);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add learner"
      sub="They get a temporary password and choose their own at first sign-in."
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
        <TextField label="Mobile (optional)" type="tel" inputMode="tel" value={v.mobile} onChange={set("mobile")} fullWidth />
        <BatchField batches={batches} value={v.batch} onChange={(batch) => setV({ ...v, batch })} label="Batch (optional)" none="Not in a batch yet" />
        {v.batch && <TextField label="In the batch from" type="date" value={v.start} onChange={set("start")} fullWidth />}
        <button type="submit" hidden />
      </Box>
    </Sheet>
  );
}

function ImportSheet({ open, onClose, onDone, batches }) {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [batch, setBatch] = useState("");
  const [error, setError] = useState(null);
  const { busy, run } = useAction();
  useEffect(() => {
    if (open) {
      setCsv("");
      setFileName("");
      setBatch("");
      setError(null);
    }
  }, [open]);
  const pick = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFileName(f.name);
    setCsv(await f.text());
  };
  const submit = async () => {
    const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return setError("Add a header row (name, email, mobile) and at least one learner under it.");
    setError(null);
    const form = new FormData();
    form.append("file", new Blob([csv], { type: "text/csv" }), fileName || "learners.csv");
    if (batch) form.append("batch_id", batch);
    const res = await run(() => api("/api/learners/import", { method: "POST", form, quiet: true }));
    if (res.ok) onDone({ ...res.data, fileName: fileName || "pasted rows", lines: csv.split(/\r?\n/), rows: lines.length - 1 });
    else setError(res.error?.message || "The file couldn't be imported. Check the columns and try again.");
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Import learners"
      sub="A CSV with the columns name, email, mobile and, if you like, batch."
      desk="side"
      actions={
        <>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || !csv.trim()} onClick={submit}>
            {busy ? "Importing…" : "Import"}
          </Button>
        </>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <Box>
          <Pill component="label" icon={Upload} height={44}>
            {fileName ? "Choose another file" : "Choose a CSV file"}
            <input type="file" accept=".csv,text/csv" hidden onChange={pick} />
          </Pill>
          {fileName && <Typography sx={{ mt: 2, fontSize: 13, color: "muted2", overflowWrap: "anywhere" }}>{fileName}</Typography>}
        </Box>
        <TextField label="Or paste the rows" value={csv} onChange={(e) => setCsv(e.target.value)} multiline minRows={6} placeholder={"name, email, mobile\nPriya Sharma, priya@college.edu, 9848000001"} fullWidth />
        <BatchField batches={batches} value={batch} onChange={setBatch} label="Batch for rows without one" none="Leave them out of a batch" />
        {error && (
          <Typography role="alert" sx={{ color: "warnText", fontSize: 13 }}>
            {error}
          </Typography>
        )}
      </Box>
    </Sheet>
  );
}

/** Blue card: what the last import did (V5ALearners right column). */
function ImportCard({ result, onPasswords, onImport }) {
  if (!result) {
    return (
      <Box sx={(t) => ({ bgcolor: "blue", borderRadius: `${t.radii.card}px`, p: 5.5 })}>
        <Typography variant="caption" component="p" sx={{ color: "muted2" }}>
          Import
        </Typography>
        <Typography sx={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", mt: 0.5 }}>Add a whole batch at once</Typography>
        <Typography sx={{ fontSize: 13, color: "muted2", mt: 1, textWrap: "pretty" }}>
          A CSV with name, email, mobile and batch. Good rows are added; rows with a problem come back with the reason, so you can fix them and upload again.
        </Typography>
        <Button onClick={onImport} fullWidth sx={{ mt: 5 }}>
          Import CSV
        </Button>
      </Box>
    );
  }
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
        From {nice(t.date)}. {t.from ? `The ${t.from} history stays as it is.` : "Earlier days don't count for them."}
      </Typography>
    </Box>
  );
}

function TransferSheet({ learners, batches, onClose, onDone }) {
  const [to, setTo] = useState("");
  const [from, setFrom] = useState(todayIso());
  const { busy, run } = useAction();
  useEffect(() => {
    setTo("");
    setFrom(todayIso());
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
      sub="Their attendance so far stays with the old batch."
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
  const [v, setV] = useState({ name: learner?.full_name || "", email: learner?.email || "", mobile: learner?.mobile || "" });
  const [deactivating, setDeactivating] = useState(false);
  const { busy, run } = useAction();
  useEffect(() => {
    if (learner) setV({ name: learner.full_name, email: learner.email, mobile: learner.mobile || "" });
  }, [learner]);
  if (!learner) return null;
  const dirty = v.name.trim() !== learner.full_name || v.email.trim() !== learner.email || v.mobile.trim() !== (learner.mobile || "");
  const save = async () => {
    const res = await run(() => api(`/api/learners/${learner.learner_id}`, { method: "PATCH", body: { full_name: v.name.trim(), email: v.email.trim(), mobile: v.mobile.trim() || null } }), "Details saved");
    if (res.ok) onChanged();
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
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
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
          <TextField label="Full name" value={v.name} onChange={set("name")} fullWidth />
          <TextField label="Email" type="email" value={v.email} onChange={set("email")} fullWidth />
          <TextField label="Mobile" type="tel" inputMode="tel" value={v.mobile} onChange={set("mobile")} fullWidth />
        </Box>
        <Box sx={(t) => ({ mt: 6, pt: 5, borderTop: `1px solid ${t.colors.line}`, display: "flex", gap: 2, flexWrap: "wrap" })}>
          {learner.is_active ? (
            <>
              <Pill onClick={() => onMove([learner])}>{learner.batch_id ? "Transfer to batch" : "Add to a batch"}</Pill>
              <Pill disabled={busy} onClick={reset}>
                Reset password
              </Pill>
              <Pill onClick={() => setDeactivating(true)} sx={{ color: "warnText" }}>
                Deactivate
              </Pill>
            </>
          ) : (
            <Pill dark disabled={busy} onClick={toggle}>
              Reactivate learner
            </Pill>
          )}
        </Box>
      </Sheet>
      <ConfirmSheet
        open={deactivating}
        onClose={() => setDeactivating(false)}
        title={`Deactivate ${learner.full_name}?`}
        body="They can't sign in and drop off roll call from today. Their past attendance stays, and you can reactivate them later."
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

  const list = useApi("/api/learners", { batch_id: batch || undefined, active: status === "ALL" ? undefined : status === "ACTIVE", q: q.trim() || undefined });
  const batches = useApi("/api/batches");
  const active = useMemo(() => (batches.data || []).filter((b) => b.status === "ACTIVE" && (!batch || String(b.id) === batch)), [batches.data, batch]);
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

  const rows = useMemo(() => list.data || [], [list.data]);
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

  const noun = status === "ACTIVE" ? "learner" : status === "INACTIVE" ? "inactive learner" : "learner";
  const batchOptions = [{ value: "", label: "All batches" }, ...(batches.data || []).filter((b) => b.status !== "INACTIVE").map((b) => ({ value: String(b.id), label: b.name }))];

  const table = (
    <Box component="section" aria-labelledby="lr-h" sx={{ minWidth: 0 }}>
      <SectionHead title={list.data ? plural(rows.length, noun) : "Learners"} id="lr-h">
        <DropdownPill label="Batch" value={batch} onChange={(v) => setParam("batch", v)} options={batchOptions} />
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
        {mode !== "phone" && (
          <Pill icon={Upload} onClick={() => setImporting(true)}>
            Import CSV
          </Pill>
        )}
        <Pill dark icon={Plus} onClick={() => setAdding(true)}>
          Add learner
        </Pill>
      </SectionHead>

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
            { key: "batch", label: "Batch", width: "1.1fr", render: (l) => l.batch_name || <StatusText tone="away" sx={{ fontWeight: 500 }}>Not in a batch</StatusText> },
            { key: "status", label: "Status", width: "0.7fr", hide: "hybrid", render: (l) => <StatusText tone={l.is_active ? "here" : "away"}>{l.is_active ? "Active" : "Inactive"}</StatusText> },
            { key: "month", label: "This month", width: "0.7fr", render: (l) => <Box component="span" sx={{ fontWeight: 700 }}>{pct(l.batch_id ? month[`${l.batch_id}:${l.learner_id}`] ?? null : null)}</Box> },
          ]}
          empty={
            q.trim() || batch ? (
              <EmptyState title="No learners match" action={{ label: "Clear search and batch", onClick: () => { setQ(""); setParam("batch", ""); } }}>
                Check the spelling, or look in all batches.
              </EmptyState>
            ) : status === "INACTIVE" ? (
              <EmptyLine>Learners you deactivate show here, with a way to bring them back.</EmptyLine>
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
      <ImportCard result={imported} onImport={() => setImporting(true)} onPasswords={() => setPasswords(imported.created.map((c) => ({ full_name: c.full_name, email: c.email, temp_password: c.temp_password })))} />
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
        <Box sx={{ display: "grid", gap: 7, alignItems: "start", gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 1000px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(340px, 0.55fr)" } }}>
          {table}
          {side}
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
        onClose={() => setOpen(null)}
        onChanged={() => {
          setOpen(null);
          refresh();
        }}
        onPassword={(p) => {
          setOpen(null);
          setPasswords(p);
        }}
        onMove={(ls) => {
          setOpen(null);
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
        title={`Deactivate ${plural(chosen.length, "learner")}?`}
        body="They can't sign in and drop off roll call. Past attendance stays; you can reactivate them one by one later."
        confirmLabel="Deactivate"
        busy={busy}
        onConfirm={bulkDeactivate}
      />
      <TempPassword people={passwords} title={passwords?.length === 1 ? "Password reset" : undefined} onClose={() => setPasswords(null)} />
    </>
  );
}
