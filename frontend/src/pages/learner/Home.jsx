// Learner · Home. "Was I marked today, and how is my attendance?"
// A greeting, today's mark, then the hero: this month's glass attendance card over the batch's wash,
// earlier months stacked behind it. One action: apply for leave (the ink pill).
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { Plus } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import StatusChip from "../../components/StatusChip";
import { MonthStack } from "../../components/AttendanceCard";
import { HeroWash } from "../../components/HeroWash";
import { MetaChip } from "../../components/Chips";
import EmptyState from "../../components/EmptyState";
import { ErrorState, LoadingBlock } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import InstallPrompt from "../../components/InstallPrompt";
import { useApi } from "../../lib/useApi";
import { greetingIst, nice, todayLongIst } from "../../lib/dates";
import { useAuth } from "../../lib/auth";

// One line under the greeting: the date and today's mark ("Friday, 11 December · ✓ Present").
function TodayMark({ today }) {
  const date = todayLongIst();
  if (!today.is_class_day) {
    return <Typography variant="body1" color="text.secondary">{date} · no class today</Typography>;
  }
  if (today.status) {
    return (
      <Box sx={{ display: "flex", alignItems: "center", columnGap: 3, rowGap: 1, flexWrap: "wrap", minHeight: 24 }}>
        <Typography variant="body1" color="text.secondary">{date} ·</Typography>
        <StatusChip status={today.status} showLabel />
        {today.half_day_leave && (
          <Typography variant="body2" color="text.secondary">
            Half-day leave approved
          </Typography>
        )}
      </Box>
    );
  }
  return (
    <Typography variant="body1" color="text.secondary">
      {date} · not marked yet{today.leave_pending ? ", your leave request is waiting for a decision" : ""}
    </Typography>
  );
}

function ApplyButton({ fullWidth }) {
  return (
    <Button variant="contained" component={RouterLink} to="/learner/leaves?apply=1" fullWidth={fullWidth} startIcon={<Plus size={18} strokeWidth={1.5} aria-hidden />}>
      Apply for leave
    </Button>
  );
}

export default function LearnerHome() {
  const { user } = useAuth();
  const dash = useApi("/api/dashboard/learner");
  const [installDismissed, setInstallDismissed] = useState(false);

  useEffect(() => {
    document.title = "Home · Calibo Attendance";
  }, []);

  const d = dash.data;
  const firstName = (d?.full_name || user?.full_name || "").trim().split(/\s+/)[0];
  const greeting = firstName ? `${greetingIst()}, ${firstName}.` : `${greetingIst()}.`;

  return (
    <>
      <PageHeader
        title={greeting}
        meta={d?.batch ? <MetaChip label={d.batch.name} batchId={d.batch.id} /> : undefined}
        subline={d?.today ? <TodayMark today={d.today} /> : todayLongIst()}
        actions={
          d?.batch ? (
            // Phone: the action sits right under the greeting, above the card, so it's on the first screen.
            <Box sx={{ display: { xs: "flex", lg: "none" } }}>
              <ApplyButton />
            </Box>
          ) : undefined
        }
      />
      {d && d.batch && !installDismissed && <InstallPrompt onDismiss={() => setInstallDismissed(true)} />}
      {dash.error ? (
        <ErrorState error={dash.error} onRetry={dash.reload} />
      ) : !d ? (
        <LoadingBlock height={420} label="Loading your attendance" />
      ) : !d.batch ? (
        <EmptyState>You aren't in a batch yet. Your attendance card appears here once the admin adds you to one.</EmptyState>
      ) : (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "460px minmax(0, 360px)" },
            columnGap: 12,
            rowGap: 6,
            alignItems: "start",
          }}
        >
          <Box sx={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 0 }}>
            <HeroWash batchId={d.batch.id}>
              <MonthStack
                learnerId={user.learner_id}
                firstMonth={d.batch.start_date.slice(0, 7)}
                since={nice(d.batch.start_date, { day: "numeric", month: "short" })}
                summary={d.summary}
                countKey={`learner${d.learner_id}`}
              />
            </HeroWash>
          </Box>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 4, pt: { lg: 0 } }}>
            <Box sx={{ display: { xs: "none", lg: "block" } }}>
              <ApplyButton fullWidth />
            </Box>
            <ListCard>
              {d.pending_leaves > 0 && (
                <Row
                  to="/learner/leaves"
                  primary={`${d.pending_leaves} leave ${d.pending_leaves === 1 ? "request" : "requests"} waiting`}
                  secondary="You'll get a notification when it's decided"
                />
              )}
              <Row to="/learner/calendar" primary="Calendar" secondary="Every class day with its mark" />
            </ListCard>
          </Box>
        </Box>
      )}
    </>
  );
}
