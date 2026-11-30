import bcrypt from 'bcryptjs';
import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { Partner } from '../models/Partner';
import { User } from '../models/User';
import { validateBody } from '../middleware/validate';
import { writeAuditLog } from '../services/audit';
import { asyncHandler } from '../types/express';
import { conflict, notFound, unauthorized } from '../utils/errors';
import { setSessionCookie, signSessionToken } from '../utils/session';
import { changePasswordSchema, updateProfileSchema } from '../validators/settings';

export const settingsRouter = Router();

settingsRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const [user, partner] = await Promise.all([
      User.findById(req.user!.id).lean(),
      Partner.findById(req.user!.partnerId).lean(),
    ]);

    if (!user || !partner) throw notFound('Account not found');
    res.json({ user, partner });
  }),
);

settingsRouter.patch(
  '/profile',
  validateBody(updateProfileSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const session = await mongoose.startSession();

    try {
      let result: { user: Record<string, unknown>; partner: Record<string, unknown> } | undefined;

      await session.withTransaction(async () => {
        const [user, partner, existingUser, existingPartner] = await Promise.all([
          User.findById(req.user!.id).session(session),
          Partner.findById(req.user!.partnerId).session(session),
          User.findOne({ email: req.body.email }).session(session),
          Partner.findOne({ email: req.body.email }).session(session),
        ]);

        if (!user || !partner) throw notFound('Account not found');
        if (existingUser && String(existingUser._id) !== String(user._id)) {
          throw conflict('An account with this email already exists');
        }
        if (existingPartner && String(existingPartner._id) !== String(partner._id)) {
          throw conflict('A partner with this email already exists');
        }

        const before = {
          user: user.toObject() as unknown as Record<string, unknown>,
          partner: partner.toObject() as unknown as Record<string, unknown>,
        };

        user.name = req.body.name;
        user.email = req.body.email;
        await user.save({ session });

        partner.fullName = req.body.name;
        partner.email = req.body.email;
        await partner.save({ session });

        result = {
          user: user.toObject() as unknown as Record<string, unknown>,
          partner: partner.toObject() as unknown as Record<string, unknown>,
        };

        await writeAuditLog({
          req,
          action: 'PROFILE_UPDATED',
          entityType: 'user',
          entityId: String(user._id),
          before,
          after: result,
          session,
        });
      });

      const user = await User.findById(req.user!.id);
      if (user) setSessionCookie(res, signSessionToken(user));

      res.json(result!);
    } finally {
      await session.endSession();
    }
  }),
);

settingsRouter.post(
  '/password',
  validateBody(changePasswordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = await User.findById(req.user!.id).select('+passwordHash');
    if (!user) throw notFound('Account not found');

    const matches = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
    if (!matches) throw unauthorized('Current password is incorrect');

    const before = { passwordUpdatedAt: user.updatedAt };
    user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    await user.save();

    await writeAuditLog({
      req,
      action: 'PASSWORD_CHANGED',
      entityType: 'user',
      entityId: String(user._id),
      before,
      after: { passwordUpdatedAt: user.updatedAt },
    });

    setSessionCookie(res, signSessionToken(user));
    res.json({ ok: true });
  }),
);
