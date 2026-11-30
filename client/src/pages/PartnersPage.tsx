import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { Badge, Button, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { ApiError, api, jsonBody } from '../lib/api';
import { formatDate, toDateInputValue } from '../lib/format';
import type { Partner, PartnersResponse } from '../types';

interface PartnerFormValues {
  fullName: string;
  phone: string;
  email: string;
  joiningDate: string;
  notes: string;
  createLogin: boolean;
  password: string;
}

function formValues(partner?: Partner | null): PartnerFormValues {
  return {
    fullName: partner?.fullName ?? '',
    phone: partner?.phone ?? '',
    email: partner?.email ?? '',
    joiningDate: toDateInputValue(partner?.joiningDate),
    notes: partner?.notes ?? '',
    createLogin: false,
    password: '',
  };
}

function PartnerForm({
  initial,
  isEdit,
  busy,
  onSubmit,
}: {
  initial: PartnerFormValues;
  isEdit: boolean;
  busy: boolean;
  onSubmit: (values: PartnerFormValues) => void;
}) {
  const [values, setValues] = useState(initial);

  const set = <K extends keyof PartnerFormValues>(key: K, value: PartnerFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(values);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name">
          <input className={inputClass} value={values.fullName} onChange={(e) => set('fullName', e.target.value)} required minLength={2} />
        </Field>
        <Field label="Phone number">
          <input className={inputClass} value={values.phone} onChange={(e) => set('phone', e.target.value)} required />
        </Field>
        <Field label="Email address">
          <input className={inputClass} type="email" value={values.email} onChange={(e) => set('email', e.target.value)} required={values.createLogin} />
        </Field>
        <Field label="Joining date">
          <input className={inputClass} type="date" value={values.joiningDate} onChange={(e) => set('joiningDate', e.target.value)} required />
        </Field>
      </div>

      <Field label="Notes" hint="Optional background information">
        <textarea className={inputClass} rows={3} value={values.notes} onChange={(e) => set('notes', e.target.value)} />
      </Field>

      {!isEdit && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-brand-700"
              checked={values.createLogin}
              onChange={(e) => set('createLogin', e.target.checked)}
            />
            <span>
              <span className="block text-sm font-medium text-ink-900">Create a login account</span>
              <span className="block text-xs text-ink-500">Requires the email address above and a password.</span>
            </span>
          </label>

          {values.createLogin && (
            <div className="mt-4">
              <Field label="Temporary password" hint="Share it with the partner out of band.">
                <input
                  className={inputClass}
                  type="password"
                  value={values.password}
                  onChange={(e) => set('password', e.target.value)}
                  required
                  minLength={8}
                />
              </Field>
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : isEdit ? 'Save changes' : 'Add partner'}
        </Button>
      </div>
    </form>
  );
}

export function PartnersPage() {
  const queryClient = useQueryClient();
  const partnersQuery = useQuery({
    queryKey: ['partners', 'all'],
    queryFn: () => api<PartnersResponse>('/partners?includeInactive=true'),
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Partner | null>(null);
  const [statusTarget, setStatusTarget] = useState<Partner | null>(null);
  const [error, setError] = useState('');

  const createMutation = useMutation({
    mutationFn: (values: PartnerFormValues) =>
      api('/partners', {
        method: 'POST',
        body: jsonBody({
          fullName: values.fullName,
          phone: values.phone,
          email: values.email || undefined,
          joiningDate: values.joiningDate,
          notes: values.notes || undefined,
          createLogin: values.createLogin,
          password: values.createLogin ? values.password : undefined,
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['partners'] });
      setCreateOpen(false);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: PartnerFormValues }) =>
      api(`/partners/${id}`, {
        method: 'PATCH',
        body: jsonBody({
          fullName: values.fullName,
          phone: values.phone,
          email: values.email || undefined,
          joiningDate: values.joiningDate,
          notes: values.notes || undefined,
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['partners'] });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      setEditing(null);
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status, reason }: { id: string; status: 'active' | 'inactive'; reason: string }) =>
      api(`/partners/${id}/status`, {
        method: 'PATCH',
        body: jsonBody({ status, reason, confirm: true }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['partners'] });
      setStatusTarget(null);
    },
  });

  const handleCreate = async (values: PartnerFormValues) => {
    setError('');
    try {
      await createMutation.mutateAsync(values);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add the partner');
    }
  };

  const handleUpdate = async (values: PartnerFormValues) => {
    if (!editing) return;
    setError('');
    try {
      await updateMutation.mutateAsync({ id: editing._id, values });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update the partner');
    }
  };

  const handleStatus = async (reason: string) => {
    if (!statusTarget) return;
    setError('');
    try {
      await statusMutation.mutateAsync({
        id: statusTarget._id,
        status: statusTarget.status === 'active' ? 'inactive' : 'active',
        reason,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update the partner status');
    }
  };

  const partners = partnersQuery.data?.partners ?? [];

  return (
    <>
      <PageHeader
        title="Partners"
        subtitle="Manage partner profiles and login accounts. Inactive partners stay in historical records."
        action={<Button onClick={() => { setError(''); setCreateOpen(true); }}>Add partner</Button>}
      />

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      <Card className="overflow-hidden p-0">
        {partnersQuery.isLoading ? (
          <p className="p-6 text-sm text-ink-500">Loading partners…</p>
        ) : partners.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No partners yet" description="Add the first partner to get started." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Partner</th>
                  <th className="px-5 py-3 font-medium">Contact</th>
                  <th className="px-5 py-3 font-medium">Ownership</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Joined</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {partners.map((partner) => (
                  <tr key={partner._id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-ink-900">{partner.fullName}</p>
                      <p className="text-xs text-ink-500">{partner.code}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-ink-700">{partner.phone}</p>
                      <p className="text-xs text-ink-500">{partner.email || 'No email'}</p>
                    </td>
                    <td className="px-5 py-4 font-medium text-ink-900">
                      {partner.ownershipPercentage === null ? '—' : `${partner.ownershipPercentage}%`}
                    </td>
                    <td className="px-5 py-4">
                      <Badge tone={partner.status === 'active' ? 'green' : 'slate'}>
                        {partner.status === 'active' ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-ink-700">{formatDate(partner.joiningDate)}</td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <Link to={`/partners/${partner._id}`}>
                          <Button variant="ghost" className="px-2">View</Button>
                        </Link>
                        <Button variant="ghost" className="px-2" onClick={() => { setError(''); setEditing(partner); }}>
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          className="px-2 text-red-600 hover:bg-red-50"
                          onClick={() => { setError(''); setStatusTarget(partner); }}
                        >
                          {partner.status === 'active' ? 'Deactivate' : 'Reactivate'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={createOpen} title="Add partner" onClose={() => setCreateOpen(false)}>
        <PartnerForm
          key="create"
          initial={formValues()}
          isEdit={false}
          busy={createMutation.isPending}
          onSubmit={handleCreate}
        />
      </Modal>

      <Modal open={Boolean(editing)} title={`Edit ${editing?.fullName ?? 'partner'}`} onClose={() => setEditing(null)}>
        {editing && (
          <PartnerForm
            key={editing._id}
            initial={formValues(editing)}
            isEdit
            busy={updateMutation.isPending}
            onSubmit={handleUpdate}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.status === 'active' ? 'Deactivate partner' : 'Reactivate partner'}
        description={`This will ${
          statusTarget?.status === 'active' ? 'disable the login account and remove the partner from new arrangements' : 'restore the login account'
        } for ${statusTarget?.fullName ?? 'this partner'}. Historical records are preserved.`}
        confirmLabel={statusTarget?.status === 'active' ? 'Deactivate' : 'Reactivate'}
        requireReason
        busy={statusMutation.isPending}
        onCancel={() => setStatusTarget(null)}
        onConfirm={handleStatus}
      />
    </>
  );
}
