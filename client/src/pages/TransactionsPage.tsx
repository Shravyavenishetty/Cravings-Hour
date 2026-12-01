import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { Badge, Button, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { ApiError, api, jsonBody } from '../lib/api';
import { formatCurrency, formatDate, toDateInputValue } from '../lib/format';
import type {
  DailySalesResponse,
  Transaction,
  TransactionType,
  TransactionsResponse,
} from '../types';

interface PurchaseItemDraft {
  name: string;
  quantity: string;
  amount: string;
}

interface TransactionFormValues {
  date: string;
  amount: string;
  cashAmount: string;
  upiAmount: string;
  category: string;
  description: string;
  items: PurchaseItemDraft[];
}

const categoryOptions: Record<TransactionType, string[]> = {
  sale: ['Tea', 'Coffee', 'Snacks', 'Other'],
  purchase: [
    'Packaging',
    'Equipment',
    'Kanakadurga Agencies',
    'Boxes and Spoons',
    'Dmart',
    'Miscellaneous',
    'Other',
  ],
  expense: ['Food', 'Electricity', 'Petrol', 'Other'],
};

function formValues(transaction?: Transaction | null): TransactionFormValues {
  return {
    date: toDateInputValue(transaction?.date),
    amount: transaction ? String(transaction.amountPaise / 100) : '',
    cashAmount: transaction ? String(transaction.cashPaise / 100) : '',
    upiAmount: transaction ? String(transaction.upiPaise / 100) : '',
    category: transaction?.category ?? '',
    description: transaction?.description ?? '',
    items:
      transaction?.items?.map((item) => ({
        name: item.name,
        quantity: item.quantity ?? '',
        amount: String(item.amountPaise / 100),
      })) ?? [],
  };
}

function round2(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2);
}

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function offsetDateKey(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDateKey(date);
}

function relativeDayTag(dayKey: string): 'Today' | 'Yesterday' | null {
  if (dayKey === offsetDateKey(0)) return 'Today';
  if (dayKey === offsetDateKey(-1)) return 'Yesterday';
  return null;
}

export function TransactionsPage({
  type,
  title,
  subtitle,
}: {
  type: TransactionType;
  title: string;
  subtitle: string;
}) {
  const queryClient = useQueryClient();
  const [from, setFrom] = useState(() => offsetDateKey(0));
  const [to, setTo] = useState(() => offsetDateKey(0));
  const [activePreset, setActivePreset] = useState<string>('Today');
  const [status, setStatus] = useState<'recorded' | 'void' | 'all'>('recorded');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [voidTarget, setVoidTarget] = useState<Transaction | null>(null);
  const [error, setError] = useState('');

  const transactionsQuery = useQuery({
    queryKey: ['transactions', type, from, to, status],
    queryFn: () => {
      const params = new URLSearchParams({ type, status, limit: '200' });
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      return api<TransactionsResponse>(`/transactions?${params.toString()}`);
    },
  });

  const dailySalesQuery = useQuery({
    queryKey: ['transactions', type, 'daily-sales', from, to],
    queryFn: () => {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const query = params.toString();
      return api<DailySalesResponse>(`/transactions/daily-sales${query ? `?${query}` : ''}`);
    },
    enabled: type === 'sale',
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      queryClient.invalidateQueries({ queryKey: ['cash-bank'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
    ]);
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, values }: { id?: string; values: TransactionFormValues }) =>
      api(id ? `/transactions/${id}` : '/transactions', {
        method: id ? 'PATCH' : 'POST',
        body: jsonBody({
          type,
          date: values.date,
          amount: Number(values.amount),
          cashAmount: Number(values.cashAmount),
          upiAmount: Number(values.upiAmount),
          category: values.category || undefined,
          description: values.description || undefined,
          items:
            type === 'purchase'
              ? values.items
                  .filter((item) => item.name.trim())
                  .map((item) => ({
                    name: item.name.trim(),
                    quantity: item.quantity.trim() || undefined,
                    amount: Number(item.amount) || 0,
                  }))
              : undefined,
        }),
      }),
    onSuccess: async () => {
      await invalidate();
      setFormOpen(false);
      setEditing(null);
    },
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api(`/transactions/${id}/void`, {
        method: 'PATCH',
        body: jsonBody({ reason, confirm: true }),
      }),
    onSuccess: async () => {
      await invalidate();
      setVoidTarget(null);
    },
  });

  const handleSave = async (values: TransactionFormValues) => {
    setError('');
    try {
      await saveMutation.mutateAsync({ id: editing?._id, values });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the transaction');
    }
  };

  const handleVoid = async (reason: string) => {
    if (!voidTarget) return;
    setError('');
    try {
      await voidMutation.mutateAsync({ id: voidTarget._id, reason });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not void the transaction');
    }
  };

  const entries = transactionsQuery.data?.transactions ?? [];
  const summary = transactionsQuery.data?.summary;
  const totalPaise =
    type === 'sale'
      ? summary?.salePaise ?? 0
      : type === 'purchase'
        ? summary?.purchasePaise ?? 0
        : summary?.expensePaise ?? 0;
  const cashPaise = type === 'sale' ? summary?.cashInPaise ?? 0 : summary?.cashOutPaise ?? 0;
  const upiPaise = type === 'sale' ? summary?.upiInPaise ?? 0 : summary?.upiOutPaise ?? 0;
  const dailySales = type === 'sale' ? dailySalesQuery.data?.days ?? [] : [];
  const dailyTotals = dailySales.reduce(
    (totals, day) => ({
      salePaise: totals.salePaise + day.salePaise,
      cashPaise: totals.cashPaise + day.cashPaise,
      upiPaise: totals.upiPaise + day.upiPaise,
      count: totals.count + day.count,
    }),
    { salePaise: 0, cashPaise: 0, upiPaise: 0, count: 0 },
  );

  const openCreate = () => {
    setError('');
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (transaction: Transaction) => {
    setError('');
    setEditing(transaction);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        action={<Button onClick={openCreate}>Add {type}</Button>}
      />

      {error && !formOpen && !voidTarget && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Selected total</p>
          <p className="mt-2 text-2xl font-bold text-ink-900">{formatCurrency(totalPaise)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Cash</p>
          <p className="mt-2 text-2xl font-bold text-ink-900">{formatCurrency(cashPaise)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">UPI</p>
          <p className="mt-2 text-2xl font-bold text-ink-900">{formatCurrency(upiPaise)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Entries</p>
          <p className="mt-2 text-2xl font-bold text-ink-900">{summary?.count ?? 0}</p>
        </Card>
      </div>

      <Card className="mt-6">
        <div className="mb-4 flex flex-wrap gap-2">
          {[
            { label: 'All', nextFrom: '', nextTo: '' },
            { label: 'Today', nextFrom: offsetDateKey(0), nextTo: offsetDateKey(0) },
            { label: 'Yesterday', nextFrom: offsetDateKey(-1), nextTo: offsetDateKey(-1) },
            { label: 'Last 7 days', nextFrom: offsetDateKey(-6), nextTo: offsetDateKey(0) },
            {
              label: 'This month',
              nextFrom: localDateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
              nextTo: offsetDateKey(0),
            },
          ].map((preset) => {
            const active = activePreset === preset.label;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setActivePreset(preset.label);
                  setFrom(preset.nextFrom);
                  setTo(preset.nextTo);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-brand-800 text-white'
                    : 'bg-slate-100 text-ink-700 hover:bg-slate-200'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="From date">
            <input
              className={inputClass}
              type="date"
              value={from}
              onChange={(event) => {
                setActivePreset('custom');
                setFrom(event.target.value);
              }}
            />
          </Field>
          <Field label="To date">
            <input
              className={inputClass}
              type="date"
              value={to}
              onChange={(event) => {
                setActivePreset('custom');
                setTo(event.target.value);
              }}
            />
          </Field>
          <Field label="Status">
            <select className={inputClass} value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
              <option value="recorded">Recorded</option>
              <option value="void">Void</option>
              <option value="all">All</option>
            </select>
          </Field>
          <div className="flex items-end">
            <Button variant="secondary" onClick={() => void transactionsQuery.refetch()} disabled={transactionsQuery.isFetching}>
              {transactionsQuery.isFetching ? 'Refreshing…' : 'Refresh'}
            </Button>
          </div>
        </div>
      </Card>

      {type === 'sale' && (
        <Card className="mt-6 overflow-hidden p-0">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-ink-900">Daily sales</h2>
              <p className="text-xs text-ink-500">Recorded sales grouped by day for the selected range.</p>
            </div>
            <p className="text-xs text-ink-500">{dailySales.length} day(s)</p>
          </div>
          {dailySalesQuery.isLoading ? (
            <p className="p-6 text-sm text-ink-500">Loading daily sales…</p>
          ) : dailySales.length === 0 ? (
            <div className="p-5">
              <EmptyState title="No daily sales" description="Recorded sales will appear here grouped by day." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 text-right font-medium">Cash</th>
                    <th className="px-4 py-3 text-right font-medium">UPI</th>
                    <th className="px-4 py-3 text-right font-medium">Sales</th>
                    <th className="px-4 py-3 text-right font-medium">Entries</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dailySales.map((day) => {
                    const tag = relativeDayTag(day.date);
                    return (
                      <tr key={day.date} className="hover:bg-slate-50/60">
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-ink-900">
                          {formatDate(`${day.date}T12:00:00`)}
                          {tag && (
                            <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-semibold text-brand-800">
                              {tag}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-ink-700">{formatCurrency(day.cashPaise)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-ink-700">{formatCurrency(day.upiPaise)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-ink-900">{formatCurrency(day.salePaise)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-ink-700">{day.count}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 text-sm font-semibold text-ink-900">
                  <tr>
                    <td className="px-4 py-3">Total</td>
                    <td className="px-4 py-3 text-right">{formatCurrency(dailyTotals.cashPaise)}</td>
                    <td className="px-4 py-3 text-right">{formatCurrency(dailyTotals.upiPaise)}</td>
                    <td className="px-4 py-3 text-right">{formatCurrency(dailyTotals.salePaise)}</td>
                    <td className="px-4 py-3 text-right">{dailyTotals.count}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      )}

      <Card className="mt-6 overflow-hidden p-0">
        {transactionsQuery.isLoading ? (
          <p className="p-6 text-sm text-ink-500">Loading entries…</p>
        ) : entries.length === 0 ? (
          <div className="p-5">
            <EmptyState title={`No ${type} entries`} description="Add the first entry to start tracking daily activity." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                  <th className="px-4 py-3 font-medium">Payment split</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => (
                  <tr key={entry._id} className="align-top hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-4 py-3 text-ink-700">{formatDate(entry.date)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink-900">{entry.category || entry.description || title}</p>
                      {entry.description && (
                        <p className="text-xs text-ink-500">{entry.description}</p>
                      )}
                      {entry.items && entry.items.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-xs text-ink-600">
                          {entry.items.map((item, idx) => (
                            <li key={idx}>
                              {item.name}
                              {item.quantity ? ` (${item.quantity})` : ''}
                              {item.amountPaise > 0 ? ` — ${formatCurrency(item.amountPaise)}` : ''}
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="text-xs text-ink-500">{entry.createdByName}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-700">
                      Cash {formatCurrency(entry.cashPaise)}
                      <span className="block">UPI {formatCurrency(entry.upiPaise)}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-ink-900">
                      {formatCurrency(entry.amountPaise)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={entry.status === 'recorded' ? 'green' : 'slate'}>{entry.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {entry.status === 'recorded' && (
                          <>
                            <Button variant="ghost" className="px-2" onClick={() => openEdit(entry)}>Edit</Button>
                            <Button
                              variant="ghost"
                              className="px-2 text-red-600 hover:bg-red-50"
                              onClick={() => { setError(''); setVoidTarget(entry); }}
                            >
                              Void
                            </Button>
                          </>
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
        open={formOpen}
        title={editing ? `Edit ${type}` : `Add ${type}`}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        wide
      >
        <TransactionForm
          key={editing?._id ?? 'create'}
          type={type}
          initial={formValues(editing)}
          isEdit={Boolean(editing)}
          busy={saveMutation.isPending}
          error={error}
          onCancel={() => { setError(''); setFormOpen(false); setEditing(null); }}
          onSubmit={handleSave}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(voidTarget)}
        title={`Void ${type}`}
        description={`This removes ${formatCurrency(voidTarget?.amountPaise ?? 0)} from the active ledger. The original record stays in audit history.`}
        confirmLabel="Void entry"
        requireReason
        busy={voidMutation.isPending}
        onCancel={() => setVoidTarget(null)}
        onConfirm={handleVoid}
      />
    </>
  );
}

function TransactionForm({
  type,
  initial,
  isEdit,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  type: TransactionType;
  initial: TransactionFormValues;
  isEdit: boolean;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onSubmit: (values: TransactionFormValues) => void;
}) {
  const [values, setValues] = useState(initial);

  const set = (key: keyof Omit<TransactionFormValues, 'items'>, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const itemsTotal = values.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const changeAmount = (value: string) => {
    setValues((current) => ({ ...current, amount: value, cashAmount: value, upiAmount: '0.00' }));
  };

  const changeCash = (value: string) => {
    setValues((current) => ({
      ...current,
      cashAmount: value,
      upiAmount: round2(Math.max(0, Number(current.amount || 0) - Number(value || 0))),
    }));
  };

  const changeUpi = (value: string) => {
    setValues((current) => ({
      ...current,
      upiAmount: value,
      cashAmount: round2(Math.max(0, Number(current.amount || 0) - Number(value || 0))),
    }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(values);
  };

  const splitValid =
    Math.abs(Number(values.cashAmount || 0) + Number(values.upiAmount || 0) - Number(values.amount || 0)) < 0.001;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date">
          <input className={inputClass} type="date" value={values.date} onChange={(event) => set('date', event.target.value)} required />
        </Field>
        <Field label="Total amount (₹)">
          <input className={inputClass} type="number" min="0.01" step="0.01" value={values.amount} onChange={(event) => changeAmount(event.target.value)} required />
        </Field>
        <Field label="Cash amount (₹)">
          <input className={inputClass} type="number" min="0" step="0.01" value={values.cashAmount} onChange={(event) => changeCash(event.target.value)} required />
        </Field>
        <Field label="UPI amount (₹)">
          <input className={inputClass} type="number" min="0" step="0.01" value={values.upiAmount} onChange={(event) => changeUpi(event.target.value)} required />
        </Field>
      </div>

      <Field label="Category">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {categoryOptions[type].map((category) => {
            const active = values.category.trim().toLowerCase() === category.toLowerCase();
            return (
              <button
                key={category}
                type="button"
                onClick={() => set('category', active ? '' : category)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-brand-800 text-white'
                    : 'bg-slate-100 text-ink-700 hover:bg-slate-200'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
        <input
          className={inputClass}
          placeholder="Select a category above or type a custom one"
          value={values.category}
          onChange={(event) => set('category', event.target.value)}
        />
      </Field>

      {type === 'purchase' && (
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-ink-700">Sub-items (optional)</span>
            <div className="flex gap-2">
              {itemsTotal > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  className="px-2.5 py-1 text-xs"
                  onClick={() => changeAmount(round2(itemsTotal))}
                >
                  Use total ₹{round2(itemsTotal)}
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                className="px-2.5 py-1 text-xs"
                onClick={() =>
                  setValues((current) => ({
                    ...current,
                    items: [...current.items, { name: '', quantity: '', amount: '' }],
                  }))
                }
              >
                + Add item
              </Button>
            </div>
          </div>
          {values.items.length === 0 ? (
            <p className="text-xs text-ink-500">
              Add individual items bought (e.g. Milk, Oreo, Boxes) if you want an itemized list.
            </p>
          ) : (
            <div className="space-y-2">
              {values.items.map((item, index) => (
                <div key={index} className="grid grid-cols-12 gap-2">
                  <input
                    className={`${inputClass} col-span-5`}
                    placeholder="Item name"
                    value={item.name}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        items: current.items.map((entry, idx) =>
                          idx === index ? { ...entry, name: event.target.value } : entry,
                        ),
                      }))
                    }
                    required
                  />
                  <input
                    className={`${inputClass} col-span-3`}
                    placeholder="Qty"
                    value={item.quantity}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        items: current.items.map((entry, idx) =>
                          idx === index ? { ...entry, quantity: event.target.value } : entry,
                        ),
                      }))
                    }
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={`${inputClass} col-span-3`}
                    placeholder="₹"
                    value={item.amount}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        items: current.items.map((entry, idx) =>
                          idx === index ? { ...entry, amount: event.target.value } : entry,
                        ),
                      }))
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    className="col-span-1 px-2"
                    onClick={() =>
                      setValues((current) => ({
                        ...current,
                        items: current.items.filter((_, idx) => idx !== index),
                      }))
                    }
                  >
                    ×
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Field label="Description">
        <textarea className={inputClass} rows={2} value={values.description} onChange={(event) => set('description', event.target.value)} />
      </Field>

      {!splitValid && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Cash and UPI amounts must add up to the total.
        </p>
      )}

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !splitValid}>
          {busy ? 'Saving…' : isEdit ? 'Save changes' : `Add ${type}`}
        </Button>
      </div>
    </form>
  );
}
