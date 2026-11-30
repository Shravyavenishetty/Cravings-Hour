import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, jsonBody, setAuthToken } from '../lib/api';
import type { AuthUser, Partner } from '../types';

interface MeResponse {
  user: AuthUser | null;
  partner: Partner | null;
}

interface Credentials {
  email: string;
  password: string;
}

interface RegisterInput extends Credentials {
  fullName: string;
  phone: string;
  registrationCode: string;
}

interface AuthContextValue {
  user: AuthUser | undefined;
  partner: Partner | null | undefined;
  isLoading: boolean;
  login: (credentials: Credentials) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api<MeResponse>('/auth/me'),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const loginMutation = useMutation({
    mutationFn: (credentials: Credentials) =>
      api<{ user: AuthUser; token?: string }>('/auth/login', {
        method: 'POST',
        body: jsonBody(credentials),
      }),
    onSuccess: async (data) => {
      if (data.token) setAuthToken(data.token);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });

  const registerMutation = useMutation({
    mutationFn: (input: RegisterInput) =>
      api<{ partner: Partner }>('/auth/register', {
        method: 'POST',
        body: jsonBody(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => api<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
    onSuccess: async () => {
      setAuthToken(null);
      queryClient.setQueryData<MeResponse>(['me'], { user: null, partner: null });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });

  const value = useMemo<AuthContextValue>(
    () => ({
      user: me.data?.user ?? undefined,
      partner: me.data?.partner,
      isLoading: me.isLoading,
      login: async (credentials) => {
        await loginMutation.mutateAsync(credentials);
      },
      register: async (input) => {
        await registerMutation.mutateAsync(input);
        await loginMutation.mutateAsync({ email: input.email, password: input.password });
      },
      logout: async () => {
        await logoutMutation.mutateAsync();
      },
    }),
    [me.data, me.isLoading, loginMutation, registerMutation, logoutMutation],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
