import { Router, type Request, type Response } from 'express';
import { validateBody } from '../middleware/validate';
import { writeAuditLog } from '../services/audit';
import {
  createCustomerOrder,
  getItemSales,
  listCustomerOrders,
  updateCustomerOrder,
  voidCustomerOrder,
} from '../services/orders';
import { asyncHandler } from '../types/express';
import {
  createOrderSchema,
  itemSalesQuerySchema,
  orderQuerySchema,
  updateOrderSchema,
  voidOrderSchema,
} from '../validators/menu';

export const ordersRouter = Router();

ordersRouter.get(
  '/item-sales',
  asyncHandler(async (req: Request, res: Response) => {
    const query = itemSalesQuerySchema.parse(req.query);
    res.json(await getItemSales(query));
  }),
);

ordersRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const query = orderQuerySchema.parse(req.query);
    res.json(await listCustomerOrders(query));
  }),
);

ordersRouter.post(
  '/',
  validateBody(createOrderSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const order = await createCustomerOrder(req.body, actor);

    await writeAuditLog({
      req,
      action: 'CUSTOMER_ORDER_CREATED',
      entityType: 'customer_order',
      entityId: String(order._id),
      after: order,
    });

    res.status(201).json({ order });
  }),
);

ordersRouter.patch(
  '/:id',
  validateBody(updateOrderSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { before, after } = await updateCustomerOrder(String(req.params.id), req.body);

    await writeAuditLog({
      req,
      action: 'CUSTOMER_ORDER_UPDATED',
      entityType: 'customer_order',
      entityId: String(req.params.id),
      before,
      after,
    });

    res.json({ order: after });
  }),
);

ordersRouter.patch(
  '/:id/void',
  validateBody(voidOrderSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const actor = { id: req.user!.id, name: req.user!.name };
    const { before, after } = await voidCustomerOrder(
      String(req.params.id),
      req.body.reason,
      actor,
    );

    await writeAuditLog({
      req,
      action: 'CUSTOMER_ORDER_VOIDED',
      entityType: 'customer_order',
      entityId: String(req.params.id),
      before,
      after,
      reason: req.body.reason,
    });

    res.json({ order: after });
  }),
);
