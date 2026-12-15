// Change password. Two ways in:
//  - from the profile / account menu (inside the app frame, with a way back), and
//  - forced after signing in with a temporary password (the green sign-in look: nothing else works until it's set).
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { AuthError, AuthFrame, AuthLink, AuthLinks, AuthPassword, GoButton, RuleList } from "../../ui/Auth";
import PageHeader from "../../ui/PageHeader";
import { Panel } from "../../ui/Cards";
import { useFrame } from "../../ui/AppFrame";
import { api } from "../../lib/api";
import { homeFor, useAuth } from "../../lib/auth";
import { useToast } from "../../lib/toast";
import { checkNewPassword } from "./passwordRules";
import { MatchNote } from "./ResetPassword";

function usePasswordForm(forced) {
  const { user, setUser, accept } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const fe = checkNewPassword(pw, confirm);
    if (!current) fe.current = forced ? "Enter the temporary password you signed in with." : "Enter your current password.";
    else if (!fe.pw && current === pw) fe.pw = "Choose a password different from the current one.";
    setFieldErrors(fe);
    setError(null);
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      // The reply carries a fresh token: tokens issued before the change are refused from now on.
      const res = await api("/api/auth/change-password", { method: "POST", body: { current_password: current, new_password: pw }, quiet: true });
      const me = res?.access_token ? accept(res) : (setUser({ ...user, must_change_password: false }), user);
      toast("Password changed");
      navigate(homeFor(me), { replace: true });
    } catch (err) {
      if (err.status === 400 && /current/i.test(err.message)) setFieldErrors({ current: "That isn't your current password." });
      else setError(err.message);
      setBusy(false);
    }
  };

  const rules = [
    { label: "At least 8 characters", ok: pw.length >= 8 && new TextEncoder().encode(pw).length <= 72 },
    { label: forced ? "Not the temporary password" : "Not your current password", ok: Boolean(pw) && pw !== current },
    { label: "Both passwords match", ok: Boolean(pw) && pw === confirm },
  ];
  // Typing in a field clears that field's error.
  const typed = (set, key) => (v) => {
    set(v);
    setFieldErrors((f) => (f[key] ? { ...f, [key]: undefined } : f));
  };
  return { current, setCurrent: typed(setCurrent, "current"), pw, setPw: typed(setPw, "pw"), confirm, setConfirm: typed(setConfirm, "confirm"), fieldErrors, error, busy, submit, rules };
}

function Fields({ f, forced }) {
  return (
    <>
      <AuthPassword
        label={forced ? "Temporary password" : "Current password"}
        value={f.current}
        onChange={(e) => f.setCurrent(e.target.value)}
        autoComplete="current-password"
        autoFocus
        error={f.fieldErrors.current}
      />
      <AuthPassword label="New password" value={f.pw} onChange={(e) => f.setPw(e.target.value)} autoComplete="new-password" error={f.fieldErrors.pw} />
      <AuthPassword
        label="Type it again"
        value={f.confirm}
        onChange={(e) => f.setConfirm(e.target.value)}
        autoComplete="new-password"
        error={f.fieldErrors.confirm}
        note={f.confirm && f.confirm === f.pw ? <MatchNote /> : undefined}
      />
      <RuleList rules={f.rules} />
      <AuthError>{f.error}</AuthError>
    </>
  );
}

function Forced() {
  const { logout } = useAuth();
  const f = usePasswordForm(true);
  return (
    <AuthFrame headline={"Set a new\npassword"} title="Set a new password" docTitle="Set your password" sub="First sign-in with a temporary password. Choose your own to continue.">
      <Box component="form" noValidate onSubmit={f.submit}>
        <Fields f={f} forced />
        <GoButton busy={f.busy}>{f.busy ? "Saving…" : "Save and continue"}</GoButton>
      </Box>
      <AuthLinks>
        <AuthLink onClick={() => logout()}>Sign out</AuthLink>
      </AuthLinks>
    </AuthFrame>
  );
}

function InApp() {
  const { role } = useFrame();
  const navigate = useNavigate();
  const f = usePasswordForm(false);
  return (
    <>
      <PageHeader title="Change password" back={`/${role}/profile`} />
      <Panel sx={{ maxWidth: 520, fontFamily: "inherit" }}>
        <Box component="form" noValidate onSubmit={f.submit}>
          <Fields f={f} />
          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
            <Button type="submit" disabled={f.busy} sx={{ flex: 1, minWidth: 180 }}>
              {f.busy ? "Saving…" : "Change password"}
            </Button>
            <Button variant="outlined" onClick={() => navigate(-1)}>
              Cancel
            </Button>
          </Box>
        </Box>
      </Panel>
    </>
  );
}

export default function ChangePassword() {
  const { user } = useAuth();
  return user?.must_change_password ? <Forced /> : <InApp />;
}
