import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { AuditResponse } from '../types';

export function AuditPage() {
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');

  const auditQuery = useQuery({
    queryKey: ['audit', action, entityType],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '100' });
      if (action) params.set('action', action);
      if (entityType) params.set('entityType', entityType);
      return api<AuditResponse>(`/audit?${params.toString()}`);
    },
  });

  const entries = auditQuery.data?.entries ?? [];
  const error = auditQuery.error instanceof ApiError ? auditQuery.error.message : '';

  return (
    <>
      <PageHeader title="Audit history" subtitle="Every important action, with the partner who performed it." />

      <Card className="mb-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Action">
            <input className={inputClass} value={action} onChange={(event) => setAction(event.target.value)} placeholder="e.g. OWNERSHIP_CHANGED" />
          </Field>
          <Field label="Entity type">
            <input className={inputClass} value={entityType} onChange={(event) => setEntityType(event.target.value)} placeholder="e.g. partner" />
          </Field>
          <div className="flex items-end">
            <Button variant="secondary" onClick={() => void auditQuery.refetch()} disabled={auditQuery.isFetching}>
              {auditQuery.isFetching ? 'Refreshing…' : 'Refresh'}
            </Button>
          </div>
        </div>
      </Card>

      {error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <Card className="overflow-hidden p-0">
        {entries.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No audit events" description="Actions will appear here as partners use the application." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">When</th>
                  <th className="px-4 py-3 font-medium">Partner</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Entity</th>
                  <th className="px-4 py-3 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => (
                  <tr key={entry._id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-ink-500">{formatDateTime(entry.createdAt)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink-900">{entry.actorName}</p>
                      <p className="text-xs text-ink-500">{entry.actorEmail}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-ink-700">
                        {entry.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink-700">
                      {entry.entityType}
                      {entry.entityId && <span className="block text-xs text-ink-500">{entry.entityId}</span>}
                    </td>
                    <td className="px-4 py-3 text-ink-700">{entry.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {auditQuery.data && auditQuery.data.total > entries.length && (
        <p className="mt-3 text-sm text-ink-500">
          Showing {entries.length} of {auditQuery.data.total} events. Narrow the filters to see more.
        </p>
      )}
    </>
  );
}
