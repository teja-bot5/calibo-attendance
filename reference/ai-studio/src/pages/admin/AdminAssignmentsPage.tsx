import { useEffect, useState } from 'react';
import { ArrowRightLeft, Star, Trash2, UserPlus } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { useToast } from '../../lib/toastContext.tsx';
import { AppShell } from '../../components/app/AppShell.tsx';
import { DetailSheet } from '../../components/app/DetailSheet.tsx';
import { SecondaryButton, SkeletonRows, TactileButton } from '../../components/ui/CaliboPrimitives.tsx';
import { formatDateWithYear, getIstToday } from '../../shared/date.ts';

export function AdminTrainerAssignmentPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<{
    batches: Array<{ id: number; code: string; name: string; course: string; status: string }>;
    trainers: Array<{ id: number; code: string; name: string; email: string; isActive: boolean }>;
    links: Array<{ batch_id: number; trainer_id: number; is_primary: number }>;
  } | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<number>(0);
  const [addTrainerId, setAddTrainerId] = useState<number>(0);
  const [saving, setSaving] = useState(false);

  const load = () => {
    apiFetch<any>('/api/admin/assignments/trainers')
      .then((d) => {
        setData(d);
        if (!selectedBatchId && d.batches[0]) setSelectedBatchId(d.batches[0].id);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleAssign = async (trainerId: number, isPrimary: boolean) => {
    if (!selectedBatchId || !trainerId) return;
    setSaving(true);
    try {
      await apiFetch(`/api/admin/batches/${selectedBatchId}/trainers`, {
        method: 'POST',
        json: { trainerId, isPrimary },
      });
      showToast(isPrimary ? 'Primary trainer updated.' : 'Trainer assigned.');
      setAddTrainerId(0);
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (trainerId: number) => {
    if (!selectedBatchId) return;
    try {
      await apiFetch(`/api/admin/batches/${selectedBatchId}/trainers/${trainerId}`, { method: 'DELETE' });
      showToast('Trainer removed from batch.');
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  if (!data) {
    return (
      <AppShell title="Trainer Assignment">
        <SkeletonRows count={5} />
      </AppShell>
    );
  }

  const assignedLinks = data.links.filter((l) => l.batch_id === selectedBatchId);
  const assignedIds = new Set(assignedLinks.map((l) => l.trainer_id));
  const availableTrainers = data.trainers.filter((t) => t.isActive && !assignedIds.has(t.id));

  return (
    <AppShell title="Trainer Assignment" subtitle="Assign primary or co-trainers to each batch.">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)] self-start">
          {data.batches.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBatchId(b.id)}
              className={`w-full text-left px-4 py-3.5 cursor-pointer transition-colors ${
                selectedBatchId === b.id ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--paper)]'
              }`}
            >
              <p className="text-[14px] font-medium text-[var(--ink)]">{b.name}</p>
              <p className="text-[12px] text-[var(--ink-2)]">
                {b.code} · {b.status.toLowerCase()}
              </p>
            </button>
          ))}
        </div>

        <div className="md:col-span-2 space-y-5">
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
            <h2 className="text-[16px] font-medium mb-3">Assigned trainers</h2>
            {assignedLinks.length === 0 ? (
              <p className="text-[14px] text-[var(--ink-3)]">No trainers assigned to this batch yet.</p>
            ) : (
              <div className="divide-y divide-[var(--rule)]">
                {assignedLinks.map((l) => {
                  const t = data.trainers.find((x) => x.id === l.trainer_id);
                  if (!t) return null;
                  return (
                    <div key={t.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[15px] font-medium">{t.name}</p>
                        <p className="text-[12px] text-[var(--ink-3)] font-code">
                          {t.code} · {t.email}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {l.is_primary === 1 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium bg-[var(--accent-soft)] text-[var(--ink)]">
                            <Star className="w-3.5 h-3.5 fill-current" />
                            Primary
                          </span>
                        ) : (
                          <SecondaryButton onClick={() => handleAssign(t.id, true)}>Set primary</SecondaryButton>
                        )}
                        <SecondaryButton danger onClick={() => handleRemove(t.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </SecondaryButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
            <h3 className="text-[15px] font-medium mb-3">Add trainer to batch</h3>
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Choose trainer"
                value={addTrainerId}
                onChange={(e) => setAddTrainerId(Number(e.target.value))}
                className="flex-1 min-w-[200px] h-[42px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
              >
                <option value={0}>Select trainer…</option>
                {availableTrainers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.code})
                  </option>
                ))}
              </select>
              <TactileButton disabled={!addTrainerId} loading={saving} onClick={() => handleAssign(addTrainerId, assignedLinks.length === 0)}>
                <UserPlus className="w-4 h-4" />
                Assign trainer
              </TactileButton>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export function AdminLearnerAssignmentPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<{
    batches: Array<{ id: number; code: string; name: string; course: string; start_date: string; end_date: string; status: string }>;
    learners: Array<{ id: number; code: string; name: string; email: string; activeBatchId: number | null; activeBatchName: string | null; joinDate: string | null }>;
  } | null>(null);

  const [selectedBatchId, setSelectedBatchId] = useState<number>(0);
  const [selectedLearnerIds, setSelectedLearnerIds] = useState<number[]>([]);
  const [assigningIds, setAssigningIds] = useState<number[]>([]);
  const [assignDate, setAssignDate] = useState(getIstToday());

  // Transfer dialog state
  const [transferOpen, setTransferOpen] = useState(false);
  const [toBatchId, setToBatchId] = useState<number>(0);
  const [effectiveDate, setEffectiveDate] = useState(getIstToday());
  const [previewItems, setPreviewItems] = useState<any[] | null>(null);
  const [transferring, setTransferring] = useState(false);

  const load = () => {
    apiFetch<any>('/api/admin/assignments/learners')
      .then((d) => {
        setData(d);
        if (!selectedBatchId && d.batches[0]) setSelectedBatchId(d.batches[0].id);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const toggleSelect = (arr: number[], setArr: (v: number[]) => void, id: number) => {
    setArr(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  };

  const handleAssignUnassigned = async () => {
    if (!selectedBatchId || assigningIds.length === 0) return;
    try {
      await apiFetch(`/api/admin/batches/${selectedBatchId}/learners`, {
        method: 'POST',
        json: { learnerIds: assigningIds, startDate: assignDate },
      });
      showToast(`${assigningIds.length} learner(s) assigned.`);
      setAssigningIds([]);
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handlePreviewTransfer = async () => {
    setTransferring(true);
    try {
      const res = await apiFetch<{ items: any[] }>('/api/admin/assignments/transfer', {
        method: 'POST',
        json: { learnerIds: selectedLearnerIds, toBatchId, effectiveDate, confirm: false },
      });
      setPreviewItems(res.items);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setTransferring(false);
    }
  };

  const handleConfirmTransfer = async () => {
    setTransferring(true);
    try {
      await apiFetch('/api/admin/assignments/transfer', {
        method: 'POST',
        json: { learnerIds: selectedLearnerIds, toBatchId, effectiveDate, confirm: true },
      });
      showToast('Transfer completed.');
      setTransferOpen(false);
      setPreviewItems(null);
      setSelectedLearnerIds([]);
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setTransferring(false);
    }
  };

  if (!data) {
    return (
      <AppShell title="Learner Assignment & Transfer">
        <SkeletonRows count={6} />
      </AppShell>
    );
  }

  const unassigned = data.learners.filter((l) => l.activeBatchId === null);
  const inBatch = data.learners.filter((l) => l.activeBatchId === selectedBatchId);
  const activeBatches = data.batches.filter((b) => b.status === 'ACTIVE');

  return (
    <AppShell
      title="Learner Assignment & Transfer"
      subtitle="Each learner belongs to one active batch at a time."
      primaryAction={
        <TactileButton
          disabled={selectedLearnerIds.length === 0}
          onClick={() => {
            setPreviewItems(null);
            const other = activeBatches.find((b) => b.id !== selectedBatchId);
            if (other) setToBatchId(other.id);
            setTransferOpen(true);
          }}
        >
          <ArrowRightLeft className="w-4 h-4" />
          Transfer selected ({selectedLearnerIds.length})
        </TactileButton>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Unassigned learners */}
        <section className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[16px] font-medium">Unassigned learners ({unassigned.length})</h2>
          </div>

          {unassigned.length === 0 ? (
            <p className="text-[14px] text-[var(--ink-3)] py-4">All active learners are currently assigned to a batch.</p>
          ) : (
            <>
              <div className="divide-y divide-[var(--rule)] border border-[var(--rule)] rounded-[8px] max-h-[280px] overflow-y-auto mb-4">
                {unassigned.map((l) => (
                  <label key={l.id} className="flex items-center gap-3 px-3.5 py-2.5 cursor-pointer hover:bg-[var(--paper)]">
                    <input
                      type="checkbox"
                      checked={assigningIds.includes(l.id)}
                      onChange={() => toggleSelect(assigningIds, setAssigningIds, l.id)}
                      className="w-4 h-4 accent-[var(--ink)]"
                    />
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium">{l.name}</p>
                      <p className="text-[12px] font-code text-[var(--ink-3)]">{l.code}</p>
                    </div>
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label="Join date"
                  value={assignDate}
                  onChange={(e) => setAssignDate(e.target.value)}
                  className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[13px]"
                />
                <SecondaryButton disabled={assigningIds.length === 0} onClick={handleAssignUnassigned}>
                  Assign to selected batch ({assigningIds.length})
                </SecondaryButton>
              </div>
            </>
          )}
        </section>

        {/* Batch roster & transfer source */}
        <section className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-[16px] font-medium">Current batch roster</h2>
            <select
              aria-label="Pick batch"
              value={selectedBatchId}
              onChange={(e) => {
                setSelectedBatchId(Number(e.target.value));
                setSelectedLearnerIds([]);
              }}
              className="h-[38px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
            >
              {data.batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {inBatch.length === 0 ? (
            <p className="text-[14px] text-[var(--ink-3)] py-4">No learners currently in this batch.</p>
          ) : (
            <div className="divide-y divide-[var(--rule)] border border-[var(--rule)] rounded-[8px] max-h-[340px] overflow-y-auto">
              {inBatch.map((l) => (
                <label key={l.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer hover:bg-[var(--paper)]">
                  <span className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedLearnerIds.includes(l.id)}
                      onChange={() => toggleSelect(selectedLearnerIds, setSelectedLearnerIds, l.id)}
                      className="w-4 h-4 accent-[var(--ink)]"
                    />
                    <span className="min-w-0">
                      <span className="block text-[14px] font-medium">{l.name}</span>
                      <span className="block text-[12px] font-code text-[var(--ink-3)]">{l.code}</span>
                    </span>
                  </span>
                  <span className="text-[12px] text-[var(--ink-3)] font-code shrink-0">
                    Joined {l.joinDate ? formatDateWithYear(l.joinDate) : '—'}
                  </span>
                </label>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Transfer Preview Sheet (Rule B3, B4, B8) */}
      <DetailSheet
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Transfer learners"
        subtitle={`${selectedLearnerIds.length} learner(s) selected`}
        footer={
          previewItems ? (
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setPreviewItems(null)}>Back</SecondaryButton>
              <TactileButton loading={transferring} onClick={handleConfirmTransfer}>
                Confirm transfer
              </TactileButton>
            </div>
          ) : (
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setTransferOpen(false)}>Cancel</SecondaryButton>
              <TactileButton loading={transferring} disabled={!toBatchId} onClick={handlePreviewTransfer}>
                Preview transfer
              </TactileButton>
            </div>
          )
        }
      >
        {!previewItems ? (
          <div className="space-y-4">
            <div>
              <label htmlFor="tr-dest" className="block text-[13px] text-[var(--ink-2)] mb-1">
                Destination batch
              </label>
              <select
                id="tr-dest"
                value={toBatchId}
                onChange={(e) => setToBatchId(Number(e.target.value))}
                className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
              >
                {activeBatches
                  .filter((b) => b.id !== selectedBatchId)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.start_date} – {b.end_date})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="tr-eff" className="block text-[13px] text-[var(--ink-2)] mb-1">
                Effective date in new batch
              </label>
              <input
                id="tr-eff"
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]"
              />
            </div>
            <p className="text-[13px] text-[var(--ink-2)]">
              Earlier attendance remains in the old batch. Pending leaves inside the new batch dates move automatically; others are cancelled.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-[14px] text-[var(--ink-2)]">Check each learner's split dates before confirming:</p>
            <div className="divide-y divide-[var(--rule)] border border-[var(--rule)] rounded-[8px]">
              {previewItems.map((item) => (
                <div key={item.learnerId} className="p-3.5 text-[14px]">
                  <p className="font-medium text-[var(--ink)]">{item.learnerName}</p>
                  <p className="text-[13px] text-[var(--ink-2)] mt-1">
                    Until {formatDateWithYear(item.untilDate)} in {item.fromBatchName} → from {formatDateWithYear(item.fromDate)} in {item.toBatchName}
                  </p>
                  {(item.pendingLeavesMoving > 0 || item.pendingLeavesCancelling > 0) && (
                    <p className="text-[12px] text-[var(--ink-3)] mt-1">
                      Pending leaves: {item.pendingLeavesMoving} moving, {item.pendingLeavesCancelling} cancelling
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </DetailSheet>
    </AppShell>
  );
}
