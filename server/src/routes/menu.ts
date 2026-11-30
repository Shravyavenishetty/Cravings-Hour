import { Router, type Request, type Response } from 'express';
import { validateBody } from '../middleware/validate';
import { writeAuditLog } from '../services/audit';
import {
  createCategory,
  createProduct,
  getMenu,
  updateCategory,
  updateProduct,
} from '../services/menu';
import { asyncHandler } from '../types/express';
import {
  createCategorySchema,
  createProductSchema,
  updateCategorySchema,
  updateProductSchema,
} from '../validators/menu';

export const menuRouter = Router();

menuRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const includeInactive = req.query.includeInactive === 'true';
    res.json(await getMenu(includeInactive));
  }),
);

menuRouter.post(
  '/categories',
  validateBody(createCategorySchema),
  asyncHandler(async (req: Request, res: Response) => {
    const category = await createCategory(req.body);

    await writeAuditLog({
      req,
      action: 'CATEGORY_CREATED',
      entityType: 'category',
      entityId: String(category._id),
      after: category,
    });

    res.status(201).json({ category });
  }),
);

menuRouter.patch(
  '/categories/:id',
  validateBody(updateCategorySchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { before, after } = await updateCategory(String(req.params.id), req.body);

    await writeAuditLog({
      req,
      action: 'CATEGORY_UPDATED',
      entityType: 'category',
      entityId: String(req.params.id),
      before,
      after,
    });

    res.json({ category: after });
  }),
);

menuRouter.post(
  '/products',
  validateBody(createProductSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const product = await createProduct(req.body);

    await writeAuditLog({
      req,
      action: 'PRODUCT_CREATED',
      entityType: 'product',
      entityId: String(product._id),
      after: product,
    });

    res.status(201).json({ product });
  }),
);

menuRouter.patch(
  '/products/:id',
  validateBody(updateProductSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { before, after } = await updateProduct(String(req.params.id), req.body);

    await writeAuditLog({
      req,
      action: 'PRODUCT_UPDATED',
      entityType: 'product',
      entityId: String(req.params.id),
      before,
      after,
    });

    res.json({ product: after });
  }),
);
