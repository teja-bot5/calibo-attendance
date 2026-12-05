// Trainer · Today. The question: "Which roll call do I still have to take?"
// One primary action: take the next roll call that isn't submitted yet.
import { useEffect } from "react";
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import PenTick from "../../components/PenTick";
import EmptyState from "../../components/EmptyState";
import { Async, LoadingRows } from "../../components/States";
import { GroupTitle, ListCard, Row } from "../../components/ListCard";
import { useApi } from "../../lib/useApi";
import { todayLongIst } from "../../lib/dates";
import { countsText, pct } from "../../lib/labels";

export default function TrainerToday() {
  const state = useApi("/api/dashboard/trainer");
  useEffect(() => {
    document.title = "Today · Calibo Attendance";
  }, []);

  return (
    <>
      <PageHeader title="Today" subline={todayLongIst()} />
      <Async state={state} loading={<LoadingRows rows={3} />}>
        {(d) => {
          const classes = d.today.filter((b) => b.is_class_day);
          const off = d.today.filter((b) => !b.is_class_day);
          const next = classes.find((b) => !b.fully_marked);
          return (
            <Box sx={{ maxWidth: 720 }}>
              {next ? (
                <Box sx={{ mb: 8 }}>
                  <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
                    {classes.filter((b) => !b.fully_marked).length > 1
                      ? `${classes.filter((b) => !b.fully_marked).length} roll calls to take. Next: ${next.name}, class at ${next.class_start_time}.`
                      : `${next.name}, class at ${next.class_start_time}. Not marked yet.`}
                  </Typography>
                  <Button variant="contained" component={RouterLink} to={`/trainer/roll-call/${next.batch_id}`} sx={{ width: { xs: "100%", sm: "auto" }, px: 8 }}>
                    Take roll call
                  </Button>
                </Box>
              ) : classes.length ? (
                <Box sx={{ display: "flex", alignItems: "center", gap: 3, mb: 8 }}>
                  <PenTick size={24} />
                  <Typography variant="body1" sx={{ fontWeight: 500 }}>
                    Every roll call for today is submitted.
                  </Typography>
                </Box>
              ) : null}

              {classes.length > 0 && (
                <>
                  <GroupTitle>Class today</GroupTitle>
                  <ListCard>
                    {classes.map((b) => (
                      <Row
                        key={b.batch_id}
                        to={`/trainer/roll-call/${b.batch_id}`}
                        primary={b.name}
                        secondary={
                          b.fully_marked
                            ? `Submitted · ${countsText(b.counts)}`
                            : b.counts.marked
                              ? `${b.counts.not_marked} of ${b.counts.expected} not marked yet`
                              : `${b.counts.expected} learners · not marked yet`
                        }
                        end={b.fully_marked ? <PenTick size={18} title="Submitted" /> : null}
                      />
                    ))}
                  </ListCard>
                </>
              )}

              {!classes.length && (
                <EmptyState action={{ label: "See this month's history", component: RouterLink, to: "/trainer/history" }}>
                  None of your batches has class today.
                </EmptyState>
              )}

              {d.can_decide_leave && d.pending_leaves > 0 && (
                <>
                  <GroupTitle>Waiting for you</GroupTitle>
                  <ListCard>
                    <Row
                      to="/trainer/leaves"
                      primary={`${d.pending_leaves} leave ${d.pending_leaves === 1 ? "request" : "requests"} to decide`}
                      secondary="From learners in your batches"
                    />
                  </ListCard>
                </>
              )}

              {d.month.length > 0 && (
                <>
                  <GroupTitle>This month so far</GroupTitle>
                  <ListCard>
                    {d.month.map((m) => (
                      <Row
                        key={m.batch_id}
                        to={`/trainer/history?batch=${m.batch_id}`}
                        primary={m.name}
                        secondary={`${m.summary.attended} of ${m.summary.countable_days} marks present or late`}
                        end={
                          <Typography variant="subtitle1" sx={{ fontVariantNumeric: "tabular-nums" }}>
                            {pct(m.summary.percentage)}
                          </Typography>
                        }
                      />
                    ))}
                  </ListCard>
                </>
              )}

              {off.length > 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 6 }}>
                  No class today: {off.map((b) => b.name).join(", ")}.
                </Typography>
              )}
            </Box>
          );
        }}
      </Async>
    </>
  );
}
