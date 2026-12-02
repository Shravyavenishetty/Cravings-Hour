import { z } from 'zod';

const variantSchema = z.object({
  name: z.string().trim().min(1, 'Variant name is required').max(60),
  price: z.coerce.number().min(0, 'Price cannot be negative').max(100000),
});

const toppingSchema = z.object({
  name: z.string().trim().min(1, 'Topping name is required').max(60),
  price: z.coerce.number().min(0, 'Price cannot be negative').max(100000),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(60),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  active: z.boolean().optional(),
});

export const createProductSchema = z.object({
  categoryId: z.string().trim().min(1, 'Category is required'),
  name: z.string().trim().min(1, 'Product name is required').max(100),
  description: z.string().trim().max(200).optional(),
  variants: z.array(variantSchema).min(1, 'At least one price variant is required'),
  toppings: z.array(toppingSchema).default([]),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export const updateProductSchema = z.object({
  categoryId: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(200).optional(),
  variants: z.array(variantSchema).min(1).optional(),
  toppings: z.array(toppingSchema).optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  active: z.boolean().optional(),
});

const orderItemSchema = z.object({
  productId: z.string().trim().min(1),
  variantName: z.string().trim().min(1),
  toppingNames: z.array(z.string().trim().min(1)).default([]),
  quantity: z.coerce.number().int().min(1).max(100),
  unitPrice: z.coerce.number().min(0).max(100000).optional(),
});

export const createOrderSchema = z.object({
  date: z.coerce.date().default(() => new Date()),
  customerName: z.string().trim().max(100).optional(),
  customerPhone: z.string().trim().max(25).optional(),
  items: z.array(orderItemSchema).min(1, 'Add at least one item to the order'),
  cashAmount: z.coerce.number().min(0).default(0),
  upiAmount: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(200).optional(),
});

export const updateOrderSchema = createOrderSchema;

export const voidOrderSchema = z.object({
  reason: z.string().trim().min(3, 'Reason is required').max(200),
});

export const orderQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().trim().max(100).optional(),
  includeVoid: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  skip: z.coerce.number().int().min(0).default(0),
});

export const itemSalesQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
