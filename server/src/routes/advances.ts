import { Router, type Request, type Response } from 'express';
import { validateBody } from '../middleware/validate';
import { asyncHandler } from '../types/express';
import { writeAuditLog } from '../services/audit';
import {
  createAdvance,
  getAdvanceOverview,
  listAdvances,
  voidAdvance,
} from '../services/advance';
import {
  advanceOverviewQuerySchema,
  advanceQuerySchema,
  createAdvanceSchema,
  voidAdvanceSchema,
} from '../validators/advances';

export const advancesRouter = Router();

advancesRouter.get(
  '/overview',
  asyncHandler(async (req: Request, res: Response) => {
    const query = advanceOverviewQuerySchema.parse(req.query);
    res.json(await getAdvanceOverview(query.periodId));
  }),
);

advancesRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const query = advanceQuerySchema.parse(req.query);
    res.json(await listAdvances(query));
  }),
);

advancesRouter.post(
  '/',
  validateBody(createAdvanceSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const advance = await createAdvance(req.body, actor);

    await writeAuditLog({
      req,
      action: 'ADVANCE_CREATED',
      entityType: 'advance',
      entityId: String(advance._id),
      after: advance,
    });

    res.status(201).json({ advance });
  }),
);

advancesRouter.patch(
  '/:id/void',
  validateBody(voidAdvanceSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const { before, after } = await voidAdvance(String(req.params.id), req.body.reason, actor);

    await writeAuditLog({
      req,
      action: 'ADVANCE_VOIDED',
      entityType: 'advance',
      entityId: String(req.params.id),
      before,
      after,
      reason: req.body.reason,
    });

    res.json({ advance: after });
  }),
);
