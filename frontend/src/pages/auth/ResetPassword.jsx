// Reset password from the email link (/reset-password?token=…). The link is checked first, so an
// expired link says so before anyone types a new password.
import { useEffect, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import AuthLayout from "../../components/AuthLayout";
import { FormError, FormStack, PasswordField } from "../../components/Fields";
import { LoadingBlock } from "../../components/States";
import { api } from "../../lib/api";
import { checkNewPassword } from "./passwordRules";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [link, setLink] = useState(token ? "checking" : "missing");
  const [linkError, setLinkError] = useState(null);
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) return;
    api("/api/auth/reset-password/check", { params: { token } })
      .then(() => setLink("ok"))
      .catch((e) => {
        setLink("bad");
        setLinkError(e.status === 0 ? e.message : null);
      });
  }, [token]);

  const submit = async () => {
    const fe = checkNewPassword(pw, confirm);
    setFieldErrors(fe);
    setError(null);
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      await api("/api/auth/reset-password", { method: "POST", body: { token, new_password: pw }, quiet: true });
      setDone(true);
    } catch (e) {
      if (e.status === 400 || e.status === 422) setLink("bad");
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <AuthLayout title="Password changed" subline="Sign in with your new password.">
        <Button variant="contained" component={RouterLink} to="/login" fullWidth>
          Sign in
        </Button>
      </AuthLayout>
    );
  }

  if (link === "checking") {
    return (
      <AuthLayout title="Set a new password" subline="Checking your link…">
        <LoadingBlock height={120} label="Checking your link" />
      </AuthLayout>
    );
  }

  if (link !== "ok") {
    return (
      <AuthLayout
        title="This link doesn't work any more"
        docTitle="Reset link expired"
        subline={
          linkError ||
          (link === "missing"
            ? "The link is incomplete. Open it again from the email, or ask for a new one."
            : "Reset links work once and expire after 30 minutes. Ask for a new one.")
        }
      >
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Button variant="contained" component={RouterLink} to="/forgot-password" fullWidth>
            Send a new link
          </Button>
          <Button component={RouterLink} to="/login" fullWidth>
            Back to sign in
          </Button>
        </Box>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Set a new password" subline="At least 8 characters. After this, the link stops working.">
      <FormStack onSubmit={submit}>
        <PasswordField
          label="New password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          autoComplete="new-password"
          autoFocus
          error={Boolean(fieldErrors.pw)}
          helperText={fieldErrors.pw}
        />
        <PasswordField
          label="Type it again"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          error={Boolean(fieldErrors.confirm)}
          helperText={fieldErrors.confirm}
        />
        <FormError>{error}</FormError>
        <Button type="submit" variant="contained" disabled={busy} fullWidth>
          {busy ? "Saving…" : "Set new password"}
        </Button>
      </FormStack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 8 }}>
        Any other reset links we sent you stop working too.
      </Typography>
    </AuthLayout>
  );
}
