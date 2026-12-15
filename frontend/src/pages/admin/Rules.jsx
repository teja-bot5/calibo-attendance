// Admin · Rules & settings (V5ASettings). Each panel has its own Save:
//   the three steppers (trainer edit window, backdated leave, late grace) in one PUT /api/settings;
//   class start time per batch (pill picker, PATCH /api/batches/{id} with "HH:MM");
//   who approves leave (leave_approvers: GET /api/settings, saved with PATCH; trainer | admin | both);
//   reset anyone's password (POST /api/users/{id}/reset-password, temporary password shown once).
import { useEffect, useMemo, useState } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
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
import ClockPicker from "./_parts/ClockPicker";
import { SegTabs } from "../../ui/Controls";
import ConfirmSheet from "./_parts/ConfirmSheet";
import TempPassword from "./_parts/TempPassword";
import { plural } from "./_parts/bits";

const RULES = [
  { key: "trainer_correction_window_days", title: "Trainer edit window", help: "Days trainers can still edit a roll call.", unit: (n) => (n === 1 ? "day" : "days"), max: 60 },
  { key: "past_leave_days_allowed", title: "Backdated leave", help: "Days back a learner can apply for leave.", unit: (n) => (n === 1 ? "day" : "days"), max: 60 },
  { key: "late_grace_minutes", title: "Late grace time", help: "A hint only. Trainers still decide.", unit: "min", max: 120 },
];
// leave_approvers in words, with what it means for the admin (leave_service.assert_can_decide).
const APPROVERS = { trainer: "Trainers", admin: "Admin", both: "Both" };
const APPROVER_NOTE = {
  trainer: "The batch's trainers decide. You decide only when a batch has no trainer.",
  admin: "Only the academy admin decides.",
  both: "A trainer or the academy admin can decide. You can revoke.",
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
      <CardHead title="Reset a password" help="For someone who can't reach their email." />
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
        title={who ? `Reset ${who.name}'s password` : ""}
        body="Their old password stops working."
        confirmLabel="Reset password"
        busy={busy}
        onConfirm={reset}
      />
      {temp && <TempPassword people={temp} title="Temporary password" onClose={() => setTemp(null)} />}
    </Panel>
  );
}

// One Save at the foot of a panel: "Not saved yet" on the left once something changed.
function SaveRow({ dirty, busy, onSave, label, note }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 3, mt: 4, flexWrap: "wrap" }}>
      {dirty && <Typography sx={{ fontSize: 12, color: "muted", mr: "auto" }}>{note || "Not saved yet"}</Typography>}
      <Pill dark height={40} disabled={!dirty || busy} onClick={onSave}>
        {busy ? "Saving…" : label}
      </Pill>
    </Box>
  );
}

function Approvers({ settings }) {
  const stored = settings.data?.leave_approvers;
  const [pick, setPick] = useState(stored);
  const { busy, run } = useAction();
  useEffect(() => setPick(stored), [stored]);
  const save = async () => {
    const res = await run(() => api("/api/settings", { method: "PATCH", body: { leave_approvers: pick } }), "Leave approvers saved");
    if (res.ok) settings.reload();
  };
  return (
    <Panel sx={{ p: { xs: 4, lg: 5 } }}>
      <CardHead title="Who approves leave" help="Applies to every batch from the next decision." />
      {stored ? (
        <>
          <SegTabs fill label="Who approves leave" value={pick} onChange={setPick} options={Object.entries(APPROVERS).map(([value, label]) => ({ value, label }))} />
          <Typography sx={{ fontSize: 13, color: "muted2", mt: 2, textWrap: "pretty" }}>{APPROVER_NOTE[pick]}</Typography>
          <SaveRow dirty={pick !== stored} busy={busy} onSave={save} label="Save approvers" />
        </>
      ) : (
        <Typography sx={{ fontSize: 14, color: "muted2" }}>Not reported by the server</Typography>
      )}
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
  const rulesAction = useAction();
  const timesAction = useAction();
  useEffect(() => {
    if (settings.data) setValues({ ...settings.data });
  }, [settings.data]);
  useEffect(() => setTimes({}), [batchesState.data]);

  const batches = (batchesState.data || []).filter((b) => b.status !== "INACTIVE");
  const grace = values?.late_grace_minutes ?? settings.data?.late_grace_minutes ?? 0;
  const rulesDirty = Boolean(values && settings.data && RULES.some((r) => String(values[r.key]) !== String(settings.data[r.key])));
  const startOf = (b) => (b.class_start_time || "09:30").slice(0, 5);
  const changedTimes = batches.filter((b) => times[b.id] && times[b.id] !== startOf(b));

  // The three steppers go in one request.
  const saveRules = async () => {
    const body = { values: Object.fromEntries(RULES.map((r) => [r.key, String(values[r.key])])) };
    const res = await rulesAction.run(() => api("/api/settings", { method: "PUT", body }), "Rules saved");
    if (res.ok) settings.reload();
  };
  const saveTimes = async () => {
    for (const b of changedTimes) {
      const res = await timesAction.run(() => api(`/api/batches/${b.id}`, { method: "PATCH", body: { class_start_time: times[b.id] } }), null);
      if (!res.ok) return;
    }
    batchesState.reload();
    toast(changedTimes.length === 1 ? "Start time saved" : "Start times saved");
  };

  return (
    <>
      <PageHeader title={mode === "phone" ? "Rules" : "Rules & settings"} />
      {settings.error ? (
        <ErrorState error={settings.error} onRetry={settings.reload} />
      ) : !values ? (
        <TableSkeleton rows={5} />
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: { xs: 3, lg: 5 } }}>
          <Panel sx={{ p: { xs: 4, lg: 5 } }}>
            <Box sx={{ display: "grid", gap: { xs: 5, lg: 6 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 700px)": { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" } }}>
              {RULES.map((r) => (
                <Box key={r.key}>
                  <CardHead title={r.title} help={r.help} />
                  <Stepper label={r.title} value={values[r.key]} onChange={(n) => setValues((v) => ({ ...v, [r.key]: String(n) }))} unit={r.unit} max={r.max} />
                </Box>
              ))}
            </Box>
            <SaveRow dirty={rulesDirty} busy={rulesAction.busy} onSave={saveRules} label="Save rules" />
          </Panel>

          <Panel sx={{ p: { xs: 4, lg: 5 } }}>
            <CardHead title="Class start time per batch" help="Late hint = class start + grace time." />
            {batchesState.error ? (
              <ErrorState error={batchesState.error} onRetry={batchesState.reload} />
            ) : (
              <DataTable
                label="Class start time per batch"
                loading={!batchesState.data}
                rows={batches}
                rowKey={(b) => b.id}
                lead={(b) => ({ icon: LayoutGrid, title: mode === "phone" ? <Box component="span" sx={{ whiteSpace: "normal" }}>{b.name}</Box> : b.name, sub: b.status === "ACTIVE" ? b.code : `${b.code} · closed` })}
                leadLabel="Batch"
                leadWidth="1.4fr"
                phoneExtra={(b) =>
                  b.status === "ACTIVE" && (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", mt: 2 }}>
                      <ClockPicker label={`Class start for ${b.name}`} value={times[b.id] || startOf(b)} changed={Boolean(times[b.id] && times[b.id] !== startOf(b))} onChange={(v) => setTimes((t) => ({ ...t, [b.id]: v }))} />
                      <Typography sx={{ fontSize: 12, color: "muted" }}>Late after {clockLabel(addMinutes(times[b.id] || startOf(b), grace))}</Typography>
                    </Box>
                  )
                }
                columns={[
                  {
                    key: "start",
                    label: "Class starts",
                    width: "1.3fr",
                    hide: "phone",
                    render: (b) =>
                      b.status === "ACTIVE" ? (
                        <ClockPicker label={`Class start for ${b.name}`} value={times[b.id] || startOf(b)} changed={Boolean(times[b.id] && times[b.id] !== startOf(b))} onChange={(v) => setTimes((t) => ({ ...t, [b.id]: v }))} />
                      ) : (
                        clockLabel(startOf(b))
                      ),
                  },
                  { key: "late", label: "Late hint after", width: "0.7fr", hide: "phone", render: (b) => <Box component="span" sx={{ fontSize: 14 }}>{clockLabel(addMinutes(times[b.id] || startOf(b), grace))}</Box> },
                ]}
              />
            )}
            <SaveRow
              dirty={changedTimes.length > 0}
              busy={timesAction.busy}
              onSave={saveTimes}
              label="Save start times"
              note={`${plural(changedTimes.length, "start time")} changed. Not saved yet.`}
            />
          </Panel>

          <Box sx={{ display: "grid", gap: { xs: 3, lg: 5 }, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 700px)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } }}>
            <Approvers settings={settings} />
            <ResetPassword />
          </Box>
        </Box>
      )}
    </>
  );
}
