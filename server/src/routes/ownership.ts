import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../types/express';
import { validateBody } from '../middleware/validate';
import { writeAuditLog } from '../services/audit';
import { createOwnershipPeriod, getOwnershipOverview } from '../services/ownership';
import { createOwnershipSchema } from '../validators/ownership';

export const ownershipRouter = Router();

ownershipRouter.get(
  '/',
  asyncHandler(async (_req: Request, res: Response) => {
    res.json(await getOwnershipOverview());
  }),
);

ownershipRouter.get(
  '/history',
  asyncHandler(async (_req: Request, res: Response) => {
    const { history } = await getOwnershipOverview();
    res.json({ history });
  }),
);

ownershipRouter.post(
  '/',
  validateBody(createOwnershipSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const period = await createOwnershipPeriod({
      effectiveDate: req.body.effectiveDate,
      reason: req.body.reason,
      shares: req.body.shares,
      createdBy: req.user!.id,
    });

    await writeAuditLog({
      req,
      action: 'OWNERSHIP_CHANGED',
      entityType: 'ownershipPeriod',
      entityId: String(period._id),
      after: period,
      reason: req.body.reason,
    });

    res.status(201).json({ period });
  }),
);
