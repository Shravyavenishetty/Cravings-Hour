import { Router, type Request, type Response } from 'express';
import { validateBody } from '../middleware/validate';
import { asyncHandler } from '../types/express';
import {
  createTransfer,
  listAccounts,
  listMovements,
  updateOpeningBalance,
  voidTransfer,
} from '../services/cashBank';
import { writeAuditLog } from '../services/audit';
import { badRequest } from '../utils/errors';
import {
  movementQuerySchema,
  openingBalanceAccountKeys,
  openingBalanceSchema,
  transferSchema,
  voidTransferSchema,
} from '../validators/cashBank';

export const cashBankRouter = Router();

cashBankRouter.get(
  '/',
  asyncHandler(async (_req: Request, res: Response) => {
    res.json({ accounts: await listAccounts() });
  }),
);

cashBankRouter.patch(
  '/accounts/:key/opening-balance',
  validateBody(openingBalanceSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const key = String(req.params.key);
    if (!openingBalanceAccountKeys.includes(key as (typeof openingBalanceAccountKeys)[number])) {
      throw badRequest('Opening balance can only be updated for cash, upi, or bank accounts');
    }

    const { before, after } = await updateOpeningBalance(
      key as (typeof openingBalanceAccountKeys)[number],
      req.body.amount,
    );

    await writeAuditLog({
      req,
      action: 'OPENING_BALANCE_UPDATED',
      entityType: 'account',
      entityId: key,
      before,
      after,
      reason: req.body.reason,
    });

    res.json({ account: after });
  }),
);

cashBankRouter.get(
  '/movements',
  asyncHandler(async (req: Request, res: Response) => {
    const query = movementQuerySchema.parse(req.query);
    res.json(await listMovements(query));
  }),
);

cashBankRouter.post(
  '/transfers',
  validateBody(transferSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const transfer = await createTransfer(req.body, actor);

    await writeAuditLog({
      req,
      action: 'TRANSFER_CREATED',
      entityType: 'transfer',
      entityId: String(transfer._id),
      after: transfer,
    });

    res.status(201).json({ transfer });
  }),
);

cashBankRouter.patch(
  '/transfers/:id/void',
  validateBody(voidTransferSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const { before, after } = await voidTransfer(String(req.params.id), req.body.reason, actor);

    await writeAuditLog({
      req,
      action: 'TRANSFER_VOIDED',
      entityType: 'transfer',
      entityId: String(req.params.id),
      before,
      after,
      reason: req.body.reason,
    });

    res.json({ transfer: after });
  }),
);
