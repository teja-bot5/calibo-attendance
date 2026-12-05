import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { SessionUser, useAuth } from '../../lib/authContext.tsx';
import { useToast } from '../../lib/toastContext.tsx';
import { TactileButton, SecondaryButton } from '../../components/ui/CaliboPrimitives.tsx';
import { AppShell } from '../../components/app/AppShell.tsx';

function getHomePath(role: SessionUser['role']): string {
  if (role === 'ADMIN') return '/admin';
  if (role === 'TRAINER') return '/trainer';
  return '/learner';
}

export function LoginPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(user.mustChangePassword ? '/account/password' : getHomePath(user.role), { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiFetch<{ user: SessionUser }>('/api/auth/login', {
        method: 'POST',
        json: { identifier, password, rememberMe },
      });
      setUser(data.user);
      navigate(data.user.mustChangePassword ? '/account/password' : getHomePath(data.user.role), { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-[400px] mx-auto">
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 text-[17px] font-medium text-[var(--ink)]">
            <span className="w-3 h-3 rounded-full bg-[var(--accent)] border border-[var(--ink)]" />
            <span>Calibo Attendance</span>
          </div>
          <h1 className="text-[28px] leading-[34px] font-[420] tracking-[-0.02em] text-[var(--ink)] mt-4">
            Sign in
          </h1>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-6 space-y-5"
        >
          {error && (
            <div role="alert" className="rounded-[6px] bg-[var(--danger-soft)] border border-[var(--danger)]/30 px-3.5 py-2.5 text-[14px] text-[var(--danger)] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="login-identifier" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
              Email or username
            </label>
            <input
              id="login-identifier"
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="name@calibo.edu"
              className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[15px] text-[var(--ink)]"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPass ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] pl-3 pr-11 text-[15px] text-[var(--ink)]"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-[14px] text-[var(--ink-2)] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded accent-[var(--ink)]"
              />
              <span>Keep me logged in (30 days)</span>
            </label>
          </div>

          <TactileButton type="submit" fullWidth loading={submitting}>
            Sign in
          </TactileButton>
        </form>

        <div className="mt-5 text-center">
          <Link to="/forgot-password" className="text-[14px] text-[var(--ink-2)] hover:text-[var(--ink)] underline underline-offset-4">
            Forgot password
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sentMsg, setSentMsg] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [showAdminBackup, setShowAdminBackup] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [note, setNote] = useState('');
  const [adminSentMsg, setAdminSentMsg] = useState('');

  const handleEmailReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        json: { email },
      });
      setSentMsg(res.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/request-admin-reset', {
        method: 'POST',
        json: { identifier, note },
      });
      setAdminSentMsg(res.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-[420px] mx-auto">
        <div className="mb-6">
          <Link to="/login" className="text-[14px] text-[var(--ink-2)] hover:text-[var(--ink)] underline underline-offset-4">
            Back to sign in
          </Link>
          <h1 className="text-[28px] leading-[34px] font-[420] tracking-[-0.02em] text-[var(--ink)] mt-3">
            Forgot Password
          </h1>
          <p className="text-[14px] text-[var(--ink-2)] mt-1">
            We will send a single-use reset link valid for 30 minutes.
          </p>
        </div>

        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-6 space-y-5">
          {error && (
            <div role="alert" className="rounded-[6px] bg-[var(--danger-soft)] px-3.5 py-2.5 text-[14px] text-[var(--danger)]">
              {error}
            </div>
          )}

          {!showAdminBackup ? (
            sentMsg ? (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 text-[14px] text-[var(--st-present-text)] bg-[var(--st-present-tint)] rounded-[6px] p-3.5">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{sentMsg}</span>
                </div>
                <Link to="/login" className="block text-center text-[14px] text-[var(--ink)] underline underline-offset-4">
                  Return to sign in
                </Link>
              </div>
            ) : (
              <form onSubmit={handleEmailReset} className="space-y-4">
                <div>
                  <label htmlFor="forgot-email" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
                    Registered email
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@calibo.edu"
                    className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[15px]"
                  />
                </div>
                <TactileButton type="submit" fullWidth loading={submitting}>
                  Send reset link
                </TactileButton>
              </form>
            )
          ) : adminSentMsg ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 text-[14px] text-[var(--st-present-text)] bg-[var(--st-present-tint)] rounded-[6px] p-3.5">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{adminSentMsg}</span>
              </div>
              <Link to="/login" className="block text-center text-[14px] text-[var(--ink)] underline underline-offset-4">
                Return to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleAdminRequest} className="space-y-4">
              <p className="text-[14px] text-[var(--ink-2)]">
                Ask the academy admin to issue a temporary password for your account.
              </p>
              <div>
                <label htmlFor="req-id" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
                  Email or username
                </label>
                <input
                  id="req-id"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[15px]"
                />
              </div>
              <div>
                <label htmlFor="req-note" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
                  Optional note
                </label>
                <input
                  id="req-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Cannot access email on phone"
                  className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[15px]"
                />
              </div>
              <TactileButton type="submit" fullWidth loading={submitting}>
                Send request to admin
              </TactileButton>
            </form>
          )}

          <div className="pt-3 border-t border-[var(--rule)] text-center">
            <button
              type="button"
              onClick={() => {
                setShowAdminBackup((v) => !v);
                setError('');
              }}
              className="text-[13px] text-[var(--ink-2)] hover:text-[var(--ink)] underline underline-offset-4 cursor-pointer"
            >
              {showAdminBackup ? 'Use email reset link instead' : 'No access to email? Ask the admin'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { setUser } = useAuth();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [valid, setValid] = useState(false);
  const [error, setError] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setChecking(false);
      setValid(false);
      setError('This reset link is missing.');
      return;
    }
    apiFetch<{ valid: boolean }>(`/api/auth/reset-password/check?token=${encodeURIComponent(token)}`)
      .then(() => setValid(true))
      .catch((err) => {
        setValid(false);
        setError((err as Error).message);
      })
      .finally(() => setChecking(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiFetch<{ user: SessionUser }>('/api/auth/reset-password', {
        method: 'POST',
        json: { token, newPassword },
      });
      setUser(data.user);
      navigate(getHomePath(data.user.role), { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-[400px] mx-auto">
        <h1 className="text-[28px] leading-[34px] font-[420] tracking-[-0.02em] text-[var(--ink)] mb-6">
          Set a new password
        </h1>
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-6">
          {checking ? (
            <p className="text-[14px] text-[var(--ink-2)]">Checking link…</p>
          ) : !valid ? (
            <div className="space-y-4">
              <p className="text-[14px] text-[var(--danger)]">{error || 'This reset link has expired.'}</p>
              <Link to="/forgot-password">
                <TactileButton fullWidth>Send a new link</TactileButton>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && <p className="text-[14px] text-[var(--danger)]">{error}</p>}
              <div>
                <label className="block text-[13px] text-[var(--ink-2)] mb-1.5">New password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[15px]"
                />
              </div>
              <div>
                <label className="block text-[13px] text-[var(--ink-2)] mb-1.5">Confirm new password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[15px]"
                />
              </div>
              <TactileButton type="submit" fullWidth loading={submitting}>
                Save password and sign in
              </TactileButton>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export function ChangePasswordPage() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        json: { currentPassword, newPassword },
      });
      await refreshUser();
      showToast('Password updated.');
      if (user) navigate(getHomePath(user.role), { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Change Password"
      subtitle={
        user?.mustChangePassword
          ? 'Please set your own password before continuing.'
          : 'Choose a password of at least 8 characters.'
      }
    >
      <form
        onSubmit={handleSubmit}
        className="max-w-[520px] rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-6 space-y-5"
      >
        {error && (
          <div role="alert" className="rounded-[6px] bg-[var(--danger-soft)] px-3.5 py-2.5 text-[14px] text-[var(--danger)]">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="cp-cur" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
            Current password
          </label>
          <input
            id="cp-cur"
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[15px]"
          />
        </div>
        <div>
          <label htmlFor="cp-new" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
            New password
          </label>
          <input
            id="cp-new"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[15px]"
          />
        </div>
        <div>
          <label htmlFor="cp-conf" className="block text-[13px] text-[var(--ink-2)] mb-1.5">
            Confirm new password
          </label>
          <input
            id="cp-conf"
            type="password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full h-[44px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[15px]"
          />
        </div>
        <div className="pt-2 flex items-center gap-3">
          <TactileButton type="submit" loading={submitting}>
            Update password
          </TactileButton>
          {!user?.mustChangePassword && (
            <SecondaryButton onClick={() => navigate('/account')}>Cancel</SecondaryButton>
          )}
        </div>
      </form>
    </AppShell>
  );
}

export function ProfilePage() {
  const [data, setData] = useState<{
    profile: {
      code: string;
      name: string;
      email: string;
      username: string | null;
      mobile: string;
      role: string;
    };
    batches: Array<{ batchId: number; code: string; name: string; course: string; status: string; isPrimary?: number; startDate?: string; endDate?: string | null }>;
  } | null>(null);

  useEffect(() => {
    apiFetch<typeof data>('/api/common/profile').then(setData).catch(() => {});
  }, []);

  return (
    <AppShell
      title="User Profile"
      subtitle="Read-only details. Ask the admin to change these."
      primaryAction={
        <Link to="/account/password">
          <SecondaryButton>Change password</SecondaryButton>
        </Link>
      }
    >
      {!data ? (
        <div className="h-40 rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-6 text-[14px] text-[var(--ink-2)]">
          Loading profile…
        </div>
      ) : (
        <div className="max-w-[640px] space-y-8">
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
            {[
              ['Name', data.profile.name],
              ['ID', data.profile.code],
              ['Email', data.profile.email],
              ['Username', data.profile.username || '—'],
              ['Mobile', data.profile.mobile || '—'],
              ['Role', data.profile.role.charAt(0) + data.profile.role.slice(1).toLowerCase()],
            ].map(([label, value]) => (
              <div key={label} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <span className="text-[13px] text-[var(--ink-3)]">{label}</span>
                <span className="text-[15px] text-[var(--ink)] font-medium text-right">{value}</span>
              </div>
            ))}
          </div>

          {data.batches.length > 0 && (
            <div>
              <h2 className="text-[15px] font-[560] text-[var(--ink)] mb-3">
                {data.profile.role === 'TRAINER' ? 'Assigned batches' : 'Batch history'}
              </h2>
              <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
                {data.batches.map((b) => (
                  <div key={b.batchId} className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-[15px] font-medium text-[var(--ink)]">{b.name}</p>
                      <p className="text-[13px] text-[var(--ink-2)]">
                        {b.code} · {b.course}
                      </p>
                    </div>
                    <span className="text-[13px] text-[var(--ink-2)]">
                      {b.isPrimary ? 'Primary trainer' : b.endDate ? `Ended ${b.endDate}` : b.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="md:hidden">
            <Link to="/account/password">
              <SecondaryButton>Change password</SecondaryButton>
            </Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
