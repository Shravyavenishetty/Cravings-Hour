import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { Badge, Button, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { ApiError, api, jsonBody } from '../lib/api';
import { formatCurrency, formatDate, formatPercent, toDateInputValue } from '../lib/format';
import type {
  SetAsidesResponse,
  SetAside,
  SharingOverview,
  SharingPeriod,
} from '../types';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function SharingPage() {
  const queryClient = useQueryClient();
  const [periodId, setPeriodId] = useState('');
  const [periodOpen, setPeriodOpen] = useState(false);
  const [setAsideOpen, setSetAsideOpen] = useState(false);
  const [closeTarget, setCloseTarget] = useState<SharingPeriod | null>(null);
  const [voidTarget, setVoidTarget] = useState<SetAside | null>(null);
  const [error, setError] = useState('');

  const overviewQuery = useQuery({
    queryKey: ['sharing', 'overview'],
    queryFn: () => api<SharingOverview>('/sharing/overview'),
  });

  const periodsQuery = useQuery({
    queryKey: ['sharing', 'periods'],
    queryFn: () => api<{ periods: SharingPeriod[] }>('/sharing/periods'),
  });

  const setAsidesQuery = useQuery({
    queryKey: ['sharing', 'set-asides', periodId],
    queryFn: () =>
      api<SetAsidesResponse>(
        `/sharing/set-asides?limit=200${periodId ? `&periodId=${periodId}` : ''}`,
      ),
  });

  useEffect(() => {
    if (!periodId && overviewQuery.data?.open) {
      setPeriodId(String(overviewQuery.data.open._id));
    }
  }, [overviewQuery.data, periodId]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['sharing'] }),
      queryClient.invalidateQueries({ queryKey: ['cash-bank'] }),
      queryClient.invalidateQueries({ queryKey: ['advances'] }),
      queryClient.invalidateQueries({ queryKey: ['distributions'] }),
      queryClient.invalidateQueries({ queryKey: ['closing'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
    ]);
  };

  const periodMutation = useMutation({
    mutationFn: (values: { startDate: string; endDate: string; reason: string }) =>
      api('/sharing/periods', {
        method: 'POST',
        body: jsonBody({
          startDate: values.startDate,
          endDate: values.endDate || undefined,
          reason: values.reason || undefined,
        }),
      }),
    onSuccess: async () => {
      await invalidate();
      setPeriodOpen(false);
    },
  });

  const closeMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api(`/sharing/periods/${id}/close`, {
        method: 'POST',
        body: jsonBody({ reason, confirm: true }),
      }),
    onSuccess: async () => {
      await invalidate();
      setCloseTarget(null);
    },
  });

  const setAsideMutation = useMutation({
    mutationFn: (values: { date: string; source: 'cash' | 'bank'; amount: string; note: string }) =>
      api('/sharing/set-asides', {
        method: 'POST',
        body: jsonBody({
          periodId: periodId || undefined,
          date: values.date,
          source: values.source,
          amount: Number(values.amount),
          note: values.note || undefined,
        }),
      }),
    onSuccess: async () => {
      await invalidate();
      setSetAsideOpen(false);
    },
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api(`/sharing/set-asides/${id}/void`, {
        method: 'PATCH',
        body: jsonBody({ reason, confirm: true }),
      }),
    onSuccess: async () => {
      await invalidate();
      setVoidTarget(null);
    },
  });

  const handlePeriod = async (values: { startDate: string; endDate: string; reason: string }) => {
    setError('');
    try {
      await periodMutation.mutateAsync(values);
    } catch (err) {
      setError(errorMessage(err, 'Could not open the sharing period'));
    }
  };

  const handleClose = async (reason: string) => {
    if (!closeTarget) return;
    setError('');
    try {
      await closeMutation.mutateAsync({ id: closeTarget._id, reason });
    } catch (err) {
      setError(errorMessage(err, 'Could not close the sharing period'));
    }
  };

  const handleSetAside = async (values: {
    date: string;
    source: 'cash' | 'bank';
    amount: string;
    note: string;
  }) => {
    setError('');
    try {
      await setAsideMutation.mutateAsync(values);
    } catch (err) {
      setError(errorMessage(err, 'Could not set aside the money'));
    }
  };

  const handleVoid = async (reason: string) => {
    if (!voidTarget) return;
    setError('');
    try {
      await voidMutation.mutateAsync({ id: voidTarget._id, reason });
    } catch (err) {
      setError(errorMessage(err, 'Could not void the set-aside'));
    }
  };

  const overview = overviewQuery.data;
  const periods = periodsQuery.data?.periods ?? [];
  const setAsides = setAsidesQuery.data?.setAsides ?? [];
  const shares = overview?.open?.shares ?? [];

  return (
    <>
      <PageHeader
        title="Sharing Fund"
        subtitle="Track money reserved for partners and the period it belongs to."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => { setError(''); setPeriodOpen(true); }}>
              New period
            </Button>
            <Button
              onClick={() => { setError(''); setSetAsideOpen(true); }}
              disabled={!overview?.open}
            >
              Set aside money
            </Button>
          </div>
        }
      />

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Reserved balance</p>
          <p className="mt-2 text-2xl font-bold text-ink-900">{formatCurrency(overview?.sharingBalancePaise ?? 0)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Set aside</p>
          <p className="mt-2 text-2xl font-bold text-ink-900">{formatCurrency(overview?.summary.setAsidePaise ?? 0)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Advances + paid</p>
          <p className="mt-2 text-2xl font-bold text-ink-900">
            {formatCurrency((overview?.summary.advancePaise ?? 0) + (overview?.summary.distributedPaise ?? 0))}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Open period</p>
          <p className="mt-2 text-lg font-bold text-ink-900">
            {overview?.open ? `${formatDate(overview.open.startDate)} → ${overview.open.endDate ? formatDate(overview.open.endDate) : 'ongoing'}` : 'None'}
          </p>
          {overview?.open && (
            <Button
              variant="ghost"
              className="mt-1 px-0 text-red-700 hover:bg-red-50"
              onClick={() => { setError(''); setCloseTarget(overview.open); }}
            >
              Close period
            </Button>
          )}
        </Card>
      </div>

      <Card className="mt-6 overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-ink-900">Period ownership snapshot</h2>
        </div>
        {shares.length === 0 ? (
          <div className="p-5"><EmptyState title="No open period" description="Open a sharing period to lock the current ownership percentages." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Partner</th>
                  <th className="px-4 py-3 text-right font-medium">Share</th>
                  <th className="px-4 py-3 text-right font-medium">Reserved share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shares.map((share) => (
                  <tr key={share.partnerId} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium text-ink-900">{share.fullName}</td>
                    <td className="px-4 py-3 text-right text-ink-700">{formatPercent(share.percentageBasisPoints)}</td>
                    <td className="px-4 py-3 text-right text-ink-700">
                      {formatCurrency(Math.round((overview?.summary.reservedPaise ?? 0) * share.percentageBasisPoints / 10_000))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Field label="Filter by period">
            <select className={inputClass} value={periodId} onChange={(event) => setPeriodId(event.target.value)}>
              <option value="">All periods</option>
              {periods.map((period) => (
                <option key={period._id} value={period._id}>
                  {formatDate(period.startDate)} · {period.status}
                </option>
              ))}
            </select>
          </Field>
          <p className="text-sm text-ink-500">Set aside total: {formatCurrency(setAsidesQuery.data?.totalPaise ?? 0)}</p>
        </div>
      </Card>

      <Card className="mt-6 overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-ink-900">Set-aside entries</h2>
        </div>
        {setAsides.length === 0 ? (
          <div className="p-5"><EmptyState title="No set-asides yet" description="Move money from cash or UPI into the sharing fund." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">Note</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {setAsides.map((entry) => (
                  <tr key={entry._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 text-ink-700">{formatDate(entry.date)}</td>
                    <td className="px-4 py-3 capitalize text-ink-700">{entry.sourceAccount}</td>
                    <td className="px-4 py-3 text-ink-500">{entry.note || '—'}</td>
                    <td className="px-4 py-3 text-right font-semibold text-ink-900">{formatCurrency(entry.amountPaise)}</td>
                    <td className="px-4 py-3"><Badge tone={entry.status === 'recorded' ? 'green' : 'slate'}>{entry.status}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      {entry.status === 'recorded' && (
                        <Button
                          variant="ghost"
                          className="px-2 text-red-700 hover:bg-red-50"
                          onClick={() => { setError(''); setVoidTarget(entry); }}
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

      <Modal open={periodOpen} title="Open sharing period" onClose={() => { setError(''); setPeriodOpen(false); }}>
        <PeriodForm busy={periodMutation.isPending} error={error} onCancel={() => { setError(''); setPeriodOpen(false); }} onSubmit={handlePeriod} />
      </Modal>

      <Modal open={setAsideOpen} title="Set aside money" onClose={() => { setError(''); setSetAsideOpen(false); }}>
        <SetAsideForm busy={setAsideMutation.isPending} error={error} onCancel={() => { setError(''); setSetAsideOpen(false); }} onSubmit={handleSetAside} />
      </Modal>

      <ConfirmDialog
        open={Boolean(closeTarget)}
        title="Close sharing period"
        description="The reserved balance must be fully distributed before a period can be closed."
        confirmLabel="Close period"
        requireReason
        busy={closeMutation.isPending}
        onCancel={() => setCloseTarget(null)}
        onConfirm={handleClose}
      />

      <ConfirmDialog
        open={Boolean(voidTarget)}
        title="Void set-aside"
        description="This returns the money to its source account and keeps the original record in audit history."
        confirmLabel="Void set-aside"
        requireReason
        busy={voidMutation.isPending}
        onCancel={() => setVoidTarget(null)}
        onConfirm={handleVoid}
      />
    </>
  );
}

function PeriodForm({
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  busy: boolean;
  error: string;
  onCancel: () => void;
  onSubmit: (values: { startDate: string; endDate: string; reason: string }) => void;
}) {
  const [startDate, setStartDate] = useState(() => toDateInputValue(undefined));
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({ startDate, endDate, reason });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Start date" hint="The active ownership percentages are copied into the new period.">
        <input className={inputClass} type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
      </Field>
      <Field label="Expected end date">
        <input className={inputClass} type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
      </Field>
      <Field label="Reason">
        <input className={inputClass} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why open a new period?" />
      </Field>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" disabled={busy}>Open period</Button>
      </div>
    </form>
  );
}

function SetAsideForm({
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  busy: boolean;
  error: string;
  onCancel: () => void;
  onSubmit: (values: { date: string; source: 'cash' | 'bank'; amount: string; note: string }) => void;
}) {
  const [date, setDate] = useState(() => toDateInputValue(undefined));
  const [source, setSource] = useState<'cash' | 'bank'>('cash');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({ date, source, amount, note });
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
      <Field label="Source account">
        <select className={inputClass} value={source} onChange={(event) => setSource(event.target.value as 'cash' | 'bank')}>
          <option value="cash">Stall cash</option>
          <option value="bank">Bank account (incl. UPI)</option>
        </select>
      </Field>
      <Field label="Note">
        <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" disabled={busy || Number(amount) <= 0}>Set aside</Button>
      </div>
    </form>
  );
}
