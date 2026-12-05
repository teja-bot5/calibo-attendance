// Admin · Trainers. "Who teaches here, and which batches do they cover?"
// Add trainer (shows temp password once), edit details, reset password, and deactivate (HoldToConfirm).
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Check, Copy, MoreVertical } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag from "../../components/Tag";
import HoldToConfirm from "../../components/HoldToConfirm";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { FilterBar, Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";

function TempPasswordSheet({ info, onClose }) {
  const [copied, setCopied] = useState(false);
  if (!info) return <Sheet open={false} onClose={onClose} title="" />;
  const copy = async () => {
    await navigator.clipboard.writeText(info.temp_password);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Temporary password created"
      subline="Shown once. Share it so the trainer can sign in and set a new password."
      actions={
        <Button variant="contained" onClick={onClose}>
          Done
        </Button>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <Box sx={(t) => ({ p: 4, bgcolor: "sunken", borderRadius: `${t.radius.control}px` })}>
          <Typography variant="body1" sx={{ fontWeight: 500 }}>
            {info.full_name}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {info.email}
          </Typography>
          <Typography variant="figure" component="p" sx={{ mt: 3, userSelect: "all" }}>
            {info.temp_password}
          </Typography>
        </Box>
        <Button
          variant="outlined"
          onClick={copy}
          startIcon={copied ? <Check size={18} strokeWidth={1.5} aria-hidden /> : <Copy size={18} strokeWidth={1.5} aria-hidden />}
          sx={{ alignSelf: "flex-start" }}
        >
          {copied ? "Copied" : "Copy password"}
        </Button>
      </Box>
    </Sheet>
  );
}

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
    if (name.trim().length < 2) fe.name = "Enter full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fe.email = "Enter a valid email address.";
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
      subline="Creates an account with a one-time temporary password."
      actions={
        <Button variant="contained" disabled={busy} onClick={submit}>
          {busy ? "Adding…" : "Add trainer"}
        </Button>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={Boolean(errors.name)} helperText={errors.name} fullWidth />
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={Boolean(errors.email)} helperText={errors.email} fullWidth />
        <TextField label="Mobile (optional)" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="9848000001" fullWidth />
        <TextField label="Username (optional)" value={username} onChange={(e) => setUsername(e.target.value)} fullWidth />
      </Box>
    </Sheet>
  );
}

function TrainerSheet({ trainer, onClose, onChanged, onTempPassword }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [deactivateMode, setDeactivateMode] = useState(false);
  const { busy, run } = useAction();

  useEffect(() => {
    if (!trainer) return;
    setName(trainer.full_name);
    setEmail(trainer.email);
    setMobile(trainer.mobile || "");
    setDeactivateMode(false);
  }, [trainer?.trainer_id]);

  if (!trainer) return <Sheet open={false} onClose={onClose} title="" />;

  const save = async () => {
    const res = await run(
      () =>
        api(`/api/trainers/${trainer.trainer_id}`, {
          method: "PATCH",
          body: { full_name: name.trim(), email: email.trim(), mobile: mobile.trim() || null },
        }),
      "Trainer updated",
    );
    if (res.ok) onChanged();
  };

  const resetPwd = async () => {
    setMenuAnchor(null);
    const res = await run(() => api(`/api/users/${trainer.user_id}/reset-password`, { method: "POST" }), "Temporary password issued");
    if (res.ok) onTempPassword(res.data);
  };

  const toggleActive = async () => {
    setMenuAnchor(null);
    const path = trainer.is_active ? "deactivate" : "activate";
    const res = await run(
      () => api(`/api/trainers/${trainer.trainer_id}/${path}`, { method: "POST" }),
      trainer.is_active ? "Trainer deactivated" : "Trainer reactivated",
    );
    if (res.ok) onChanged();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={trainer.full_name}
      subline={`${trainer.trainer_code} · ${trainer.email}`}
      actions={
        <Button variant="contained" disabled={busy} onClick={save}>
          {busy ? "Saving…" : "Save changes"}
        </Button>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Tag tone={trainer.is_active ? "present" : "neutral"} label={trainer.is_active ? "Active" : "Inactive"} />
          <IconButton aria-label="Trainer actions" onClick={(e) => setMenuAnchor(e.currentTarget)} sx={{ width: 44, height: 44 }}>
            <MoreVertical size={18} strokeWidth={1.5} aria-hidden />
          </IconButton>
          <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
            <MenuItem onClick={resetPwd}>Reset password</MenuItem>
            {trainer.is_active ? (
              <MenuItem
                onClick={() => {
                  setMenuAnchor(null);
                  setDeactivateMode(true);
                }}
                sx={{ color: "status.absent.ink" }}
              >
                Deactivate trainer
              </MenuItem>
            ) : (
              <MenuItem onClick={toggleActive}>Activate trainer</MenuItem>
            )}
          </Menu>
        </Box>

        <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} fullWidth />
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} fullWidth />
        <TextField label="Mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} fullWidth />

        <Box>
          <Typography variant="body2" color="text.secondary">
            Assigned batches
          </Typography>
          <Typography variant="body1" sx={{ mt: 0.5 }}>
            {trainer.batches?.length ? trainer.batches.map((b) => b.name).join(", ") : "None assigned"}
          </Typography>
        </Box>

        {deactivateMode && trainer.is_active && (
          <Box sx={{ pt: 3, borderTop: 1, borderColor: "divider", display: "flex", flexDirection: "column", gap: 3 }}>
            <Typography variant="body2" color="text.secondary">
              Deactivated trainers cannot sign in. Their batch assignments stay in history.
            </Typography>
            <HoldToConfirm
              label="Hold to deactivate trainer"
              tapLabel="Deactivate trainer"
              confirmTitle={`Deactivate ${trainer.full_name}?`}
              confirmBody="They will no longer be able to sign in or take roll call."
              confirmLabel="Deactivate trainer"
              onConfirm={toggleActive}
            />
          </Box>
        )}
      </Box>
    </Sheet>
  );
}

export default function AdminTrainers() {
  const [params, setParams] = useSearchParams();
  const active = params.get("active") || "true";
  const [q, setQ] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [tempInfo, setTempInfo] = useState(null);
  const state = useApi("/api/trainers", {
    q: q.trim() || undefined,
    active: active === "all" ? undefined : active === "true",
  });

  useEffect(() => {
    document.title = "Trainers · Calibo Attendance";
  }, []);

  return (
    <>
      <PageHeader
        title="Trainers"
        subline="Instructors and the batches they take."
        actions={
          <Button variant="contained" onClick={() => setAddOpen(true)} sx={{ display: { xs: "none", md: "inline-flex" } }}>
            Add trainer
          </Button>
        }
      />
      <Button variant="contained" fullWidth onClick={() => setAddOpen(true)} sx={{ display: { md: "none" }, mb: 6 }}>
        Add trainer
      </Button>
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
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search trainers"
          sx={{ minWidth: 220, flex: { xs: "1 1 100%", sm: "0 1 260px" } }}
        />
      </FilterBar>
      <Box sx={{ maxWidth: 840 }}>
        <Async state={state} loading={<LoadingRows rows={4} height={72} />}>
          {(rows) =>
            !rows.length ? (
              <EmptyState action={{ label: "Add trainer", onClick: () => setAddOpen(true) }}>
                No trainers match this filter.
              </EmptyState>
            ) : (
              <ListCard>
                {rows.map((t) => (
                  <Row
                    key={t.trainer_id}
                    onClick={() => setSelected(t)}
                    chevron
                    primary={t.full_name}
                    secondary={`${t.trainer_code} · ${t.email}${t.batches?.length ? ` · ${t.batches.map((b) => b.name).join(", ")}` : ""}`}
                    end={!t.is_active ? <Tag label="Inactive" /> : null}
                  />
                ))}
              </ListCard>
            )
          }
        </Async>
      </Box>
      <AddTrainerSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={(res) => {
          setAddOpen(false);
          setTempInfo({ full_name: res.trainer.full_name, email: res.trainer.email, temp_password: res.temp_password });
          state.reload();
        }}
      />
      <TrainerSheet
        trainer={selected}
        onClose={() => setSelected(null)}
        onChanged={() => {
          setSelected(null);
          state.reload();
        }}
        onTempPassword={(info) => {
          setSelected(null);
          setTempInfo(info);
        }}
      />
      <TempPasswordSheet info={tempInfo} onClose={() => setTempInfo(null)} />
    </>
  );
}
