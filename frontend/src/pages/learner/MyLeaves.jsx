import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarPlus, Plus } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { nice, span, todayIso } from "../../lib/dates";
import { Button, Chip, cx, EmptyState, ErrorBox, Field, LEAVE_TONE, Modal, PageHeader, Spinner, useToast } from "../../components/ui";

export default function MyLeaves() {
  const [params, setParams] = useSearchParams();
  const leaves = useApi("/api/leaves");
  const toast = useToast();
  const open = params.get("apply") === "1";
  const setOpen = (v) => setParams(v ? { apply: "1" } : {});

  const cancel = async (lv) => {
    try {
      await api(`/api/leaves/${lv.id}/cancel`, { method: "POST" });
      toast("Leave request cancelled");
      leaves.reload();
    } catch (e) {
      toast(e.message, "bad");
    }
  };

  return (
    <div>
      <PageHeader eyebrow="Leave" title="My leaves" actions={<Button onClick={() => setOpen(true)}><Plus className="size-4" /> Apply for leave</Button>}>
        Your trainer gets notified as soon as you apply. You can cancel a request while it's pending.
      </PageHeader>

      {leaves.loading && <Spinner />}
      <ErrorBox error={leaves.error} onRetry={leaves.reload} />
      {leaves.data?.length === 0 && (
        <EmptyState icon={CalendarPlus} title="No leave requests yet" action={<Button variant="secondary" onClick={() => setOpen(true)}>Apply for leave</Button>}>
          Need a day off? Apply here instead of messaging your trainer.
        </EmptyState>
      )}

      {leaves.data?.length > 0 && (
        <ul className="card divide-y divide-line">
          {leaves.data.map((lv) => (
            <li key={lv.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <p className="flex flex-wrap items-center gap-2">
                  <span className="h-sm">{span(lv.from_date, lv.to_date)}</span>
                  <Chip tone={LEAVE_TONE[lv.status]}>{lv.status.toLowerCase()}</Chip>
                  {lv.leave_type === "HALF_DAY" && <Chip>half day</Chip>}
                </p>
                <p className="mt-1 text-ink-soft">{lv.reason}</p>
                {lv.decision_remarks && (
                  <p className="mt-2 label text-ink-soft">
                    <span className="text-ink">{lv.decided_by_name}:</span> {lv.decision_remarks}
                  </p>
                )}
                <p className="mt-1 label-sm text-quiet">Applied {nice(lv.submitted_at.slice(0, 10))}</p>
              </div>
              {lv.status === "PENDING" && <Button size="sm" variant="secondary" onClick={() => cancel(lv)}>Cancel request</Button>}
            </li>
          ))}
        </ul>
      )}

      <ApplyModal open={open} onClose={() => setOpen(false)} onDone={() => { setOpen(false); leaves.reload(); }} />
    </div>
  );
}

function ApplyModal({ open, onClose, onDone }) {
  const toast = useToast();
  const empty = { leave_type: "FULL_DAY", from_date: todayIso(), to_date: todayIso(), reason: "" };
  const [f, setF] = useState(empty);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k, v) => setF((x) => {
    const next = { ...x, [k]: v };
    if (k === "from_date" && next.to_date < v) next.to_date = v;
    if (next.leave_type === "HALF_DAY") next.to_date = next.from_date;
    return next;
  });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/api/leaves", { method: "POST", body: { ...f, reason: f.reason.trim() } });
      toast("Leave request sent to your trainer");
      setF(empty);
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Apply for leave"
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button form="leave-form" type="submit" loading={busy} disabled={f.reason.trim().length < 5}>Send request</Button>
      </>}>
      <form id="leave-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-full border border-line p-1" role="radiogroup" aria-label="Leave type">
          {[["FULL_DAY", "Full day"], ["HALF_DAY", "Half day"]].map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={f.leave_type === k} onClick={() => set("leave_type", k)}
                    className={cx("rounded-full py-2 transition", f.leave_type === k ? "bg-ink text-white" : "text-ink-soft hover:bg-muted")}>
              {label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <input type="date" className="field font-mono text-[13px]" value={f.from_date} onChange={(e) => set("from_date", e.target.value)} required />
          </Field>
          <Field label="To">
            <input type="date" className="field font-mono text-[13px]" value={f.to_date} min={f.from_date}
                   disabled={f.leave_type === "HALF_DAY"} onChange={(e) => set("to_date", e.target.value)} required />
          </Field>
        </div>
        <Field label="Reason" hint="A line is enough. Your trainer sees this.">
          <textarea className="field h-24 py-3 rounded-[16px] resize-none" maxLength={1000} value={f.reason}
                    onChange={(e) => set("reason", e.target.value)} placeholder="e.g. Family function in Guntur" required />
        </Field>
        {/* TODO(Teja): optional supporting document upload (see backend routers/leaves.py note) */}
        {error && <p className="text-danger" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
