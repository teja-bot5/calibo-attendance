// Trainer · Profile (V5TProfile*). The profile card (banner, initials, name, @username · Trainer, stats:
// batches, learners, this month's %), then links: requests to admin, notifications, reports,
// change password. Wide screens add "Your details" and the batches taught.
// Data: /api/batches, /api/dashboard/trainer (month_all from attendance_calc).
import { useState } from "react";
import Box from "@mui/material/Box";
import Sheet from "../../ui/Sheet";
import Typography from "@mui/material/Typography";
import { BarChart3, Bell, IdCard, KeyRound, LayoutGrid, PencilLine, UserRound } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import ProfileCard, { ProfileLinks } from "../../ui/ProfileCard";
import { SectionHead } from "../../ui/bits";
import { Panel } from "../../ui/Cards";
import { ErrorState, HeroSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { useAuth } from "../../lib/auth";
import { clockLabel, weekdaysLabel } from "../../lib/dates";
import { pct } from "../../lib/labels";

function Details({ user, batches }) {
  const rows = [
    ["Username", user.username || "–"],
    ["Email", user.email || "–"],
    ["Mobile", user.mobile || "–"],
    ...batches.map((b) => [b.code, `${b.name} · ${[weekdaysLabel(b.weekdays_today), clockLabel(b.class_start_time)].filter(Boolean).join(" ")}`]),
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
        To correct these details, contact the academy admin.
      </Typography>
    </>
  );
}

export default function TrainerProfile() {
  const { user } = useAuth();
  const mode = useMode();
  const batches = useApi("/api/batches");
  const dash = useApi("/api/dashboard/trainer");
  const wide = mode !== "phone";
  const [details, setDetails] = useState(false);


  const active = (batches.data || []).filter((b) => b.status === "ACTIVE");
  const links = [
    { icon: PencilLine, label: "Requests to admin", to: "/trainer/requests" },
    !wide && { icon: IdCard, label: "Your details", onClick: () => setDetails(true) },
    { icon: Bell, label: "Notifications", to: "/trainer/notifications" },
    { icon: BarChart3, label: "Reports", count: "CSV · Excel", to: "/trainer/reports" },
    { icon: KeyRound, label: "Change password", to: "/account/password" },
  ].filter(Boolean);

  const error = batches.error || dash.error;
  return (
    <>
      <PageHeader title="Profile" />
      {error ? (
        <ErrorState error={error} onRetry={() => { batches.reload(); dash.reload(); }} />
      ) : !batches.data || !dash.data ? (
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
              name={user.full_name}
              handle={[user.username && `@${user.username}`, "Trainer"].filter(Boolean).join(" · ")}
              role="Trainer"
              bellTo="/trainer/notifications"
              stats={[
                { icon: LayoutGrid, value: active.length, label: active.length === 1 ? "Batch" : "Batches" },
                { icon: UserRound, value: active.reduce((n, b) => n + b.learner_count, 0), label: "Learners" },
                { icon: BarChart3, value: pct(dash.data.month_all?.percentage ?? null), label: "This month" },
              ]}
            />
            <ProfileLinks items={links} />
          </Box>
          {wide && (
            <Box component="section" aria-labelledby="details-h" sx={{ minWidth: 0 }}>
              <SectionHead title="Your details" id="details-h" />
              <Panel>
                <Details user={user} batches={active} />
              </Panel>
            </Box>
          )}
        </Box>
      )}
      <Sheet open={details} onClose={() => setDetails(false)} title="Your details">
        <Details user={user} batches={active} />
      </Sheet>
    </>
  );
}
