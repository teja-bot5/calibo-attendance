// Learner · Calendar. "What was I marked on each class day?" One month, a day list with the mark,
// holidays and leave in words. Days with no class are listed only when they have a name (a holiday).
import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import StatusChip from "../../components/StatusChip";
import Tag from "../../components/Tag";
import { Hole, dayKind } from "../../components/AttendanceCard";
import EmptyState from "../../components/EmptyState";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { FilterBar, MonthStepper } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { useAuth } from "../../lib/auth";
import { nice, thisMonth, todayIso } from "../../lib/dates";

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

  return (
    <>
      <PageHeader title="Calendar" />
      <FilterBar>
        <MonthStepper value={month} onChange={(m) => setParams({ month: m }, { replace: true })} allowFuture />
      </FilterBar>
      <Box sx={{ maxWidth: 720 }}>
        <Async state={state} loading={<LoadingRows rows={8} />}>
          {(data) => {
            const days = data.days.filter((d) => d.is_class_day || d.holiday_name);
            if (!days.length) return <EmptyState>No class days this month.</EmptyState>;
            return (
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
            );
          }}
        </Async>
      </Box>
    </>
  );
}
