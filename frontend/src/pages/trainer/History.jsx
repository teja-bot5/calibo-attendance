// Trainer · History (V5THistory*). "Which class days did I mark, and which can I still change?"
// One batch, one month (?batch=&month=). Each class day: P · L · A counts, who saved it and when, and
// "Editable Nd" / "Locked" / "Ask admin". A day opens its roll call (read-only once the window closed);
// an unmarked closed day goes to a request to the admin.
// Data: /api/attendance/my-batches, /api/attendance/history?batch_id&month.
import { useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import { DropdownPill, StatusText } from "../../ui/bits";
import { EmptyState, ErrorState, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { monthLabel, nice, parseIso, serverTime, shiftMonth, thisMonth, timeIst } from "../../lib/dates";
import { shortBatchName } from "../../lib/labels";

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

const firstName = (n = "") => n.split(" ")[0];

/** The day square: date number over the weekday, on stone. */
function DaySquare({ date }) {
  const d = parseIso(date);
  return (
    <Box sx={{ width: 42, height: 42, borderRadius: "12px", bgcolor: "stone", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flex: "none" }}>
      <Typography component="span" sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.1 }}>
        {d.getDate()}
      </Typography>
      <Typography component="span" sx={{ fontSize: 10, color: "muted", lineHeight: 1.2 }}>
        {d.toLocaleDateString("en-IN", { weekday: "short" })}
      </Typography>
    </Box>
  );
}

function dayState(day) {
  if (day.trainer_can_edit) return { word: day.marked === 0 ? "Not marked" : day.edit_days_left ? `Editable ${day.edit_days_left}d` : "Editable today", tone: day.marked === 0 ? "late" : "here" };
  if (day.marked === 0) return { word: "Ask admin", tone: "late" };
  return { word: "Locked", tone: "away" };
}

const counts = (day) => (day.marked === 0 ? "—" : `${day.present} · ${day.late} · ${day.absent}`);
const saved = (day) =>
  day.saved_at ? `${day.saved_by_name ? `${firstName(day.saved_by_name)} · ` : ""}${timeIst(serverTime(day.saved_at))}` : day.marked === 0 ? "not marked" : "";

export default function TrainerHistory() {
  const mode = useMode();
  const navigate = useNavigate();
  const batches = useApi("/api/attendance/my-batches");
  const { batch, month, setBatch, setMonth } = useBatchParam(batches.data);
  const hist = useApi(batch ? "/api/attendance/history" : null, { batch_id: batch, month });
  useEffect(() => {
    document.title = "History · Calibo Attendance";
  }, []);

  const months = useMemo(() => {
    const out = Array.from({ length: 12 }, (_, i) => shiftMonth(thisMonth(), -i));
    if (!out.includes(month)) out.push(month);
    return out.map((m) => ({ value: m, label: monthLabel(m) }));
  }, [month]);

  const list = batches.data || [];
  const pills =
    list.length > 0 ? (
      <>
        <DropdownPill label="Batch" value={batch} onChange={setBatch} stretch={mode === "phone"} options={list.map((b) => ({ value: String(b.id), label: mode === "phone" ? shortBatchName(b.name) : b.name }))} />
        <DropdownPill label="Month" value={month} onChange={setMonth} stretch={mode === "phone"} options={months} />
      </>
    ) : null;

  const open = (day) =>
    navigate(!day.trainer_can_edit && day.marked === 0 ? `/trainer/requests?batch=${batch}&date=${day.date}` : `/trainer/roll-call/${batch}?date=${day.date}`);

  let body;
  if (batches.error) body = <ErrorState error={batches.error} onRetry={batches.reload} />;
  else if (batches.data && !list.length) body = <EmptyState title="No batches yet">The admin assigns your batches.</EmptyState>;
  else if (hist.error) body = <ErrorState error={hist.error} onRetry={hist.reload} />;
  else if (!hist.data) body = <TableSkeleton rows={6} />;
  else if (!hist.data.days.length)
    body = <EmptyState title="No class days yet">Try an earlier month.</EmptyState>;
  else
    body = (
      <DataTable
        label={`Class days in ${monthLabel(month)}`}
        rows={hist.data.days}
        rowKey={(d) => d.date}
        onRowClick={open}
        leadLabel={mode === "phone" ? undefined : "Day"}
        leadWidth="1.4fr"
        lead={(d) =>
          mode === "phone"
            ? { node: <DaySquare date={d.date} />, title: counts(d), sub: saved(d) }
            : { node: <DaySquare date={d.date} />, title: nice(d.date, { weekday: "long", day: "numeric", month: "short" }), sub: d.is_extra_class ? "Extra class" : undefined }
        }
        trail="status"
        columns={[
          { key: "pla", label: "Present · Late · Absent", width: "1.1fr", render: (d) => <Typography component="span" sx={{ fontWeight: 600, fontSize: 14 }}>{counts(d)}</Typography> },
          { key: "leave", label: "On leave", width: "0.6fr", hide: "hybrid", render: (d) => (d.on_leave ? d.on_leave : "—") },
          { key: "saved", label: "Saved", width: "1fr", render: (d) => <Typography component="span" sx={{ fontSize: 14, color: d.marked === 0 ? "muted" : "ink" }}>{saved(d) || "—"}</Typography> },
          {
            key: "status",
            label: "Status",
            width: "0.8fr",
            align: "right",
            render: (d) => {
              const s = dayState(d);
              return <StatusText tone={s.tone} sx={{ fontSize: mode === "phone" ? 13 : 14 }}>{s.word}</StatusText>;
            },
          },
        ]}
      />
    );

  return (
    <>
      <PageHeader title="History" pills={pills} />
      {mode === "phone" && hist.data?.days.length > 0 && (
        <Box sx={{ display: "flex", justifyContent: "space-between", mt: -1, mb: 1, px: "2px" }}>
          {["Day", "Present · Late · Absent", "Status"].map((h) => (
            <Typography key={h} variant="caption" sx={{ fontSize: 11 }}>
              {h}
            </Typography>
          ))}
        </Box>
      )}
      {body}
    </>
  );
}
