// Admin · Profile (the phone's 4th tab; same pattern as V5TProfile). The profile card with the
// academy at a glance (active batches, learners, this month's % from /api/dashboard/admin, which
// comes from attendance_calc), then links to the screens that live on the desktop rail, change
// password. Wide screens add "Your details".
import { useState } from "react";
import Box from "@mui/material/Box";
import Sheet from "../../ui/Sheet";
import Typography from "@mui/material/Typography";
import { BarChart3, Bell, CircleUserRound, ClipboardCheck, IdCard, Inbox, KeyRound, Layers, Settings, Users } from "lucide-react";
import PageHeader, { shortName } from "../../ui/PageHeader";
import ProfileCard, { ProfileLinks } from "../../ui/ProfileCard";
import { SectionHead } from "../../ui/bits";
import { Panel } from "../../ui/Cards";
import { ErrorState, HeroSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { useAuth } from "../../lib/auth";
import { pct } from "../../lib/labels";
import { plural } from "./_parts/bits";

function Details({ user }) {
  const rows = [
    ["Username", user.username || "–"],
    ["Email", user.email || "–"],
    ["Mobile", user.mobile || "–"],
    ["Role", "Academy admin"],
  ];
  return (
    <Box component="dl" sx={(t) => ({ m: 0, borderTop: `1px solid ${t.colors.line2}` })}>
      {rows.map(([k, v]) => (
        <Box key={k} sx={(t) => ({ display: "flex", justifyContent: "space-between", gap: 4, py: 3, borderBottom: `1px solid ${t.colors.line2}` })}>
          <Typography component="dt" sx={{ fontSize: 14, color: "muted2", flex: "none" }}>
            {k}
          </Typography>
          <Typography component="dd" sx={{ m: 0, fontSize: 14, fontWeight: 600, textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>
            {v}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

export default function AdminProfile() {
  const { user } = useAuth();
  const mode = useMode();
  const dash = useApi("/api/dashboard/admin");
  const wide = mode !== "phone";
  const [details, setDetails] = useState(false);


  const d = dash.data;
  const reqs = d?.needs_you?.pending_requests || 0;
  const links = [
    { icon: ClipboardCheck, label: "Attendance", to: "/admin/attendance" },
    { icon: Layers, label: "Batches", count: d ? plural(d.people.active_batches, "active batch", "active batches") : undefined, to: "/admin/batches" },
    { icon: Users, label: "Learners", to: "/admin/learners" },
    { icon: CircleUserRound, label: "Trainers", to: "/admin/trainers" },
    { icon: Inbox, label: "Requests", count: reqs ? `${reqs} waiting` : undefined, to: "/admin/leaves?tab=corrections" },
    { icon: BarChart3, label: "Reports", count: "CSV · Excel", to: "/admin/reports" },
    { icon: Settings, label: "Rules & settings", to: "/admin/rules" },
    { icon: Bell, label: "Notifications", to: "/admin/notifications" },
    !wide && { icon: IdCard, label: "Your details", onClick: () => setDetails(true) },
    { icon: KeyRound, label: "Change password", to: "/account/password" },
  ].filter(Boolean);

  return (
    <>
      <PageHeader title="Profile" />
      {dash.error ? (
        <ErrorState error={dash.error} onRetry={dash.reload} />
      ) : !d ? (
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
              name={/\badmin$/i.test(user.full_name.trim()) ? shortName(user.full_name) : user.full_name}
              handle={[user.username && `@${user.username}`, "Admin"].filter(Boolean).join(" · ")}
              role="Admin"
              bellTo="/admin/notifications"
              stats={[
                { icon: Layers, value: d.people.active_batches, label: d.people.active_batches === 1 ? "Batch" : "Batches" },
                { icon: Users, value: d.people.active_learners, label: "Learners" },
                { icon: BarChart3, value: pct(d.month?.percentage ?? null), label: "This month" },
              ]}
            />
            <ProfileLinks items={links} />
          </Box>
          {wide && (
            <Box component="section" aria-labelledby="details-h" sx={{ minWidth: 0 }}>
              <SectionHead title="Your details" id="details-h" />
              <Panel>
                <Details user={user} />
              </Panel>
            </Box>
          )}
        </Box>
      )}
      <Sheet open={details} onClose={() => setDetails(false)} title="Your details">
        <Details user={user} />
      </Sheet>
    </>
  );
}
