import { Router, type Request, type Response } from 'express';
import { validateBody } from '../middleware/validate';
import { asyncHandler } from '../types/express';
import { writeAuditLog } from '../services/audit';
import {
  confirmClosing,
  getClosingByDate,
  getClosingPreview,
  listClosings,
  saveClosing,
} from '../services/closing';
import { badRequest } from '../utils/errors';
import {
  closingDateQuerySchema,
  closingListQuerySchema,
  confirmClosingSchema,
  saveClosingSchema,
} from '../validators/closing';

export const closingRouter = Router();

closingRouter.get(
  '/preview',
  asyncHandler(async (req: Request, res: Response) => {
    const query = closingDateQuerySchema.parse(req.query);
    res.json(await getClosingPreview(query.date));
  }),
);

closingRouter.get(
  '/list',
  asyncHandler(async (req: Request, res: Response) => {
    const query = closingListQuerySchema.parse(req.query);
    res.json(await listClosings(query));
  }),
);

closingRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.query.date) throw badRequest('date is required');
    const query = closingDateQuerySchema.parse(req.query);
    const closing = await getClosingByDate(query.date);
    res.json({ closing });
  }),
);

closingRouter.post(
  '/',
  validateBody(saveClosingSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const closing = await saveClosing(req.body, actor);

    await writeAuditLog({
      req,
      action: 'CLOSING_SAVED',
      entityType: 'daily-closing',
      entityId: String(closing._id),
      after: closing,
    });

    res.json({ closing });
  }),
);

closingRouter.post(
  '/:id/confirm',
  validateBody(confirmClosingSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const { before, after } = await confirmClosing(
      String(req.params.id),
      req.body.reason,
      actor,
    );

    await writeAuditLog({
      req,
      action: 'CLOSING_CONFIRMED',
      entityType: 'daily-closing',
      entityId: String(req.params.id),
      before,
      after,
      reason: req.body.reason,
    });

    res.json({ closing: after });
  }),
);
