import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models/User';
import { unauthorized } from '../utils/errors';

interface SessionPayload extends jwt.JwtPayload {
  sub: string;
  name: string;
  email: string;
  role: 'partner';
  partnerId: string;
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const token = req.cookies?.access_token || bearerToken;

  if (!token || typeof token !== 'string') {
    next(unauthorized());
    return;
  }

  let payload: SessionPayload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET) as SessionPayload;
  } catch {
    next(unauthorized('Invalid or expired session'));
    return;
  }

  if (payload.role !== 'partner' || !payload.sub) {
    next(unauthorized('Invalid session'));
    return;
  }

  User.findById(payload.sub)
    .select('name email role partnerId status')
    .lean()
    .then((user) => {
      if (!user || user.status !== 'active') {
        next(unauthorized('This account is no longer active'));
        return;
      }

      req.user = {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: 'partner',
        partnerId: String(user.partnerId),
      };
      next();
    })
    .catch(() => next(unauthorized()));
}
