import { z } from 'zod';

export const createAdvanceSchema = z
  .object({
    periodId: z.string().optional(),
    date: z.coerce.date(),
    partnerId: z.string(),
    amount: z.number().positive().max(100_000_000),
    note: z.string().trim().max(200).optional(),
  })
  .strict();

export const voidAdvanceSchema = z
  .object({
    reason: z.string().trim().min(3).max(200),
    confirm: z.literal(true),
  })
  .strict();

export const advanceQuerySchema = z.object({
  periodId: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  status: z.enum(['recorded', 'void', 'all']).default('recorded'),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  skip: z.coerce.number().int().min(0).default(0),
});

export const advanceOverviewQuerySchema = z.object({
  periodId: z.string().optional(),
});
