import { z } from 'zod';

export const transactionTypes = ['sale', 'purchase', 'expense'] as const;

const transactionItemSchema = z.object({
  name: z.string().trim().min(1, 'Item name is required').max(100),
  quantity: z.string().trim().max(40).optional(),
  amount: z.coerce.number().min(0).max(100_000_000).default(0),
});

const amountFields = {
  date: z.coerce.date(),
  amount: z.number().positive().max(100_000_000),
  cashAmount: z.number().min(0).max(100_000_000),
  upiAmount: z.number().min(0).max(100_000_000),
  category: z.string().trim().max(60).optional(),
  supplier: z.string().trim().max(100).optional(),
  description: z.string().trim().max(200).optional(),
  items: z.array(transactionItemSchema).max(100).optional(),
};

const splitRefinement = <T extends { amount: number; cashAmount: number; upiAmount: number }>(value: T) =>
  Math.abs(value.cashAmount + value.upiAmount - value.amount) < 0.001;

export const createTransactionSchema = z
  .object({
    type: z.enum(transactionTypes),
    ...amountFields,
  })
  .strict()
  .refine(splitRefinement, {
    message: 'Cash and UPI amounts must add up to the total',
    path: ['cashAmount'],
  });

export const updateTransactionSchema = createTransactionSchema;

export const voidTransactionSchema = z
  .object({
    reason: z.string().trim().min(3).max(200),
    confirm: z.literal(true),
  })
  .strict();

export const transactionQuerySchema = z.object({
  type: z.enum(transactionTypes).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  status: z.enum(['recorded', 'void', 'all']).default('recorded'),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  skip: z.coerce.number().int().min(0).default(0),
});

export const summaryQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
