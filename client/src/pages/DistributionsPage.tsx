import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { Badge, Button, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { ApiError, api, jsonBody } from '../lib/api';
import { formatCurrency, formatDate, formatPercent, toDateInputValue } from '../lib/format';
import type {
  Distribution,
  DistributionPreview,
  DistributionsResponse,
  SharingOverview,
  TransferAccountKey,
} from '../types';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function DistributionsPage() {
  const queryClient = useQueryClient();
  const [periodId, setPeriodId] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [selectedPartnerId, setSelectedPartnerId] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<Distribution | null>(null);
  const [voidTarget, setVoidTarget] = useState<Distribution | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const sharingQuery = useQuery({
    queryKey: ['sharing', 'overview'],
    queryFn: () => api<SharingOverview>('/sharing/overview'),
  });

  const overviewQuery = useQuery({
    queryKey: ['distributions', 'overview', periodId],
    queryFn: () =>
      api<{
        period: { _id: string; startDate: string } | null;
        preview: DistributionPreview | null;
        distributions: Distribution[];
      }>(`/distributions/overview${periodId ? `?periodId=${periodId}` : ''}`),
  });

  const listQuery = useQuery({
    queryKey: ['distributions', 'list', periodId],
    queryFn: () =>
      api<DistributionsResponse>(
        `/distributions?limit=200${periodId ? `&periodId=${periodId}` : ''}`,
      ),
  });

  useEffect(() => {
    if (!periodId && sharingQuery.data?.open) {
      setPeriodId(String(sharingQuery.data.open._id));
    }
  }, [sharingQuery.data, periodId]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['distributions'] }),
      queryClient.invalidateQueries({ queryKey: ['advances'] }),
      queryClient.invalidateQueries({ queryKey: ['sharing'] }),
      queryClient.invalidateQueries({ queryKey: ['cash-bank'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (values: {
      date: string;
      partnerId: string;
      amount: string;
      payoutAccount: TransferAccountKey;
      note: string;
    }) =>
      api<{ distribution: Distribution }>('/distributions', {
        method: 'POST',
        body: jsonBody({
          periodId: periodId || undefined,
          date: values.date,
          partnerId: values.partnerId,
          amount: Number(values.amount),
          payoutAccount: values.payoutAccount,
          note: values.note || undefined,
        }),
      }),
    onSuccess: async () => {
      await invalidate();
      setPayOpen(false);
      setNotice('Distribution saved as a draft. Confirm it to update balances.');
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (id: string) =>
      api<{ distribution: Distribution }>(`/distributions/${id}/confirm`, {
        method: 'POST',
        body: jsonBody({ confirm: true }),
      }),
    onSuccess: async () => {
      await invalidate();
      setConfirmTarget(null);
      setNotice('Distribution confirmed and balances updated.');
    },
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api(`/distributions/${id}/void`, {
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
    payoutAccount: TransferAccountKey;
    note: string;
  }) => {
    setError('');
    setNotice('');
    try {
      await createMutation.mutateAsync(values);
    } catch (err) {
      setError(errorMessage(err, 'Could not save the distribution'));
    }
  };

  const handleConfirm = async () => {
    if (!confirmTarget) return;
    setError('');
    try {
      await confirmMutation.mutateAsync(confirmTarget._id);
    } catch (err) {
      setError(errorMessage(err, 'Could not confirm the distribution'));
    }
  };

  const handleVoid = async (reason: string) => {
    if (!voidTarget) return;
    setError('');
    try {
      await voidMutation.mutateAsync({ id: voidTarget._id, reason });
    } catch (err) {
      setError(errorMessage(err, 'Could not void the distribution'));
    }
  };

  const preview = overviewQuery.data?.preview ?? null;
  const distributions = listQuery.data?.distributions ?? [];

  return (
    <>
      <PageHeader
        title="Distributions"
        subtitle="Pay partners from their locked share, after deducting advances and earlier payments."
        action={
          <Button
            onClick={() => { setError(''); setNotice(''); setSelectedPartnerId(''); setPayOpen(true); }}
            disabled={!periodId || !preview?.partners.length}
          >
            New distribution
          </Button>
        }
      />

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>
      )}
      {notice && (
        <p className="mb-4 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{notice}</p>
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
        {!periodId && <p className="mt-2 text-sm text-ink-500">Open a sharing period before recording distributions.</p>}
      </Card>

      {preview && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Set aside</p>
            <p className="mt-2 text-2xl font-bold text-ink-900">{formatCurrency(preview.setAsidePaise)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Advances</p>
            <p className="mt-2 text-2xl font-bold text-ink-900">{formatCurrency(preview.advancePaise)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Distributed</p>
            <p className="mt-2 text-2xl font-bold text-ink-900">{formatCurrency(preview.distributedPaise)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Reserved</p>
            <p className="mt-2 text-2xl font-bold text-ink-900">{formatCurrency(preview.reservedPaise)}</p>
          </Card>
        </div>
      )}

      <Card className="overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-ink-900">Partner distribution preview</h2>
        </div>
        {!preview ? (
          <div className="p-5"><EmptyState title="No preview available" description="Open a sharing period to calculate partner shares." /></div>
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
                  <th className="px-4 py-3 text-right font-medium">Action</th>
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
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="secondary"
                        className="px-3 py-1.5"
                        disabled={partner.remainingPaise <= 0}
                        onClick={() => {
                          setError('');
                          setNotice('');
                          setSelectedPartnerId(partner.partnerId);
                          setPayOpen(true);
                        }}
                      >
                        Pay
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6 overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-ink-900">Distribution history</h2>
          <p className="text-sm text-ink-500">Confirmed total: {formatCurrency(listQuery.data?.totalPaise ?? 0)}</p>
        </div>
        {distributions.length === 0 ? (
          <div className="p-5"><EmptyState title="No distributions yet" description="Partner payments will appear here." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Partner</th>
                  <th className="px-4 py-3 font-medium">Payout</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {distributions.map((distribution) => (
                  <tr key={distribution._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 text-ink-700">{formatDate(distribution.date)}</td>
                    <td className="px-4 py-3 font-medium text-ink-900">{distribution.partnerName}</td>
                    <td className="px-4 py-3 capitalize text-ink-700">{distribution.payoutAccount}</td>
                    <td className="px-4 py-3 text-right font-semibold text-ink-900">{formatCurrency(distribution.amountPaise)}</td>
                    <td className="px-4 py-3"><Badge tone={distribution.status === 'confirmed' ? 'green' : distribution.status === 'draft' ? 'amber' : 'slate'}>{distribution.status}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        {distribution.status === 'draft' && (
                          <Button
                            variant="secondary"
                            className="px-3 py-1.5"
                            onClick={() => { setError(''); setConfirmTarget(distribution); }}
                          >
                            Confirm
                          </Button>
                        )}
                        {distribution.status !== 'void' && (
                          <Button
                            variant="ghost"
                            className="px-2 text-red-700 hover:bg-red-50"
                            onClick={() => { setError(''); setVoidTarget(distribution); }}
                          >
                            Void
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={payOpen} title="New distribution" onClose={() => { setError(''); setPayOpen(false); }}>
        <DistributionForm
          partners={preview?.partners ?? []}
          selectedPartnerId={selectedPartnerId}
          busy={createMutation.isPending}
          error={error}
          onCancel={() => { setError(''); setPayOpen(false); }}
          onSubmit={handleCreate}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title="Confirm distribution"
        description="Confirming debits the sharing fund and credits the selected payout account."
        confirmLabel="Confirm distribution"
        busy={confirmMutation.isPending}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => void handleConfirm()}
      />

      <ConfirmDialog
        open={Boolean(voidTarget)}
        title="Void distribution"
        description="Voiding a confirmed distribution reverses its balance movement. The record remains in audit history."
        confirmLabel="Void distribution"
        requireReason
        busy={voidMutation.isPending}
        onCancel={() => setVoidTarget(null)}
        onConfirm={handleVoid}
      />
    </>
  );
}

function DistributionForm({
  partners,
  selectedPartnerId,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  partners: { partnerId: string; partnerName: string; remainingPaise: number }[];
  selectedPartnerId: string;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onSubmit: (values: {
    date: string;
    partnerId: string;
    amount: string;
    payoutAccount: TransferAccountKey;
    note: string;
  }) => void;
}) {
  const selected = partners.find((partner) => partner.partnerId === selectedPartnerId);
  const [date, setDate] = useState(() => toDateInputValue(undefined));
  const [partnerId, setPartnerId] = useState(selectedPartnerId || partners[0]?.partnerId || '');
  const [amount, setAmount] = useState(
    selected ? (selected.remainingPaise / 100).toFixed(2) : '',
  );
  const [payoutAccount, setPayoutAccount] = useState<TransferAccountKey>('cash');
  const [note, setNote] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({ date, partnerId, amount, payoutAccount, note });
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
        <select
          className={inputClass}
          value={partnerId}
          onChange={(event) => {
            const nextId = event.target.value;
            setPartnerId(nextId);
            const next = partners.find((partner) => partner.partnerId === nextId);
            setAmount(next ? (next.remainingPaise / 100).toFixed(2) : '');
          }}
          required
        >
          <option value="">Select partner</option>
          {partners.map((partner) => (
            <option key={partner.partnerId} value={partner.partnerId}>{partner.partnerName}</option>
          ))}
        </select>
      </Field>
      <Field label="Payout account">
        <select
          className={inputClass}
          value={payoutAccount}
          onChange={(event) => setPayoutAccount(event.target.value as TransferAccountKey)}
        >
          <option value="cash">Stall cash</option>
          <option value="upi">Business UPI</option>
          <option value="bank">Bank account</option>
        </select>
      </Field>
      <Field label="Note">
        <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" disabled={busy || !partnerId || Number(amount) <= 0}>Save draft</Button>
      </div>
    </form>
  );
}
