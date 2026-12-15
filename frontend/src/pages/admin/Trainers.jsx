// Admin · Trainers (V5ATrainers). The trainer table (batches, learners, status) with Reset password /
// Reactivate pills, Add trainer, and the "temporary password shown once" modal. A row opens the
// trainer's sheet (details, batches, deactivate).
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Plus } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import Sheet from "../../ui/Sheet";
import { DropdownPill, Pill, SectionHead, StatusText } from "../../ui/bits";
import { EmptyLine, EmptyState, ErrorState } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import ConfirmSheet from "./_parts/ConfirmSheet";
import TempPassword from "./_parts/TempPassword";
import { cleanMobile, fieldSetter, personErrors, plural } from "./_parts/bits";


function AddTrainerSheet({ open, onClose, onCreated }) {
  const blank = { name: "", email: "", mobile: "", username: "" };
  const [v, setV] = useState(blank);
  const [errors, setErrors] = useState({});
  const { busy, run } = useAction();
  useEffect(() => {
    if (open) {
      setV(blank);
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const set = fieldSetter(v, setV, setErrors);
  const submit = async () => {
    const fe = personErrors(v, "trainer", "name@calibo.ai");
    setErrors(fe);
    if (Object.keys(fe).length) return;
    const res = await run(
      () => api("/api/trainers", { method: "POST", body: { full_name: v.name.trim(), email: v.email.trim(), mobile: cleanMobile(v.mobile) || null, username: v.username.trim() || null } }),
      "Trainer added",
    );
    if (res.ok) onCreated(res.data);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add trainer"
      sub="They set their own password at first sign-in."
      desk="side"
      actions={
        <>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={submit}>
            {busy ? "Adding…" : "Add trainer"}
          </Button>
        </>
      }
    >
      <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <TextField label="Full name" value={v.name} onChange={set("name")} error={Boolean(errors.name)} helperText={errors.name} fullWidth />
        <TextField label="Email" type="email" value={v.email} onChange={set("email")} error={Boolean(errors.email)} helperText={errors.email} fullWidth />
        <TextField label="Mobile (optional)" type="tel" inputMode="tel" value={v.mobile} onChange={set("mobile")} error={Boolean(errors.mobile)} helperText={errors.mobile} fullWidth />
        <TextField label="Username (optional)" value={v.username} onChange={set("username")} autoCapitalize="none" spellCheck={false} helperText="Signs in with this or their email." fullWidth />
        <button type="submit" hidden />
      </Box>
    </Sheet>
  );
}

function TrainerSheet({ trainer, onClose, onChanged, onPassword }) {
  const [v, setV] = useState(null);
  const [errors, setErrors] = useState({});
  const [deactivating, setDeactivating] = useState(false);
  const { busy, run } = useAction();
  useEffect(() => {
    if (trainer) setV({ name: trainer.full_name, email: trainer.email, mobile: trainer.mobile || "" });
    setErrors({});
  }, [trainer]);
  if (!trainer || !v) return null;
  const dirty = v.name.trim() !== trainer.full_name || v.email.trim() !== trainer.email || cleanMobile(v.mobile) !== (trainer.mobile || "");
  const set = fieldSetter(v, setV, setErrors);
  const save = async () => {
    const fe = personErrors(v, "trainer", "name@calibo.ai");
    setErrors(fe);
    if (Object.keys(fe).length) return;
    // An emptied mobile goes as null, which removes the number.
    const res = await run(() => api(`/api/trainers/${trainer.trainer_id}`, { method: "PATCH", body: { full_name: v.name.trim(), email: v.email.trim(), mobile: cleanMobile(v.mobile) || null } }), "Details saved");
    if (res.ok) onChanged();
  };
  const toggle = async () => {
    const path = trainer.is_active ? "deactivate" : "activate";
    const res = await run(() => api(`/api/trainers/${trainer.trainer_id}/${path}`, { method: "POST" }), trainer.is_active ? "Trainer deactivated" : "Trainer reactivated");
    if (res.ok) {
      setDeactivating(false);
      onChanged();
    }
  };
  return (
    <>
      <Sheet
        open={!deactivating}
        onClose={onClose}
        title={trainer.full_name}
        sub={`${trainer.trainer_code}${trainer.is_active ? "" : " · deactivated"}`}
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
        </Box>
        <Box sx={(t) => ({ mt: 6, pt: 5, borderTop: `1px solid ${t.colors.line}` })}>
          <Typography sx={{ fontSize: 14, fontWeight: 700, mb: 2 }}>Batches</Typography>
          <Typography sx={{ fontSize: 13, color: "muted2" }}>
            {trainer.batches?.length ? trainer.batches.map((b) => `${b.name}${b.is_primary ? " (primary)" : ""}`).join(", ") : "No batch yet. Assign one in Batches."}
          </Typography>
        </Box>
        <Box sx={(t) => ({ mt: 6, pt: 5, borderTop: `1px solid ${t.colors.line}`, display: "flex", gap: 2, flexWrap: "wrap" })}>
          {trainer.is_active ? (
            <>
              <Pill disabled={busy} onClick={() => onPassword(trainer)}>
                Reset password
              </Pill>
              <Pill onClick={() => setDeactivating(true)} sx={{ color: "warnText" }}>
                Deactivate
              </Pill>
            </>
          ) : (
            <Pill dark disabled={busy} onClick={toggle}>
              Reactivate trainer
            </Pill>
          )}
        </Box>
      </Sheet>
      <ConfirmSheet
        open={deactivating}
        onClose={() => setDeactivating(false)}
        title={`Deactivate ${trainer.full_name}?`}
        body="They can't sign in. Past roll calls stay."
        confirmLabel="Deactivate"
        busy={busy}
        onConfirm={toggle}
      />
    </>
  );
}

export default function AdminTrainers() {
  const mode = useMode();
  const [params, setParams] = useSearchParams();
  const active = params.get("active") || "true";
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(null);
  const [password, setPassword] = useState(null);
  const { busy, run } = useAction();
  const list = useApi("/api/trainers", { q: q.trim() || undefined, active: active === "all" ? undefined : active === "true" });
  const batches = useApi("/api/batches");
  const learnerCount = useMemo(() => Object.fromEntries((batches.data || []).map((b) => [b.id, b.learner_count])), [batches.data]);
  const rows = list.data || [];

  const reset = async (t) => {
    const res = await run(() => api(`/api/users/${t.user_id}/reset-password`, { method: "POST" }));
    if (res.ok) {
      setOpen(null);
      setPassword({ title: "Password reset", people: [res.data] });
    }
  };
  const reactivate = async (t) => {
    const res = await run(() => api(`/api/trainers/${t.trainer_id}/activate`, { method: "POST" }), `${t.full_name} reactivated`);
    if (res.ok) list.reload();
  };
  const noun = active === "true" ? "trainer" : active === "false" ? "deactivated trainer" : "trainer";

  return (
    <>
      <PageHeader title="Trainers" search={{ value: q, onChange: setQ, placeholder: "Name or email", label: "Search trainers" }} />
      <Box component="section" aria-labelledby="tr-h">
        <SectionHead title={list.data ? plural(rows.length, noun) : "Trainers"} id="tr-h">
          <DropdownPill
            label="Status"
            value={active}
            onChange={(v) => setParams(v === "true" ? {} : { active: v }, { replace: true })}
            options={[
              { value: "true", label: "Active" },
              { value: "false", label: "Deactivated" },
              { value: "all", label: "All" },
            ]}
          />
          <Pill dark icon={Plus} onClick={() => setAdding(true)}>
            Add trainer
          </Pill>
        </SectionHead>
        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : (
          <DataTable
            label="Trainers"
            loading={list.loading && !list.data}
            rows={rows}
            rowKey={(t) => t.trainer_id}
            onRowClick={(t) => setOpen(t)}
            lead={(t) => ({ name: t.full_name, title: t.full_name, muted: !t.is_active, sub: mode === "phone" ? undefined : t.email })}
            phoneExtra={(t) => (
              <Typography sx={{ fontSize: 12, color: "muted", pl: "46px", overflowWrap: "anywhere" }}>{t.batches.map((b) => b.name).join(", ") || "No batch yet"}</Typography>
            )}
            leadLabel="Trainer"
            leadWidth="1.8fr"
            trail="act"
            columns={[
              { key: "batches", label: "Batches", width: "1.6fr", render: (t) => (t.batches.length ? t.batches.map((b) => b.name).join(", ") : <StatusText tone="away" sx={{ fontWeight: 500 }}>No batch yet</StatusText>) },
              { key: "learners", label: "Learners", width: "0.6fr", hide: "hybrid", render: (t) => t.batches.reduce((n, b) => n + (learnerCount[b.batch_id] || 0), 0) },
              { key: "status", label: "Status", width: "0.8fr", render: (t) => <StatusText tone={t.is_active ? "here" : "away"}>{t.is_active ? "Active" : "Deactivated"}</StatusText> },
              {
                key: "act",
                label: "",
                width: "0.9fr",
                align: "right",
                render: (t) => (
                  <Box onClick={(e) => e.stopPropagation()}>
                    {t.is_active ? (
                      <Pill height={30} disabled={busy} onClick={() => reset(t)} sx={{ fontSize: 12, fontWeight: 600 }}>
                        Reset password
                      </Pill>
                    ) : (
                      <Pill height={30} disabled={busy} onClick={() => reactivate(t)} sx={{ fontSize: 12, fontWeight: 600 }}>
                        Reactivate
                      </Pill>
                    )}
                  </Box>
                ),
              },
            ]}
            empty={
              q.trim() ? (
                <EmptyState title={`No trainers match “${q.trim()}”`} action={{ label: "Clear search", onClick: () => setQ("") }} />
              ) : active === "false" ? (
                <EmptyLine>Deactivated trainers show here.</EmptyLine>
              ) : (
                <EmptyState title="No trainers yet" action={{ label: "Add trainer", onClick: () => setAdding(true) }}>
                  Add one, then assign a batch.
                </EmptyState>
              )
            }
          />
        )}
      </Box>

      <AddTrainerSheet
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(d) => {
          setAdding(false);
          list.reload();
          if (d?.temp_password) setPassword({ title: "Trainer added", people: [{ full_name: d.trainer.full_name, email: d.trainer.email, temp_password: d.temp_password }] });
        }}
      />
      <TrainerSheet
        trainer={open}
        onClose={() => setOpen(null)}
        onChanged={() => {
          setOpen(null);
          list.reload();
        }}
        onPassword={reset}
      />
      <TempPassword people={password?.people} title={password?.title} onClose={() => setPassword(null)} />
    </>
  );
}
