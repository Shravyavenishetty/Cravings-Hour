import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Badge, Button, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { ApiError, api, jsonBody } from '../lib/api';
import { formatCurrency, formatDate, toDateInputValue } from '../lib/format';
import type { BalanceSnapshot, ClosingListResponse, ClosingPreview, DailyClosing } from '../types';

interface ActualValues {
  cash: string;
  upi: string;
  bank: string;
  sharing: string;
}

const emptyActual: ActualValues = { cash: '', upi: '', bank: '', sharing: '' };

function snapshotToValues(snapshot: BalanceSnapshot): ActualValues {
  return {
    cash: (snapshot.cashPaise / 100).toFixed(2),
    upi: (snapshot.upiPaise / 100).toFixed(2),
    bank: (snapshot.bankPaise / 100).toFixed(2),
    sharing: (snapshot.sharingPaise / 100).toFixed(2),
  };
}

function variance(expected: BalanceSnapshot, actual: ActualValues) {
  return {
    cashPaise: Number(actual.cash || 0) * 100 - expected.cashPaise,
    upiPaise: Number(actual.upi || 0) * 100 - expected.upiPaise,
    bankPaise: Number(actual.bank || 0) * 100 - expected.bankPaise,
    sharingPaise: Number(actual.sharing || 0) * 100 - expected.sharingPaise,
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function DailyClosingPage() {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(() => toDateInputValue(undefined));
  const [actual, setActual] = useState<ActualValues>(emptyActual);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<DailyClosing | null>(null);

  const previewQuery = useQuery({
    queryKey: ['closing', 'preview', date],
    queryFn: () => api<ClosingPreview>(`/closing/preview?date=${date}`),
  });

  const closingQuery = useQuery({
    queryKey: ['closing', 'date', date],
    queryFn: () => api<{ closing: DailyClosing | null }>(`/closing?date=${date}`),
  });

  const historyQuery = useQuery({
    queryKey: ['closing', 'list'],
    queryFn: () => api<ClosingListResponse>('/closing/list?limit=20'),
  });

  useEffect(() => {
    const closing = closingQuery.data?.closing;
    if (closing) {
      setActual(snapshotToValues(closing.actual));
      setNotes(closing.notes ?? '');
    } else if (previewQuery.data) {
      setActual(snapshotToValues(previewQuery.data.expected));
      setNotes('');
    }
  }, [closingQuery.data, previewQuery.data]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['closing'] }),
      queryClient.invalidateQueries({ queryKey: ['cash-bank'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
    ]);
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      api<{ closing: DailyClosing }>('/closing', {
        method: 'POST',
        body: jsonBody({
          date,
          actual: {
            cash: Number(actual.cash),
            upi: Number(actual.upi),
            bank: Number(actual.bank),
            sharing: Number(actual.sharing),
          },
          notes: notes || undefined,
        }),
      }),
    onSuccess: async () => {
      await invalidate();
      setError('');
      setNotice('Closing saved as a draft.');
    },
  });

  const confirmMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api<{ closing: DailyClosing }>(`/closing/${id}/confirm`, {
        method: 'POST',
        body: jsonBody({ confirm: true, reason: reason.trim() ? reason : undefined }),
      }),
    onSuccess: async () => {
      await invalidate();
      setConfirmTarget(null);
      setNotice('Daily closing confirmed.');
    },
  });

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      await saveMutation.mutateAsync();
    } catch (err) {
      setError(errorMessage(err, 'Could not save the closing'));
    }
  };

  const handleConfirm = async (reason: string) => {
    if (!confirmTarget) return;
    setError('');
    try {
      await confirmMutation.mutateAsync({ id: confirmTarget._id, reason });
    } catch (err) {
      setError(errorMessage(err, 'Could not confirm the closing'));
    }
  };

  const preview = previewQuery.data;
  const closing = closingQuery.data?.closing ?? null;
  const expected = preview?.expected;
  const varianceValues = expected ? variance(expected, actual) : null;
  const valid = Object.values(actual).every((value) => value !== '' && Number(value) >= 0);
  const history = historyQuery.data?.closings ?? [];

  return (
    <>
      <PageHeader
        title="Daily Closing"
        subtitle="Compare expected balances with what was physically counted, then confirm the day."
      />

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>
      )}
      {notice && (
        <p className="mb-4 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{notice}</p>
      )}

      <Card className="mb-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Closing date">
            <input
              className={inputClass}
              type="date"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setError('');
                setNotice('');
              }}
            />
          </Field>
          <div className="flex items-end">
            <Button variant="secondary" onClick={() => void Promise.all([previewQuery.refetch(), closingQuery.refetch()])}>
              Refresh
            </Button>
          </div>
          {closing && (
            <div className="flex items-end sm:justify-end">
              <Badge tone={closing.status === 'confirmed' ? 'green' : 'amber'}>{closing.status}</Badge>
            </div>
          )}
        </div>
      </Card>

      {!expected ? (
        <Card><p className="text-sm text-ink-500">Loading expected balances…</p></Card>
      ) : (
        <form onSubmit={handleSave} className="space-y-5">
          <Card className="overflow-hidden p-0">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="font-semibold text-ink-900">Expected balances</h2>
              <p className="text-sm text-ink-500">
                Calculated from all recorded activity up to {formatDate(date)}. Set aside today: {formatCurrency(preview?.setAsidePaise ?? 0)}
              </p>
            </div>
            <div className="grid gap-px bg-slate-200 sm:grid-cols-3">
              {[
                ['Cash', expected.cashPaise],
                ['Bank (incl. UPI)', expected.bankPaise],
                ['Sharing', expected.sharingPaise],
              ].map(([label, paise]) => (
                <div key={String(label)} className="bg-white px-5 py-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</p>
                  <p className="mt-1 text-lg font-bold text-ink-900">{formatCurrency(Number(paise))}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="font-semibold text-ink-900">Actual balances</h2>
            <p className="mt-1 text-sm text-ink-500">Enter the counted balances in rupees.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {([
                ['cash', 'Cash'],
                ['bank', 'Bank (incl. UPI)'],
                ['sharing', 'Sharing'],
              ] as const).map(([key, label]) => (
                <Field key={key} label={label}>
                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    step="0.01"
                    value={actual[key]}
                    onChange={(event) => setActual((current) => ({ ...current, [key]: event.target.value }))}
                    required
                  />
                </Field>
              ))}
            </div>
            <div className="mt-4">
              <Field label="Notes">
                <textarea
                  className={inputClass}
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Explain any difference in the counts"
                />
              </Field>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button type="submit" disabled={saveMutation.isPending || !valid || closing?.status === 'confirmed'}>
                {saveMutation.isPending ? 'Saving…' : closing ? 'Update draft' : 'Save closing'}
              </Button>
              {closing && closing.status === 'draft' && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => { setError(''); setConfirmTarget(closing); }}
                  disabled={!valid}
                >
                  Confirm closing
                </Button>
              )}
            </div>
          </Card>

          {varianceValues && (
            <Card className="overflow-hidden p-0">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="font-semibold text-ink-900">Variance</h2>
              </div>
              <div className="grid gap-px bg-slate-200 sm:grid-cols-4">
                {(['cashPaise', 'upiPaise', 'bankPaise', 'sharingPaise'] as const).map((key) => (
                  <div key={key} className="bg-white px-5 py-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{key.replace('Paise', '')}</p>
                    <p className={`mt-1 text-lg font-bold ${varianceValues[key] === 0 ? 'text-ink-900' : 'text-red-700'}`}>
                      {formatCurrency(varianceValues[key])}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </form>
      )}

      <Card className="mt-6 overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-ink-900">Recent closings</h2>
        </div>
        {history.length === 0 ? (
          <div className="p-5"><EmptyState title="No closings yet" description="Save a daily closing to build the history." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Set aside</th>
                  <th className="px-4 py-3 font-medium">Total variance</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((entry) => (
                  <tr key={entry._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 text-ink-700">{formatDate(entry.date)}</td>
                    <td className="px-4 py-3 text-ink-700">{formatCurrency(entry.setAsidePaise)}</td>
                    <td className="px-4 py-3 text-ink-700">
                      {formatCurrency(
                        entry.variance.cashPaise +
                          entry.variance.upiPaise +
                          entry.variance.bankPaise +
                          entry.variance.sharingPaise,
                      )}
                    </td>
                    <td className="px-4 py-3"><Badge tone={entry.status === 'confirmed' ? 'green' : 'amber'}>{entry.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title="Confirm daily closing"
        description="Confirming locks this date. You will need to correct the ledger before changing it again."
        confirmLabel="Confirm closing"
        busy={confirmMutation.isPending}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={handleConfirm}
      />
    </>
  );
}
