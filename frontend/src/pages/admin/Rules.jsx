// Admin · Rules. "What are the academy's attendance and leave rules?"
// Trainer edit window, backdated-leave window, and late grace (all stored as strings in settings).
// Leave approvers come from server config (LEAVE_APPROVERS) with no on-screen toggle.
import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import { FormError, FormStack } from "../../components/Fields";
import { Async, LoadingRows } from "../../components/States";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";

const FIELDS = [
  {
    key: "trainer_correction_window_days",
    label: "Trainer edit window (days)",
    help: "How many days after a class day a trainer can still mark or change it. Older days go through Edit requests to you.",
    min: 0,
    max: 60,
  },
  {
    key: "past_leave_days_allowed",
    label: "Backdated leave window (days)",
    help: "How many days in the past a learner can apply leave for. Zero allows today and future dates only.",
    min: 0,
    max: 60,
  },
  {
    key: "late_grace_minutes",
    label: "Late grace (minutes)",
    help: "Shown as a hint on the roll call screen after class start time. Trainers still pick Late by hand.",
    min: 0,
    max: 120,
  },
];

export default function AdminRules() {
  const state = useApi("/api/settings");
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [formErr, setFormErr] = useState(null);
  const { busy, run } = useAction();

  useEffect(() => {
    document.title = "Rules · Calibo Attendance";
  }, []);

  useEffect(() => {
    if (state.data) setValues({ ...state.data });
  }, [state.data]);

  const submit = async () => {
    const fe = {};
    for (const f of FIELDS) {
      const raw = String(values?.[f.key] ?? "").trim();
      const n = Number(raw);
      if (!/^\d+$/.test(raw) || n < f.min || n > f.max) {
        fe[f.key] = `Enter a whole number between ${f.min} and ${f.max}.`;
      }
    }
    setErrors(fe);
    setFormErr(null);
    if (Object.keys(fe).length) return;
    const res = await run(
      () => api("/api/settings", { method: "PUT", body: { values }, quiet: true }),
      "Rules saved",
    );
    if (res.ok) state.setData(res.data);
    else setFormErr(res.error.message);
  };

  return (
    <>
      <PageHeader title="Rules" subline="Policies applied across every batch's register and leave requests." />
      <Box sx={{ maxWidth: 560 }}>
        <Async state={state} loading={<LoadingRows rows={3} height={88} />}>
          {() =>
            values && (
              <Box
                sx={(t) => ({
                  bgcolor: "background.paper",
                  border: `1px solid ${t.palette.divider}`,
                  borderRadius: `${t.radius.card}px`,
                  p: { xs: 5, lg: 6 },
                })}
              >
                <FormStack onSubmit={submit}>
                  {FIELDS.map((f) => (
                    <TextField
                      key={f.key}
                      label={f.label}
                      type="number"
                      value={values[f.key] ?? ""}
                      onChange={(e) => {
                        setValues((v) => ({ ...v, [f.key]: e.target.value }));
                        setErrors((er) => ({ ...er, [f.key]: undefined }));
                      }}
                      slotProps={{ htmlInput: { min: f.min, max: f.max, step: 1 } }}
                      error={Boolean(errors[f.key])}
                      helperText={errors[f.key] || f.help}
                      fullWidth
                    />
                  ))}
                  <FormError>{formErr}</FormError>
                  <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                    <Button type="submit" variant="contained" disabled={busy} sx={{ width: { xs: "100%", sm: "auto" }, px: 7 }}>
                      {busy ? "Saving…" : "Save rules"}
                    </Button>
                  </Box>
                </FormStack>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 5 }}>
                  Who approves leave (trainer, admin, or both) is set in the server configuration so trainers cannot toggle it.
                </Typography>
              </Box>
            )
          }
        </Async>
      </Box>
    </>
  );
}
