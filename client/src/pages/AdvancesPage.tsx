import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { Badge, Button, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { ApiError, api, jsonBody } from '../lib/api';
import { formatCurrency, formatDate, formatPercent, toDateInputValue } from '../lib/format';
import type {
  Advance,
  AdvancesResponse,
  DistributionPreview,
  PartnersResponse,
  SharingOverview,
} from '../types';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function AdvancesPage() {
  const queryClient = useQueryClient();
  const [periodId, setPeriodId] = useState('');
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<Advance | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const sharingQuery = useQuery({
    queryKey: ['sharing', 'overview'],
    queryFn: () => api<SharingOverview>('/sharing/overview'),
  });

  const overviewQuery = useQuery({
    queryKey: ['advances', 'overview', periodId],
    queryFn: () =>
      api<{
        period: { _id: string; startDate: string } | null;
        preview: DistributionPreview | null;
        advances: Advance[];
      }>(`/advances/overview${periodId ? `?periodId=${periodId}` : ''}`),
  });

  const listQuery = useQuery({
    queryKey: ['advances', 'list', periodId],
    queryFn: () =>
      api<AdvancesResponse>(`/advances?limit=200${periodId ? `&periodId=${periodId}` : ''}`),
  });

  const partnersQuery = useQuery({
    queryKey: ['partners'],
    queryFn: () => api<PartnersResponse>('/partners'),
  });

  useEffect(() => {
    if (!periodId && sharingQuery.data?.open) {
      setPeriodId(String(sharingQuery.data.open._id));
    }
  }, [sharingQuery.data, periodId]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['advances'] }),
      queryClient.invalidateQueries({ queryKey: ['sharing'] }),
      queryClient.invalidateQueries({ queryKey: ['distributions'] }),
      queryClient.invalidateQueries({ queryKey: ['cash-bank'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (values: { date: string; partnerId: string; amount: string; note: string }) =>
      api<{ advance: Advance }>('/advances', {
        method: 'POST',
        body: jsonBody({
          periodId: periodId || undefined,
          date: values.date,
          partnerId: values.partnerId,
          amount: Number(values.amount),
          note: values.note || undefined,
        }),
      }),
    onSuccess: async (response) => {
      await invalidate();
      setAdvanceOpen(false);
      setNotice(response.advance.warning ?? 'Advance recorded.');
    },
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api(`/advances/${id}/void`, {
        method: 'PATCH',
        body: jsonBody({ reason, confirm: true }),
      }),
    onSuccess: async () => {
      await invalidate();
      setVoidTarget(null);
    },
  });

  const handleCreate = async (values: {
    date: string;
    partnerId: string;
    amount: string;
    note: string;
  }) => {
    setError('');
    setNotice('');
    try {
      await createMutation.mutateAsync(values);
    } catch (err) {
      setError(errorMessage(err, 'Could not record the advance'));
    }
  };

  const handleVoid = async (reason: string) => {
    if (!voidTarget) return;
    setError('');
    try {
      await voidMutation.mutateAsync({ id: voidTarget._id, reason });
    } catch (err) {
      setError(errorMessage(err, 'Could not void the advance'));
    }
  };

  const preview = overviewQuery.data?.preview ?? null;
  const advances = listQuery.data?.advances ?? [];
  const partners = partnersQuery.data?.partners.filter((partner) => partner.status === 'active') ?? [];

  return (
    <>
      <PageHeader
        title="Partner Advances"
        subtitle="Record money taken by a partner before final distribution."
        action={
          <Button onClick={() => { setError(''); setNotice(''); setAdvanceOpen(true); }} disabled={!periodId}>
            Record advance
          </Button>
        }
      />

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>
      )}
      {notice && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</p>
      )}

      <Card className="mb-6">
        <Field label="Sharing period">
          <select className={inputClass} value={periodId} onChange={(event) => setPeriodId(event.target.value)}>
            <option value="">Select a period</option>
            {sharingQuery.data?.open && (
              <option value={String(sharingQuery.data.open._id)}>
                Current · {formatDate(sharingQuery.data.open.startDate)}
              </option>
            )}
          </select>
        </Field>
        {!periodId && <p className="mt-2 text-sm text-ink-500">Open a sharing period before recording advances.</p>}
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-ink-900">Partner position</h2>
          <p className="text-sm text-ink-500">Advances reduce what remains payable to each partner.</p>
        </div>
        {!preview ? (
          <div className="p-5"><EmptyState title="No preview available" description="Set aside money in the sharing period to see partner positions." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Partner</th>
                  <th className="px-4 py-3 text-right font-medium">Share</th>
                  <th className="px-4 py-3 text-right font-medium">Entitled</th>
                  <th className="px-4 py-3 text-right font-medium">Advance</th>
                  <th className="px-4 py-3 text-right font-medium">Paid</th>
                  <th className="px-4 py-3 text-right font-medium">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.partners.map((partner) => (
                  <tr key={partner.partnerId} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium text-ink-900">
                      {partner.partnerName}
                      {partner.overAdvancePaise > 0 && (
                        <p className="text-xs text-red-700">Over by {formatCurrency(partner.overAdvancePaise)}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-ink-700">{formatPercent(partner.percentageBasisPoints)}</td>
                    <td className="px-4 py-3 text-right text-ink-700">{formatCurrency(partner.sharePaise)}</td>
                    <td className="px-4 py-3 text-right text-ink-700">{formatCurrency(partner.advancePaise)}</td>
                    <td className="px-4 py-3 text-right text-ink-700">{formatCurrency(partner.distributedPaise)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-ink-900">{formatCurrency(partner.remainingPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6 overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-ink-900">Advance history</h2>
          <p className="text-sm text-ink-500">Total recorded: {formatCurrency(listQuery.data?.totalPaise ?? 0)}</p>
        </div>
        {advances.length === 0 ? (
          <div className="p-5"><EmptyState title="No advances yet" description="Advances taken by partners will appear here." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Partner</th>
                  <th className="px-4 py-3 font-medium">Note</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {advances.map((advance) => (
                  <tr key={advance._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 text-ink-700">{formatDate(advance.date)}</td>
                    <td className="px-4 py-3 font-medium text-ink-900">{advance.partnerName}</td>
                    <td className="px-4 py-3 text-ink-500">{advance.note || '—'}</td>
                    <td className="px-4 py-3 text-right font-semibold text-ink-900">{formatCurrency(advance.amountPaise)}</td>
                    <td className="px-4 py-3"><Badge tone={advance.status === 'recorded' ? 'green' : 'slate'}>{advance.status}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      {advance.status === 'recorded' && (
                        <Button
                          variant="ghost"
                          className="px-2 text-red-700 hover:bg-red-50"
                          onClick={() => { setError(''); setVoidTarget(advance); }}
                        >
                          Void
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={advanceOpen} title="Record partner advance" onClose={() => { setError(''); setAdvanceOpen(false); }}>
        <AdvanceForm
          partners={partners}
          busy={createMutation.isPending}
          error={error}
          onCancel={() => { setError(''); setAdvanceOpen(false); }}
          onSubmit={handleCreate}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(voidTarget)}
        title="Void advance"
        description="This returns the advance to the sharing fund and keeps the original record in audit history."
        confirmLabel="Void advance"
        requireReason
        busy={voidMutation.isPending}
        onCancel={() => setVoidTarget(null)}
        onConfirm={handleVoid}
      />
    </>
  );
}

function AdvanceForm({
  partners,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  partners: { _id: string; fullName: string }[];
  busy: boolean;
  error: string;
  onCancel: () => void;
  onSubmit: (values: { date: string; partnerId: string; amount: string; note: string }) => void;
}) {
  const [date, setDate] = useState(() => toDateInputValue(undefined));
  const [partnerId, setPartnerId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({ date, partnerId, amount, note });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date">
          <input className={inputClass} type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </Field>
        <Field label="Amount (₹)">
          <input className={inputClass} type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required />
        </Field>
      </div>
      <Field label="Partner">
        <select className={inputClass} value={partnerId} onChange={(event) => setPartnerId(event.target.value)} required>
          <option value="">Select partner</option>
          {partners.map((partner) => (
            <option key={partner._id} value={partner._id}>{partner.fullName}</option>
          ))}
        </select>
      </Field>
      <Field label="Note">
        <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" disabled={busy || !partnerId || Number(amount) <= 0}>Record advance</Button>
      </div>
    </form>
  );
}
