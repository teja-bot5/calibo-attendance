// Admin · Learners. "Who is enrolled, and are they active?"
// List with filters, add learner, CSV import with row errors, bulk deactivate,
// activate/deactivate, transfer batch, reset password.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { MoreVertical, Trash2, Upload } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag from "../../components/Tag";
import HoldToConfirm from "../../components/HoldToConfirm";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { FilterBar, BatchSelect } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { todayIso } from "../../lib/dates";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";

const STATUS_LABEL = { ACTIVE: "Active", INACTIVE: "Inactive" };

function AddLearnerSheet({ open, onClose, onDone, batches }) {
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
    if (name.trim().length < 2) fe.name = "Enter full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fe.email = "Enter a valid email address.";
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
      "Learner created",
    );
    if (res.ok) onDone(res.data);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add learner" subline="Creates an account with a one-time temporary password.">
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={Boolean(errors.name)} helperText={errors.name} fullWidth />
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={Boolean(errors.email)} helperText={errors.email} fullWidth />
        <TextField label="Mobile (optional)" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="9848000001" fullWidth />
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
          <TextField label="Batch (optional)" select value={batchId} onChange={(e) => setBatchId(e.target.value)} slotProps={{ select: { displayEmpty: true } }} fullWidth>
            <option value="">Leave unassigned</option>
            {batches.map((b) => (b.is_active ? <option key={b.id} value={String(b.id)}>{b.name}</option> : null))}
          </TextField>
          <TextField label="Start date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} fullWidth />
        </Box>
      </Box>
      {open && (
        <Box sx={{ display: "flex", flexDirection: { xs: "column-reverse", lg: "row-reverse" }, gap: 2, px: 5, pt: 3, pb: "calc(16px + env(safe-area-inset-bottom))", borderTop: 1, borderTopColor: "divider", "& > *": { flex: { lg: 1 } } }}> 
          <Button variant="outlined" onClick={onClose}>Cancel</Button>
          <Button variant="contained" disabled={busy} onClick={submit}>{busy ? "Creating…" : "Create learner"}</Button>
        </Box>
      )}
    </Sheet>
  );
}

function ImportSheet({ open, onClose, onDone, batches }) {
  const [file, setFile] = useState(null);
  const [csvText, setCsvText] = useState("Name, Email, Mobile\n");
  const [batchId, setBatchId] = useState("");
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState({});
  const { busy, run } = useAction();

  useEffect(() => {
    if (!open) return;
    setFile(null); setCsvText("Name, Email, Mobile\n"); setBatchId(""); setResult(null); setErrors({});
  }, [open]);

  const handleFile = (e) => setFile(e.target.files?.[0] || null);

  const importRows = async () => {
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const rows = lines.filter((l, i) => !(i === 0 && l.toLowerCase().includes("email"))).map((l) => {
      const parts = l.split(",").map((p) => p.trim().replace(/^"|"$/g, ""));
      return { name: parts[0] || "", email: parts[1] || "", mobile: parts[2] || "" };
    });
    if (rows.length === 0) return setErrors({ form: "Paste or upload at least one learner row." });
    setErrors({});

    const form = new FormData();
    const blob = new Blob([csvText], { type: "text/csv" });
    form.append("file", blob, "learners.csv");
    if (batchId) form.append("batch_id", batchId);

    const res = await run(
      () => api("/api/learners/import", { method: "POST", form, quiet: true }),
      result ? undefined : "Imported",
    );
    if (res.ok) setResult(res.data);
  };

  if (!open) return null;

  const header = result ? (
    <Box sx={(t) => ({ p: 4, borderRadius: t.radius.control, bgcolor: "background.paper", border: 1, borderColor: "divider" })}>
      <Typography variant="body1" sx={{ fontWeight: 500 }}>
        Created {result.created.length} learner · Skipped {result.rejected.length}
      </Typography>
    </Box>
  ) : (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <TextField select label="Assign to batch" value={batchId} onChange={(e) => setBatchId(e.target.value)} slotProps={{ select: { displayEmpty: true } }} fullWidth>
        <option value="">Leave unassigned</option>
        {batches.map((b) => (b.is_active ? <option key={b.id} value={String(b.id)}>{b.name}</option> : null))}
      </TextField>
      <Box sx={{ display: "grid", gridTemplateColumns: "1fr", gap: 3 }}>
        <TextField label="Upload .csv file" type="file" accept=".csv,text/csv" onChange={handleFile} fullWidth />
        <TextField label="Or paste CSV rows" value={csvText} onChange={(e) => setCsvText(e.target.value)} multiline minRows={6} fullWidth slotProps={{ htmlInput: { inputMode: "text" } }} />
      </Box>
      {errors.form && <Typography variant="body2" color="status.absent.ink">{errors.form}</Typography>}
    </Box>
  );

  const actions = result ? (
    <Button variant="contained" onClick={onDone}>Done</Button>
  ) : (
    <>
      <Button variant="outlined" onClick={onClose}>Cancel</Button>
      <Button variant="contained" disabled={busy || (!file && !csvText.trim())} onClick={importRows}>{busy ? "Importing…" : "Import learners"}</Button>
    </>
  );

  return (
    <Sheet open={open} onClose={onClose} title="Import learners from CSV" subline="Columns: Name, Email, Mobile. Duplicate emails are skipped safely.">
      {header}
      {!result && (
        <Box sx={{ mt: -3 }}>
          <Typography variant="caption" color="text.secondary" sx={{ mb: 2 }}>Example: Priya Sharma, priya@example.com, 9848000001</Typography>
        </Box>
      )}
      {open && (
        <Box sx={(t) => ({ display: "flex", flexDirection: { xs: "column-reverse", lg: "row-reverse" }, gap: 2, px: 5, pt: 3, pb: "calc(16px + env(safe-area-inset-bottom))", borderTop: 1, borderTopColor: "divider", "& > *": { flex: { lg: 1 } } })}>
          <Button variant="outlined" onClick={onClose}>{result ? "Close" : "Cancel"}</Button>
          {result ? null : <Button variant="contained" disabled={busy} onClick={importRows}>{busy ? "Importing…" : "Import learners"}</Button>}
        </Box>
      )}
    </Sheet>
  );
}

function LearnerSheet({ learner, onClose, onChanged }) {
  if (!learner) return null;
  const [name, setName] = useState(learner.full_name);
  const [email, setEmail] = useState(learner.email);
  const [mobile, setMobile] = useState(learner.mobile || "");
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [deactivateMode, setDeactivateMode] = useState(false);
  const [assignBatch, setAssignBatch] = useState("");
  const [transferBatch, setTransferBatch] = useState("");
  const [transferDate, setTransferDate] = useState(todayIso());
  const { busy, run } = useAction();

  const save = async () => {
    const res = await run(() => api(`/api/learners/${learner.learner_id}`, {
      method: "PATCH",
      body: { full_name: name.trim(), email: email.trim(), mobile: mobile.trim() || null },
    }), "Learner updated");
    if (res.ok) onChanged();
  };

  const resetPwd = async () => {
    setMenuAnchor(null);
    await run(() => api(`/api/users/${learner.user_id}/reset-password`, { method: "POST" }), "Temporary password issued");
  };

  const toggleActive = async () => {
    setMenuAnchor(null);
    const path = learner.is_active ? "deactivate" : "activate";
    const res = await run(() => api(`/api/learners/${learner.learner_id}/${path}`, { method: "POST" }), learner.is_active ? "Learner deactivated" : "Learner reactivated");
    if (res.ok) onChanged();
  };

  const assign = async () => {
    const res = await run(() => api(`/api/learners/${learner.learner_id}/assign`, {
      method: "POST",
      body: { batch_id: Number(assignBatch), start_date: todayIso() },
    }), "Batch assigned");
    if (res.ok) { setAssignBatch(""); onChanged(); }
  };

  const transfer = async () => {
    const res = await run(() => api(`/api/learners/${learner.learner_id}/transfer`, {
      method: "POST",
      body: { to_batch_id: Number(transferBatch), effective_date: transferDate },
    }), "Transferred");
    if (res.ok) { setTransferBatch(""); onChanged(); }
  };

  const assignedBatch = learner.batch_name || "Unassigned";

  return (
    <Sheet open onClose={onClose} title={learner.full_name} subline={`${learner.learner_code} · ${learner.email}${learner.mobile ? ` · ${learner.mobile}` : ""}`}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Tag tone={learner.is_active ? "present" : "neutral"} label={learner.is_active ? "Active" : "Inactive"} />
        <IconButton aria-label="Learner actions" onClick={(e) => setMenuAnchor(e.currentTarget)} sx={{ width: 44, height: 44 }}>
          <MoreVertical size={18} strokeWidth={1.5} aria-hidden />
        </IconButton>
        <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
          {learner.is_active ? (
            <>
              <MenuItem onClick={resetPwd}>Reset password</MenuItem>
              <MenuItem onClick={() => { setMenuAnchor(null); setDeactivateMode(true); }} sx={{ color: "status.absent.ink" }}>Deactivate learner</MenuItem>
            </>
          ) : (
            <MenuItem onClick={toggleActive}>Activate learner</MenuItem>
          )}
        </Menu>
      </Box>

      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} fullWidth />
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} fullWidth />
        <TextField label="Mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} fullWidth />

        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Batch</Typography>
          <Typography variant="body1" sx={{ fontWeight: 500 }}>{assignedBatch}</Typography>
          {learner.is_active && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 3, mt: 2 }}>
              <TextField select label="Assign to batch" value={assignBatch} onChange={(e) => setAssignBatch(e.target.value)} slotProps={{ select: { displayEmpty: true } }} fullWidth>
                <option value="">Select batch</option>
              </TextField>
              <Button variant="outlined" disabled={!assignBatch || busy} onClick={assign} sx={{ minHeight: 44, alignSelf: "flex-start" }}>Assign</Button>
              <TextField select label="Transfer to batch" value={transferBatch} onChange={(e) => setTransferBatch(e.target.value)} slotProps={{ select: { displayEmpty: true } }} fullWidth>
                <option value="">Select batch</option>
              </TextField>
              <TextField label="Effective from" type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} fullWidth />
              <Button variant="outlined" disabled={!transferBatch || busy} onClick={transfer} sx={{ minHeight: 44, alignSelf: "flex-start" }}>Transfer</Button>
            </Box>
          )}
        </Box>

        {deactivateMode && learner.is_active && (
          <Box sx={{ pt: 3, borderTop: 1, borderColor: "divider", display: "flex", flexDirection: "column", gap: 3 }}>
            <Typography variant="body2" color="text.secondary">Deactivating stops the learner from signing in and removes them from roll call. Records stay in history.</Typography>
            <HoldToConfirm label="Hold to deactivate learner" tapLabel="Deactivate learner" confirmTitle={`Deactivate ${learner.full_name}?`} confirmBody="They won't be able to sign in or be marked present." confirmLabel="Deactivate learner" onConfirm={toggleActive} />
          </Box>
        )}

        <Box sx={{ mt: 2, display: "flex", justifyContent: "flex-end" }}>
          <Button variant="contained" disabled={busy} onClick={save} sx={{ minHeight: 48, px: 7 }}>{busy ? "Saving…" : "Save changes"}</Button>
        </Box>
      </Box>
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
  const [selected, setSelected] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());

  const list = useApi("/api/learners", {
    batch_id: batch || undefined,
    active: status === "ALL" ? undefined : status === "ACTIVE",
    q: q.trim() || undefined,
  });
  const batches = useApi("/api/batches");

  useEffect(() => {
    document.title = "Learners · Calibo Attendance";
  }, []);

  const toggleSelect = (id) => setSelectedIds((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });

  const { run: runBulk } = useAction();

  const bulkDeactivate = async () => {
    if (selectedIds.size === 0) return;
    const res = await runBulk(() => api("/api/learners/bulk-deactivate", {
      method: "POST",
      body: { learner_ids: [...selectedIds] },
    }), `${selectedIds.size} learner(s) deactivated`);
    if (res.ok) { setSelectedIds(new Set()); list.reload(); }
  };

  const rows = list.data || [];
  const visibleIds = new Set(rows.map((r) => r.learner_id));
  const allVisible = rows.length > 0 && [...visibleIds].every((i) => selectedIds.has(i));

  return (
    <>
      <PageHeader
        title="Learners"
        subline="Enrolled learners, their batches, and attendance."
        actions={
          <>
            {selectedIds.size > 0 && (
              <Button variant="outlined" color="error" onClick={bulkDeactivate} sx={{ display: { xs: "none", md: "inline-flex" } }}>
                Deactivate ({selectedIds.size})
              </Button>
            )}
            <Button variant="contained" onClick={() => setAddOpen(true)} sx={{ display: { xs: "none", md: "inline-flex" } }}>Add learner</Button>
            <Button variant="outlined" startIcon={<Upload size={18} strokeWidth={1.5} aria-hidden />} onClick={() => setCsvOpen(true)} sx={{ display: { xs: "none", md: "inline-flex" } }}>Import CSV</Button>
          </>
        }
      />
      <Box sx={{ display: { xs: "none", md: "flex" }, gap: 2, mb: 6 }}>
        {selectedIds.size > 0 && <Button variant="outlined" color="error" onClick={bulkDeactivate}>Deactivate ({selectedIds.size})</Button>}
        <Button variant="contained" onClick={() => setAddOpen(true)}>Add learner</Button>
        <Button variant="outlined" startIcon={<Upload size={18} strokeWidth={1.5} aria-hidden />} onClick={() => setCsvOpen(true)}>Import CSV</Button>
      </Box>
      <FilterBar>
        <TextField select label="Status" value={status} onChange={(e) => {
          const v = e.target.value;
          setParams(v === "ACTIVE" ? {} : { status: v }, { replace: true });
        }} slotProps={{ select: { displayEmpty: true } }} sx={{ minWidth: 160 }}>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="ALL">All</option>
        </TextField>
        <BatchSelect batches={batches.data || []} value={batch} onChange={(v) => setParams(v ? { batch: v } : {}, { replace: true })} allLabel="All batches" sx={{ flex: { xs: "1 1 100%", sm: "0 1 260px" } }} />
        <TextField label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, code, email" sx={{ minWidth: 220, flex: { xs: "1 1 100%", sm: "0 1 260px" } }} />
      </FilterBar>
      <Box sx={{ maxWidth: 960, overflowX: "auto" }}>
        <Async state={list} loading={<LoadingRows rows={5} height={72} />}>
          {(rows) => {
            if (!rows.length) {
              return (
                <EmptyState action={{ label: "Add learner", onClick: () => setAddOpen(true) }}>
                  No learners match this view.
                </EmptyState>
              );
            }
            return (
              <ListCard>
                {rows.map((l) => {
                  const checked = selectedIds.has(l.learner_id);
                  return (
                    <Row
                      key={l.learner_id}
                      onClick={() => setSelected(l)}
                      chevron
                      primary={
                        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                          <Box component="span" sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                            <input type="checkbox" checked={checked} onChange={() => toggleSelect(l.learner_id)} sx={{ width: 20, height: 20 }} />
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Typography variant="body1" sx={{ fontWeight: 500 }} noWrap>{l.full_name}</Typography>
                              <Typography variant="caption" color="text.secondary">{l.learner_code} · {l.email}</Typography>
                            </Box>
                          </Box>
                          {l.mobile && <Typography variant="caption" color="text.secondary">{l.mobile}</Typography>}
                        </Box>
                      }
                      secondary={l.batch_name ? `Batch: ${l.batch_name}` : "Unassigned"}
                      end={
                        <>
                          <Tag tone={l.is_active ? "present" : "neutral"} label={l.is_active ? "Active" : "Inactive"} />
                          {l.is_active && (
                            <IconButton size="small" onClick={(e) => { e.stopPropagation(); setSelected(l); }} sx={{ width: 36, height: 36, color: "text.disabled" }}>
                              <Trash2 size={16} strokeWidth={1.5} aria-hidden />
                            </IconButton>
                          )}
                        </>
                      }
                    />
                  );
                })}
              </ListCard>
            );
          }}
        </Async>
      </Box>

      {selectedIds.size > 0 && (
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 2, px: 4, pb: 2 }}>
          <Button variant="outlined" color="error" onClick={bulkDeactivate} sx={{ minHeight: 40 }}>Deactivate ({selectedIds.size})</Button>
        </Box>
      )}

      <AddLearnerSheet open={addOpen} onClose={() => setAddOpen(false)} batches={batches.data || []} onDone={() => { setAddOpen(false); list.reload(); }} />
      <ImportSheet open={csvOpen} onClose={() => setCsvOpen(false)} batches={batches.data || []} onDone={() => { setCsvOpen(false); list.reload(); }} />
      <LearnerSheet learner={selected} onClose={() => setSelected(null)} onChanged={() => list.reload()} />
    </>
  );
}

