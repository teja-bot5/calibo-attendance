// Sign in with email or username + password. Role decides where you land; a temporary password
// sends you to "Set a new password" first.
import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import { AuthError, AuthField, AuthFrame, AuthLink, AuthLinks, AuthPassword, GoButton } from "../../ui/Auth";
import { homeFor, useAuth } from "../../lib/auth";

export default function Login() {
  const { user, login, notice } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={user.must_change_password ? "/account/password" : state?.from || homeFor(user)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    const fe = {};
    if (loginId.trim().length < 3) fe.login = "Enter your email or username.";
    if (!password) fe.password = "Enter your password.";
    setFieldErrors(fe);
    setError(null);
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      const u = await login(loginId.trim(), password);
      navigate(u.must_change_password ? "/account/password" : state?.from || homeFor(u), { replace: true });
    } catch (err) {
      setError(err.status === 401 ? "That email/username and password don't match. Check both and try again." : err.message);
      setBusy(false);
    }
  };

  return (
    <AuthFrame
      tall
      phoneSub={Boolean(notice)}
      headline={"Every class day.\nIn one place."}
      title="Welcome back"
      docTitle="Sign in"
      sub={notice || "Use the email or username the academy gave you."}
      topLink={{ label: "Need help?", to: "/forgot-password?admin=1" }}
    >
      <Box component="form" noValidate onSubmit={submit}>
        <AuthField
          label="Email or username"
          value={loginId}
          onChange={(e) => setLoginId(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          error={fieldErrors.login}
        />
        <AuthPassword value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" error={fieldErrors.password} />
        <AuthError>{error}</AuthError>
        <GoButton busy={busy} sx={{ mt: 0.5 }}>
          {busy ? "Signing in…" : "Sign in"}
        </GoButton>
      </Box>
      <AuthLinks>
        <AuthLink to="/forgot-password">Forgot password?</AuthLink>
      </AuthLinks>
    </AuthFrame>
  );
}
