import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export interface SessionUser {
  _id?: unknown;
  id?: string;
  name: string;
  email: string;
  role: 'partner';
  partnerId: unknown;
}

export function sessionPayload(user: SessionUser) {
  return {
    name: user.name,
    email: user.email,
    partnerId: String(user.partnerId),
    role: 'partner' as const,
  };
}

export function signSessionToken(user: SessionUser): string {
  const options = {
    subject: String(user._id ?? user.id),
    expiresIn: env.JWT_EXPIRES_IN,
  } as jwt.SignOptions;

  return jwt.sign(sessionPayload(user), env.JWT_SECRET, options);
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie('access_token', token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
    maxAge: COOKIE_MAX_AGE,
    path: '/',
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie('access_token', {
    httpOnly: true,
    secure: env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
    path: '/',
  });
}
