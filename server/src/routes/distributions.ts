import { Router, type Request, type Response } from 'express';
import { validateBody } from '../middleware/validate';
import { asyncHandler } from '../types/express';
import { writeAuditLog } from '../services/audit';
import { getDistributionPreview } from '../services/distributionPreview';
import {
  confirmDistribution,
  createDistribution,
  getDistributionOverview,
  listDistributions,
  voidDistribution,
} from '../services/distribution';
import {
  confirmDistributionSchema,
  createDistributionSchema,
  distributionOverviewQuerySchema,
  distributionQuerySchema,
  voidDistributionSchema,
} from '../validators/distributions';

export const distributionsRouter = Router();

distributionsRouter.get(
  '/preview',
  asyncHandler(async (req: Request, res: Response) => {
    const periodId = String(req.query.periodId ?? '');
    if (!periodId) {
      res.status(400).json({ error: 'periodId is required' });
      return;
    }
    res.json(await getDistributionPreview(periodId));
  }),
);

distributionsRouter.get(
  '/overview',
  asyncHandler(async (req: Request, res: Response) => {
    const query = distributionOverviewQuerySchema.parse(req.query);
    res.json(await getDistributionOverview(query.periodId));
  }),
);

distributionsRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const query = distributionQuerySchema.parse(req.query);
    res.json(await listDistributions(query));
  }),
);

distributionsRouter.post(
  '/',
  validateBody(createDistributionSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const distribution = await createDistribution(req.body, actor);

    await writeAuditLog({
      req,
      action: 'DISTRIBUTION_CREATED',
      entityType: 'distribution',
      entityId: String(distribution._id),
      after: distribution,
    });

    res.status(201).json({ distribution });
  }),
);

distributionsRouter.post(
  '/:id/confirm',
  validateBody(confirmDistributionSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const { before, after } = await confirmDistribution(String(req.params.id), actor);

    await writeAuditLog({
      req,
      action: 'DISTRIBUTION_CONFIRMED',
      entityType: 'distribution',
      entityId: String(req.params.id),
      before,
      after,
    });

    res.json({ distribution: after });
  }),
);

distributionsRouter.patch(
  '/:id/void',
  validateBody(voidDistributionSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const { before, after } = await voidDistribution(
      String(req.params.id),
      req.body.reason,
      actor,
    );

    await writeAuditLog({
      req,
      action: 'DISTRIBUTION_VOIDED',
      entityType: 'distribution',
      entityId: String(req.params.id),
      before,
      after,
      reason: req.body.reason,
    });

    res.json({ distribution: after });
  }),
);
