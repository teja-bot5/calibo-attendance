// Learner · Calendar. "What was I marked on each class day?" One month, a day list with the mark,
// holidays and leave in words. Days with no class are listed only when they have a name (a holiday).
import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import StatusChip from "../../components/StatusChip";
import Tag from "../../components/Tag";
import { CardLegend, Hole, dayKind } from "../../components/AttendanceCard";
import EmptyState from "../../components/EmptyState";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { FilterBar, MonthStepper } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { useAuth } from "../../lib/auth";
import { monthLabel, nice, thisMonth, todayIso } from "../../lib/dates";

function DayEnd({ d }) {
  if (d.status) return <StatusChip status={d.status} showLabel size="small" />;
  if (d.leave_pending) return <Tag tone="late" label="Leave waiting" />;
  if (d.is_future) return <Typography variant="body2" color="text.secondary">Coming up</Typography>;
  return <Typography variant="body2" color="text.secondary">Not marked yet</Typography>;
}

export default function LearnerCalendar() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const month = params.get("month") || thisMonth();
  const state = useApi(`/api/attendance/learner/${user.learner_id}/calendar`, { month });

  useEffect(() => {
    document.title = "Calendar · Calibo Attendance";
  }, []);

  const days = state.data ? state.data.days.filter((d) => d.is_class_day || d.holiday_name) : [];
  const tally = (st) => days.filter((d) => d.status === st).length;
  const marked = days.filter((d) => d.status).length;
  const subline = !state.data
    ? undefined
    : marked
      ? [`${tally("PRESENT")} present`, tally("LATE") && `${tally("LATE")} late`, tally("ABSENT") && `${tally("ABSENT")} absent`, tally("ON_LEAVE") && `${tally("ON_LEAVE")} on leave`].filter(Boolean).join(" · ")
      : `Nothing marked in ${monthLabel(month)} yet`;

  return (
    <>
      <PageHeader title="Calendar" subline={subline} />
      <FilterBar>
        <MonthStepper value={month} onChange={(m) => setParams({ month: m }, { replace: true })} allowFuture />
      </FilterBar>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 280px" },
          columnGap: 10,
          rowGap: 6,
          alignItems: "start",
        }}
      >
        <Async state={state} loading={<LoadingRows rows={8} />}>
          {() =>
            !days.length ? (
              <EmptyState>Class days for {monthLabel(month)} will appear here once your batch has classes that month.</EmptyState>
            ) : (
              <ListCard>
                {days.map((d) => (
                  <Row
                    key={d.date}
                    primary={
                      <Box sx={{ display: "flex", alignItems: "center", gap: 3 }}>
                        <Hole kind={dayKind(d)} size={22} />
                        <Typography variant="body1" sx={{ fontWeight: d.date === todayIso() ? 600 : 500 }}>
                          {nice(d.date)}
                          {d.date === todayIso() ? " · today" : ""}
                        </Typography>
                      </Box>
                    }
                    secondary={
                      d.holiday_name || d.is_extra_class || d.half_day_leave ? (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, pl: 8.5 }}>
                          {[d.holiday_name, d.is_extra_class && "Extra class", d.half_day_leave && "Half-day leave"].filter(Boolean).join(" · ")}
                        </Typography>
                      ) : null
                    }
                    end={d.is_class_day ? <DayEnd d={d} /> : <Typography variant="body2" color="text.secondary">No class</Typography>}
                  />
                ))}
              </ListCard>
            )
          }
        </Async>
        <Box sx={{ position: { lg: "sticky" }, top: { lg: 24 } }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            Approved leave and holidays aren't counted against you.
          </Typography>
          <CardLegend />
        </Box>
      </Box>
    </>
  );
}
