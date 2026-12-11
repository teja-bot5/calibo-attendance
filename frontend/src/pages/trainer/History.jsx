// Trainer · Attendance history. "Which class days did I mark, and which can I still change?"
// One batch, one month. A day inside the edit window opens its roll call; an older one offers
// to ask the admin for a correction.
import { useEffect } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Tag from "../../components/Tag";
import { Async, LoadingRows } from "../../components/States";
import DataTable from "../../components/DataTable";
import { BatchSelect, FilterBar, MonthStepper } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { monthLabel, nice, thisMonth } from "../../lib/dates";
import { countsText } from "../../lib/labels";

export function useBatchParam(batches) {
  const [params, setParams] = useSearchParams();
  const batch = params.get("batch") || (batches?.[0] ? String(batches[0].id) : "");
  const month = params.get("month") || thisMonth();
  const set = (k, v) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v) n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true },
    );
  return { batch, month, setBatch: (v) => set("batch", v), setMonth: (v) => set("month", v) };
}

function dayStatus(day) {
  if (day.marked === 0) return "Not marked yet";
  return `${countsText(day)}${day.not_marked > 0 ? ` · ${day.not_marked} not marked` : ""}`;
}

function DayAction({ day, batch }) {
  return day.trainer_can_edit ? (
    <Button component={RouterLink} to={`/trainer/roll-call/${batch}?date=${day.date}`} variant="text" size="small">
      Open register
    </Button>
  ) : (
    <Button component={RouterLink} to={`/trainer/requests?batch=${batch}&date=${day.date}`} variant="text" size="small" sx={{ color: "text.secondary" }}>
      Ask for a correction
    </Button>
  );
}

function DateCell({ day }) {
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
      <Typography component="span" variant="body1" sx={{ fontWeight: 500, whiteSpace: "nowrap" }}>
        {nice(day.date)}
      </Typography>
      {day.is_extra_class && <Tag label="Extra class" />}
    </Box>
  );
}

function Days({ batch, month }) {
  const state = useApi(batch ? "/api/attendance/history" : null, { batch_id: batch, month });
  return (
    <Async state={state} loading={<LoadingRows rows={6} />}>
      {(d) =>
        !d?.days.length ? (
          <EmptyState>Class days for {monthLabel(month)} will appear here as they happen. Try an earlier month.</EmptyState>
        ) : (
          <DataTable
            label={`Class days in ${monthLabel(month)}`}
            rows={d.days}
            rowKey={(day) => day.date}
            columns={[
              { key: "date", label: "Date", render: (day) => <DateCell day={day} /> },
              {
                key: "status",
                label: "Register",
                render: (day) => (
                  <Typography component="span" variant="body2" sx={{ color: day.marked === 0 ? "status.late.ink" : "text.secondary" }}>
                    {dayStatus(day)}
                  </Typography>
                ),
              },
              { key: "act", label: "", align: "right", render: (day) => <DayAction day={day} batch={batch} /> },
            ]}
            card={(day) => ({
              to: day.trainer_can_edit ? `/trainer/roll-call/${batch}?date=${day.date}` : undefined,
              primary: <DateCell day={day} />,
              secondary: (
                <Typography variant="body2" sx={{ mt: 0.5, color: day.marked === 0 ? "status.late.ink" : "text.secondary" }}>
                  {dayStatus(day)}
                </Typography>
              ),
              chevron: day.trainer_can_edit,
              end: day.trainer_can_edit ? null : <DayAction day={day} batch={batch} />,
            })}
          />
        )
      }
    </Async>
  );
}

export default function TrainerHistory() {
  const batches = useApi("/api/attendance/my-batches");
  const { batch, month, setBatch, setMonth } = useBatchParam(batches.data);
  useEffect(() => {
    document.title = "History · Calibo Attendance";
  }, []);

  return (
    <>
      <PageHeader title="History" subline="Your roll calls by batch and month. Days still inside the edit window open the register." />
      <Async state={batches} loading={<LoadingRows rows={6} />}>
        {(list) =>
          !list.length ? (
            <EmptyState>You aren't assigned to a batch yet. The admin assigns trainers to batches.</EmptyState>
          ) : (
            <Box>
              <FilterBar>
                {list.length > 1 && <BatchSelect batches={list} value={batch} onChange={setBatch} sx={{ flex: { xs: "1 1 100%", sm: "0 1 320px" } }} />}
                <MonthStepper value={month} onChange={setMonth} />
              </FilterBar>
              <Days batch={batch} month={month} />
            </Box>
          )
        }
      </Async>
    </>
  );
}
