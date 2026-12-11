// Admin · Trainers. "Who teaches here, and which batches do they cover?"
// A table on desktop (cards on phone). Add trainer (shows the temporary password once), edit details,
// reset password, deactivate (hold to confirm).
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Plus } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag from "../../components/Tag";
import HoldToConfirm from "../../components/HoldToConfirm";
import { Async, LoadingRows } from "../../components/States";
import DataTable, { CellStack } from "../../components/DataTable";
import TempPasswordSheet from "../../components/TempPasswordSheet";
import { BatchLabel } from "../../components/Chips";
import { FilterBar, Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";

function AddTrainerSheet({ open, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [username, setUsername] = useState("");
  const [errors, setErrors] = useState({});
  const { busy, run } = useAction();

  useEffect(() => {
    if (!open) return;
    setName("");
    setEmail("");
    setMobile("");
    setUsername("");
    setErrors({});
  }, [open]);

  const submit = async () => {
    const fe = {};
    if (name.trim().length < 2) fe.name = "Enter the trainer's full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fe.email = "Enter an email address like name@calibo.ai.";
    setErrors(fe);
    if (Object.keys(fe).length) return;
    const res = await run(
      () =>
        api("/api/trainers", {
          method: "POST",
          body: {
            full_name: name.trim(),
            email: email.trim(),
            mobile: mobile.trim() || null,
            username: username.trim() || null,
          },
        }),
      "Trainer added",
    );
    if (res.ok) onCreated(res.data);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add trainer"
      subline="They get a temporary password and choose their own when they first sign in."
      actions={
        <>
          <Button variant="contained" disabled={busy} onClick={submit}>
            {busy ? "Adding…" : "Add trainer"}
          </Button>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={Boolean(errors.name)} helperText={errors.name} fullWidth />
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={Boolean(errors.email)} helperText={errors.email} fullWidth />
        <TextField label="Mobile (optional)" type="tel" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} fullWidth />
        <TextField label="Username (optional)" value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" spellCheck={false} helperText="They can sign in with this or their email." fullWidth />
      </Box>
    </Sheet>
  );
}

function Section({ title, children }) {
  return (
    <Box component="section" sx={(t) => ({ pt: 6, mt: 6, borderTop: `1px solid ${t.palette.divider}` })}>
      <Typography variant="h3" component="h3" sx={{ mb: 4 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

function TrainerSheet({ trainer, onClose, onChanged, onTempPassword }) {
  const [name, setName] = useState(trainer.full_name);
  const [email, setEmail] = useState(trainer.email);
  const [mobile, setMobile] = useState(trainer.mobile || "");
  const [deactivating, setDeactivating] = useState(false);
  const { busy, run } = useAction();

  const dirty = name.trim() !== trainer.full_name || email.trim() !== trainer.email || (mobile.trim() || "") !== (trainer.mobile || "");

  const save = async () => {
    const res = await run(
      () =>
        api(`/api/trainers/${trainer.trainer_id}`, {
          method: "PATCH",
          body: { full_name: name.trim(), email: email.trim(), mobile: mobile.trim() || null },
        }),
      "Details saved",
    );
    if (res.ok) onChanged();
  };

  const resetPwd = async () => {
    const res = await run(() => api(`/api/users/${trainer.user_id}/reset-password`, { method: "POST" }));
    if (res.ok) onTempPassword(res.data);
  };

  const toggleActive = async () => {
    const path = trainer.is_active ? "deactivate" : "activate";
    const res = await run(
      () => api(`/api/trainers/${trainer.trainer_id}/${path}`, { method: "POST" }),
      trainer.is_active ? "Trainer deactivated" : "Trainer reactivated",
    );
    if (res.ok) {
      setDeactivating(false);
      onChanged();
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={trainer.full_name}
      subline={`${trainer.trainer_code}${trainer.is_active ? "" : " · Inactive"}`}
      actions={
        <Button variant="contained" disabled={busy || !dirty} onClick={save}>
          {busy ? "Saving…" : "Save details"}
        </Button>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} fullWidth />
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} fullWidth />
        <TextField label="Mobile" type="tel" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} fullWidth />
      </Box>

      <Section title="Batches">
        {trainer.batches?.length ? (
          <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 2 }}>
            {trainer.batches.map((b) => (
              <Typography component="li" variant="body1" key={b.batch_id}>
                <BatchLabel batchId={b.batch_id} name={b.name} />
              </Typography>
            ))}
          </Box>
        ) : (
          <Typography variant="body1" color="text.secondary">
            Not on a batch yet. Add trainers to a batch from Batches.
          </Typography>
        )}
      </Section>

      <Section title="Account">
        {trainer.is_active ? (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
            <Button variant="outlined" disabled={busy} onClick={resetPwd}>
              Reset password
            </Button>
            {deactivating ? (
              <Box sx={{ alignSelf: "stretch", display: "flex", flexDirection: "column", gap: 3 }}>
                <Typography variant="body2" color="text.secondary">
                  They can't sign in or take roll call. Their past roll calls stay.
                </Typography>
                <HoldToConfirm
                  label="Hold to deactivate"
                  tapLabel="Deactivate trainer"
                  confirmTitle={`Deactivate ${trainer.full_name}?`}
                  confirmBody="They can't sign in or take roll call. You can reactivate them later."
                  confirmLabel="Deactivate"
                  onConfirm={toggleActive}
                />
              </Box>
            ) : (
              <Button onClick={() => setDeactivating(true)} sx={{ color: "status.absent.ink", ml: -4 }}>
                Deactivate trainer
              </Button>
            )}
          </Box>
        ) : (
          <Button variant="outlined" disabled={busy} onClick={toggleActive}>
            Reactivate trainer
          </Button>
        )}
      </Section>
    </Sheet>
  );
}

const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

export default function AdminTrainers() {
  const [params, setParams] = useSearchParams();
  const active = params.get("active") || "true";
  const [q, setQ] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [tempInfo, setTempInfo] = useState(null);
  const state = useApi("/api/trainers", {
    q: q.trim() || undefined,
    active: active === "all" ? undefined : active === "true",
  });

  useEffect(() => {
    document.title = "Trainers · Calibo Attendance";
  }, []);

  const rows = state.data || [];
  const selected = rows.find((r) => r.trainer_id === selectedId) || null;
  const noun = active === "true" ? "active trainer" : active === "false" ? "inactive trainer" : "trainer";

  const batchesCell = (t) =>
    t.batches?.length ? (
      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
        {t.batches.map((b) => (
          <BatchLabel key={b.batch_id} batchId={b.batch_id} name={b.name} />
        ))}
      </Box>
    ) : (
      <Box component="span" sx={{ color: "text.secondary" }}>
        Not on a batch
      </Box>
    );

  return (
    <>
      <PageHeader
        title="Trainers"
        subline={state.data ? `${plural(rows.length, noun)}${q.trim() ? " match" : ""}` : " "}
        actions={
          <Button variant="contained" startIcon={<Plus size={18} strokeWidth={1.5} aria-hidden />} onClick={() => setAddOpen(true)}>
            Add trainer
          </Button>
        }
      />
      <FilterBar>
        <Segmented
          label="Trainer status"
          value={active}
          onChange={(v) => setParams(v === "true" ? {} : { active: v }, { replace: true })}
          options={[
            { value: "true", label: "Active" },
            { value: "false", label: "Inactive" },
            { value: "all", label: "All" },
          ]}
        />
        <TextField
          label="Search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name, code or email"
          sx={{ flex: { xs: "1 1 100%", lg: "0 1 280px" } }}
        />
      </FilterBar>
      <Async state={state} loading={<LoadingRows rows={4} height={56} label="Loading trainers" />}>
        {() =>
          rows.length ? (
            <DataTable
              label="Trainers"
              rows={rows}
              rowKey={(t) => t.trainer_id}
              onRowClick={(t) => setSelectedId(t.trainer_id)}
              columns={[
                { key: "name", label: "Trainer", render: (t) => <CellStack primary={t.full_name} secondary={t.trainer_code} /> },
                { key: "email", label: "Email", render: (t) => <Box component="span" sx={{ overflowWrap: "anywhere" }}>{t.email}</Box> },
                { key: "mobile", label: "Mobile", nowrap: true, render: (t) => t.mobile || <Box component="span" sx={{ color: "text.secondary" }}>–</Box> },
                { key: "batches", label: "Batches", render: batchesCell },
                ...(active === "all" ? [{ key: "status", label: "Status", render: (t) => (t.is_active ? "Active" : <Tag label="Inactive" />) }] : []),
              ]}
              card={(t) => ({
                primary: t.full_name,
                secondary: (
                  <Typography variant="body2" color="text.secondary" component="div" sx={{ mt: 0.5, display: "flex", flexWrap: "wrap", columnGap: 3, rowGap: 0.5 }}>
                    {t.batches?.length ? t.batches.map((b) => <BatchLabel key={b.batch_id} batchId={b.batch_id} name={b.name} />) : <span>Not on a batch</span>}
                  </Typography>
                ),
                end: !t.is_active ? <Tag label="Inactive" /> : undefined,
              })}
            />
          ) : q.trim() ? (
            <EmptyState action={{ label: "Clear search", onClick: () => setQ("") }}>No trainers match “{q.trim()}”. Check the spelling.</EmptyState>
          ) : active === "false" ? (
            <EmptyState>Trainers you deactivate will appear here, with a way to bring them back.</EmptyState>
          ) : (
            <EmptyState action={{ label: "Add trainer", onClick: () => setAddOpen(true) }}>
              Trainers will appear here with the batches they take.
            </EmptyState>
          )
        }
      </Async>
      <AddTrainerSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={(res) => {
          setAddOpen(false);
          setTempInfo({ full_name: res.trainer.full_name, email: res.trainer.email, temp_password: res.temp_password });
          state.reload();
        }}
      />
      {selected && (
        <TrainerSheet
          key={`${selected.trainer_id}-${selected.is_active}`}
          trainer={selected}
          onClose={() => setSelectedId(null)}
          onChanged={() => state.reload()}
          onTempPassword={(info) => {
            setSelectedId(null);
            setTempInfo(info);
          }}
        />
      )}
      <TempPasswordSheet info={tempInfo} who="trainer" onClose={() => setTempInfo(null)} />
    </>
  );
}
