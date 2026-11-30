import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Field, PageHeader, inputClass } from '../components/ui';
import { useAuth } from '../context/AuthProvider';
import { ApiError, api, jsonBody } from '../lib/api';

interface ProfileValues {
  name: string;
  email: string;
}

interface PasswordValues {
  currentPassword: string;
  newPassword: string;
}

function message(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function SettingsPage() {
  const { user, partner } = useAuth();
  const queryClient = useQueryClient();
  const [profileError, setProfileError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [success, setSuccess] = useState('');

  const refreshAuth = async () => {
    await queryClient.invalidateQueries({ queryKey: ['me'] });
    await queryClient.invalidateQueries({ queryKey: ['partners'] });
  };

  const profileMutation = useMutation({
    mutationFn: (values: ProfileValues) =>
      api('/settings/profile', { method: 'PATCH', body: jsonBody(values) }),
    onSuccess: async () => {
      await refreshAuth();
      setProfileError('');
      setSuccess('Profile updated.');
    },
  });

  const passwordMutation = useMutation({
    mutationFn: (values: PasswordValues) =>
      api('/settings/password', { method: 'POST', body: jsonBody(values) }),
    onSuccess: async () => {
      await refreshAuth();
      setPasswordError('');
      setSuccess('Password changed.');
    },
  });

  const handleProfile = async (values: ProfileValues) => {
    setSuccess('');
    try {
      await profileMutation.mutateAsync(values);
    } catch (error) {
      setProfileError(message(error, 'Could not update the profile'));
    }
  };

  const handlePassword = async (values: PasswordValues) => {
    setSuccess('');
    try {
      await passwordMutation.mutateAsync(values);
    } catch (error) {
      setPasswordError(message(error, 'Could not change the password'));
    }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Keep your partner login details up to date." />

      {success && (
        <p className="mb-4 rounded-lg bg-brand-100 px-3 py-2 text-sm text-brand-800" role="status">{success}</p>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <h2 className="text-lg font-bold text-ink-900">Profile</h2>
          <p className="mt-1 text-sm text-ink-500">Your name and email are used across audit history and partner records.</p>
          <ProfileForm
            key={`${user?.name ?? ''}-${user?.email ?? ''}`}
            initial={{ name: user?.name ?? partner?.fullName ?? '', email: user?.email ?? partner?.email ?? '' }}
            busy={profileMutation.isPending}
            error={profileError}
            onSubmit={handleProfile}
          />
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-ink-900">Password</h2>
          <p className="mt-1 text-sm text-ink-500">Use at least eight characters for the new password.</p>
          <PasswordForm busy={passwordMutation.isPending} error={passwordError} onSubmit={handlePassword} />
        </Card>
      </div>
    </>
  );
}

function ProfileForm({
  initial,
  busy,
  error,
  onSubmit,
}: {
  initial: ProfileValues;
  busy: boolean;
  error: string;
  onSubmit: (values: ProfileValues) => void;
}) {
  const [values, setValues] = useState(initial);
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(values);
  };

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-4">
      <Field label="Full name">
        <input className={inputClass} value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} required minLength={2} />
      </Field>
      <Field label="Email address">
        <input className={inputClass} type="email" value={values.email} onChange={(event) => setValues((current) => ({ ...current, email: event.target.value }))} required />
      </Field>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</Button>
    </form>
  );
}

function PasswordForm({
  busy,
  error,
  onSubmit,
}: {
  busy: boolean;
  error: string;
  onSubmit: (values: PasswordValues) => void;
}) {
  const [values, setValues] = useState<PasswordValues>({ currentPassword: '', newPassword: '' });
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(values);
    setValues({ currentPassword: '', newPassword: '' });
  };

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-4">
      <Field label="Current password">
        <input className={inputClass} type="password" value={values.currentPassword} onChange={(event) => setValues((current) => ({ ...current, currentPassword: event.target.value }))} autoComplete="current-password" required />
      </Field>
      <Field label="New password">
        <input className={inputClass} type="password" value={values.newPassword} onChange={(event) => setValues((current) => ({ ...current, newPassword: event.target.value }))} autoComplete="new-password" required minLength={8} />
      </Field>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      <Button type="submit" disabled={busy}>{busy ? 'Changing…' : 'Change password'}</Button>
    </form>
  );
}
