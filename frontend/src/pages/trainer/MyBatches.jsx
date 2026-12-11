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
import { GroupTitle, ListCard, Row } from "../../components/ListCard";
import DataTable, { CellStack } from "../../components/DataTable";
import AvatarStack from "../../components/AvatarStack";
import { BatchLabel } from "../../components/Chips";
import { useApi } from "../../lib/useApi";
import { clockLabel, nice, weekdaysLabel } from "../../lib/dates";

const STATUS = { ACTIVE: null, COMPLETED: "Completed", INACTIVE: "Inactive" };

function BatchSheet({ id, onClose }) {
  const state = useApi(id ? `/api/batches/${id}` : null);
  const b = state.data;
  return (
    <Sheet
      open={Boolean(id)}
      onClose={onClose}
      title={b ? <BatchLabel batchId={b.id} name={b.name} /> : "Batch"}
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
                ["Class days", weekdaysLabel(b.weekdays_today) || "No class days set"],
                ["Class starts", clockLabel(b.class_start_time)],
                ["Runs", `${nice(b.start_date, { day: "numeric", month: "short", year: "numeric" })} – ${nice(b.end_date, { day: "numeric", month: "short", year: "numeric" })}`],
                ["Trainers", b.trainers.map((t) => t.full_name).join(", ") || "No trainer yet"],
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
              <GroupTitle sx={{ mt: 0 }} count={b.learners.filter((l) => l.is_active).length} countUnit="active learners">
                Learners
              </GroupTitle>
              <ListCard>
                {b.learners.map((l) => (
                  <Row
                    key={l.learner_id}
                    primary={l.full_name}
                    secondary={`${l.learner_code} · ${l.email}`}
                    sx={{ "& .MuiTypography-body2": { overflowWrap: "anywhere" } }}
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
  const rows = state.data || [];
  const active = rows.filter((b) => b.status === "ACTIVE").length;
  return (
    <>
      <PageHeader
        title="My batches"
        subline={state.data ? (rows.length ? `${active} active · ${rows.reduce((n, b) => n + b.learner_count, 0)} learners in all` : undefined) : undefined}
      />
      <Async state={state} loading={<LoadingRows rows={3} />}>
        {(rows) =>
          rows.length ? (
            <DataTable
              label="My batches"
              rows={rows}
              rowKey={(b) => b.id}
              onRowClick={(b) => setOpen(b.id)}
              columns={[
                {
                  key: "name",
                  label: "Batch",
                  render: (b) => (
                    <CellStack
                      primary={<BatchLabel batchId={b.id} name={b.name} />}
                      secondary={`${b.code} · ${b.course_name}`}
                    />
                  ),
                },
                { key: "days", label: "Class days", nowrap: true, render: (b) => `${weekdaysLabel(b.weekdays_today) || "No class days"} · ${clockLabel(b.class_start_time)}` },
                {
                  key: "trainers",
                  label: "Trainers",
                  render: (b) => (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                      <AvatarStack people={b.trainers.map((t) => ({ id: t.trainer_id, name: t.full_name }))} max={3} size={24} />
                      <span>{b.trainers.map((t) => t.full_name).join(", ")}</span>
                    </Box>
                  ),
                },
                { key: "learners", label: "Learners", align: "right", render: (b) => b.learner_count },
                { key: "status", label: "", render: (b) => (STATUS[b.status] ? <Tag label={STATUS[b.status]} /> : null) },
              ]}
              card={(b) => ({
                primary: (
                  <Typography variant="body1" sx={{ fontWeight: 500 }}>
                    <BatchLabel batchId={b.id} name={b.name} />
                  </Typography>
                ),
                secondary: `${b.learner_count} learners · ${weekdaysLabel(b.weekdays_today) || "No class days"} · ${clockLabel(b.class_start_time)}`,
                end: STATUS[b.status] ? <Tag label={STATUS[b.status]} /> : null,
              })}
            />
          ) : (
            <EmptyState>Batches you're assigned to will appear here. The admin assigns trainers to batches.</EmptyState>
          )
        }
      </Async>
      <BatchSheet id={open} onClose={() => setOpen(null)} />
    </>
  );
}
