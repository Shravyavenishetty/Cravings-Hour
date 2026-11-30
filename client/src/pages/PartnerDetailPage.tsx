import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Badge, Card, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { formatDate, formatDateTime } from '../lib/format';
import type { Partner } from '../types';

export function PartnerDetailPage() {
  const { id = '' } = useParams();
  const partnerQuery = useQuery({
    queryKey: ['partner', id],
    queryFn: () => api<{ partner: Partner }>(`/partners/${id}`),
    enabled: Boolean(id),
  });

  const partner = partnerQuery.data?.partner;

  return (
    <>
      <PageHeader
        title={partner?.fullName ?? 'Partner'}
        subtitle={partner ? `${partner.code} · Joined ${formatDate(partner.joiningDate)}` : 'Partner profile'}
        action={
          <Link to="/partners">
            <span className="text-sm font-semibold text-brand-800 hover:underline">Back to partners</span>
          </Link>
        }
      />

      {partnerQuery.isLoading && <p className="text-sm text-ink-500">Loading profile…</p>}

      {partner && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <h2 className="text-lg font-bold text-ink-900">Profile</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-500">Full name</dt>
                <dd className="font-medium text-ink-900">{partner.fullName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-500">Phone</dt>
                <dd className="font-medium text-ink-900">{partner.phone}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-500">Email</dt>
                <dd className="font-medium text-ink-900">{partner.email || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-500">Joining date</dt>
                <dd className="font-medium text-ink-900">{formatDate(partner.joiningDate)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-500">Ownership</dt>
                <dd className="font-medium text-ink-900">
                  {partner.ownershipPercentage === null ? '—' : `${partner.ownershipPercentage}%`}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ink-500">Status</dt>
                <dd><Badge tone={partner.status === 'active' ? 'green' : 'slate'}>{partner.status}</Badge></dd>
              </div>
              {partner.notes && (
                <div className="border-t border-slate-100 pt-3">
                  <dt className="text-ink-500">Notes</dt>
                  <dd className="mt-1 text-ink-900">{partner.notes}</dd>
                </div>
              )}
            </dl>
          </Card>

          <Card>
            <h2 className="text-lg font-bold text-ink-900">Login account</h2>
            {partner.account ? (
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-500">Name</dt>
                  <dd className="font-medium text-ink-900">{partner.account.name}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-500">Email</dt>
                  <dd className="font-medium text-ink-900">{partner.account.email}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-500">Role</dt>
                  <dd className="font-medium capitalize text-ink-900">{partner.account.role}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-500">Status</dt>
                  <dd><Badge tone={partner.account.status === 'active' ? 'green' : 'slate'}>{partner.account.status}</Badge></dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-500">Last login</dt>
                  <dd className="font-medium text-ink-900">{formatDateTime(partner.account.lastLoginAt)}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-4 text-sm text-ink-500">This partner does not have a login account yet.</p>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
