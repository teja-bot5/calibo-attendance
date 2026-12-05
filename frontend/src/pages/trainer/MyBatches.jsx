// Trainer · My batches. "Who is in my batches, and when do they have class?"
// A batch opens a sheet: class days, trainers, and the learner list.
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag from "../../components/Tag";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { useApi } from "../../lib/useApi";
import { nice } from "../../lib/dates";

export const WEEKDAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const weekdaysText = (ds = []) => (ds.length === 7 ? "Every day" : ds.map((d) => WEEKDAY[d]).join(", ") || "No class days set");
const STATUS = { ACTIVE: null, COMPLETED: "Completed", INACTIVE: "Inactive" };

function BatchSheet({ id, onClose }) {
  const state = useApi(id ? `/api/batches/${id}` : null);
  const b = state.data;
  return (
    <Sheet
      open={Boolean(id)}
      onClose={onClose}
      title={b?.name || "Batch"}
      subline={b ? `${b.code} · ${b.course_name}` : undefined}
      actions={
        b?.status === "ACTIVE" ? (
          <Button variant="contained" component={RouterLink} to={`/trainer/roll-call/${id}`}>
            Take roll call
          </Button>
        ) : null
      }
    >
      <Async state={state} loading={<LoadingRows rows={5} />}>
        {() => (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 6, rowGap: 2 }}>
              {[
                ["Class days", weekdaysText(b.weekdays_today)],
                ["Class starts", b.class_start_time],
                ["Runs", `${nice(b.start_date, { day: "numeric", month: "short", year: "numeric" })} – ${nice(b.end_date, { day: "numeric", month: "short", year: "numeric" })}`],
                ["Trainers", b.trainers.map((t) => t.full_name).join(", ")],
              ].map(([k, v]) => (
                <Box key={k} sx={{ display: "contents" }}>
                  <Typography component="dt" variant="body2" color="text.secondary" sx={{ pt: 0.25 }}>
                    {k}
                  </Typography>
                  <Typography component="dd" variant="body1" sx={{ m: 0 }}>
                    {v}
                  </Typography>
                </Box>
              ))}
            </Box>
            <Box>
              <Typography variant="h3" component="h3" sx={{ mb: 3 }}>
                {b.learners.filter((l) => l.is_active).length} learners
              </Typography>
              <ListCard>
                {b.learners.map((l) => (
                  <Row
                    key={l.learner_id}
                    primary={l.full_name}
                    secondary={`${l.learner_code} · ${l.email}`}
                    end={l.is_active ? null : <Tag label="Inactive" />}
                  />
                ))}
              </ListCard>
            </Box>
          </Box>
        )}
      </Async>
    </Sheet>
  );
}

export default function MyBatches() {
  const state = useApi("/api/batches");
  const [open, setOpen] = useState(null);
  useEffect(() => {
    document.title = "My batches · Calibo Attendance";
  }, []);
  return (
    <>
      <PageHeader title="My batches" />
      <Box sx={{ maxWidth: 720 }}>
        <Async state={state} loading={<LoadingRows rows={3} />}>
          {(rows) =>
            rows.length ? (
              <ListCard>
                {rows.map((b) => (
                  <Row
                    key={b.id}
                    onClick={() => setOpen(b.id)}
                    chevron
                    primary={b.name}
                    secondary={`${b.learner_count} learners · ${b.course_name}`}
                    end={STATUS[b.status] ? <Tag label={STATUS[b.status]} /> : null}
                  />
                ))}
              </ListCard>
            ) : (
              <EmptyState>You aren't assigned to a batch yet. The admin assigns trainers to batches.</EmptyState>
            )
          }
        </Async>
      </Box>
      <BatchSheet id={open} onClose={() => setOpen(null)} />
    </>
  );
}
