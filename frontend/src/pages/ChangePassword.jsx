import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { homeFor, useAuth } from "../lib/auth";
import { Button, Field, PageHeader, useToast } from "../components/ui";

export default function ChangePassword() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [f, setF] = useState({ current_password: "", new_password: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mismatch = f.confirm && f.confirm !== f.new_password;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/change-password", { method: "POST", body: { current_password: f.current_password, new_password: f.new_password } });
      setUser({ ...user, must_change_password: false });
      toast("Password updated");
      navigate(homeFor(user.role));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md">
      <PageHeader eyebrow="Account" title="Change password">
        {user.must_change_password ? "You're using a temporary password. Pick your own to continue." : "At least 8 characters."}
      </PageHeader>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Current password"><input type="password" className="field" autoComplete="current-password" value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} /></Field>
        <Field label="New password" hint="At least 8 characters"><input type="password" className="field" autoComplete="new-password" minLength={8} value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} /></Field>
        <Field label="Confirm new password" error={mismatch && "Doesn't match"}><input type="password" className="field" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></Field>
        {error && <p className="text-danger" role="alert">{error}</p>}
        <Button type="submit" loading={busy} disabled={!f.current_password || f.new_password.length < 8 || f.confirm !== f.new_password}>Update password</Button>
      </form>
    </div>
  );
}
