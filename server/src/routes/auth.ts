import bcrypt from 'bcryptjs';
import { Router, type Request, type Response } from 'express';
import { env } from '../config/env';
import { asyncHandler } from '../types/express';
import {
  clearSessionCookie,
  sessionPayload,
  setSessionCookie,
  signSessionToken,
} from '../utils/session';
import { conflict, unauthorized } from '../utils/errors';
import { validateBody } from '../middleware/validate';
import { authenticate } from '../middleware/auth';
import { Partner } from '../models/Partner';
import { User } from '../models/User';
import { writeAuditLog } from '../services/audit';
import { createPartner } from '../services/partner';
import { loginSchema, registerSchema } from '../validators/auth';

export const authRouter = Router();

authRouter.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { registrationCode, fullName, email, phone, password } = req.body;

    if (registrationCode !== env.REGISTRATION_CODE) {
      throw unauthorized('Invalid registration code');
    }

    const existing = await User.findOne({ email });
    if (existing) throw conflict('An account with this email already exists');

    const partner = await createPartner({ fullName, email, phone, password, createLogin: true });

    res.status(201).json({ partner });
  }),
);

authRouter.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || user.status !== 'active') {
      throw unauthorized('Invalid email or password');
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) throw unauthorized('Invalid email or password');

    user.lastLoginAt = new Date();
    await user.save();

    await writeAuditLog({
      req,
      actor: {
        id: String(user._id),
        name: user.name,
        email: user.email,
      },
      action: 'USER_LOGGED_IN',
      entityType: 'user',
      entityId: String(user._id),
      after: { lastLoginAt: user.lastLoginAt },
    });

    const token = signSessionToken(user);
    setSessionCookie(res, token);
    res.json({ user: { id: String(user._id), ...sessionPayload(user) }, token });
  }),
);

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const partner = req.user ? await Partner.findById(req.user.partnerId).lean() : null;
  res.json({ user: req.user, partner });
}));
