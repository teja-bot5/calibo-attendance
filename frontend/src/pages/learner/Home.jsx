// Learner · Home. "Was I marked today, and how is my attendance?"
// Today's mark first, then the attendance card (the one moment), then one action: apply for leave.
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import StatusChip from "../../components/StatusChip";
import AttendanceCard, { CardLegend } from "../../components/AttendanceCard";
import EmptyState from "../../components/EmptyState";
import { ErrorState, LoadingBlock } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import InstallPrompt from "../../components/InstallPrompt";
import { useApi } from "../../lib/useApi";
import { monthLabel, thisMonth, todayLongIst } from "../../lib/dates";
import { useAuth } from "../../lib/auth";

function TodayMark({ today }) {
  if (!today.is_class_day) return <Typography variant="body1" color="text.secondary">No class today.</Typography>;
  if (today.status) {
    return (
      <Box sx={{ display: "flex", alignItems: "center", gap: 3, flexWrap: "wrap" }}>
        <Typography variant="body1">Today:</Typography>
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
      Today: not marked yet{today.leave_pending ? " · your leave request is waiting for a decision" : ""}.
    </Typography>
  );
}

export default function LearnerHome() {
  const { user } = useAuth();
  const dash = useApi("/api/dashboard/learner");
  const month = thisMonth();
  const cal = useApi(user?.learner_id ? `/api/attendance/learner/${user.learner_id}/calendar` : null, { month });
  const [installDismissed, setInstallDismissed] = useState(false);

  useEffect(() => {
    document.title = "Home · Calibo Attendance";
  }, []);

  const d = dash.data;
  return (
    <>
      <PageHeader title="Home" subline={d?.batch ? `${d.batch.name} · ${todayLongIst()}` : todayLongIst()} />
      {d && d.batch && !installDismissed && (
        <InstallPrompt onDismiss={() => setInstallDismissed(true)} />
      )}
      {dash.error ? (
        <ErrorState error={dash.error} onRetry={dash.reload} />
      ) : !d ? (
        <LoadingBlock height={360} label="Loading your attendance" />
      ) : !d.batch ? (
        <EmptyState>You aren't in a batch yet. Your attendance card appears here once the admin adds you to one.</EmptyState>
      ) : (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "440px minmax(0, 360px)" }, columnGap: 10, rowGap: 6, alignItems: "start" }}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <TodayMark today={d.today} />
            {cal.data ? (
              <AttendanceCard batchName={d.batch.name} monthLabel={monthLabel(month)} days={cal.data.days} summary={d.summary} countKey={`learner${d.learner_id}`} />
            ) : (
              <LoadingBlock height={340} label="Loading your attendance card" />
            )}
            <CardLegend />
          </Box>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 4, pt: { lg: 10 } }}>
            <Button variant="contained" component={RouterLink} to="/learner/leaves?apply=1" fullWidth>
              Apply for leave
            </Button>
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
