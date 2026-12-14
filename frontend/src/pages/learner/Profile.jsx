// Learner · Profile (V5LProfile*). The profile card (banner, initials, name, @username · batch, role,
// stats from the attendance summary), then: leave history, your details, change password, sign out.
// Read-only: the academy admin corrects details. No emergency contact (we don't store one).
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { BarChart3, Calendar, IdCard, KeyRound, Leaf, LogOut } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import ProfileCard, { ProfileLinks } from "../../ui/ProfileCard";
import Sheet from "../../ui/Sheet";
import { SectionHead } from "../../ui/bits";
import { Panel } from "../../ui/Cards";
import { ErrorState, HeroSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { useAuth } from "../../lib/auth";
import { nice } from "../../lib/dates";
import { pct } from "../../lib/labels";

const long = { day: "numeric", month: "short", year: "numeric" };

function Details({ p, user }) {
  const rows = [
    ["Learner ID", p.learner_code],
    ["Username", user.username || "–"],
    ["Email", p.email || user.email || "–"],
    ["Mobile", p.mobile || "–"],
    ["Joined", p.joining_date ? nice(p.joining_date, long) : "–"],
    ...p.history.map((h) => [
      p.history.length > 1 ? "Batch" : "Batch",
      `${h.batch_name} · ${h.end_date ? `${nice(h.start_date, long)} – ${nice(h.end_date, long)}` : `since ${nice(h.start_date, long)}`}`,
    ]),
  ];
  return (
    <>
      <Box component="dl" sx={(t) => ({ m: 0, borderTop: `1px solid ${t.colors.line2}` })}>
        {rows.map(([k, v], i) => (
          <Box key={`${k}${i}`} sx={(t) => ({ display: "flex", justifyContent: "space-between", gap: 4, py: 3, borderBottom: `1px solid ${t.colors.line2}` })}>
            <Typography component="dt" sx={{ fontSize: 14, color: "muted2", flex: "none" }}>
              {k}
            </Typography>
            <Typography component="dd" sx={{ m: 0, fontSize: 14, fontWeight: 600, textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>
              {v}
            </Typography>
          </Box>
        ))}
      </Box>
      <Typography variant="body2" sx={{ mt: 4 }}>
        Something wrong? The academy admin can correct it.
      </Typography>
    </>
  );
}

export default function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const mode = useMode();
  const state = useApi(`/api/learners/${user.learner_id}`);
  const dash = useApi("/api/dashboard/learner");
  const leaves = useApi("/api/leaves");
  const [details, setDetails] = useState(false);
  const p = state.data;
  const d = dash.data;
  const s = d?.summary;
  const wide = mode !== "phone";

  const signOut = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const links = [
    { icon: Leaf, label: "Leave history", count: leaves.data ? leaves.data.length : undefined, to: "/learner/leaves" },
    !wide && { icon: IdCard, label: "Your details", onClick: () => setDetails(true) },
    { icon: KeyRound, label: "Change password", to: "/account/password" },
    { icon: LogOut, label: "Sign out", onClick: signOut },
  ].filter(Boolean);

  return (
    <>
      <PageHeader title="Profile" hideBell />
      {state.error || dash.error ? (
        <ErrorState error={state.error || dash.error} onRetry={() => { state.reload(); dash.reload(); }} />
      ) : !p || !d ? (
        <HeroSkeleton height={{ xs: 360, lg: 420 }} />
      ) : (
        <Box
          sx={{
            display: "grid",
            gap: { xs: 2, sm: 6, lg: 7 },
            gridTemplateColumns: "minmax(0, 1fr)",
            "@container (min-width: 820px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" },
            alignItems: "start",
            maxWidth: 1280,
          }}
        >
          <Box sx={{ minWidth: 0, maxWidth: { xs: "none", sm: 720 } }}>
            <ProfileCard
              name={p.full_name}
              handle={[user.username && `@${user.username}`, d.batch?.name].filter(Boolean).join(" · ")}
              role="Learner"
              bellTo="/learner/notifications"
              stats={[
                { icon: Calendar, value: pct(s?.percentage ?? null), label: "Attendance" },
                { icon: Leaf, value: s?.on_leave ?? 0, label: "Leave days" },
                { icon: BarChart3, value: s?.countable_days ?? 0, label: "Class days" },
              ]}
            />
            <ProfileLinks items={links} />
          </Box>
          {wide && (
            <Box component="section" aria-labelledby="details-h" sx={{ minWidth: 0 }}>
              <SectionHead title="Your details" id="details-h" />
              <Panel>
                <Details p={p} user={user} />
              </Panel>
            </Box>
          )}
        </Box>
      )}
      {p && (
        <Sheet open={details} onClose={() => setDetails(false)} title="Your details">
          <Details p={p} user={user} />
        </Sheet>
      )}
    </>
  );
}
