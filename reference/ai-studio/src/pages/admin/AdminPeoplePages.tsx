import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Copy, GraduationCap, KeyRound, Search, Upload, UserCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { useToast } from '../../lib/toastContext.tsx';
import { AppShell } from '../../components/app/AppShell.tsx';
import { DetailSheet } from '../../components/app/DetailSheet.tsx';
import { EmptyState, SecondaryButton, SkeletonRows, StampBadge, TactileButton } from '../../components/ui/CaliboPrimitives.tsx';
import { StatusChip } from '../../components/app/StatusChip.tsx';
import { formatDateWithYear, formatIstDateTime, formatShortDate } from '../../shared/date.ts';
import { formatPercentage } from '../../shared/percentage.ts';

function TempPasswordSheet({
  info,
  onClose,
}: {
  info: { name: string; email: string; tempPassword: string } | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState<'pwd' | 'wa' | null>(null);

  if (!info) return null;

  const copyPwd = async () => {
    await navigator.clipboard.writeText(info.tempPassword);
    setCopied('pwd');
    setTimeout(() => setCopied(null), 1800);
  };

  const copyWhatsApp = async () => {
    const loginUrl = `${window.location.origin}/login`;
    const msg = `Hi ${info.name}, your Calibo Attendance account is ready.\nSign in: ${loginUrl}\nEmail: ${info.email}\nTemporary password: ${info.tempPassword}\nPlease change your password on first login.`;
    await navigator.clipboard.writeText(msg);
    setCopied('wa');
    setTimeout(() => setCopied(null), 1800);
  };

  return (
    <DetailSheet
      open={Boolean(info)}
      onClose={onClose}
      title="Temporary password created"
      subtitle="Shown once — share it with the user now."
      footer={<TactileButton fullWidth onClick={onClose}>Done</TactileButton>}
    >
      <div className="space-y-4">
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--paper)] p-4">
          <p className="text-[13px] text-[var(--ink-2)]">{info.name}</p>
          <p className="text-[13px] text-[var(--ink-3)] font-code">{info.email}</p>
          <p className="mt-3 text-[12px] text-[var(--ink-3)]">Temporary password</p>
          <p className="text-[22px] font-code font-medium tracking-wide text-[var(--ink)] mt-0.5 select-all">{info.tempPassword}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SecondaryButton onClick={copyPwd}>
            {copied === 'pwd' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied === 'pwd' ? 'Copied password' : 'Copy password'}
          </SecondaryButton>
          <SecondaryButton onClick={copyWhatsApp}>
            {copied === 'wa' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied === 'wa' ? 'Copied WhatsApp invite' : 'Copy WhatsApp invite'}
          </SecondaryButton>
        </div>
      </div>
    </DetailSheet>
  );
}

export function AdminTrainersPage() {
  const { showToast } = useToast();
  const [trainers, setTrainers] = useState<any[] | null>(null);
  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [tempInfo, setTempInfo] = useState<{ name: string; email: string; tempPassword: string } | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [mobile, setMobile] = useState('');
  const [batchId, setBatchId] = useState<number | ''>('');
  const [saving, setSaving] = useState(false);

  const load = () => {
    apiFetch<{ trainers: any[] }>('/api/admin/trainers').then((d) => setTrainers(d.trainers)).catch(() => {});
  };

  useEffect(() => {
    load();
    apiFetch<{ batches: Array<{ id: number; name: string }> }>('/api/admin/batches?status=ACTIVE')
      .then((d) => setBatches(d.batches))
      .catch(() => {});
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ name: string; email: string; tempPassword: string }>('/api/admin/trainers', {
        method: 'POST',
        json: { name, email, username, mobile, batchId: batchId || null },
      });
      setAddOpen(false);
      setName('');
      setEmail('');
      setUsername('');
      setMobile('');
      setBatchId('');
      setTempInfo(res);
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await apiFetch(`/api/admin/users/${editing.id}`, {
        method: 'PATCH',
        json: { name: editing.name, email: editing.email, username: editing.username || '', mobile: editing.mobile || '' },
      });
      showToast('Trainer updated.');
      setEditing(null);
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (t: any) => {
    try {
      await apiFetch(`/api/admin/users/${t.id}/active`, { method: 'POST', json: { isActive: !t.isActive } });
      showToast(t.isActive ? 'Trainer deactivated.' : 'Trainer reactivated.');
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleResetPwd = async (t: any) => {
    try {
      const res = await apiFetch<{ name: string; email: string; tempPassword: string }>(`/api/admin/users/${t.id}/reset-password`, {
        method: 'POST',
      });
      setTempInfo(res);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <AppShell
      title="Trainer Management"
      subtitle="Add trainers, manage batches, or issue temporary passwords."
      primaryAction={<TactileButton onClick={() => setAddOpen(true)}>Add trainer</TactileButton>}
    >
      {!trainers ? (
        <SkeletonRows count={4} />
      ) : trainers.length === 0 ? (
        <EmptyState icon={<UserCheck className="w-5 h-5" />} title="No trainers yet" description="Add your first trainer to begin assigning batches." />
      ) : (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
          {trainers.map((t) => (
            <div key={t.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-[15px] font-medium text-[var(--ink)]">{t.name}</span>
                  <span className="text-[12px] font-code text-[var(--ink-3)]">{t.code}</span>
                  {!t.isActive && (
                    <span className="text-[12px] px-2 py-0.5 rounded-full bg-[var(--tint)] text-[var(--ink-2)]">Inactive</span>
                  )}
                </div>
                <p className="text-[13px] text-[var(--ink-2)] mt-0.5">
                  {t.email} {t.mobile ? `· ${t.mobile}` : ''}
                </p>
                <p className="text-[12px] text-[var(--ink-3)] mt-1">
                  Batches: {t.batches.length > 0 ? t.batches.map((b: any) => b.name).join(', ') : 'None assigned'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <SecondaryButton onClick={() => setEditing({ ...t })}>Edit</SecondaryButton>
                <SecondaryButton onClick={() => handleResetPwd(t)}>
                  <KeyRound className="w-3.5 h-3.5" />
                  Reset password
                </SecondaryButton>
                <SecondaryButton danger={t.isActive} onClick={() => handleToggleActive(t)}>
                  {t.isActive ? 'Deactivate' : 'Activate'}
                </SecondaryButton>
              </div>
            </div>
          ))}
        </div>
      )}

      <DetailSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add trainer"
        footer={
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setAddOpen(false)}>Cancel</SecondaryButton>
            <TactileButton type="submit" form="add-trainer-form" loading={saving}>
              Create trainer
            </TactileButton>
          </div>
        }
      >
        <form id="add-trainer-form" onSubmit={handleAdd} className="space-y-4">
          <div>
            <label htmlFor="t-name" className="block text-[13px] text-[var(--ink-2)] mb-1">Full name</label>
            <input id="t-name" required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
          </div>
          <div>
            <label htmlFor="t-email" className="block text-[13px] text-[var(--ink-2)] mb-1">Email</label>
            <input id="t-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="t-user" className="block text-[13px] text-[var(--ink-2)] mb-1">Username (optional)</label>
              <input id="t-user" value={username} onChange={(e) => setUsername(e.target.value)} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
            </div>
            <div>
              <label htmlFor="t-mob" className="block text-[13px] text-[var(--ink-2)] mb-1">Mobile</label>
              <input id="t-mob" value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
            </div>
          </div>
          <div>
            <label htmlFor="t-batch" className="block text-[13px] text-[var(--ink-2)] mb-1">Assign to batch (optional)</label>
            <select id="t-batch" value={batchId} onChange={(e) => setBatchId(e.target.value ? Number(e.target.value) : '')} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]">
              <option value="">None yet</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
        </form>
      </DetailSheet>

      <DetailSheet
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit trainer"
        footer={
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setEditing(null)}>Cancel</SecondaryButton>
            <TactileButton type="submit" form="edit-trainer-form" loading={saving}>
              Save changes
            </TactileButton>
          </div>
        }
      >
        {editing && (
          <form id="edit-trainer-form" onSubmit={handleEditSave} className="space-y-4">
            <div>
              <label htmlFor="et-name" className="block text-[13px] text-[var(--ink-2)] mb-1">Full name</label>
              <input id="et-name" required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
            </div>
            <div>
              <label htmlFor="et-email" className="block text-[13px] text-[var(--ink-2)] mb-1">Email</label>
              <input id="et-email" type="email" required value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
            </div>
            <div>
              <label htmlFor="et-mob" className="block text-[13px] text-[var(--ink-2)] mb-1">Mobile</label>
              <input id="et-mob" value={editing.mobile || ''} onChange={(e) => setEditing({ ...editing, mobile: e.target.value })} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
            </div>
          </form>
        )}
      </DetailSheet>

      <TempPasswordSheet info={tempInfo} onClose={() => setTempInfo(null)} />
    </AppShell>
  );
}

export function AdminLearnersPage() {
  const { showToast } = useToast();
  const [learners, setLearners] = useState<any[] | null>(null);
  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);
  const [batchFilter, setBatchFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [addOpen, setAddOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [tempInfo, setTempInfo] = useState<{ name: string; email: string; tempPassword: string } | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [batchId, setBatchId] = useState<number | ''>('');
  const [saving, setSaving] = useState(false);

  const [csvText, setCsvText] = useState('Name, Email, Mobile\n');
  const [csvBatchId, setCsvBatchId] = useState<number | ''>('');
  const [csvResult, setCsvResult] = useState<{ created: any[]; skipped: any[] } | null>(null);

  const load = () => {
    const q = new URLSearchParams({ status: statusFilter });
    if (batchFilter) q.set('batchId', batchFilter);
    if (search.trim()) q.set('q', search.trim());
    apiFetch<{ learners: any[] }>(`/api/admin/learners?${q.toString()}`)
      .then((d) => setLearners(d.learners))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [batchFilter, statusFilter, search]);

  useEffect(() => {
    apiFetch<{ batches: Array<{ id: number; name: string }> }>('/api/admin/batches?status=ACTIVE')
      .then((d) => setBatches(d.batches))
      .catch(() => {});
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ name: string; email: string; tempPassword: string }>('/api/admin/learners', {
        method: 'POST',
        json: { name, email, mobile, batchId: batchId || null },
      });
      setAddOpen(false);
      setName('');
      setEmail('');
      setMobile('');
      setBatchId('');
      setTempInfo(res);
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then(setCsvText).catch(() => {});
  };

  const handleCsvImport = async () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = lines
      .filter((l, idx) => !(idx === 0 && l.toLowerCase().includes('email')))
      .map((l) => {
        const parts = l.split(',').map((p) => p.trim().replace(/^"|"$/g, ''));
        return { name: parts[0] || '', email: parts[1] || '', mobile: parts[2] || '' };
      });
    if (rows.length === 0) {
      showToast('Paste or upload at least one learner row.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{ created: any[]; skipped: any[] }>('/api/admin/learners/import-csv', {
        method: 'POST',
        json: { batchId: csvBatchId || null, rows },
      });
      setCsvResult(res);
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkDeactivate = async () => {
    if (selectedIds.length === 0) return;
    try {
      await apiFetch('/api/admin/learners/bulk-deactivate', { method: 'POST', json: { ids: selectedIds } });
      showToast(`${selectedIds.length} learner(s) deactivated.`);
      setSelectedIds([]);
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <AppShell
      title="Learner Management"
      subtitle="Enroll learners, import CSV lists, or inspect individual records."
      primaryAction={<TactileButton onClick={() => setAddOpen(true)}>Add learner</TactileButton>}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-[300px]">
            <Search className="w-4 h-4 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, email"
              className="w-full h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] pl-9 pr-3 text-[14px]"
            />
          </div>
          <select
            aria-label="Filter by batch"
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
          >
            <option value="">All batches</option>
            <option value="-1">Unassigned</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="h-[40px] rounded-[6px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 text-[14px]"
          >
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="ALL">All statuses</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {selectedIds.length > 0 && (
            <SecondaryButton danger onClick={handleBulkDeactivate}>
              Deactivate ({selectedIds.length})
            </SecondaryButton>
          )}
          <SecondaryButton
            onClick={() => {
              setCsvResult(null);
              setCsvOpen(true);
            }}
          >
            <Upload className="w-4 h-4" />
            Import CSV
          </SecondaryButton>
        </div>
      </div>

      {!learners ? (
        <SkeletonRows count={6} />
      ) : learners.length === 0 ? (
        <EmptyState icon={<GraduationCap className="w-5 h-5" />} title="No learners found" description="Try clearing the search or filter." />
      ) : (
        <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--tint)] border-b border-[var(--rule)] text-[13px] text-[var(--ink-2)]">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all visible learners"
                    checked={learners.length > 0 && selectedIds.length === learners.length}
                    onChange={(e) => setSelectedIds(e.target.checked ? learners.map((l) => l.id) : [])}
                    className="w-4 h-4 accent-[var(--ink)]"
                  />
                </th>
                <th className="py-3 px-3 font-medium">Learner</th>
                <th className="py-3 px-3 font-medium">Batch</th>
                <th className="py-3 px-3 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)] text-[14px]">
              {learners.map((l) => (
                <tr key={l.id} className="hover:bg-[var(--paper)]">
                  <td className="py-3 px-4">
                    <input
                      type="checkbox"
                      aria-label={`Select ${l.name}`}
                      checked={selectedIds.includes(l.id)}
                      onChange={() =>
                        setSelectedIds((prev) => (prev.includes(l.id) ? prev.filter((x) => x !== l.id) : [...prev, l.id]))
                      }
                      className="w-4 h-4 accent-[var(--ink)]"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <Link to={`/admin/learners/${l.id}`} className="font-medium text-[var(--ink)] hover:underline">
                      {l.name}
                    </Link>
                    <span className="block text-[12px] font-code text-[var(--ink-3)]">
                      {l.code} · {l.email}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-[var(--ink-2)]">{l.activeBatchName || 'Unassigned'}</td>
                  <td className="py-3 px-3">
                    <span className="text-[12px] px-2 py-0.5 rounded-full bg-[var(--tint)] text-[var(--ink)]">
                      {l.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-code font-medium">{formatPercentage(l.stats.percentage)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Learner Sheet */}
      <DetailSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add learner"
        footer={
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setAddOpen(false)}>Cancel</SecondaryButton>
            <TactileButton type="submit" form="add-learner-form" loading={saving}>
              Create learner
            </TactileButton>
          </div>
        }
      >
        <form id="add-learner-form" onSubmit={handleAdd} className="space-y-4">
          <div>
            <label htmlFor="l-name" className="block text-[13px] text-[var(--ink-2)] mb-1">Full name</label>
            <input id="l-name" required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
          </div>
          <div>
            <label htmlFor="l-email" className="block text-[13px] text-[var(--ink-2)] mb-1">Email</label>
            <input id="l-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
          </div>
          <div>
            <label htmlFor="l-mob" className="block text-[13px] text-[var(--ink-2)] mb-1">Mobile</label>
            <input id="l-mob" value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]" />
          </div>
          <div>
            <label htmlFor="l-batch" className="block text-[13px] text-[var(--ink-2)] mb-1">Enroll in batch (optional)</label>
            <select id="l-batch" value={batchId} onChange={(e) => setBatchId(e.target.value ? Number(e.target.value) : '')} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]">
              <option value="">Leave unassigned</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
        </form>
      </DetailSheet>

      {/* CSV Import Sheet */}
      <DetailSheet
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Import learners from CSV"
        subtitle="Columns: Name, Email, Mobile. Duplicate emails are skipped safely."
        footer={
          csvResult ? (
            <TactileButton fullWidth onClick={() => setCsvOpen(false)}>Done</TactileButton>
          ) : (
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setCsvOpen(false)}>Cancel</SecondaryButton>
              <TactileButton loading={saving} onClick={handleCsvImport}>Import learners</TactileButton>
            </div>
          )
        }
      >
        {!csvResult ? (
          <div className="space-y-4">
            <div>
              <label htmlFor="csv-batch" className="block text-[13px] text-[var(--ink-2)] mb-1">Assign imported learners to batch</label>
              <select id="csv-batch" value={csvBatchId} onChange={(e) => setCsvBatchId(e.target.value ? Number(e.target.value) : '')} className="w-full h-[42px] rounded-[6px] border border-[var(--rule-strong)] px-3 text-[14px]">
                <option value="">Leave unassigned</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="csv-file" className="block text-[13px] text-[var(--ink-2)] mb-1">Upload .csv file</label>
              <input id="csv-file" type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="text-[13px]" />
            </div>
            <div>
              <label htmlFor="csv-text" className="block text-[13px] text-[var(--ink-2)] mb-1">Or paste CSV rows</label>
              <textarea
                id="csv-text"
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-[6px] border border-[var(--rule-strong)] px-3 py-2 text-[13px] font-code"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-[8px] border border-[var(--rule)] bg-[var(--paper)] p-3.5 text-[14px]">
              Created <strong>{csvResult.created.length}</strong> learner(s) · Skipped <strong>{csvResult.skipped.length}</strong>
            </div>
            {csvResult.created.length > 0 && (
              <div className="divide-y divide-[var(--rule)] border border-[var(--rule)] rounded-[8px] max-h-[220px] overflow-y-auto text-[13px]">
                {csvResult.created.map((c) => (
                  <div key={c.code} className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <span>{c.name} ({c.email})</span>
                    <span className="font-code font-medium select-all">{c.tempPassword}</span>
                  </div>
                ))}
              </div>
            )}
            {csvResult.skipped.length > 0 && (
              <div className="divide-y divide-[var(--rule)] border border-[var(--rule)] rounded-[8px] text-[13px] text-[var(--danger)]">
                {csvResult.skipped.map((s, idx) => (
                  <div key={idx} className="px-3.5 py-2">{s.email}: {s.reason}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </DetailSheet>

      <TempPasswordSheet info={tempInfo} onClose={() => setTempInfo(null)} />
    </AppShell>
  );
}

export function AdminLearnerDetailPage() {
  const { id } = useParams();
  const { showToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [tempInfo, setTempInfo] = useState<{ name: string; email: string; tempPassword: string } | null>(null);

  const load = () => {
    apiFetch(`/api/admin/learners/${id}`).then(setData).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleToggleActive = async () => {
    if (!data) return;
    try {
      await apiFetch(`/api/admin/users/${id}/active`, { method: 'POST', json: { isActive: !data.learner.isActive } });
      showToast(data.learner.isActive ? 'Learner deactivated.' : 'Learner reactivated.');
      load();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleResetPassword = async () => {
    try {
      const res = await apiFetch<{ name: string; email: string; tempPassword: string }>(`/api/admin/users/${id}/reset-password`, {
        method: 'POST',
      });
      setTempInfo(res);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  if (!data) {
    return (
      <AppShell title="Learner Profile">
        <SkeletonRows count={6} />
      </AppShell>
    );
  }

  return (
    <AppShell
      title={data.learner.name}
      subtitle={`${data.learner.code} · ${data.learner.email} ${data.learner.mobile ? `· ${data.learner.mobile}` : ''}`}
      primaryAction={
        <div className="flex gap-2">
          <SecondaryButton onClick={handleResetPassword}>
            <KeyRound className="w-4 h-4" />
            Reset password
          </SecondaryButton>
          <SecondaryButton danger={data.learner.isActive} onClick={handleToggleActive}>
            {data.learner.isActive ? 'Deactivate' : 'Activate'}
          </SecondaryButton>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
            <p className="text-[12px] text-[var(--ink-3)]">Overall %</p>
            <p className="text-[26px] font-code font-medium mt-1">{formatPercentage(data.stats.percentage)}</p>
          </div>
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
            <p className="text-[12px] text-[var(--ink-3)]">Present</p>
            <p className="text-[22px] font-code font-medium mt-1 text-[var(--st-present-text)]">{data.stats.present}</p>
          </div>
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
            <p className="text-[12px] text-[var(--ink-3)]">Late</p>
            <p className="text-[22px] font-code font-medium mt-1 text-[var(--st-late-text)]">{data.stats.late}</p>
          </div>
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
            <p className="text-[12px] text-[var(--ink-3)]">Absent</p>
            <p className="text-[22px] font-code font-medium mt-1 text-[var(--st-absent-text)]">{data.stats.absent}</p>
          </div>
          <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-4">
            <p className="text-[12px] text-[var(--ink-3)]">Approved leave</p>
            <p className="text-[22px] font-code font-medium mt-1 text-[var(--st-leave-text)]">{data.stats.onLeave}</p>
          </div>
        </div>

        {/* Batch Assignment Timeline */}
        <section className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[16px] font-medium">Batch timeline</h2>
            <Link to="/admin/assignments/learners" className="text-[13px] underline text-[var(--ink-2)]">
              Transfer batch
            </Link>
          </div>
          <div className="divide-y divide-[var(--rule)]">
            {data.assignments.map((a: any) => (
              <div key={a.id} className="py-2.5 flex items-center justify-between text-[14px]">
                <span>
                  <span className="font-medium">{a.batch_name}</span>{' '}
                  <span className="text-[12px] font-code text-[var(--ink-3)]">({a.batch_code})</span>
                </span>
                <span className="text-[13px] font-code text-[var(--ink-2)]">
                  {formatDateWithYear(a.start_date)} → {a.end_date ? formatDateWithYear(a.end_date) : 'Current'}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Leaves & Attendance History */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
            <h2 className="text-[16px] font-medium mb-3">Leave applications</h2>
            {data.leaves.length === 0 ? (
              <p className="text-[14px] text-[var(--ink-3)]">No leaves submitted.</p>
            ) : (
              <div className="divide-y divide-[var(--rule)]">
                {data.leaves.map((lv: any) => (
                  <div key={lv.id} className="py-2.5 flex items-center justify-between gap-2 text-[13px]">
                    <div>
                      <p className="font-medium">
                        {lv.code} · {formatShortDate(lv.from_date)}
                        {lv.to_date !== lv.from_date ? ` – ${formatShortDate(lv.to_date)}` : ''}
                      </p>
                      <p className="text-[var(--ink-2)]">{lv.reason}</p>
                    </div>
                    <StampBadge status={lv.status} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
            <h2 className="text-[16px] font-medium mb-3">Recent attendance ({data.history.length} records)</h2>
            <div className="divide-y divide-[var(--rule)] max-h-[340px] overflow-y-auto">
              {data.history.slice(0, 20).map((h: any) => (
                <div key={`${h.date}-${h.batch_code}`} className="py-2.5 flex items-center justify-between text-[13px]">
                  <div>
                    <span className="font-medium">{formatShortDate(h.date)}</span>
                    <span className="text-[var(--ink-3)] ml-2">{h.batch_name}</span>
                  </div>
                  <StatusChip status={h.status} compact />
                </div>
              ))}
            </div>
          </section>
        </div>

        {data.corrections.length > 0 && (
          <section className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] p-5">
            <h2 className="text-[16px] font-medium mb-3">Correction audit trail</h2>
            <div className="divide-y divide-[var(--rule)] text-[13px]">
              {data.corrections.map((c: any, idx: number) => (
                <div key={idx} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>{formatShortDate(c.date)}</strong>: {c.old_status} → {c.new_status} ({c.reason})
                  </span>
                  <span className="text-[var(--ink-3)] font-code">
                    {c.changed_by_name} · {formatIstDateTime(c.changed_at)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <TempPasswordSheet info={tempInfo} onClose={() => setTempInfo(null)} />
    </AppShell>
  );
}
