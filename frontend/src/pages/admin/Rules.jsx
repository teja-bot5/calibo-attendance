// Admin · Rules. "What are the academy's attendance and leave rules?"
// Trainer edit window, backdated-leave window, and late grace (all stored as strings in settings).
// Leave approvers come from server config (LEAVE_APPROVERS) with no on-screen toggle.
import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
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
    label: "Trainer edit window",
    help: "How many days after a class day a trainer can still mark or change it. Older days come to you as edit requests.",
    unit: "days",
    min: 0,
    max: 60,
  },
  {
    key: "past_leave_days_allowed",
    label: "Backdated leave",
    help: "How many days back a learner can apply for leave. 0 means today and later only.",
    unit: "days",
    min: 0,
    max: 60,
  },
  {
    key: "late_grace_minutes",
    label: "Late grace",
    help: "After the class start time plus this, roll call hints that someone may be late. Trainers still choose Late themselves.",
    unit: "minutes",
    min: 0,
    max: 120,
  },
];

const days = (n) => `${n} ${Number(n) === 1 ? "day" : "days"}`;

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

  const dirty = Boolean(values && state.data && FIELDS.some((f) => String(values[f.key] ?? "") !== String(state.data[f.key] ?? "")));

  const submit = async () => {
    const fe = {};
    for (const f of FIELDS) {
      const raw = String(values?.[f.key] ?? "").trim();
      const n = Number(raw);
      if (!/^\d+$/.test(raw) || n < f.min || n > f.max) {
        fe[f.key] = `Enter a whole number from ${f.min} to ${f.max}.`;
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

  const d = state.data;
  const summary = d
    ? `Trainers can change a class day for ${days(d.trainer_correction_window_days)}. Leave can go back ${days(d.past_leave_days_allowed)}.`
    : " ";

  return (
    <>
      <PageHeader title="Rules" subline={summary} />
      <Async state={state} loading={<LoadingRows rows={3} height={96} label="Loading rules" />}>
        {() =>
          values && (
            <FormStack onSubmit={submit} sx={{ gap: 0, maxWidth: 880 }}>
              <Box
                component="ul"
                sx={(t) => ({
                  listStyle: "none",
                  m: 0,
                  p: 0,
                  bgcolor: "background.paper",
                  border: `1px solid ${t.palette.divider}`,
                  borderRadius: `${t.radius.card}px`,
                  "& > li + li": { borderTop: `1px solid ${t.palette.divider}` },
                })}
              >
                {FIELDS.map((f) => (
                  <Box
                    component="li"
                    key={f.key}
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) 200px" },
                      alignItems: "start",
                      columnGap: 8,
                      rowGap: 3,
                      p: { xs: 4, lg: 5 },
                    }}
                  >
                    <Box>
                      <Typography component="label" htmlFor={f.key} variant="body1" sx={{ fontWeight: 500, display: "block" }}>
                        {f.label}
                      </Typography>
                      <Typography id={`${f.key}-help`} variant="body2" color="text.secondary" sx={{ mt: 1, maxWidth: "60ch", textWrap: "pretty" }}>
                        {f.help}
                      </Typography>
                    </Box>
                    <TextField
                      id={f.key}
                      type="number"
                      value={values[f.key] ?? ""}
                      onChange={(e) => {
                        setValues((v) => ({ ...v, [f.key]: e.target.value }));
                        setErrors((er) => ({ ...er, [f.key]: undefined }));
                      }}
                      slotProps={{
                        htmlInput: { min: f.min, max: f.max, step: 1, inputMode: "numeric", "aria-describedby": `${f.key}-help`, style: { fontVariantNumeric: "tabular-nums" } },
                        input: {
                          endAdornment: (
                            <InputAdornment position="end">
                              <Typography variant="body2" color="text.secondary">
                                {f.unit}
                              </Typography>
                            </InputAdornment>
                          ),
                        },
                      }}
                      error={Boolean(errors[f.key])}
                      helperText={errors[f.key]}
                      fullWidth
                    />
                  </Box>
                ))}
              </Box>
              <FormError sx={{ mt: 4 }}>{formErr}</FormError>
              <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 4, mt: 6 }}>
                <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "52ch", textWrap: "pretty" }}>
                  Who approves leave (trainer, admin or both) is set on the server, not here.
                </Typography>
                <Button type="submit" variant="contained" disabled={busy || !dirty} sx={{ width: { xs: "100%", sm: "auto" }, px: 8 }}>
                  {busy ? "Saving…" : "Save rules"}
                </Button>
              </Box>
            </FormStack>
          )
        }
      </Async>
    </>
  );
}
