// Trainer · Attendance history. "Which class days did I mark, and which can I still change?"
// One batch, one month. A day inside the edit window opens its roll call; an older one offers
// to ask the admin for a correction.
import { useEffect } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Tag from "../../components/Tag";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { BatchSelect, FilterBar, MonthStepper } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { nice, thisMonth } from "../../lib/dates";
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

function Days({ batch, month }) {
  const state = useApi(batch ? "/api/attendance/history" : null, { batch_id: batch, month });
  return (
    <Async state={state} loading={<LoadingRows rows={6} />}>
      {(d) =>
        !d?.days.length ? (
          <EmptyState>No class days for this batch in this month.</EmptyState>
        ) : (
          <ListCard>
            {d.days.map((day) => {
              const unmarked = day.marked === 0;
              const partly = !unmarked && day.not_marked > 0;
              const status = unmarked
                ? "Not marked yet"
                : `${countsText(day)}${partly ? ` · ${day.not_marked} not marked` : ""}`;
              return (
                <Row
                  key={day.date}
                  to={day.trainer_can_edit ? `/trainer/roll-call/${batch}?date=${day.date}` : undefined}
                  primary={
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {nice(day.date)}
                      </Typography>
                      {day.is_extra_class && <Tag label="Extra class" />}
                    </Box>
                  }
                  secondary={
                    <Typography variant="body2" sx={{ mt: 0.5, color: unmarked ? "status.late.ink" : "text.secondary" }}>
                      {status}
                    </Typography>
                  }
                  end={
                    day.trainer_can_edit ? null : (
                      <Link
                        component={RouterLink}
                        to={`/trainer/requests?batch=${batch}&date=${day.date}`}
                        variant="body2"
                        color="text.secondary"
                        sx={{ py: 2 }}
                      >
                        Ask for a correction
                      </Link>
                    )
                  }
                />
              );
            })}
          </ListCard>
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
      <PageHeader title="History" subline="Your roll calls, by batch and month. You can change a day until its edit window closes." />
      <Async state={batches} loading={<LoadingRows rows={6} />}>
        {(list) =>
          !list.length ? (
            <EmptyState>You aren't assigned to a batch yet. The admin assigns trainers to batches.</EmptyState>
          ) : (
            <Box sx={{ maxWidth: 720 }}>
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
