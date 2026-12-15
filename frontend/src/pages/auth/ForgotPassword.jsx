// Forgot password: a single-use reset link by email (then "Check your email" with a resend countdown).
// If the person can't open their email, they ask the admin instead (it lands in the admin's Requests).
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import { Mail } from "lucide-react";
import { AuthError, AuthField, AuthFrame, AuthLink, AuthLinks, AuthNote, GoButton } from "../../ui/Auth";
import { api } from "../../lib/api";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_AFTER = 60;

/** "sravani.gutta@mail.com" → "s•••••@mail.com" */
const mask = (email) => {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 1)}•••••@${domain}`;
};

function CheckMail({ email, onResend }) {
  const [left, setLeft] = useState(RESEND_AFTER);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (left <= 0) return undefined;
    const id = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  const resend = async () => {
    setBusy(true);
    const ok = await onResend();
    setBusy(false);
    if (ok) setLeft(RESEND_AFTER);
  };
  return (
    <AuthFrame back="/login" headline={"Check your\nemail"} title="Check your email" sub={null}>
      <div role="status">
        <AuthNote icon={Mail} title={`Link sent to ${mask(email)}`} sub="If it's on an account · expires in 30 minutes · works once" />
      </div>
      <GoButton type="button" href="mailto:">
        Open mail app
      </GoButton>
      <AuthLinks>
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1, flexWrap: "wrap", justifyContent: "center" }}>
          Didn't get it?
          {left > 0 ? (
            <Box component="span" aria-live="polite" sx={{ textDecoration: "underline", textUnderlineOffset: "4px", textDecorationColor: "authUnderline", minHeight: 44, display: "inline-flex", alignItems: "center" }}>
              Resend in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
            </Box>
          ) : (
            <AuthLink onClick={resend}>{busy ? "Sending…" : "Resend link"}</AuthLink>
          )}
        </Box>
        <AuthLink to="/login">Back to sign in</AuthLink>
      </AuthLinks>
    </AuthFrame>
  );
}

function ByEmail({ onSwitch }) {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState(null);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);
  const [busy, setBusy] = useState(false);

  const send = async (to) => {
    try {
      await api("/api/auth/forgot-password", { method: "POST", body: { email: to }, quiet: true });
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  };

  if (sent) return <CheckMail email={sent} onResend={() => send(sent)} />;

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!EMAIL.test(email.trim())) return setFieldError("Enter the email address on your account.");
    setFieldError(null);
    setBusy(true);
    if (await send(email.trim())) setSent(email.trim());
    setBusy(false);
  };

  return (
    <AuthFrame back="/login" headline={"Reset your\npassword"} title="Reset your password" sub="Enter your email. We'll send a link that works once and expires in 30 minutes.">
      <Box component="form" noValidate onSubmit={submit}>
        <AuthField label="Email" type="email" value={email} onChange={(e) => {
            setEmail(e.target.value);
            setFieldError(null);
          }} autoComplete="email" autoCapitalize="none" spellCheck={false} autoFocus error={fieldError} />
        <AuthError>{error}</AuthError>
        <GoButton busy={busy}>{busy ? "Sending…" : "Send reset link"}</GoButton>
      </Box>
      <AuthLinks>
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1, flexWrap: "wrap", justifyContent: "center" }}>
          Can't reach your email? <AuthLink onClick={onSwitch}>Ask the admin</AuthLink>
        </Box>
      </AuthLinks>
    </AuthFrame>
  );
}

function ByAdmin({ onSwitch }) {
  const [login, setLogin] = useState("");
  const [note, setNote] = useState("");
  const [fieldError, setFieldError] = useState(null);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (login.trim().length < 3) return setFieldError("Enter your email or username.");
    setFieldError(null);
    setBusy(true);
    try {
      const res = await api("/api/auth/request-admin-reset", { method: "POST", body: { login: login.trim(), note: note.trim() || null }, quiet: true });
      setSent(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AuthFrame back="/login" headline={"Request\nsent"} title="Request sent" sub={null}>
        <div role="status">
          <AuthNote icon={Mail} title="The admin has your request" sub={`${sent} They will share a temporary password with you.`} />
        </div>
        <AuthLinks>
          <AuthLink to="/login">Back to sign in</AuthLink>
        </AuthLinks>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame back="/login" headline={"Ask the\nadmin"} title="Ask the admin" sub="The admin gets your request and gives you a temporary password.">
      <Box component="form" noValidate onSubmit={submit}>
        <AuthField label="Email or username" value={login} onChange={(e) => {
            setLogin(e.target.value);
            setFieldError(null);
          }} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus error={fieldError} />
        <AuthField label="Note for the admin (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the admin (optional)" inputProps={{ maxLength: 500 }} />
        <AuthError>{error}</AuthError>
        <GoButton busy={busy}>{busy ? "Sending…" : "Ask the admin"}</GoButton>
      </Box>
      <AuthLinks>
        <AuthLink onClick={onSwitch}>Use an email reset link instead</AuthLink>
      </AuthLinks>
    </AuthFrame>
  );
}

export default function ForgotPassword() {
  const [params] = useSearchParams();
  const [viaAdmin, setViaAdmin] = useState(params.get("admin") === "1");
  return viaAdmin ? <ByAdmin onSwitch={() => setViaAdmin(false)} /> : <ByEmail onSwitch={() => setViaAdmin(true)} />;
}
