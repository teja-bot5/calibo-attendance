// Reset password from the email link (/reset-password?token=…). The link is checked first, so an
// expired link says so before anyone types a new password.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import { AuthError, AuthFrame, AuthLink, AuthLinks, AuthPassword, GoButton, RuleList } from "../../ui/Auth";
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

  const submit = async (e) => {
    e.preventDefault();
    const fe = checkNewPassword(pw, confirm);
    setFieldErrors(fe);
    setError(null);
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      await api("/api/auth/reset-password", { method: "POST", body: { token, new_password: pw }, quiet: true });
      setDone(true);
    } catch (err) {
      if (err.status === 400 || err.status === 422) setLink("bad");
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <AuthFrame headline={"Password\nchanged"} title="Password changed" sub="Sign in with your new password.">
        <GoButton to="/login">
          Sign in
        </GoButton>
      </AuthFrame>
    );
  }

  if (link === "checking") {
    return (
      <AuthFrame headline={"Set a new\npassword"} title="Set a new password" sub="Checking your link…">
        <Box role="status" aria-label="Checking your link">
          <Skeleton variant="rounded" height={54} sx={{ borderRadius: 999, bgcolor: "paper", mb: 4 }} />
          <Skeleton variant="rounded" height={58} sx={{ borderRadius: 999, bgcolor: "paper" }} />
        </Box>
      </AuthFrame>
    );
  }

  if (link !== "ok") {
    return (
      <AuthFrame
        back="/login"
        headline={"Link\nexpired"}
        title="This link doesn't work any more"
        docTitle="Reset link expired"
        sub={
          linkError ||
          (link === "missing" ? "The link is incomplete. Open it again from the email, or ask for a new one." : "Reset links work once and expire after 30 minutes. Ask for a new one.")
        }
      >
        <GoButton to="/forgot-password">
          Send a new link
        </GoButton>
        <AuthLinks>
          <AuthLink to="/login">Back to sign in</AuthLink>
        </AuthLinks>
      </AuthFrame>
    );
  }

  const long = pw.length >= 8 && new TextEncoder().encode(pw).length <= 72;
  return (
    <AuthFrame headline={"Set a new\npassword"} title="Set a new password" sub="After this, the link stops working. Any other reset links we sent you stop working too.">
      <Box component="form" noValidate onSubmit={submit}>
        <AuthPassword label="New password" value={pw} onChange={(e) => {
            setPw(e.target.value);
            setFieldErrors((f) => ({ ...f, pw: undefined }));
          }} autoComplete="new-password" autoFocus error={fieldErrors.pw} />
        <AuthPassword
          label="Type it again"
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            setFieldErrors((f) => ({ ...f, confirm: undefined }));
          }}
          autoComplete="new-password"
          error={fieldErrors.confirm}
          note={confirm && confirm === pw ? <MatchNote /> : undefined}
        />
        <RuleList
          rules={[
            { label: "At least 8 characters", ok: long },
            { label: "Both passwords match", ok: Boolean(pw) && pw === confirm },
          ]}
        />
        <AuthError>{error}</AuthError>
        <GoButton busy={busy}>{busy ? "Saving…" : "Save new password"}</GoButton>
      </Box>
    </AuthFrame>
  );
}

export function MatchNote() {
  return (
    <Box component="span" sx={{ fontSize: 13, color: "awayText", px: 3.5, flex: "none" }}>
      Matches
    </Box>
  );
}
