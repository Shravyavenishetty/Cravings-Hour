import { Router, type Request, type Response } from 'express';
import { validateBody } from '../middleware/validate';
import { asyncHandler } from '../types/express';
import { writeAuditLog } from '../services/audit';
import {
  createTransaction,
  getDailySales,
  getSummary,
  listTransactions,
  updateTransaction,
  voidTransaction,
} from '../services/transaction';
import {
  createTransactionSchema,
  summaryQuerySchema,
  transactionQuerySchema,
  updateTransactionSchema,
  voidTransactionSchema,
} from '../validators/transactions';

export const transactionsRouter = Router();

transactionsRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const query = transactionQuerySchema.parse(req.query);
    res.json(await listTransactions(query));
  }),
);

transactionsRouter.get(
  '/summary',
  asyncHandler(async (req: Request, res: Response) => {
    const query = summaryQuerySchema.parse(req.query);
    res.json(await getSummary(query.from, query.to));
  }),
);

transactionsRouter.get(
  '/daily-sales',
  asyncHandler(async (req: Request, res: Response) => {
    const query = summaryQuerySchema.parse(req.query);
    res.json({ days: await getDailySales(query.from, query.to) });
  }),
);

transactionsRouter.post(
  '/',
  validateBody(createTransactionSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const transaction = await createTransaction(req.body, actor);

    await writeAuditLog({
      req,
      action: 'TRANSACTION_CREATED',
      entityType: 'transaction',
      entityId: String(transaction._id),
      after: transaction,
    });

    res.status(201).json({ transaction });
  }),
);

transactionsRouter.patch(
  '/:id',
  validateBody(updateTransactionSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { before, after } = await updateTransaction(String(req.params.id), req.body);

    await writeAuditLog({
      req,
      action: 'TRANSACTION_UPDATED',
      entityType: 'transaction',
      entityId: String(req.params.id),
      before,
      after,
    });

    res.json({ transaction: after });
  }),
);

transactionsRouter.patch(
  '/:id/void',
  validateBody(voidTransactionSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const { before, after } = await voidTransaction(
      String(req.params.id),
      req.body.reason,
      actor,
    );

    await writeAuditLog({
      req,
      action: 'TRANSACTION_VOIDED',
      entityType: 'transaction',
      entityId: String(req.params.id),
      before,
      after,
      reason: req.body.reason,
    });

    res.json({ transaction: after });
  }),
);
