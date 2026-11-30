import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../types/express';
import { badRequest, notFound } from '../utils/errors';
import { basisPointsToPercent } from '../utils/money';
import { validateBody } from '../middleware/validate';
import { OwnershipPeriod } from '../models/OwnershipPeriod';
import { Partner } from '../models/Partner';
import { User } from '../models/User';
import { writeAuditLog } from '../services/audit';
import { createPartner, setPartnerStatus, updatePartner } from '../services/partner';
import {
  createPartnerSchema,
  updatePartnerStatusSchema,
  updatePartnerSchema,
} from '../validators/partners';

export const partnersRouter = Router();

function ownershipMap(shares: { partnerId: unknown; percentageBasisPoints: number }[] = []) {
  return new Map(
    shares.map((share) => [String(share.partnerId), basisPointsToPercent(share.percentageBasisPoints)]),
  );
}

partnersRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const includeInactive = req.query.includeInactive === 'true';
    const [partners, period] = await Promise.all([
      Partner.find(includeInactive ? {} : { status: 'active' }).sort({ code: 1 }).lean(),
      OwnershipPeriod.findOne({ status: 'active' }).lean(),
    ]);

    const percentages = ownershipMap(period?.shares);

    res.json({
      partners: partners.map((partner) => ({
        ...partner,
        ownershipPercentage: percentages.get(String(partner._id)) ?? null,
      })),
      effectiveDate: period?.effectiveDate ?? null,
    });
  }),
);

partnersRouter.get(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const [partner, period] = await Promise.all([
      Partner.findById(String(req.params.id)).lean(),
      OwnershipPeriod.findOne({ status: 'active' }).lean(),
    ]);

    if (!partner) throw notFound('Partner not found');

    const percentages = ownershipMap(period?.shares);
    const account = partner.userId
      ? await User.findById(partner.userId).select('name email role status lastLoginAt').lean()
      : null;

    res.json({
      partner: {
        ...partner,
        ownershipPercentage: percentages.get(String(partner._id)) ?? null,
        account,
      },
    });
  }),
);

partnersRouter.post(
  '/',
  validateBody(createPartnerSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const partner = await createPartner(req.body);

    await writeAuditLog({
      req,
      action: 'PARTNER_CREATED',
      entityType: 'partner',
      entityId: String(partner._id),
      after: partner,
    });

    res.status(201).json({ partner });
  }),
);

partnersRouter.patch(
  '/:id',
  validateBody(updatePartnerSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { before, after } = await updatePartner(String(req.params.id), req.body);

    await writeAuditLog({
      req,
      action: 'PARTNER_UPDATED',
      entityType: 'partner',
      entityId: String(req.params.id),
      before,
      after,
    });

    res.json({ partner: after });
  }),
);

partnersRouter.patch(
  '/:id/status',
  validateBody(updatePartnerStatusSchema),
  asyncHandler(async (req: Request, res: Response) => {
    if (req.params.id === req.user?.partnerId && req.body.status === 'inactive') {
      throw badRequest('You cannot deactivate your own account');
    }

    const { before, after } = await setPartnerStatus(String(req.params.id), req.body.status);

    await writeAuditLog({
      req,
      action: req.body.status === 'active' ? 'PARTNER_REACTIVATED' : 'PARTNER_DEACTIVATED',
      entityType: 'partner',
      entityId: String(req.params.id),
      before,
      after,
      reason: req.body.reason,
    });

    res.json({ partner: after });
  }),
);
