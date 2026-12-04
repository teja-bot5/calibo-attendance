import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { homeFor, useAuth } from "../lib/auth";
import { Button, Field } from "../components/ui";

// Demo shortcuts only show when VITE_SHOW_DEMO_LOGINS=true (turn it off once Calibo uses real data).
const DEMO = import.meta.env.VITE_SHOW_DEMO_LOGINS === "true"
  ? [
      { role: "Admin", email: "admin@calibo.demo" },
      { role: "Trainer", email: "ravi.trainer@calibo.demo" },
      { role: "Learner", email: "priya@calibo.demo" },
    ]
  : [];

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ login: "", password: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homeFor(user.role)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const u = await login(form.login.trim(), form.password);
      navigate(homeFor(u.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh grid lg:grid-cols-[1.1fr_1fr]">
      {/* left: calm editorial intro */}
      <section className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-muted p-12">
        <div className="flex items-center gap-2.5">
          <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
            <rect width="32" height="32" rx="9" fill="#1f1f1f" />
            <path d="M9 16.5l4.5 4.5L23 11.5" fill="none" stroke="#ffc412" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="font-display text-[19px]">Calibo AI Academy</span>
        </div>

        <div className="max-w-md">
          <h1 className="h-display">Attendance, minus the paperwork.</h1>
          <p className="mt-5 text-[18px] leading-7 font-light text-ink-soft">
            Trainers mark a batch in under a minute. Learners see where they stand. Leave goes from request to approved
            without a single WhatsApp message.
          </p>
        </div>

        {/* little "live" card, the one layered element on an otherwise flat page */}
        <div className="card w-72 p-4 rotate-[-2deg]">
          <div className="flex items-center justify-between">
            <span className="label text-ink-soft">DIET Path-2 · Today</span>
            <span className="rounded-full bg-accent px-2 py-0.5 label-sm">Live</span>
          </div>
          <p className="mt-3 font-display text-[44px] leading-none">92<span className="text-[25px]">%</span></p>
          <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-white">
            <span className="bg-present" style={{ width: "78%" }} />
            <span className="bg-late" style={{ width: "8%" }} />
            <span className="bg-leave" style={{ width: "6%" }} />
            <span className="bg-absent" style={{ width: "8%" }} />
          </div>
          <p className="mt-2 label-sm text-ink-soft">Present · Late · On leave · Absent</p>
        </div>
      </section>

      {/* right: the form */}
      <section className="flex items-center justify-center px-6 py-16">
        <form onSubmit={submit} className="w-full max-w-sm" noValidate>
          <p className="label text-ink-soft mb-2 lg:hidden">Calibo AI Academy</p>
          <h2 className="h-lg">Welcome back</h2>
          <p className="mt-2 text-ink-soft">Log in with the email or username the academy gave you.</p>

          <div className="mt-8 space-y-4">
            <Field label="Email or username">
              <input
                className="field" autoComplete="username" autoFocus required
                value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })}
              />
            </Field>
            <Field label="Password">
              <div className="relative">
                <input
                  className="field pr-12" type={show ? "text" : "password"} autoComplete="current-password" required
                  value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
                <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-ink-soft hover:bg-muted" aria-label={show ? "Hide password" : "Show password"}>
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>
          </div>

          {error && <p className="mt-4 text-danger" role="alert">{error}</p>}

          <Button type="submit" className="mt-6 w-full" loading={busy} disabled={!form.login || !form.password}>
            Log in <ArrowRight className="size-4" />
          </Button>
          <p className="mt-4 text-center label text-ink-soft">Forgot your password? Ask the academy admin to reset it.</p>

          {DEMO.length > 0 && (
            <div className="mt-10 border-t border-line pt-6">
              <p className="label text-ink-soft mb-3">Demo accounts · password Calibo@123</p>
              <div className="flex flex-wrap gap-2">
                {DEMO.map((d) => (
                  <button
                    key={d.role} type="button"
                    onClick={() => setForm({ login: d.email, password: "Calibo@123" })}
                    className="rounded-full border border-line px-3 py-1.5 label hover:border-ink"
                  >
                    {d.role}
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
