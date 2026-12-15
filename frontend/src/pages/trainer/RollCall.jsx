// Trainer · Roll call (V5TRoll*, V5TRollDesk, V5TRollSub, V5TRollConf, V5TRollClosed).
// Everyone starts as present; the trainer taps only the exceptions (P / L / A per row). Approved leave is
// locked. Phone/tablet: count cards + SubmitBar. Desktop: the list + a blue summary card with Submit.
// After submitting: a countdown banner until the edit window closes. Past it: controls disabled, "Ask admin".
// /trainer/roll-call/:batchId?date=YYYY-MM-DD, also /trainer/roll-call?batch=&date= (notification links).
import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { Clock3, Lock } from "lucide-react";
import PageHeader, { shortName } from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import Sheet from "../../ui/Sheet";
import PhaseMark from "../../ui/PhaseMark";
import StatusLegend from "../../ui/StatusLegend";
import { Banner, LockedTag } from "../../ui/Cards";
import { Segmented, SubmitBar } from "../../ui/Controls";
import { DatePill, DropdownPill, Initials, Pill, SectionHead, StatusText } from "../../ui/bits";
import { EmptyState, ErrorState, TableSkeleton } from "../../ui/States";
import { useTaskScreen } from "../../ui/AppFrame";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { addDays, clockLabel, nice, serverTime, todayIso } from "../../lib/dates";
import { useToast } from "../../lib/toast";
import { useRollCall } from "./useRollCall";
import { shortBatchName } from "../../lib/labels";

const WORD = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent", ON_LEAVE: "On leave" };
const COUNT_CARDS = [
  { key: "PRESENT", label: "Present", fill: "mint" },
  { key: "LATE", label: "Late", fill: "butter" },
  { key: "ABSENT", label: "Absent", fill: "stone" },
  { key: "ON_LEAVE", label: "On leave", fill: "lavender" },
];
const short = (d) => nice(d, { weekday: "short", day: "numeric", month: "short" });

/** Time left until the edit window closes (end of the deadline day, IST): "2d 23h", "5h 12m". */
function useCountdown(deadline) {
  const end = deadline ? serverTime(`${addDays(deadline, 1)}T00:00:00+05:30`) : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!end) return undefined;
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [end]);
  if (!end) return null;
  const mins = Math.max(0, Math.floor((end - now) / 60000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  return d ? `${d}d ${h}h` : `${h}h ${mins % 60}m`;
}

/** No batch in the URL: go straight to today's only class, or pick one. */
function PickBatch() {
  const state = useApi("/api/dashboard/trainer");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const fromLink = params.get("batch");
  if (fromLink) return <Navigate to={`/trainer/roll-call/${fromLink}${params.get("date") ? `?date=${params.get("date")}` : ""}`} replace />;
  const header = <PageHeader title="Roll call" />;
  if (state.error) return <>{header}<ErrorState error={state.error} onRetry={state.reload} /></>;
  if (!state.data) return <>{header}<TableSkeleton rows={2} /></>;
  const today = state.data.today.filter((b) => b.is_class_day);
  if (today.length === 1) return <Navigate to={`/trainer/roll-call/${today[0].batch_id}`} replace />;
  return (
    <>
      {header}
      {today.length ? (
        <>
          <SectionHead title="Today's batches" />
          <DataTable
            label="Today's batches"
            rows={today}
            rowKey={(b) => b.batch_id}
            onRowClick={(b) => navigate(`/trainer/roll-call/${b.batch_id}`)}
            lead={(b) => ({ name: b.name, title: b.name, sub: `${b.counts.expected} learners · ${clockLabel(b.class_start_time)}` })}
            leadLabel="Batch"
            trail="go"
            columns={[
              { key: "state", label: "Status", render: (b) => (b.fully_marked ? <StatusText tone="here">Done</StatusText> : <StatusText tone="late">Due</StatusText>) },
              { key: "go", label: "", align: "right", render: (b) => <Pill dark onClick={() => navigate(`/trainer/roll-call/${b.batch_id}`)}>{b.fully_marked ? "Open" : "Take roll call"}</Pill> },
            ]}
          />
        </>
      ) : (
        <EmptyState title="No class today" action={{ label: "See my batches", to: "/trainer/batches" }}>
          None of your batches has class today.
        </EmptyState>
      )}
    </>
  );
}

function ConflictSheet({ rc }) {
  const toast = useToast();
  const c = rc.conflict;
  const who = c?.by ? shortName(c.by) : "A co-trainer";
  const self = c?.by && c.by === rc.me;
  return (
    <Sheet
      open={Boolean(c)}
      onClose={rc.dismissConflict}
      title={`${self ? "You" : who} saved a newer version`}
      sub={`${self ? "Another device" : "Co-trainer"} · saved at ${c?.at || "just now"}`}
      lead={c?.by ? <Initials name={c.by} size={40} fill="blue" /> : null}
      actions={
        <>
          <Button onClick={rc.takeTheirs}>Review changes</Button>
          <Button variant="outlined" onClick={async () => (await rc.submit(true)) && toast("Your marks are saved")} disabled={rc.saving}>
            Keep mine
          </Button>
        </>
      }
    >
      {c?.changes.length ? (
        <Box sx={(t) => ({ bgcolor: "well", borderRadius: `${t.radii.banner}px`, px: 3.5, py: 1 })}>
          {c.changes.slice(0, 8).map((x, i) => (
            <Box key={x.id} sx={(t) => ({ display: "flex", justifyContent: "space-between", gap: 3, py: 2.5, borderTop: i ? `1px solid ${t.colors.line2}` : 0 })}>
              <Typography sx={{ fontSize: 14, fontWeight: 600, minWidth: 0 }} noWrap>
                {x.name}
              </Typography>
              <Typography sx={{ fontSize: 13, color: "muted2", flex: "none" }}>
                {x.from ? WORD[x.from] : "Not marked"} →{" "}
                <Box component="b" sx={{ color: "ink" }}>
                  {WORD[x.to]}
                </Box>
              </Typography>
            </Box>
          ))}
          {c.changes.length > 8 && <Typography sx={{ fontSize: 12, color: "muted", py: 2 }}>and {c.changes.length - 8} more</Typography>}
        </Box>
      ) : (
        <Typography variant="body2">Their marks match yours.</Typography>
      )}
    </Sheet>
  );
}

function SummaryCard({ rc, date, onSubmit, closed, countdown, askAdmin }) {
  const r = rc.roster;
  const toMark = rc.learners.filter((l) => !l.onLeave).length;
  // What is really saved on the server, not the defaults on screen.
  const saved = r.rows.filter((x) => x.status && !x.approved_leave_id).length;
  const locked = rc.learners.filter((l) => l.onLeave);
  const action = closed ? (
    <Button size="large" fullWidth onClick={askAdmin}>
      Ask admin
    </Button>
  ) : (
    <Button size="large" fullWidth onClick={onSubmit} disabled={rc.saving || !rc.dirty}>
      {rc.saving ? "Saving…" : rc.submitted ? (rc.changed ? `Save ${rc.changed} ${rc.changed === 1 ? "change" : "changes"}` : "No changes yet") : "Submit roll call"}
    </Button>
  );
  return (
    <Box sx={(t) => ({ bgcolor: "blue", borderRadius: `${t.radii.card}px`, p: "24px 24px", display: "flex", flexDirection: "column", position: "sticky", top: 0, minHeight: { lg: "min(640px, calc(100dvh - 300px))" } })}>
      <Typography sx={{ fontSize: 13, color: "muted2" }}>
        {short(date)} · {r.batch_name}
      </Typography>
      <Typography variant="h4" component="p" sx={{ mt: 0.5 }}>
        {saved} of {toMark} marked
      </Typography>
      {!rc.submitted && !closed && (
        <Typography sx={{ fontSize: 13, color: "muted2", mt: 0.5 }}>Not submitted yet</Typography>
      )}
      {locked.length > 0 && (
        <Typography sx={{ fontSize: 13, color: "muted2", mt: 0.5 }}>
          {locked.length === 1 ? `${locked[0].name.split(" ")[0]} is` : `${locked.length} are`} On leave, locked
        </Typography>
      )}
      <Box component="dl" sx={(t) => ({ m: 0, mt: 4, borderTop: `1px solid ${t.colors.blueLine}` })}>
        {COUNT_CARDS.map((c) => (
          <Box key={c.key} sx={(t) => ({ display: "flex", alignItems: "center", gap: 2, py: 2.5, borderBottom: `1px solid ${t.colors.blueLine}` })}>
            <PhaseMark kind={{ PRESENT: "present", LATE: "late", ABSENT: "absent", ON_LEAVE: "leave" }[c.key]} size={14} />
            <Typography component="dt" sx={{ fontSize: 14, flex: 1 }}>
              {c.label}
            </Typography>
            <Typography component="dd" sx={{ m: 0, fontSize: 14, fontWeight: 700 }}>
              {rc.counts[c.key]}
            </Typography>
          </Box>
        ))}
      </Box>
      <Typography sx={{ fontSize: 12, color: "muted2", mt: 4, lineHeight: 1.5 }}>
        {closed
          ? `Closed ${short(r.trainer_edit_deadline)}. Only the admin can change it.`
          : rc.submitted
            ? `Editable until ${short(r.trainer_edit_deadline)} · ${countdown} left`
            : `Editable until ${short(r.trainer_edit_deadline)} after you submit`}
      </Typography>
      <Box sx={{ mt: "auto", pt: 6 }}>{action}</Box>
    </Box>
  );
}

function Register({ batchId, date }) {
  const mode = useMode();
  const desk = mode === "desk";
  const navigate = useNavigate();
  const batches = useApi("/api/attendance/my-batches");
  const thisBatch = batches.data?.find((b) => String(b.id) === String(batchId));
  const inactive = Boolean(thisBatch) && thisBatch.status !== "ACTIVE";
  const rc = useRollCall(batchId, date, !inactive);
  const toast = useToast();
  const [leaveTo, setLeaveTo] = useState(null);
  const [q, setQ] = useState("");
  const countdown = useCountdown(rc.roster?.trainer_edit_deadline);
  useTaskScreen(true);

  const r = rc.roster;
  const closed = Boolean(r) && !rc.canEdit;
  const askAdmin = () => navigate(`/trainer/requests?batch=${batchId}&date=${date}`);
  // Unsaved marks: warn before switching batch, date or page (or closing the tab).
  const unsaved = !closed && rc.changed > 0;
  const guard = (fn) => (unsaved ? setLeaveTo(() => fn) : fn());
  const go = (b, d) => guard(() => navigate(`/trainer/roll-call/${b}${d && d !== todayIso() ? `?date=${d}` : ""}`));
  useEffect(() => {
    if (!unsaved) return undefined;
    const onUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e) => {
      const a = e.target.closest?.("a[href]");
      if (!a || a.target || a.origin !== window.location.origin || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
      if (a.pathname + a.search === window.location.pathname + window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveTo(() => () => navigate(a.pathname + a.search));
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [unsaved, navigate]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rc.learners.filter((l) => !needle || l.name.toLowerCase().includes(needle) || (l.code || "").toLowerCase().includes(needle));
  }, [rc.learners, q]);

  const pills = (
    <>
      <DropdownPill
        label="Batch"
        stretch={!desk}
        value={batchId}
        onChange={(b) => go(b, date)}
        options={(batches.data || []).map((b) => ({ value: String(b.id), label: desk ? b.name : shortBatchName(b.name) })).concat(batches.data?.some((b) => String(b.id) === String(batchId)) ? [] : [{ value: String(batchId), label: r?.batch_name || "Batch" }])}
      />
      <DatePill label="Date" stretch={!desk} value={date} max={todayIso()} onChange={(d) => go(batchId, d)} display={`${short(date)}${r && desk ? ` · ${clockLabel(r.class_start_time)}` : ""}`} />
    </>
  );
  const header = (
    <PageHeader
      title="Roll call"
      back="/trainer"
      pills={pills}
      search={{ value: q, onChange: setQ, placeholder: "Search name", label: "Search learners" }}
    />
  );

  if (rc.error) {
    return (
      <>
        {header}
        <ErrorState error={rc.error} title={rc.error.status === 404 ? "This batch isn't one of yours" : undefined} onRetry={rc.error.status === 404 ? undefined : rc.reload} secondary={{ label: "Back to overview", to: "/trainer" }} />
      </>
    );
  }
  if (!r) {
    return (
      <>
        {header}
        <TableSkeleton rows={6} />
      </>
    );
  }
  if (r.is_future || !r.is_working_day) {
    return (
      <>
        {header}
        <EmptyState title={r.is_future ? "Not yet" : "No class this day"} action={{ label: "Back to overview", to: "/trainer" }}>
          {r.is_future ? "Roll call opens on the day." : "Not a class day for this batch."}
        </EmptyState>
      </>
    );
  }
  if (!rc.learners.length) {
    return (
      <>
        {header}
        <EmptyState title="No learners" action={{ label: "Back to overview", to: "/trainer" }}>
          No active learners that day.
        </EmptyState>
      </>
    );
  }

  const c = rc.counts;
  const toMark = rc.learners.filter((l) => !l.onLeave).length;
  const onSubmit = async () => {
    const was = rc.submitted;
    if (await rc.submit(false)) toast(was ? "Changes saved" : "Roll call submitted");
  };

  const subFor = (l) =>
    [l.code, l.onLeave && "approved leave", l.halfDay && "½-day leave", l.leavePending && !l.onLeave && "leave waiting"].filter(Boolean).join(" · ");

  const banner = closed ? (
    inactive ? (
      <Banner tone="stone" icon={Lock} title={`${thisBatch.name} is ${thisBatch.status === "COMPLETED" ? "completed" : "inactive"}`} sub="Its roll call is read-only" />
    ) : (
      <Banner tone="stone" icon={Lock} title={`Edit window closed on ${short(r.trainer_edit_deadline)}`} sub="Only the admin can change this day now" />
    )
  ) : rc.submitted ? (
    <Banner
      tone="blue"
      icon={Clock3}
      role="status"
      title={`Submitted${rc.lastSaved ? ` ${rc.lastSaved.at}` : ""} · you can still edit`}
      sub={`Edits close after ${short(r.trainer_edit_deadline)}`}
      chip={countdown}
    />
  ) : null;

  const list = (
    <Box sx={{ minWidth: 0 }}>
      {desk ? (
        <SectionHead title={`${rc.learners.length} learners`}>
          {!closed && (
            <Pill dark onClick={rc.markAll}>
              Mark all present
            </Pill>
          )}
        </SectionHead>
      ) : (
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 3, mb: 1.5, mt: 1 }}>
          <Typography sx={{ fontSize: 13, color: "muted2" }}>
            {rc.learners.length} learners
          </Typography>
          {!closed && (
            <Pill dark onClick={rc.markAll}>
              Mark all present
            </Pill>
          )}
        </Box>
      )}
      <DataTable
        label="Register"
        rows={rows}
        lead={(l) => ({ name: l.name, title: l.name, sub: desk ? (l.halfDay ? "½-day leave" : l.leavePending && !l.onLeave ? "leave waiting" : undefined) : subFor(l), muted: l.onLeave })}
        leadLabel="Learner"
        leadWidth="2fr"
        trail="mark"
        rowSx={(l) => (rc.conflict?.changes.some((x) => x.id === l.id) ? { bgcolor: "butter" } : {})}
        columns={[
          { key: "code", label: "Roll no.", width: "1fr", hide: "hybrid", render: (l) => <Box component="span" sx={{ color: "muted2" }}>{l.code}</Box> },
          {
            key: "mark",
            label: "Present · Late · Absent",
            width: "1.3fr",
            render: (l) =>
              l.onLeave ? (
                <LockedTag />
              ) : (
                <Segmented name={l.name} value={rc.marks[l.id]} onChange={(s) => rc.setMark(l.id, s)} disabled={closed || rc.saving} />
              ),
          },
        ]}
        empty={<Typography variant="body2" sx={{ py: 4 }}>No one matches “{q}”.</Typography>}
      />
      <StatusLegend sx={{ mt: 4 }} />
    </Box>
  );

  return (
    <>
      {header}
      {banner && <Box sx={{ mb: 4 }}>{banner}</Box>}
      {desk ? (
        <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(300px, 0.48fr)", gap: 7, alignItems: "start" }}>
          {list}
          <SummaryCard rc={rc} date={date} onSubmit={onSubmit} closed={closed} countdown={countdown} askAdmin={askAdmin} />
        </Box>
      ) : (
        <Box sx={{ pb: "calc(120px + env(safe-area-inset-bottom))" }}>
          <Box role="list" aria-label="Counts" sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 1.5, mb: 3 }}>
            {COUNT_CARDS.map((k) => (
              <Box key={k.key} role="listitem" sx={{ bgcolor: k.fill, borderRadius: "14px", p: "8px 10px", minWidth: 0, "@container (max-width: 300px)": { px: "8px" } }}>
                <Typography sx={{ fontSize: 18, fontWeight: 800, lineHeight: 1.2 }}>{c[k.key]}</Typography>
                <Typography sx={{ fontSize: 12, color: "muted2", "@container (max-width: 300px)": { fontSize: 11 } }} noWrap>
                  {k.label}
                </Typography>
              </Box>
            ))}
          </Box>
          {list}
          {closed ? (
            <SubmitBar title="Day closed" sub="Send a correction request to the admin" actionLabel="Request correction" onAction={askAdmin} />
          ) : rc.submitted ? (
            <SubmitBar
              title={rc.changed ? `${rc.changed} ${rc.changed === 1 ? "change" : "changes"}` : "No changes yet"}
              sub={rc.lastSaved ? `Last saved ${rc.lastSaved.at}${rc.lastSaved.by ? ` by ${rc.lastSaved.by === rc.me ? "you" : shortName(rc.lastSaved.by)}` : ""}` : undefined}
              actionLabel="Save"
              onAction={onSubmit}
              disabled={!rc.dirty}
              busy={rc.saving}
            />
          ) : (
            <SubmitBar
              title={`${c.PRESENT} P · ${c.LATE} L · ${c.ABSENT} A${c.ON_LEAVE ? ` · ${c.ON_LEAVE} leave` : ""}`}
              sub={`${r.rows.filter((x) => x.status && !x.approved_leave_id).length} of ${toMark} marked · not submitted`}
              actionLabel="Submit"
              onAction={onSubmit}
              busy={rc.saving}
            />
          )}
        </Box>
      )}
      <ConflictSheet rc={rc} />
      <Sheet
        open={Boolean(leaveTo)}
        onClose={() => setLeaveTo(null)}
        title="Unsaved marks"
        width={440}
        actions={
          <>
            <Button variant="outlined" onClick={() => setLeaveTo(null)}>
              Stay and save
            </Button>
            <Button
              onClick={() => {
                const fn = leaveTo;
                setLeaveTo(null);
                fn?.();
              }}
            >
              Discard changes
            </Button>
          </>
        }
      >
        <Typography variant="body2" sx={{ color: "muted2" }}>
          You changed {rc.changed} {rc.changed === 1 ? "mark" : "marks"} that {rc.changed === 1 ? "isn't" : "aren't"} saved. Leaving now discards {rc.changed === 1 ? "it" : "them"}.
        </Typography>
      </Sheet>
    </>
  );
}

export default function RollCall() {
  const batchId = useParams()["*"]?.split("/")[0] || "";
  const [params] = useSearchParams();
  const date = params.get("date") || todayIso();
  if (!batchId) return <PickBatch />;
  return <Register key={`${batchId}-${date}`} batchId={batchId} date={date} />;
}
