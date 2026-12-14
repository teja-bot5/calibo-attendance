// Admin · Rules & settings (V5ASettings). Steppers for the trainer edit window, backdated leave and
// late grace (PUT /api/settings, stored as strings); class start time per batch (PATCH /api/batches/{id});
// who approves leave (server config LEAVE_APPROVERS, read-only, no toggle); reset anyone's password
// (POST /api/users/{id}/reset-password, temporary password shown once).
import { useEffect, useMemo, useState } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import InputBase from "@mui/material/InputBase";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { LayoutGrid, Search } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import { Panel } from "../../ui/Cards";
import { Icon, Pill } from "../../ui/bits";
import { ErrorState, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction, useToast } from "../../lib/toast";
import { clockLabel } from "../../lib/dates";
import Stepper from "./_parts/Stepper";
import ConfirmSheet from "./_parts/ConfirmSheet";
import TempPassword from "./_parts/TempPassword";
import { plural } from "./_parts/bits";

const RULES = [
  { key: "trainer_correction_window_days", title: "Trainer edit window", help: "How long after a class day trainers can still change its roll call.", unit: (n) => (n === 1 ? "day" : "days"), max: 60 },
  { key: "past_leave_days_allowed", title: "Backdated leave", help: "How many days back a learner can apply for leave. 0 means today on.", unit: (n) => (n === 1 ? "day" : "days"), max: 60 },
  { key: "late_grace_minutes", title: "Late grace time", help: "A hint only: rows show “late” after this. Trainers still decide.", unit: "min", max: 120 },
];
// LEAVE_APPROVERS (read-only) in words, with what it means for the admin (leave_service.assert_can_decide).
const APPROVERS = { trainer: "Trainers", admin: "Admins", both: "Trainers and admins" };
const APPROVER_NOTE = {
  trainer: "The batch's trainers decide. You decide only when a batch has no active trainer; you can always revoke.",
  admin: "Only admins decide. Trainers see each request and your decision.",
  both: "A batch's trainers and any admin can decide. You can also revoke an approved leave.",
};
const addMinutes = (hhmm, m) => {
  const [h, mm] = hhmm.split(":").map(Number);
  const t = (h * 60 + mm + Number(m || 0)) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

function CardHead({ title, help, children }) {
  return (
    <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 3, mb: 4 }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography component="h2" sx={{ fontSize: { xs: 17, lg: 19 }, fontWeight: 700 }}>
          {title}
        </Typography>
        {help && <Typography sx={{ fontSize: 13, color: "muted2", mt: 0.5, textWrap: "pretty" }}>{help}</Typography>}
      </Box>
      {children}
    </Box>
  );
}

function ResetPassword() {
  const learners = useApi("/api/learners");
  const trainers = useApi("/api/trainers");
  const [who, setWho] = useState(null);
  const [asking, setAsking] = useState(false);
  const [temp, setTemp] = useState(null);
  const { busy, run } = useAction();
  const people = useMemo(
    () =>
      [
        ...(trainers.data || []).map((t) => ({ id: t.user_id, name: t.full_name, email: t.email, kind: "Trainer", code: t.trainer_code, active: t.is_active })),
        ...(learners.data || []).map((l) => ({ id: l.user_id, name: l.full_name, email: l.email, kind: "Learner", code: l.learner_code, active: l.is_active })),
      ].filter((p) => p.active),
    [learners.data, trainers.data],
  );
  const reset = async () => {
    const res = await run(() => api(`/api/users/${who.id}/reset-password`, { method: "POST" }), `Password reset for ${who.name}`);
    if (res.ok) {
      setAsking(false);
      setTemp([{ full_name: who.name, email: who.email, temp_password: res.data.temp_password }]);
      setWho(null);
    }
  };
  return (
    <Panel sx={{ p: { xs: 4, lg: 5 } }}>
      <CardHead title="Reset a password" help="For a trainer or learner who can't reach their email. They choose a new password at first sign-in." />
      <Box sx={{ display: "flex", gap: 2, alignItems: "center" }}>
        <Autocomplete
          options={people}
          value={who}
          onChange={(_, v) => setWho(v)}
          loading={!learners.data || !trainers.data}
          getOptionLabel={(p) => p.name}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          filterOptions={(opts, { inputValue }) => {
            const q = inputValue.trim().toLowerCase();
            return (q ? opts.filter((p) => `${p.name} ${p.email} ${p.code}`.toLowerCase().includes(q)) : opts).slice(0, 30);
          }}
          renderOption={({ key, ...props }, p) => (
            <Box component="li" key={key} {...props} sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start !important" }}>
              <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{p.name}</Typography>
              <Typography sx={{ fontSize: 12, color: "muted" }}>
                {p.kind} · {p.email}
              </Typography>
            </Box>
          )}
          sx={{ flex: 1, minWidth: 0 }}
          renderInput={(params) => (
            <TextField
              {...params}
              placeholder="Search any user"
              aria-label="Search any user"
              slotProps={{ input: { ...params.InputProps, startAdornment: <Box sx={{ display: "flex", pl: 1, color: "muted" }}><Icon as={Search} size={16} /></Box> } }}
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: 999, height: 48, py: "0 !important" } }}
            />
          )}
        />
        <Pill dark height={44} disabled={!who} onClick={() => setAsking(true)}>
          Reset
        </Pill>
      </Box>
      <ConfirmSheet
        open={asking}
        onClose={() => setAsking(false)}
        title={who ? `Reset ${who.name}'s password?` : ""}
        body="Their current password stops working. You'll see a temporary password once, to share with them."
        confirmLabel="Reset password"
        busy={busy}
        onConfirm={reset}
      />
      {temp && <TempPassword people={temp} title="Temporary password" onClose={() => setTemp(null)} />}
    </Panel>
  );
}

export default function AdminRules() {
  const mode = useMode();
  const toast = useToast();
  const settings = useApi("/api/settings");
  const batchesState = useApi("/api/batches");
  const [values, setValues] = useState(null);
  const [times, setTimes] = useState({});
  const { busy, run } = useAction();
  useEffect(() => {
    if (settings.data) setValues({ ...settings.data });
  }, [settings.data]);
  useEffect(() => setTimes({}), [batchesState.data]);

  const batches = (batchesState.data || []).filter((b) => b.status !== "INACTIVE");
  const grace = values?.late_grace_minutes ?? settings.data?.late_grace_minutes ?? 0;
  const rulesDirty = Boolean(values && settings.data && RULES.some((r) => String(values[r.key]) !== String(settings.data[r.key])));
  const changedTimes = batches.filter((b) => times[b.id] && times[b.id] !== b.class_start_time);
  const dirty = rulesDirty || changedTimes.length > 0;

  const save = async () => {
    if (rulesDirty) {
      const res = await run(() => api("/api/settings", { method: "PUT", body: { values: Object.fromEntries(RULES.map((r) => [r.key, String(values[r.key])])) } }), null);
      if (!res.ok) return;
      settings.reload();
    }
    for (const b of changedTimes) {
      const res = await run(() => api(`/api/batches/${b.id}`, { method: "PATCH", body: { class_start_time: times[b.id] } }), null);
      if (!res.ok) return;
    }
    if (changedTimes.length) batchesState.reload();
    toast("Changes saved");
  };

  const saveBtn = (
    <Pill dark height={40} disabled={!dirty || busy} onClick={save}>
      {busy ? "Saving…" : "Save changes"}
    </Pill>
  );

  return (
    <>
      <PageHeader title={mode === "phone" ? "Rules" : "Rules & settings"} />
      {settings.error ? (
        <ErrorState error={settings.error} onRetry={settings.reload} />
      ) : !values ? (
        <TableSkeleton rows={5} />
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: { xs: 3, lg: 5 } }}>
          <Box sx={{ display: "grid", gap: { xs: 3, lg: 5 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 700px)": { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" } }}>
            {RULES.map((r) => (
              <Panel key={r.key} sx={{ p: { xs: 4, lg: 5 } }}>
                <CardHead title={r.title} help={r.help} />
                <Stepper label={r.title} value={values[r.key]} onChange={(n) => setValues((v) => ({ ...v, [r.key]: String(n) }))} unit={r.unit} max={r.max} />
              </Panel>
            ))}
          </Box>

          <Panel sx={{ p: { xs: 4, lg: 5 } }}>
            <CardHead title="Class start time per batch" help={mode === "phone" ? undefined : "The late hint starts after class start plus the grace time."}>
              {mode !== "phone" && saveBtn}
            </CardHead>
            {batchesState.error ? (
              <ErrorState error={batchesState.error} onRetry={batchesState.reload} />
            ) : (
              <DataTable
                label="Class start time per batch"
                loading={!batchesState.data}
                rows={batches}
                rowKey={(b) => b.id}
                lead={(b) => ({ icon: LayoutGrid, title: b.name, sub: b.status === "ACTIVE" ? b.code : `${b.code} · closed` })}
                leadLabel="Batch"
                leadWidth="1.6fr"
                trail="start"
                columns={[
                  {
                    key: "start",
                    label: "Class starts",
                    width: "1fr",
                    render: (b) =>
                      b.status === "ACTIVE" ? (
                        <InputBase
                          type="time"
                          value={times[b.id] || b.class_start_time}
                          onChange={(e) => e.target.value && setTimes((t) => ({ ...t, [b.id]: e.target.value }))}
                          inputProps={{ "aria-label": `Class start for ${b.name}`, step: 300 }}
                          sx={(t) => ({ height: { xs: 44, lg: 36 }, px: 3, borderRadius: 999, border: `1px solid ${times[b.id] && times[b.id] !== b.class_start_time ? t.colors.ink : t.colors.field}`, fontSize: 14, fontWeight: 600, width: { xs: 112, sm: 132 } })}
                        />
                      ) : (
                        clockLabel(b.class_start_time)
                      ),
                  },
                  { key: "late", label: "Late hint after", width: "0.8fr", hide: "hybrid", render: (b) => <Box component="span" sx={{ fontSize: 14 }}>{clockLabel(addMinutes(times[b.id] || b.class_start_time, grace))}</Box> },
                ]}
              />
            )}
            {mode === "phone" && <Box sx={{ mt: 4, display: "grid" }}>{saveBtn}</Box>}
            {dirty && (
              <Typography sx={{ fontSize: 12, color: "muted", mt: 3 }}>
                {[rulesDirty && "Rules changed", changedTimes.length && `${plural(changedTimes.length, "start time")} changed`].filter(Boolean).join(" · ")}. Not saved yet.
              </Typography>
            )}
          </Panel>

          <Box sx={{ display: "grid", gap: { xs: 3, lg: 5 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 700px)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } }}>
            <Panel sx={{ p: { xs: 4, lg: 5 } }}>
              <CardHead title="Who approves leave" help="Set on the server (LEAVE_APPROVERS), not on this screen. Whoever runs the server can change it." />
              <Typography sx={{ fontSize: 15, fontWeight: 700 }}>{APPROVERS[settings.data?.leave_approvers] || "Not reported by the server"}</Typography>
              {APPROVER_NOTE[settings.data?.leave_approvers] && <Typography sx={{ fontSize: 13, color: "muted2", mt: 1, textWrap: "pretty" }}>{APPROVER_NOTE[settings.data.leave_approvers]}</Typography>}
            </Panel>
            <ResetPassword />
          </Box>
        </Box>
      )}
    </>
  );
}
