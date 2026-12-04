import { useState } from "react";
import { CheckCircle2, Inbox } from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useApi } from "../../lib/useApi";
import { span, timeAgo } from "../../lib/dates";
import { Avatar, Button, Chip, cx, EmptyState, ErrorBox, Field, LEAVE_TONE, Modal, PageHeader, Spinner, useToast } from "../../components/ui";

const TABS = [
  { key: "PENDING", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
  { key: "", label: "All" },
];

export default function LeaveRequests() {
  const { user } = useAuth();
  const [tab, setTab] = useState("PENDING");
  const leaves = useApi("/api/leaves", { status: tab });
  const settings = useApi("/api/settings");
  const [deciding, setDeciding] = useState(null); // {leave, approve}
  const canDecide = user.role === "ADMIN" || settings.data?.trainer_can_approve_leave === "true";

  return (
    <div>
      <PageHeader eyebrow="Leave" title="Leave requests">
        {canDecide ? "Approve or reject requests from your learners. Approved days show up as On leave automatically."
          : "Only admins can approve leave right now. You can still see every request from your batches."}
      </PageHeader>

      <div className="flex gap-1 border-b border-line mb-6" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                  className={cx("px-4 py-3 -mb-px border-b-2 transition", tab === t.key ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink")}>
            {t.label}
          </button>
        ))}
      </div>

      {leaves.loading && <Spinner />}
      <ErrorBox error={leaves.error} onRetry={leaves.reload} />
      {leaves.data && leaves.data.length === 0 && (
        <EmptyState icon={tab === "PENDING" ? CheckCircle2 : Inbox} title={tab === "PENDING" ? "No pending requests" : "Nothing here yet"}>
          {tab === "PENDING" && "You're all caught up."}
        </EmptyState>
      )}

      <ul className="grid gap-3 md:grid-cols-2">
        {leaves.data?.map((lv) => (
          <li key={lv.id} className="card p-5 flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={lv.learner_name} />
                <div className="min-w-0">
                  <p className="truncate">{lv.learner_name}</p>
                  <p className="label-sm text-ink-soft truncate">{lv.batch_name}</p>
                </div>
              </div>
              <Chip tone={LEAVE_TONE[lv.status]}>{lv.status.toLowerCase()}</Chip>
            </div>
            <p className="mt-4 h-sm">{span(lv.from_date, lv.to_date)}
              <span className="ml-2 label text-ink-soft">{lv.leave_type === "HALF_DAY" ? "Half day" : "Full day"}</span>
            </p>
            <p className="mt-1 text-ink-soft">“{lv.reason}”</p>
            {lv.decision_remarks && <p className="mt-3 label text-ink-soft">{lv.decided_by_name}: {lv.decision_remarks}</p>}
            <div className="mt-auto pt-4 flex items-center justify-between gap-2">
              <span className="label-sm text-quiet">Sent {timeAgo(lv.submitted_at)}</span>
              {lv.status === "PENDING" && canDecide && (
                <div className="flex gap-2">
                  <Button size="sm" variant="danger" onClick={() => setDeciding({ leave: lv, approve: false })}>Reject</Button>
                  <Button size="sm" onClick={() => setDeciding({ leave: lv, approve: true })}>Approve</Button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      <DecisionModal state={deciding} onClose={() => setDeciding(null)} onDone={() => { setDeciding(null); leaves.reload(); }} />
    </div>
  );
}

function DecisionModal({ state, onClose, onDone }) {
  const toast = useToast();
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  if (!state) return null;
  const { leave, approve } = state;

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/api/leaves/${leave.id}/decision`, { method: "POST", body: { approve, remarks: remarks.trim() || null } });
      toast(approve ? `Approved ${leave.learner_name.split(" ")[0]}'s leave` : "Leave rejected");
      setRemarks("");
      onDone();
    } catch (err) {
      toast(err.message, "bad");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={approve ? "Approve leave" : "Reject leave"}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant={approve ? "primary" : "danger"} loading={busy} onClick={submit} disabled={!approve && remarks.trim().length < 3}>
          {approve ? "Approve" : "Reject"}
        </Button>
      </>}>
      <p className="text-ink-soft">{leave.learner_name} · {span(leave.from_date, leave.to_date)}</p>
      <div className="mt-4">
        <Field label={approve ? "Note for the learner (optional)" : "Why is it rejected?"} hint="The learner sees this in their notification.">
          <textarea className="field h-24 py-3 rounded-[16px] resize-none" value={remarks} onChange={(e) => setRemarks(e.target.value)} autoFocus />
        </Field>
      </div>
    </Modal>
  );
}
