// Forgot password: a single-use reset link by email. If the person can't open their email,
// they ask the admin instead (it lands in the admin's Requests with an optional note).
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AuthLayout from "../../components/AuthLayout";
import { FormError, FormStack } from "../../components/Fields";
import { api } from "../../lib/api";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Sent({ message, onBack }) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
      <Typography role="status" variant="body1" sx={{ textWrap: "pretty" }}>
        {message}
      </Typography>
      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
        <Button variant="outlined" component={RouterLink} to="/login">
          Back to sign in
        </Button>
        {onBack && <Button onClick={onBack}>Use a different email</Button>}
      </Box>
    </Box>
  );
}

function ByEmail({ onSwitch }) {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState(null);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);
  const [busy, setBusy] = useState(false);

  if (sent) return <Sent message={sent} onBack={() => setSent(null)} />;

  const submit = async () => {
    setError(null);
    if (!EMAIL.test(email.trim())) return setFieldError("Enter the email address on your account.");
    setFieldError(null);
    setBusy(true);
    try {
      const res = await api("/api/auth/forgot-password", { method: "POST", body: { email: email.trim() }, quiet: true });
      setSent(res.message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <FormStack onSubmit={submit}>
        <TextField
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          fullWidth
          autoFocus
          error={Boolean(fieldError)}
          helperText={fieldError}
        />
        <FormError>{error}</FormError>
        <Button type="submit" variant="contained" disabled={busy} fullWidth>
          {busy ? "Sending…" : "Send reset link"}
        </Button>
      </FormStack>
      <Box sx={{ mt: 8, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 1 }}>
        <Link component="button" type="button" variant="body2" onClick={onSwitch} sx={{ display: "inline-flex", alignItems: "center", minHeight: 44, textAlign: "left", color: "text.secondary" }}>
          Can't open your email? Ask the admin to reset it
        </Link>
        <Link component={RouterLink} to="/login" variant="body2" sx={{ display: "inline-flex", alignItems: "center", minHeight: 44, textAlign: "left", color: "text.secondary" }}>
          Back to sign in
        </Link>
      </Box>
    </>
  );
}

function ByAdmin({ onSwitch }) {
  const [login, setLogin] = useState("");
  const [note, setNote] = useState("");
  const [fieldError, setFieldError] = useState(null);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);
  const [busy, setBusy] = useState(false);

  if (sent) return <Sent message={`${sent} They will share a temporary password with you.`} />;

  const submit = async () => {
    setError(null);
    if (login.trim().length < 3) return setFieldError("Enter your email or username.");
    setFieldError(null);
    setBusy(true);
    try {
      const res = await api("/api/auth/request-admin-reset", {
        method: "POST",
        body: { login: login.trim(), note: note.trim() || null },
        quiet: true,
      });
      setSent(res.message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <FormStack onSubmit={submit}>
        <TextField
          label="Email or username"
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          fullWidth
          autoFocus
          error={Boolean(fieldError)}
          helperText={fieldError}
        />
        <TextField
          label="Note for the admin (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="For example: I lost access to my college email"
          multiline
          minRows={2}
          fullWidth
          slotProps={{ htmlInput: { maxLength: 500 } }}
        />
        <FormError>{error}</FormError>
        <Button type="submit" variant="contained" disabled={busy} fullWidth>
          {busy ? "Sending…" : "Ask the admin"}
        </Button>
      </FormStack>
      <Box sx={{ mt: 8 }}>
        <Link component="button" type="button" variant="body2" onClick={onSwitch} sx={{ display: "inline-flex", alignItems: "center", minHeight: 44, textAlign: "left", color: "text.secondary" }}>
          Use an email reset link instead
        </Link>
      </Box>
    </>
  );
}

export default function ForgotPassword() {
  const [viaAdmin, setViaAdmin] = useState(false);
  return (
    <AuthLayout
      title="Reset your password"
      subline={
        viaAdmin
          ? "The admin gets your request and gives you a temporary password."
          : "We'll email you a link to set a new password. It works once."
      }
    >
      {viaAdmin ? <ByAdmin onSwitch={() => setViaAdmin(false)} /> : <ByEmail onSwitch={() => setViaAdmin(true)} />}
    </AuthLayout>
  );
}
