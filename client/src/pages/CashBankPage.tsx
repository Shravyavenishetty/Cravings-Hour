import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { Badge, Button, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { ApiError, api, jsonBody } from '../lib/api';
import { formatCurrency, formatDate, toDateInputValue } from '../lib/format';
import type { CashBankAccount, CashBankAccountKey, Movement, MovementsResponse } from '../types';

interface TransferFormValues {
  date: string;
  from: CashBankAccountKey;
  to: CashBankAccountKey;
  amount: string;
  note: string;
}

const transferAccountKeys = ['cash', 'bank', 'savings', 'electricity'] as const;

const transferAccountLabels: Record<(typeof transferAccountKeys)[number], string> = {
  cash: 'Stall cash',
  bank: 'Bank account (incl. UPI)',
  savings: 'Stall savings',
  electricity: 'Electricity savings',
};

function initialTransferValues(): TransferFormValues {
  return {
    date: toDateInputValue(undefined),
    from: 'cash',
    to: 'bank',
    amount: '',
    note: '',
  };
}

export function CashBankPage() {
  const queryClient = useQueryClient();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [transferOpen, setTransferOpen] = useState(false);
  const [openingTarget, setOpeningTarget] = useState<CashBankAccount | null>(null);
  const [openingAmount, setOpeningAmount] = useState('');
  const [openingReason, setOpeningReason] = useState('');
  const [voidTarget, setVoidTarget] = useState<Movement | null>(null);
  const [error, setError] = useState('');

  const accountsQuery = useQuery({
    queryKey: ['cash-bank'],
    queryFn: () => api<{ accounts: CashBankAccount[] }>('/cash-bank'),
  });

  const movementsQuery = useQuery({
    queryKey: ['cash-bank', 'movements', from, to],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '200' });
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      return api<MovementsResponse>(`/cash-bank/movements?${params.toString()}`);
    },
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['cash-bank'] }),
      queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
    ]);
  };

  const transferMutation = useMutation({
    mutationFn: (values: TransferFormValues) =>
      api('/cash-bank/transfers', {
        method: 'POST',
        body: jsonBody({
          date: values.date,
          from: values.from,
          to: values.to,
          amount: Number(values.amount),
          note: values.note || undefined,
        }),
      }),
    onSuccess: async () => {
      await invalidate();
      setTransferOpen(false);
    },
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api(`/cash-bank/transfers/${id}/void`, {
        method: 'PATCH',
        body: jsonBody({ reason, confirm: true }),
      }),
    onSuccess: async () => {
      await invalidate();
      setVoidTarget(null);
    },
  });

  const openingMutation = useMutation({
    mutationFn: ({ key, amount, reason }: { key: string; amount: number; reason?: string }) =>
      api(`/cash-bank/accounts/${key}/opening-balance`, {
        method: 'PATCH',
        body: jsonBody({ amount, reason: reason || undefined }),
      }),
    onSuccess: async () => {
      await invalidate();
      setOpeningTarget(null);
    },
  });

  const handleTransfer = async (values: TransferFormValues) => {
    setError('');
    try {
      await transferMutation.mutateAsync(values);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record the transfer');
    }
  };

  const handleVoid = async (reason: string) => {
    if (!voidTarget) return;
    setError('');
    try {
      await voidMutation.mutateAsync({ id: voidTarget._id, reason });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not void the transfer');
    }
  };

  const accounts = accountsQuery.data?.accounts ?? [];
  const movements = movementsQuery.data?.movements ?? [];
  const totalPaise = accounts
    .filter((account) => account.key === 'cash' || account.key === 'bank')
    .reduce((sum, account) => sum + account.balancePaise, 0);

  return (
    <>
      <PageHeader
        title="Cash & Bank"
        subtitle="Balances are calculated from recorded sales, purchases, expenses and transfers."
        action={<Button onClick={() => { setError(''); setTransferOpen(true); }}>Record transfer</Button>}
      />

      {error && !transferOpen && !voidTarget && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Total available</p>
          <p className="mt-2 text-2xl font-bold text-ink-900">{formatCurrency(totalPaise)}</p>
        </Card>
        {accounts.map((account) => (
          <Card key={account.key} className="p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{account.name}</p>
            <p className="mt-2 text-2xl font-bold text-ink-900">{formatCurrency(account.balancePaise)}</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <p className="text-xs text-ink-500">Opening {formatCurrency(account.openingBalancePaise)}</p>
              {(account.key === 'cash' || account.key === 'bank') && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setOpeningTarget(account);
                    setOpeningAmount(String(account.openingBalancePaise / 100));
                    setOpeningReason('');
                  }}
                  className="text-xs font-semibold text-brand-700 hover:text-brand-900 hover:underline"
                >
                  Set opening
                </button>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="From date">
            <input className={inputClass} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="To date">
            <input className={inputClass} type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </Field>
          <div className="flex items-end">
            <Button variant="secondary" onClick={() => void movementsQuery.refetch()} disabled={movementsQuery.isFetching}>
              {movementsQuery.isFetching ? 'Refreshing…' : 'Refresh'}
            </Button>
          </div>
        </div>
      </Card>

      <Card className="mt-6 overflow-hidden p-0">
        {movementsQuery.isLoading ? (
          <p className="p-6 text-sm text-ink-500">Loading movements…</p>
        ) : movements.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No movements yet" description="Sales, purchases, expenses and transfers will appear here." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Activity</th>
                  <th className="px-4 py-3 font-medium">Account</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((movement) => (
                  <tr key={`${movement.kind}-${movement._id}`} className="align-top hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-4 py-3 text-ink-700">{formatDate(movement.date)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium capitalize text-ink-900">{movement.type}</p>
                      <p className="text-xs text-ink-500">{movement.summary}</p>
                      <p className="text-xs text-ink-500">{movement.createdByName}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-700">{movement.account}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-ink-900">
                      {formatCurrency(movement.amountPaise)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={movement.status === 'recorded' ? 'green' : 'slate'}>{movement.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {movement.kind === 'transfer' && movement.status === 'recorded' && (
                          <Button
                            variant="ghost"
                            className="px-2 text-red-600 hover:bg-red-50"
                            onClick={() => { setError(''); setVoidTarget(movement); }}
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

      <Modal
        open={transferOpen}
        title="Record transfer"
        onClose={() => { setError(''); setTransferOpen(false); }}
      >
        <TransferForm
          key="transfer"
          busy={transferMutation.isPending}
          error={error}
          onCancel={() => { setError(''); setTransferOpen(false); }}
          onSubmit={handleTransfer}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(voidTarget)}
        title="Void transfer"
        description={`This reverses the transfer of ${formatCurrency(voidTarget?.amountPaise ?? 0)} and restores the source balance. The original record stays in audit history.`}
        confirmLabel="Void transfer"
        requireReason
        busy={voidMutation.isPending}
        onCancel={() => setVoidTarget(null)}
        onConfirm={handleVoid}
      />

      <Modal
        open={Boolean(openingTarget)}
        title={`Set opening balance — ${openingTarget?.name ?? ''}`}
        onClose={() => { setError(''); setOpeningTarget(null); }}
      >
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (!openingTarget) return;
            setError('');
            try {
              await openingMutation.mutateAsync({
                key: openingTarget.key,
                amount: Number(openingAmount),
                reason: openingReason.trim() || undefined,
              });
            } catch (err) {
              setError(err instanceof ApiError ? err.message : 'Could not update opening balance');
            }
          }}
          className="space-y-4"
        >
          <Field
            label="Opening balance (₹)"
            hint="Starting balance before recorded sales, purchases, expenses, and transfers."
          >
            <input
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              value={openingAmount}
              onChange={(event) => setOpeningAmount(event.target.value)}
              required
            />
          </Field>
          <Field label="Note / reason (optional)">
            <input
              className={inputClass}
              value={openingReason}
              onChange={(event) => setOpeningReason(event.target.value)}
              placeholder="e.g. Initial bank balance"
            />
          </Field>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpeningTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={openingMutation.isPending}>
              {openingMutation.isPending ? 'Saving…' : 'Save balance'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

function TransferForm({
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  busy: boolean;
  error: string;
  onCancel: () => void;
  onSubmit: (values: TransferFormValues) => void;
}) {
  const [values, setValues] = useState(initialTransferValues);
  const set = <K extends keyof TransferFormValues>(key: K, value: TransferFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(values);
  };

  const valid = values.from !== values.to && Number(values.amount) > 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date">
          <input className={inputClass} type="date" value={values.date} onChange={(event) => set('date', event.target.value)} required />
        </Field>
        <Field label="Amount (₹)">
          <input className={inputClass} type="number" min="0.01" step="0.01" value={values.amount} onChange={(event) => set('amount', event.target.value)} required />
        </Field>
        <Field label="From account">
          <select className={inputClass} value={values.from} onChange={(event) => set('from', event.target.value as CashBankAccountKey)} required>
            {transferAccountKeys.map((key) => (
              <option key={key} value={key}>{transferAccountLabels[key]}</option>
            ))}
          </select>
        </Field>
        <Field label="To account">
          <select className={inputClass} value={values.to} onChange={(event) => set('to', event.target.value as CashBankAccountKey)} required>
            {transferAccountKeys.map((key) => (
              <option key={key} value={key}>{transferAccountLabels[key]}</option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Note">
        <input className={inputClass} value={values.note} onChange={(event) => set('note', event.target.value)} />
      </Field>

      {!valid && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Choose two different accounts and an amount greater than zero.
        </p>
      )}

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" disabled={busy || !valid}>{busy ? 'Saving…' : 'Record transfer'}</Button>
      </div>
    </form>
  );
}
