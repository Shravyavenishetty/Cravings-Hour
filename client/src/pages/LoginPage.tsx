import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button, Field, inputClass } from '../components/ui';
import { useAuth } from '../context/AuthProvider';
import { ApiError } from '../lib/api';

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}

export function LoginPage() {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [registrationCode, setRegistrationCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);

    try {
      if (mode === 'login') {
        await login({ email, password });
      } else {
        await register({ fullName, phone, email, password, registrationCode });
      }
      navigate('/', { replace: true });
    } catch (submissionError) {
      setError(errorMessage(submissionError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen">
      <div className="hidden w-1/2 flex-col justify-between bg-brand-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-brand-100">
            <img src="/ch-logo.png" alt="Cravings Hour" className="h-10 w-10 object-contain" />
          </div>
          <div>
            <p className="text-2xl font-bold">Cravings Hour</p>
            <p className="text-sm text-brand-100">Partner finance, in one place</p>
          </div>
        </div>

        <div className="max-w-md">
          <h1 className="text-4xl font-bold leading-tight">
            Every rupee accounted for. Every partner in the loop.
          </h1>
          <p className="mt-5 text-brand-100">
            Record daily sales, track cash and UPI, manage sharing funds and settle partner
            distributions with a complete audit trail.
          </p>
          <div className="mt-8 flex flex-wrap gap-2 text-sm">
            {['Equal partner access', 'Ownership history', 'Audit ready'].map((label) => (
              <span key={label} className="rounded-full bg-white/10 px-3 py-1.5">
                {label}
              </span>
            ))}
          </div>
        </div>

        <p className="text-xs text-brand-200">© {new Date().getFullYear()} Cravings Hour</p>
      </div>

      <div className="flex flex-1 items-center justify-center bg-canvas px-5 py-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src="/ch-logo.png" alt="Cravings Hour" className="h-11 w-11 rounded-xl object-contain" />
            <p className="text-xl font-bold text-ink-900">Cravings Hour</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <h2 className="text-2xl font-bold text-ink-900">
              {mode === 'login' ? 'Welcome back' : 'Register first partner'}
            </h2>
            <p className="mt-1 text-sm text-ink-500">
              {mode === 'login'
                ? 'Sign in with your partner account.'
                : 'Create the initial partner account using your registration code.'}
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === 'register' && (
                <>
                  <Field label="Full name">
                    <input
                      className={inputClass}
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      required
                      minLength={2}
                    />
                  </Field>
                  <Field label="Phone number">
                    <input
                      className={inputClass}
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Registration code">
                    <input
                      className={inputClass}
                      type="password"
                      value={registrationCode}
                      onChange={(event) => setRegistrationCode(event.target.value)}
                      required
                    />
                  </Field>
                </>
              )}

              <Field label="Email address">
                <input
                  className={inputClass}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </Field>

              <Field label="Password">
                <input
                  className={inputClass}
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  minLength={8}
                />
              </Field>

              {error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                  {error}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
              </Button>
            </form>

            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError('');
              }}
              className="mt-5 w-full text-center text-sm font-medium text-brand-800 hover:underline"
            >
              {mode === 'login' ? 'Register the first partner' : 'Back to sign in'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
