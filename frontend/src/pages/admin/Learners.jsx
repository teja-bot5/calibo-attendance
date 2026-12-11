// Admin · Learners. "Who is enrolled, in which batch, and are they active?"
// A table on desktop (cards on phone), filters, add learner, CSV import with row errors,
// bulk deactivate, and one learner's sheet: edit details, batch, reset password, deactivate.
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Plus, Upload } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag from "../../components/Tag";
import HoldToConfirm from "../../components/HoldToConfirm";
import DataTable, { CellStack } from "../../components/DataTable";
import TempPasswordSheet from "../../components/TempPasswordSheet";
import { BatchLabel } from "../../components/Chips";
import { FormError } from "../../components/Fields";
import { Async, LoadingRows } from "../../components/States";
import { FilterBar, BatchSelect, Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { todayIso } from "../../lib/dates";

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "ALL", label: "All" },
];

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A select of active batches. none: the label of the empty choice. */
function BatchField({ batches, value, onChange, label, none, exclude, ...props }) {
  return (
    <TextField select label={label} value={value} onChange={(e) => onChange(e.target.value)} slotProps={{ select: { displayEmpty: true } }} fullWidth {...props}>
      <MenuItem value="">{none}</MenuItem>
      {batches
        .filter((b) => b.status === "ACTIVE" && b.id !== exclude)
        .map((b) => (
          <MenuItem key={b.id} value={String(b.id)}>
            <BatchLabel batchId={b.id} name={b.name} />
          </MenuItem>
        ))}
    </TextField>
  );
}

function AddLearnerSheet({ open, onClose, onCreated, batches }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [batchId, setBatchId] = useState("");
  const [startDate, setStartDate] = useState(todayIso());
  const [errors, setErrors] = useState({});
  const { busy, run } = useAction();

  useEffect(() => {
    if (!open) return;
    setName(""); setEmail(""); setMobile(""); setBatchId(""); setStartDate(todayIso()); setErrors({});
  }, [open]);

  const submit = async () => {
    const fe = {};
    if (name.trim().length < 2) fe.name = "Enter the learner's full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fe.email = "Enter an email address like name@college.edu.";
    setErrors(fe);
    if (Object.keys(fe).length) return;
    const res = await run(
      () => api("/api/learners", {
        method: "POST",
        body: {
          full_name: name.trim(),
          email: email.trim(),
          mobile: mobile.trim() || null,
          batch_id: batchId ? Number(batchId) : null,
          start_date: startDate || undefined,
        },
      }),
      "Learner added",
    );
    if (res.ok) onCreated(res.data);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add learner"
      subline="They get a temporary password and choose their own when they first sign in."
      actions={
        <>
          <Button variant="contained" disabled={busy} onClick={submit}>{busy ? "Adding…" : "Add learner"}</Button>
          <Button variant="outlined" onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={Boolean(errors.name)} helperText={errors.name} autoComplete="off" fullWidth />
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={Boolean(errors.email)} helperText={errors.email} autoComplete="off" fullWidth />
        <TextField label="Mobile (optional)" type="tel" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} fullWidth />
        <BatchField batches={batches} value={batchId} onChange={setBatchId} label="Batch (optional)" none="Not in a batch yet" />
        {batchId && <TextField label="In the batch from" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} fullWidth />}
        <button type="submit" hidden />
      </Box>
    </Sheet>
  );
}

function ImportSheet({ open, onClose, onDone, batches }) {
  const [csvText, setCsvText] = useState("");
  const [fileName, setFileName] = useState("");
  const [batchId, setBatchId] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const { busy, run } = useAction();

  useEffect(() => {
    if (!open) return;
    setCsvText(""); setFileName(""); setBatchId(""); setResult(null); setError(null);
  }, [open]);

  // A chosen file fills the text box, so what gets imported is always what's on screen.
  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFileName(f.name);
    setCsvText(await f.text());
  };

  const importRows = async () => {
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return setError("Add a header row (name, email, mobile) and at least one learner under it.");
    setError(null);
    const form = new FormData();
    form.append("file", new Blob([csvText], { type: "text/csv" }), fileName || "learners.csv");
    if (batchId) form.append("batch_id", batchId);
    const res = await run(() => api("/api/learners/import", { method: "POST", form, quiet: true }));
    if (res.ok) setResult(res.data);
    else setError(res.error?.message || "The file couldn't be imported. Check the columns and try again.");
  };

  return (
    <Sheet
      open={open}
      onClose={result ? onDone : onClose}
      title={result ? "Import finished" : "Import learners"}
      subline={result ? undefined : "A CSV with the columns name, email, mobile and, optionally, batch."}
      actions={
        result ? (
          <Button variant="contained" onClick={onDone}>Done</Button>
        ) : (
          <>
            <Button variant="contained" disabled={busy || !csvText.trim()} onClick={importRows}>{busy ? "Importing…" : "Import"}</Button>
            <Button variant="outlined" onClick={onClose}>Cancel</Button>
          </>
        )
      }
    >
      {result ? (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <Typography variant="body1" sx={{ fontWeight: 500 }}>
            {plural(result.created.length, "learner")} added{result.rejected.length ? `, ${result.rejected.length} skipped` : ""}.
          </Typography>
          {result.rejected.length > 0 && (
            <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 2 }}>
              {result.rejected.map((r) => (
                <Box component="li" key={r.row} sx={(t) => ({ p: 3, borderRadius: `${t.radius.control}px`, bgcolor: t.tokens.status.absent.tint })}>
                  <Typography variant="body2" sx={{ fontWeight: 500, color: "status.absent.ink" }}>
                    Row {r.row}{r.email ? ` · ${r.email}` : ""}
                  </Typography>
                  <Typography variant="body2" color="text.primary">{r.reasons.join(". ")}</Typography>
                </Box>
              ))}
            </Box>
          )}
          {result.created.length > 0 && (
            <Typography variant="body2" color="text.secondary">
              New learners sign in with a temporary password. Reset it from their sheet to show it.
            </Typography>
          )}
        </Box>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <Box>
            <Button component="label" variant="outlined" startIcon={<Upload size={18} strokeWidth={1.5} aria-hidden />}>
              {fileName ? "Choose another file" : "Choose a CSV file"}
              <input type="file" accept=".csv,text/csv" hidden onChange={handleFile} />
            </Button>
            {fileName && <Typography variant="body2" color="text.secondary" sx={{ mt: 2, overflowWrap: "anywhere" }}>{fileName}</Typography>}
          </Box>
          <TextField
            label="Or paste the rows"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            multiline
            minRows={6}
            placeholder={"name, email, mobile\nPriya Sharma, priya@college.edu, 9848000001"}
            fullWidth
          />
          <BatchField batches={batches} value={batchId} onChange={setBatchId} label="Batch for rows without one" none="Leave them out of a batch" />
          <FormError>{error}</FormError>
        </Box>
      )}
    </Sheet>
  );
}

function Section({ title, children }) {
  return (
    <Box component="section" sx={(t) => ({ pt: 6, mt: 6, borderTop: `1px solid ${t.palette.divider}` })}>
      <Typography variant="h3" component="h3" sx={{ mb: 4 }}>{title}</Typography>
      {children}
    </Box>
  );
}

function LearnerSheet({ learner, batches, onClose, onChanged, onTempPassword }) {
  const [name, setName] = useState(learner.full_name);
  const [email, setEmail] = useState(learner.email);
  const [mobile, setMobile] = useState(learner.mobile || "");
  const [deactivating, setDeactivating] = useState(false);
  const [toBatch, setToBatch] = useState("");
  const [fromDate, setFromDate] = useState(todayIso());
  const { busy, run } = useAction();

  const dirty = name.trim() !== learner.full_name || email.trim() !== learner.email || (mobile.trim() || "") !== (learner.mobile || "");

  const save = async () => {
    const res = await run(() => api(`/api/learners/${learner.learner_id}`, {
      method: "PATCH",
      body: { full_name: name.trim(), email: email.trim(), mobile: mobile.trim() || null },
    }), "Details saved");
    if (res.ok) onChanged();
  };

  const resetPwd = async () => {
    const res = await run(() => api(`/api/users/${learner.user_id}/reset-password`, { method: "POST" }));
    if (res.ok) onTempPassword(res.data);
  };

  const toggleActive = async () => {
    const path = learner.is_active ? "deactivate" : "activate";
    const res = await run(() => api(`/api/learners/${learner.learner_id}/${path}`, { method: "POST" }), learner.is_active ? "Learner deactivated" : "Learner reactivated");
    if (res.ok) { setDeactivating(false); onChanged(); }
  };

  const moveBatch = async () => {
    const res = learner.batch_id
      ? await run(() => api(`/api/learners/${learner.learner_id}/transfer`, {
          method: "POST",
          body: { to_batch_id: Number(toBatch), effective_date: fromDate },
        }), "Moved to the new batch")
      : await run(() => api(`/api/learners/${learner.learner_id}/assign`, {
          method: "POST",
          body: { batch_id: Number(toBatch), start_date: fromDate },
        }), "Added to the batch");
    if (res.ok) { setToBatch(""); onChanged(); }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={learner.full_name}
      subline={`${learner.learner_code}${learner.is_active ? "" : " · Inactive"}`}
      actions={
        <Button variant="contained" disabled={busy || !dirty} onClick={save}>{busy ? "Saving…" : "Save details"}</Button>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} fullWidth />
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} fullWidth />
        <TextField label="Mobile" type="tel" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} fullWidth />
      </Box>

      <Section title="Batch">
        <Typography variant="body1" sx={{ mb: 4 }}>
          {learner.batch_name ? <BatchLabel batchId={learner.batch_id} name={learner.batch_name} /> : "Not in a batch yet"}
        </Typography>
        {learner.is_active && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <BatchField
              batches={batches}
              value={toBatch}
              onChange={setToBatch}
              label={learner.batch_id ? "Move to" : "Add to"}
              none="Choose a batch"
              exclude={learner.batch_id}
            />
            {toBatch && <TextField label="From" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} fullWidth />}
            <Button variant="outlined" disabled={!toBatch || busy} onClick={moveBatch} sx={{ alignSelf: "flex-start" }}>
              {learner.batch_id ? "Move learner" : "Add to batch"}
            </Button>
          </Box>
        )}
      </Section>

      <Section title="Account">
        {learner.is_active ? (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
            <Button variant="outlined" disabled={busy} onClick={resetPwd}>Reset password</Button>
            {deactivating ? (
              <Box sx={{ alignSelf: "stretch", display: "flex", flexDirection: "column", gap: 3 }}>
                <Typography variant="body2" color="text.secondary">
                  They can't sign in and drop off roll call from today. Their past attendance stays.
                </Typography>
                <HoldToConfirm
                  label="Hold to deactivate"
                  tapLabel="Deactivate learner"
                  confirmTitle={`Deactivate ${learner.full_name}?`}
                  confirmBody="They can't sign in and won't be on roll call. You can reactivate them later."
                  confirmLabel="Deactivate"
                  onConfirm={toggleActive}
                />
              </Box>
            ) : (
              <Button onClick={() => setDeactivating(true)} sx={{ color: "status.absent.ink", ml: -4 }}>Deactivate learner</Button>
            )}
          </Box>
        ) : (
          <Button variant="outlined" disabled={busy} onClick={toggleActive}>Reactivate learner</Button>
        )}
      </Section>
    </Sheet>
  );
}

function BulkSheet({ open, count, onClose, onConfirm }) {
  return (
    <Sheet open={open} onClose={onClose} title={`Deactivate ${plural(count, "learner")}?`} subline="They can't sign in and drop off roll call. Past attendance stays.">
      <HoldToConfirm
        label={`Hold to deactivate ${count}`}
        tapLabel={`Deactivate ${count}`}
        confirmTitle={`Deactivate ${plural(count, "learner")}?`}
        confirmBody="You can reactivate them one by one later."
        confirmLabel="Deactivate"
        onConfirm={onConfirm}
      />
    </Sheet>
  );
}

export default function AdminLearners() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "ACTIVE";
  const batch = params.get("batch") || "";
  const [q, setQ] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [temp, setTemp] = useState(null);

  const list = useApi("/api/learners", {
    batch_id: batch || undefined,
    active: status === "ALL" ? undefined : status === "ACTIVE",
    q: q.trim() || undefined,
  });
  const batches = useApi("/api/batches");
  const { run: runBulk } = useAction();

  useEffect(() => {
    document.title = "Learners · Calibo Attendance";
  }, []);

  const setParam = (key, value, fallback) => {
    const next = new URLSearchParams(params);
    if (!value || value === fallback) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const rows = useMemo(() => list.data || [], [list.data]);
  const selected = rows.find((r) => r.learner_id === selectedId) || null;
  const filtered = Boolean(q.trim() || batch);

  const toggle = (id) => setSelectedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const toggleAll = () => setSelectedIds((prev) => (rows.every((r) => prev.has(r.learner_id)) ? new Set() : new Set(rows.map((r) => r.learner_id))));

  const bulkDeactivate = async () => {
    const n = selectedIds.size;
    const res = await runBulk(() => api("/api/learners/bulk-deactivate", {
      method: "POST",
      body: { learner_ids: [...selectedIds] },
    }), `${plural(n, "learner")} deactivated`);
    if (res.ok) { setBulkOpen(false); setSelectedIds(new Set()); list.reload(); }
  };

  const countLine = list.data
    ? `${plural(rows.length, status === "ACTIVE" ? "active learner" : status === "INACTIVE" ? "inactive learner" : "learner")}${filtered ? " in this view" : ""}`
    : " ";

  const columns = [
    { key: "name", label: "Learner", render: (l) => <CellStack primary={l.full_name} secondary={l.learner_code} /> },
    { key: "email", label: "Email", render: (l) => <Box component="span" sx={{ overflowWrap: "anywhere" }}>{l.email}</Box> },
    { key: "mobile", label: "Mobile", nowrap: true, render: (l) => l.mobile || <Box component="span" sx={{ color: "text.secondary" }}>–</Box> },
    { key: "batch", label: "Batch", render: (l) => (l.batch_name ? <BatchLabel batchId={l.batch_id} name={l.batch_name} /> : <Box component="span" sx={{ color: "text.secondary" }}>Not in a batch</Box>) },
    ...(status === "ALL" ? [{ key: "status", label: "Status", render: (l) => (l.is_active ? "Active" : <Tag label="Inactive" />) }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Learners"
        subline={countLine}
        actions={
          <>
            <Button variant="outlined" startIcon={<Upload size={18} strokeWidth={1.5} aria-hidden />} onClick={() => setCsvOpen(true)}>Import CSV</Button>
            <Button variant="contained" startIcon={<Plus size={18} strokeWidth={1.5} aria-hidden />} onClick={() => setAddOpen(true)}>Add learner</Button>
          </>
        }
      />
      <FilterBar
        sheet={
          <BatchSelect batches={batches.data || []} value={batch} onChange={(v) => setParam("batch", v)} allLabel="All batches" sx={{ minWidth: 240 }} />
        }
        sheetCount={batch ? 1 : 0}
      >
        <Segmented label="Status" value={status} onChange={(v) => { setSelectedIds(new Set()); setParam("status", v, "ACTIVE"); }} options={STATUS_OPTIONS} />
        <TextField
          label="Search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name, code or email"
          sx={{ flex: { xs: "1 1 160px", lg: "0 1 280px" } }}
        />
      </FilterBar>

      {selectedIds.size > 0 && (
        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 3, mb: 4 }}>
          <Typography variant="body1" sx={{ fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>{selectedIds.size} selected</Typography>
          <Button variant="outlined" onClick={() => setBulkOpen(true)} sx={{ color: "status.absent.ink" }}>Deactivate</Button>
          <Button onClick={() => setSelectedIds(new Set())}>Clear</Button>
        </Box>
      )}

      <Async state={list} loading={<LoadingRows rows={8} height={56} label="Loading learners" />}>
        {() =>
          rows.length ? (
            <DataTable
              label="Learners"
              columns={columns}
              rows={rows}
              rowKey={(l) => l.learner_id}
              onRowClick={(l) => setSelectedId(l.learner_id)}
              selection={status !== "INACTIVE" ? { selected: selectedIds, onToggle: toggle, onToggleAll: toggleAll, label: (l) => l.full_name } : undefined}
              card={(l) => ({
                primary: l.full_name,
                secondary: (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, display: "flex", flexWrap: "wrap", columnGap: 2 }}>
                    <span>{l.learner_code}</span>
                    {l.batch_name ? <BatchLabel batchId={l.batch_id} name={l.batch_name} /> : <span>Not in a batch</span>}
                  </Typography>
                ),
                end: status === "ALL" && !l.is_active ? <Tag label="Inactive" /> : undefined,
              })}
            />
          ) : filtered ? (
            <EmptyState action={{ label: "Clear search and filters", onClick: () => { setQ(""); setParam("batch", ""); } }}>
              No learners match {q.trim() ? `“${q.trim()}”` : "this batch"}. Check the spelling, or look in all batches.
            </EmptyState>
          ) : status === "INACTIVE" ? (
            <EmptyState>Learners you deactivate will appear here, with a way to bring them back.</EmptyState>
          ) : (
            <EmptyState action={{ label: "Add learner", onClick: () => setAddOpen(true) }}>
              Learners will appear here with their batch and contact details. Add them one by one or import a CSV.
            </EmptyState>
          )
        }
      </Async>

      <AddLearnerSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        batches={batches.data || []}
        onCreated={(data) => { setAddOpen(false); list.reload(); if (data?.temp_password) setTemp({ ...data.learner, temp_password: data.temp_password }); }}
      />
      <ImportSheet open={csvOpen} onClose={() => setCsvOpen(false)} batches={batches.data || []} onDone={() => { setCsvOpen(false); list.reload(); }} />
      {selected && (
        <LearnerSheet
          key={`${selected.learner_id}-${selected.batch_id}-${selected.is_active}`}
          learner={selected}
          batches={batches.data || []}
          onClose={() => setSelectedId(null)}
          onChanged={() => list.reload()}
          onTempPassword={setTemp}
        />
      )}
      <BulkSheet open={bulkOpen} count={selectedIds.size} onClose={() => setBulkOpen(false)} onConfirm={bulkDeactivate} />
      <TempPasswordSheet info={temp} who="learner" onClose={() => setTemp(null)} />
    </>
  );
}
