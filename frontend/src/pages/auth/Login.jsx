// Sign in with email or username + password. Role decides where you land; a temporary password
// sends you to "Set your password" first.
import { useState } from "react";
import { Link as RouterLink, Navigate, useLocation, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AuthLayout from "../../components/AuthLayout";
import { FormError, FormStack, PasswordField } from "../../components/Fields";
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

  const submit = async () => {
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
    } catch (e) {
      setError(e.status === 401 ? "That email/username and password don't match. Check both and try again." : e.message);
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Sign in" hero="Every class, accounted for." subline={notice || "Use the email or username the academy gave you."}>
      <FormStack onSubmit={submit}>
        <TextField
          label="Email or username"
          value={loginId}
          onChange={(e) => setLoginId(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          fullWidth
          autoFocus
          error={Boolean(fieldErrors.login)}
          helperText={fieldErrors.login}
        />
        <Box>
          <PasswordField
            label="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            error={Boolean(fieldErrors.password)}
            helperText={fieldErrors.password}
          />
          <Link component={RouterLink} to="/forgot-password" variant="body2" sx={{ display: "inline-flex", alignItems: "center", minHeight: 44, mt: 1, color: "text.secondary" }}>
            Forgot password?
          </Link>
        </Box>
        <FormError>{error}</FormError>
        <Button type="submit" variant="contained" disabled={busy} fullWidth>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </FormStack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 8 }}>
        No account yet? The academy admin creates it and sends you a temporary password.
      </Typography>
    </AuthLayout>
  );
}
