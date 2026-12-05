// Change password. Two ways in:
//  - from the account menu (inside the app shell, with a way back), and
//  - forced after signing in with a temporary password (no shell: nothing else works until it's set).
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import AuthLayout from "../../components/AuthLayout";
import PageHeader from "../../components/PageHeader";
import { FormError, FormStack, PasswordField } from "../../components/Fields";
import { api } from "../../lib/api";
import { homeFor, useAuth } from "../../lib/auth";
import { useToast } from "../../lib/toast";
import { checkNewPassword } from "./passwordRules";

function PasswordForm({ forced }) {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const fe = checkNewPassword(pw, confirm);
    if (!current) fe.current = forced ? "Enter the temporary password you signed in with." : "Enter your current password.";
    else if (!fe.pw && current === pw) fe.pw = "Choose a password different from the current one.";
    setFieldErrors(fe);
    setError(null);
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      await api("/api/auth/change-password", { method: "POST", body: { current_password: current, new_password: pw }, quiet: true });
      setUser({ ...user, must_change_password: false });
      toast("Password changed");
      navigate(homeFor(user), { replace: true });
    } catch (e) {
      if (e.status === 400 && /current/i.test(e.message)) setFieldErrors({ current: "That isn't your current password." });
      else setError(e.message);
      setBusy(false);
    }
  };

  return (
    <FormStack onSubmit={submit} sx={{ maxWidth: 400 }}>
      <PasswordField
        label={forced ? "Temporary password" : "Current password"}
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        autoComplete="current-password"
        autoFocus
        error={Boolean(fieldErrors.current)}
        helperText={fieldErrors.current}
      />
      <PasswordField
        label="New password"
        value={pw}
        onChange={(e) => setPw(e.target.value)}
        autoComplete="new-password"
        error={Boolean(fieldErrors.pw)}
        helperText={fieldErrors.pw || "At least 8 characters."}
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
      <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: 2 }}>
        <Button type="submit" variant="contained" disabled={busy} sx={{ flex: { xs: "none", sm: 1 } }}>
          {busy ? "Saving…" : forced ? "Set password and continue" : "Change password"}
        </Button>
        {forced ? (
          <Button onClick={() => logout()} sx={{ minHeight: 48 }}>
            Sign out
          </Button>
        ) : (
          <Button onClick={() => navigate(-1)} sx={{ minHeight: 48 }}>
            Cancel
          </Button>
        )}
      </Box>
    </FormStack>
  );
}

export default function ChangePassword() {
  const { user } = useAuth();
  const forced = Boolean(user?.must_change_password);

  useEffect(() => {
    if (!forced) document.title = "Change password · Calibo Attendance";
  }, [forced]);

  if (forced) {
    return (
      <AuthLayout
        title="Set your own password"
        docTitle="Set your password"
        subline={`Hi ${user.full_name.split(" ")[0]}. You signed in with a temporary password. Choose your own to carry on.`}
      >
        <PasswordForm forced />
      </AuthLayout>
    );
  }

  return (
    <>
      <PageHeader title="Change password" subline={user?.email} />
      <PasswordForm />
    </>
  );
}
