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
import { BatchLabel, CountBadge } from "../../components/Chips";
import { useApi } from "../../lib/useApi";
import { clockLabel, todayLongIst } from "../../lib/dates";
import { countsText, pct } from "../../lib/labels";

export default function TrainerToday() {
  const state = useApi("/api/dashboard/trainer");
  useEffect(() => {
    document.title = "Today · Calibo Attendance";
  }, []);

  const d = state.data;
  const classes = d ? d.today.filter((b) => b.is_class_day) : [];
  const off = d ? d.today.filter((b) => !b.is_class_day) : [];
  const todo = classes.filter((b) => !b.fully_marked);
  const next = todo[0];
  const title = !d
    ? "Today"
    : todo.length > 1
      ? `${todo.length} roll calls to take.`
      : next
        ? "One roll call to take."
        : classes.length
          ? "All roll calls are in."
          : "No class today.";

  return (
    <>
      <PageHeader title={title} subline={todayLongIst()} />
      <Async state={state} loading={<LoadingRows rows={3} />}>
        {(d) => (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 3fr) minmax(0, 2fr)" },
              columnGap: 10,
              rowGap: 8,
              alignItems: "start",
            }}
          >
            <Box>
              {next && (
                <Box sx={{ mb: 8 }}>
                  <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
                    Next: <BatchLabel batchId={next.batch_id} name={next.name} sx={{ color: "text.primary", fontWeight: 500 }} />, class at {clockLabel(next.class_start_time)}.
                  </Typography>
                  <Button variant="contained" component={RouterLink} to={`/trainer/roll-call/${next.batch_id}`} sx={{ width: { xs: "100%", sm: "auto" }, px: 8 }}>
                    Take roll call
                  </Button>
                </Box>
              )}

              {classes.length > 0 ? (
                <>
                  <GroupTitle count={classes.length} countUnit={classes.length === 1 ? "class" : "classes"}>
                    Class today
                  </GroupTitle>
                  <ListCard>
                    {classes.map((b) => (
                      <Row
                        key={b.batch_id}
                        to={`/trainer/roll-call/${b.batch_id}`}
                        primary={
                          <Typography variant="body1" sx={{ fontWeight: 500 }}>
                            <BatchLabel batchId={b.batch_id} name={b.name} />
                          </Typography>
                        }
                        secondary={
                          b.fully_marked
                            ? `Submitted · ${countsText(b.counts)}`
                            : b.counts.marked
                              ? `${b.counts.not_marked} of ${b.counts.expected} not marked yet`
                              : `${b.counts.expected} learners · ${clockLabel(b.class_start_time)} · not marked yet`
                        }
                        end={b.fully_marked ? <PenTick size={18} title="Submitted" /> : null}
                      />
                    ))}
                  </ListCard>
                </>
              ) : (
                <EmptyState action={{ label: "See this month's history", component: RouterLink, to: "/trainer/history" }}>
                  None of your batches has class today. Past registers are in History.
                </EmptyState>
              )}

              {off.length > 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 4 }}>
                  No class today for{" "}
                  {off.map((b, i) => (
                    <span key={b.batch_id}>
                      {i > 0 && ", "}
                      <BatchLabel batchId={b.batch_id} name={b.name} />
                    </span>
                  ))}
                  .
                </Typography>
              )}
            </Box>

            <Box>
              {d.can_decide_leave && d.pending_leaves > 0 && (
                <>
                  <GroupTitle sx={{ mt: 0 }}>Waiting for you</GroupTitle>
                  <ListCard sx={{ mb: 8 }}>
                    <Row
                      to="/trainer/leaves"
                      primary={`${d.pending_leaves} leave ${d.pending_leaves === 1 ? "request" : "requests"} to decide`}
                      secondary="From learners in your batches"
                      end={<CountBadge value={d.pending_leaves} tone="accent" unit="waiting" />}
                    />
                  </ListCard>
                </>
              )}

              {d.month.length > 0 && (
                <>
                  <GroupTitle sx={{ mt: 0 }}>This month so far</GroupTitle>
                  <ListCard>
                    {d.month.map((m) => (
                      <Row
                        key={m.batch_id}
                        to={`/trainer/history?batch=${m.batch_id}`}
                        primary={
                          <Typography variant="body1" sx={{ fontWeight: 500 }}>
                            <BatchLabel batchId={m.batch_id} name={m.name} />
                          </Typography>
                        }
                        secondary={`${m.summary.attended} of ${m.summary.countable_days} counted marks present or late`}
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
            </Box>
          </Box>
        )}
      </Async>
    </>
  );
}
