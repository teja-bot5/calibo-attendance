import { Link } from "react-router-dom";
import { ArrowRight, Plus } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { useApi } from "../../lib/useApi";
import { span } from "../../lib/dates";
import { Button, Chip, ErrorBox, LEAVE_TONE, Spinner, Stat } from "../../components/ui";

function Ring({ value }) {
  const pct = value ?? 0;
  const r = 54, c = 2 * Math.PI * r;
  const tone = value == null ? "#b8b8b8" : pct >= 85 ? "#1e8e3e" : pct >= 75 ? "#ffc412" : "#d92d20";
  return (
    <svg viewBox="0 0 128 128" className="size-40" role="img" aria-label={`Attendance ${value == null ? "not available yet" : pct + "%"}`}>
      <circle cx="64" cy="64" r={r} fill="none" stroke="#f5f5f5" strokeWidth="10" />
      <circle cx="64" cy="64" r={r} fill="none" stroke={tone} strokeWidth="10" strokeLinecap="round"
              strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 64 64)"
              style={{ transition: "stroke-dasharray 900ms ease" }} />
      <text x="64" y="70" textAnchor="middle" fontSize="30" fill="#1f1f1f" style={{ fontFamily: "var(--font-display)" }}>
        {value == null ? "—" : `${Math.round(pct)}%`}
      </text>
    </svg>
  );
}

export default function LearnerHome() {
  const { user } = useAuth();
  // TODO(Teja): replace with GET /api/dashboard/learner (adds batch name, course, learner ID, recent days).
  const me = useApi("/api/leaves", { status: "PENDING" });
  const summary = useApi(user.learner_id ? `/api/attendance/summary/${user.learner_id}` : null);
  const s = summary.data;
  const first = user.full_name.split(" ")[0];
  const pending = me.data || [];

  const mood = s?.percentage == null ? "Your attendance shows up after your first marked class."
    : s.percentage >= 85 ? "You're doing great. Keep it going."
    : s.percentage >= 75 ? "You're close to the line. A few more present days will help."
    : "Your attendance is below 75%. Talk to your trainer if something's up.";

  if (me.loading) return <Spinner />;
  return (
    <div>
      <ErrorBox error={me.error || summary.error} onRetry={() => { me.reload(); summary.reload(); }} />
      <section className="flex flex-col-reverse gap-8 md:flex-row md:items-center md:justify-between">
        <div className="max-w-lg">
          <p className="label text-ink-soft mb-2">Hi {first} 👋</p>
          <h1 className="h-display">Your attendance</h1>
          <p className="mt-3 text-[18px] leading-7 font-light text-ink-soft">{mood}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/learner/leaves?apply=1"><Button><Plus className="size-4" /> Apply for leave</Button></Link>
            <Link to="/learner/attendance"><Button variant="secondary">See calendar <ArrowRight className="size-4" /></Button></Link>
          </div>
        </div>
        <div className="self-center"><Ring value={s?.percentage} /></div>
      </section>

      {s && (
        <section className="mt-12 grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat label="Working days" value={s.working_days} />
          <Stat label="Present" value={s.present} tone="ok" />
          <Stat label="Late" value={s.late} tone="warn" hint="Counts as attended" />
          <Stat label="Absent" value={s.absent} tone="bad" />
          <Stat label="On leave" value={s.on_leave} tone="info" hint="Not counted against you" />
        </section>
      )}

      {pending.length > 0 && (
        <section className="mt-12">
          <h2 className="h-sm mb-4">Waiting for approval</h2>
          <ul className="card divide-y divide-line">
            {pending.map((lv) => (
              <li key={lv.id} className="flex items-center justify-between px-4 py-3">
                <span>{span(lv.from_date, lv.to_date)} <span className="text-ink-soft">· {lv.reason}</span></span>
                <Chip tone={LEAVE_TONE[lv.status]}>pending</Chip>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
