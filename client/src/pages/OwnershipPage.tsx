import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { Modal } from '../components/Modal';
import { ApiError, api, jsonBody } from '../lib/api';
import { formatDate, formatDateTime, formatPercent, toDateInputValue } from '../lib/format';
import type { OwnershipOverview, OwnershipShare, Partner, PartnersResponse } from '../types';

function sharePartnerName(share: OwnershipShare, partners: Partner[]): string {
  if (typeof share.partnerId !== 'string') return share.partnerId.fullName;
  return partners.find((partner) => partner._id === share.partnerId)?.fullName ?? 'Former partner';
}

export function OwnershipPage() {
  const queryClient = useQueryClient();
  const ownershipQuery = useQuery({
    queryKey: ['ownership'],
    queryFn: () => api<OwnershipOverview>('/ownership'),
  });
  const partnersQuery = useQuery({
    queryKey: ['partners'],
    queryFn: () => api<PartnersResponse>('/partners?includeInactive=true'),
  });

  const [open, setOpen] = useState(false);
  const [effectiveDate, setEffectiveDate] = useState(toDateInputValue(undefined));
  const [reason, setReason] = useState('');
  const [percentages, setPercentages] = useState<Record<string, string>>({});
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');

  const partners = useMemo(() => partnersQuery.data?.partners ?? [], [partnersQuery.data]);
  const activePartners = useMemo(
    () => partners.filter((partner) => partner.status === 'active'),
    [partners],
  );
  const activeShares = useMemo(
    () => ownershipQuery.data?.active?.shares ?? [],
    [ownershipQuery.data],
  );

  useEffect(() => {
    if (!open) return;
    const initial: Record<string, string> = {};
    for (const partner of activePartners) initial[partner._id] = '0';

    for (const share of activeShares) {
      const id = typeof share.partnerId === 'string' ? share.partnerId : share.partnerId._id;
      initial[id] = String(share.percentageBasisPoints / 100);
    }

    setPercentages(initial);
    setEffectiveDate(toDateInputValue(undefined));
    setReason('');
    setConfirmed(false);
    setError('');
  }, [open, activePartners, activeShares]);

  const total = Object.values(percentages).reduce((sum, value) => sum + (Number(value) || 0), 0);
  const isValid = Object.keys(percentages).length > 0 && Math.abs(total - 100) < 0.001 && reason.trim().length >= 3 && confirmed;

  const createMutation = useMutation({
    mutationFn: () =>
      api('/ownership', {
        method: 'POST',
        body: jsonBody({
          effectiveDate,
          reason,
          confirm: true,
          shares: activePartners
            .filter((partner) => Number(percentages[partner._id]) > 0)
            .map((partner) => ({
              partnerId: partner._id,
              percentage: Number(percentages[partner._id]),
            })),
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['ownership'] });
      await queryClient.invalidateQueries({ queryKey: ['partners'] });
      setOpen(false);
    },
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isValid) return;
    setError('');

    try {
      await createMutation.mutateAsync();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the ownership arrangement');
    }
  };

  return (
    <>
      <PageHeader
        title="Ownership"
        subtitle="Ownership changes apply to future distributions. Completed distributions never change."
        action={<Button onClick={() => setOpen(true)} disabled={activePartners.length === 0}>New arrangement</Button>}
      />

      {error && !open && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-ink-900">Current arrangement</h2>
              <p className="mt-1 text-sm text-ink-500">
                Effective {formatDate(ownershipQuery.data?.active?.effectiveDate)}
              </p>
            </div>
            <Badge tone={activeShares.length ? 'green' : 'amber'}>
              {activeShares.length ? `${activeShares.length} partners` : 'Not configured'}
            </Badge>
          </div>

          {activeShares.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No ownership arrangement yet"
                description="Create one so future partner distributions can be calculated."
              />
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {activeShares.map((share, index) => {
                const id = typeof share.partnerId === 'string' ? share.partnerId : share.partnerId._id;
                return (
                  <div key={`${id}-${index}`} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium text-ink-900">{sharePartnerName(share, partners)}</span>
                      <span className="text-lg font-bold text-brand-800">
                        {formatPercent(share.percentageBasisPoints)}
                      </span>
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-brand-600"
                        style={{ width: `${share.percentageBasisPoints / 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              <p className="pt-1 text-right text-sm font-semibold text-ink-700">
                Total: {formatPercent(activeShares.reduce((sum, share) => sum + share.percentageBasisPoints, 0))}
              </p>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-ink-900">Why this matters</h2>
          <ul className="mt-4 space-y-3 text-sm text-ink-700">
            <li>Ownership is stored as a dated arrangement.</li>
            <li>The total must equal exactly 100%.</li>
            <li>New partners can join a new arrangement.</li>
            <li>Historical distributions keep their original percentages.</li>
            <li>Every change is written to the audit history with a reason.</li>
          </ul>
        </Card>
      </div>

      <Card className="mt-6">
        <h2 className="text-lg font-bold text-ink-900">Ownership history</h2>
        <div className="mt-4 overflow-x-auto">
          {(ownershipQuery.data?.history ?? []).length === 0 ? (
            <p className="text-sm text-ink-500">No ownership arrangements recorded yet.</p>
          ) : (
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Effective</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Partners</th>
                  <th className="px-4 py-3 font-medium">Reason</th>
                  <th className="px-4 py-3 font-medium">Updated by</th>
                  <th className="px-4 py-3 font-medium">Recorded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ownershipQuery.data?.history.map((period) => (
                  <tr key={period._id} className="align-top">
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(period.effectiveDate)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={period.status === 'active' ? 'green' : 'slate'}>{period.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {period.shares.map((share, index) => (
                        <span key={index} className="block whitespace-nowrap">
                          {sharePartnerName(share, partners)} — {formatPercent(share.percentageBasisPoints)}
                        </span>
                      ))}
                    </td>
                    <td className="px-4 py-3 text-ink-700">{period.reason || '—'}</td>
                    <td className="px-4 py-3 text-ink-700">
                      {typeof period.createdBy === 'object' ? period.createdBy.name : '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-ink-500">{formatDateTime(period.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <Modal open={open} title="New ownership arrangement" onClose={() => setOpen(false)} wide>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Effective date">
              <input className={inputClass} type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} required />
            </Field>
            <Field label="Reason for change">
              <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Fifth partner joined" required minLength={3} />
            </Field>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-ink-700">Partner percentages</p>
            <div className="space-y-2">
              {activePartners.map((partner) => (
                <div key={partner._id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2">
                  <span className="text-sm text-ink-900">
                    {partner.fullName}
                    <span className="ml-2 text-xs text-ink-500">{partner.code}</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      className={`${inputClass} w-24 text-right`}
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={percentages[partner._id] ?? '0'}
                      onChange={(e) => setPercentages((current) => ({ ...current, [partner._id]: e.target.value }))}
                      aria-label={`${partner.fullName} percentage`}
                      required
                    />
                    <span className="text-sm text-ink-500">%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={`rounded-xl px-4 py-3 ${Math.abs(total - 100) < 0.001 ? 'bg-brand-50 text-brand-800' : 'bg-amber-50 text-amber-800'}`}>
            <span className="text-sm font-semibold">Total: {total.toFixed(2)}%</span>
            <span className="ml-2 text-sm">{Math.abs(total - 100) < 0.001 ? '— ready to apply' : '— must equal 100%'}</span>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-700" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span className="text-sm text-ink-700">
              I confirm this arrangement replaces the current one for future distributions. The change will be audited.
            </span>
          </label>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={!isValid || createMutation.isPending}>
              {createMutation.isPending ? 'Saving…' : 'Activate arrangement'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
