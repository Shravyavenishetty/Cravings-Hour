import { Router, type Request, type Response } from 'express';
import { validateBody } from '../middleware/validate';
import { asyncHandler } from '../types/express';
import { writeAuditLog } from '../services/audit';
import {
  closePeriod,
  createPeriod,
  createSetAside,
  getSharingOverview,
  listPeriods,
  listSetAsides,
  voidSetAside,
} from '../services/sharing';
import {
  closePeriodSchema,
  createPeriodSchema,
  createSetAsideSchema,
  setAsideQuerySchema,
  voidSetAsideSchema,
} from '../validators/sharing';

export const sharingRouter = Router();

sharingRouter.get(
  '/overview',
  asyncHandler(async (_req: Request, res: Response) => {
    res.json(await getSharingOverview());
  }),
);

sharingRouter.get(
  '/periods',
  asyncHandler(async (_req: Request, res: Response) => {
    res.json({ periods: await listPeriods() });
  }),
);

sharingRouter.post(
  '/periods',
  validateBody(createPeriodSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const period = await createPeriod(req.body, actor);

    await writeAuditLog({
      req,
      action: 'SHARING_PERIOD_CREATED',
      entityType: 'sharing-period',
      entityId: String(period._id),
      after: period,
    });

    res.status(201).json({ period });
  }),
);

sharingRouter.post(
  '/periods/:id/close',
  validateBody(closePeriodSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const { before, after } = await closePeriod(String(req.params.id), req.body, actor);

    await writeAuditLog({
      req,
      action: 'SHARING_PERIOD_CLOSED',
      entityType: 'sharing-period',
      entityId: String(req.params.id),
      before,
      after,
      reason: req.body.reason,
    });

    res.json({ period: after });
  }),
);

sharingRouter.get(
  '/set-asides',
  asyncHandler(async (req: Request, res: Response) => {
    const query = setAsideQuerySchema.parse(req.query);
    res.json(await listSetAsides(query));
  }),
);

sharingRouter.post(
  '/set-asides',
  validateBody(createSetAsideSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const setAside = await createSetAside(req.body, actor);

    await writeAuditLog({
      req,
      action: 'SET_ASIDE_CREATED',
      entityType: 'set-aside',
      entityId: String(setAside._id),
      after: setAside,
    });

    res.status(201).json({ setAside });
  }),
);

sharingRouter.patch(
  '/set-asides/:id/void',
  validateBody(voidSetAsideSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const { before, after } = await voidSetAside(String(req.params.id), req.body.reason, actor);

    await writeAuditLog({
      req,
      action: 'SET_ASIDE_VOIDED',
      entityType: 'set-aside',
      entityId: String(req.params.id),
      before,
      after,
      reason: req.body.reason,
    });

    res.json({ setAside: after });
  }),
);
